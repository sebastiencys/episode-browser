import { useCallback, useState } from 'react';

export function useLocalStorageState<T>(
  key: string,
  initialValue: T,
  parse?: (raw: string) => T,
  serialize?: (value: T) => string
): [T, (next: T | ((prev: T) => T)) => void] {
  const [state, setState] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return initialValue;
      if (parse) return parse(raw);
      return JSON.parse(raw) as T;
    } catch {
      return initialValue;
    }
  });

  const setValue = useCallback(
    (next: T | ((prev: T) => T)) => {
      setState(prev => {
        const resolved = typeof next === 'function' ? (next as (p: T) => T)(prev) : next;
        try {
          const out = serialize ? serialize(resolved) : JSON.stringify(resolved);
          localStorage.setItem(key, out);
        } catch {
          // Ignore storage quota errors
        }
        return resolved;
      });
    },
    [key, serialize]
  );

  return [state, setValue];
}
