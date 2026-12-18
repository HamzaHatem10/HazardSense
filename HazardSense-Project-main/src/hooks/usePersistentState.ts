import { useEffect, useState } from 'react';

export function usePersistentState<T>(
  storageKey: string,
  defaultValue: T,
  serialize?: (val: T) => unknown
) {
  const [state, setState] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw !== null) {
        return JSON.parse(raw) as T;
      }
    } catch {
      // fall back to defaultValue if storage is unreadable or corrupt
    }
    return defaultValue;
  });

  useEffect(() => {
    try {
      const payload = serialize ? serialize(state) : state;
      localStorage.setItem(storageKey, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }
  }, [storageKey, state, serialize]);

  return [state, setState] as const;
}
