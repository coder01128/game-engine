/**
 * Progress kept in the browser, for web games with no account system. Versioned so old saves keep loading,
 * and safe when storage is blocked (private mode, school devices) or full: the game carries on unsaved.
 */
export interface Versioned { v: number }

export function makeBrowserSave<T extends Versioned>(key: string, empty: () => T, upgrade: (raw: unknown) => T | null) {
  return {
    load(): T {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) return empty();
        return upgrade(JSON.parse(raw)) ?? empty();
      } catch {
        return empty(); // blocked, or not JSON
      }
    },
    save(data: T): void {
      try {
        localStorage.setItem(key, JSON.stringify(data));
      } catch {
        // blocked or full
      }
    },
  };
}
