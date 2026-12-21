import { useEffect, useRef, useState } from 'react';

const TYPING_PAUSE_MS = 1000;
const same = (a: unknown, b: unknown) => (a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : a === b);

/**
 * Typed values of a form. Errors are not state: the form reads them from `values` on every render, disables its
 * button while there are any, and uses `showsError` to tell when the runner should see one.
 */
export function useFormState<V extends object>(initial: () => V, onEdit?: (values: V) => void) {
  const [values, setValues] = useState(initial);
  const [typing, setTyping] = useState<keyof V | null>(null);
  // Latest written values: fast typing fires several changes before a re-render, so `values` can be stale.
  const latest = useRef(values);

  // A number pad has no Done key, so a pause ends the typing: the error shows without leaving the field.
  useEffect(() => {
    if (typing === null) return;
    const timer = setTimeout(() => setTyping(null), TYPING_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [typing, values]);

  const isTyping = (...keys: (keyof V)[]) => typing !== null && keys.includes(typing);

  return {
    values,
    getValues: () => latest.current,
    /** Writes `patch`. `typed`: the text field being typed in; leave it out for a chip or a date, which is final at once. */
    edit: (patch: Partial<V>, typed: keyof V | null = null) => {
      // iOS re-sends the unchanged text on blur (the button tap): not an edit.
      if (Object.entries(patch).every(([key, next]) => same(latest.current[key as keyof V], next))) return;
      latest.current = { ...latest.current, ...patch };
      setValues(latest.current);
      setTyping(typed);
      onEdit?.(latest.current);
    },
    /** Not for an empty field, nor while the runner types in it or in a field its check depends on. */
    showsError: (key: keyof V, ...dependsOn: (keyof V)[]) =>
      values[key] !== '' && values[key] !== null && !isTyping(key, ...dependsOn),
    isTyping,
    /** The button was tapped: what is wrong may show now. */
    endTyping: () => setTyping(null),
  };
}
