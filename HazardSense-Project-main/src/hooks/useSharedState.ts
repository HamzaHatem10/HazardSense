import { useCallback, useEffect, useRef } from 'react';
import { usePersistentState } from './usePersistentState';
import { fetchCollection, saveCollection, subscribe, type Versions } from './sharedStore';

const SAVE_DELAY_MS = 300;

/**
 * Like usePersistentState, but also kept in the shared SQLite database on the AI server, so every
 * browser using the same server sees the same data. localStorage stays as an offline copy.
 *
 * - On start, the database copy wins, unless this browser changed the data before the database
 *   could be reached (then this browser's copy is saved). An empty database is filled from here.
 * - Every change is saved to the database (after a short pause to group quick edits).
 * - Changes saved by other browsers are picked up within about two seconds.
 * - Without the server, everything still works locally and is saved once it is back.
 */
export function useSharedState<T>(
  storageKey: string,
  collection: string,
  defaultValue: T,
  serialize?: (val: T) => unknown
) {
  const [state, setState] = usePersistentState<T>(storageKey, defaultValue, serialize);

  const stateRef = useRef(state);
  stateRef.current = state;
  const serializeRef = useRef(serialize);
  serializeRef.current = serialize;

  const lastSeen = useRef(state); // the value last loaded or seen; anything else is a local edit
  const known = useRef<number | null>(null); // database version our data matches (null = not synced)
  const dirty = useRef(false); // local edit not saved to the database yet
  const busy = useRef(false); // a request for this collection is running
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const push = useCallback(async () => {
    if (busy.current) return; // the running request re-checks `dirty` when it finishes
    busy.current = true;
    dirty.current = false;
    const sent = stateRef.current;
    const value = serializeRef.current ? serializeRef.current(sent) : sent;
    let ok = false;
    try {
      const saved = await saveCollection<T>(collection, value);
      known.current = saved.version;
      ok = true;
      // The server moved pictures out and sent back the data with links instead: use that copy
      // (smaller, and the next saves stay small) unless it was edited again meanwhile.
      if (saved.value !== undefined && stateRef.current === sent && !dirty.current) {
        lastSeen.current = saved.value;
        setState(saved.value);
      }
    } catch {
      dirty.current = true; // retried on the next successful poll
    } finally {
      busy.current = false;
    }
    if (ok && dirty.current) void push(); // edited again while saving
  }, [collection, setState]);

  const pull = useCallback(async () => {
    busy.current = true;
    let missing = false;
    try {
      const found = await fetchCollection<T>(collection);
      if (dirty.current) return; // edited locally meanwhile: that edit is saved instead
      if (found === null) {
        missing = true; // removed from the database: save this browser's copy
      } else {
        known.current = found.version;
        lastSeen.current = found.value;
        setState(found.value);
      }
    } catch {
      // server went away: try again on the next poll
    } finally {
      busy.current = false;
    }
    if (missing) {
      dirty.current = true;
      void push();
    }
  }, [collection, push, setState]);

  // Local edits -> database.
  useEffect(() => {
    if (state === lastSeen.current) return;
    lastSeen.current = state;
    dirty.current = true;
    if (known.current === null) return; // not synced yet: the first poll decides
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => void push(), SAVE_DELAY_MS);
  }, [state, push]);

  // Database -> this browser.
  useEffect(() => {
    const onVersions = (versions: Versions | null) => {
      if (versions === null || busy.current) return;
      const v = versions[collection] ?? 0;
      if (dirty.current || (known.current === null && v === 0)) {
        void push();
      } else if (known.current === null || v > known.current) {
        void pull();
      }
    };
    const unsubscribe = subscribe(onVersions);
    return () => {
      unsubscribe();
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [collection, push, pull]);

  return [state, setState] as const;
}
