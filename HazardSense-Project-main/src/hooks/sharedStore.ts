/**
 * Talks to the SQLite store on the AI server (ml/store.py, /api/store).
 * One poller for the whole app: every POLL_MS it asks the server for the version of each saved
 * collection and tells the subscribed hooks, which fetch a collection again when it changed.
 * When the server can't be reached, subscribers get `null` and the app keeps working from
 * localStorage until it comes back.
 */
export const POLL_MS = 2000;

export type Versions = Record<string, number>;
type Listener = (versions: Versions | null) => void;

const listeners = new Set<Listener>();
let timer: ReturnType<typeof setTimeout> | null = null;
let inFlight = false;
let lastOnline: boolean | null = null;
const onlineListeners = new Set<(online: boolean) => void>();

async function poll() {
  timer = null;
  if (inFlight || listeners.size === 0) return;
  inFlight = true;
  let versions: Versions | null = null;
  try {
    const res = await fetch('/api/store', { cache: 'no-store' });
    if (res.ok) versions = ((await res.json()) as { versions: Versions }).versions;
  } catch {
    versions = null;
  }
  inFlight = false;
  const online = versions !== null;
  if (online !== lastOnline) {
    lastOnline = online;
    onlineListeners.forEach((l) => l(online));
  }
  listeners.forEach((l) => l(versions));
  if (listeners.size > 0) timer = setTimeout(poll, POLL_MS);
}

/** Ask for a check soon (batched: many hooks mounting at once cause a single request). */
export function pollSoon() {
  if (timer !== null) clearTimeout(timer);
  timer = setTimeout(poll, 0);
}

export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  pollSoon();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };
}

/** Whether the database is reachable (null = not checked yet). */
export function subscribeOnline(listener: (online: boolean) => void): () => void {
  onlineListeners.add(listener);
  if (lastOnline !== null) listener(lastOnline);
  return () => onlineListeners.delete(listener);
}

export async function fetchCollection<T>(name: string): Promise<{ version: number; value: T } | null> {
  const res = await fetch(`/api/store/${name}`, { cache: 'no-store' });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`store GET ${name}: ${res.status}`);
  return (await res.json()) as { version: number; value: T };
}

/**
 * Save a collection. The server stores pictures (data URLs) separately and, when it did, returns
 * the data with links ("/api/images/<id>") in place of the pictures as `value`.
 */
export async function saveCollection<T>(
  name: string,
  value: unknown
): Promise<{ version: number; value?: T }> {
  const res = await fetch(`/api/store/${name}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ value }),
  });
  if (!res.ok) throw new Error(`store PUT ${name}: ${res.status}`);
  return (await res.json()) as { version: number; value?: T };
}
