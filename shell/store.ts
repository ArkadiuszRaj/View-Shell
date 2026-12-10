// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// The page's own choices kept in the browser (localStorage), under the program's prefix; a private
// window or a browser that refuses keeps them for the page only.

export function storage(prefix: string) {
  return {
    stored<T>(key: string, fallback: T): T {
      try {
        const v = localStorage.getItem(`${prefix}.${key}`);
        return v === null ? fallback : (JSON.parse(v) as T);
      } catch {
        return fallback;
      }
    },
    store(key: string, value: unknown): void {
      try {
        localStorage.setItem(`${prefix}.${key}`, JSON.stringify(value));
      } catch {
        // not kept
      }
    },
  };
}
