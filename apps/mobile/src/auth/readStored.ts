import 'expo-sqlite/localStorage/install';

/** A stored JSON value. One that cannot be read counts as none and is removed, or it would fail again at every start. */
export function readStored<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    localStorage.removeItem(key);
    return null;
  }
}
