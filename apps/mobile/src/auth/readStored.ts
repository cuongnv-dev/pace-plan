import 'expo-sqlite/localStorage/install';

/**
 * A stored JSON value. One that is no JSON counts as none and is removed, or it would fail again at every start.
 * When the storage itself cannot be read, the value may be good: none for now, and it stays.
 */
export function readStored<T>(key: string): T | null {
  let text: string | null;
  try {
    text = localStorage.getItem(key);
  } catch {
    return null;
  }
  try {
    return JSON.parse(text ?? 'null');
  } catch {
    localStorage.removeItem(key);
    return null;
  }
}
