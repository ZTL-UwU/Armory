import { useEffect, useEffectEvent, useRef, useState } from 'react';

const COMMIT_DELAY = 400;

/**
 * Holds a value while the user is still changing it, and commits it once they pause.
 *
 * Returns the value to show and the function that changes it. A change still waiting when the component goes away is
 * committed then.
 */
export function useDraft<T>(value: T, commit: (value: T) => void): [T, (next: T) => void] {
  const [draft, setDraft] = useState<{ readonly value: T } | null>(null);
  const pendingRef = useRef<{ readonly value: T; readonly timer: NodeJS.Timeout } | null>(null);

  const flush = useEffectEvent(() => {
    if (!pendingRef.current)
      return;
    clearTimeout(pendingRef.current.timer);
    const { value: next } = pendingRef.current;
    pendingRef.current = null;
    commit(next);
  });

  useEffect(() => () => flush(), []);

  const change = (next: T) => {
    if (pendingRef.current)
      clearTimeout(pendingRef.current.timer);
    const timer = setTimeout(() => {
      pendingRef.current = null;
      commit(next);
      setDraft(null);
    }, COMMIT_DELAY);
    pendingRef.current = { value: next, timer };
    setDraft({ value: next });
  };

  return [
    draft ? draft.value : value,
    change,
  ];
}
