import { useEffect, useRef, type RefObject } from 'react';

/**
 * A video that moves to another day is drawn anew there, and its button is gone
 * with the focus. This puts the focus on the same video in its new place, or on
 * the heading when it isn't shown any more.
 */
export const useFollowFocus = (
  page: RefObject<HTMLElement>,
  heading: RefObject<HTMLElement>,
  active: boolean,
  /** Something new whenever other videos are shown. */
  shown: unknown,
): void => {
  const last = useRef<string | null>(null);

  useEffect(() => {
    const note = ({ target }: FocusEvent): void => {
      const entry =
        target instanceof Element ? target.closest('[data-entry]') : null;
      last.current =
        entry && page.current?.contains(entry)
          ? entry.getAttribute('data-entry')
          : null;
    };
    const forget = (): void => {
      last.current = null;
    };
    document.addEventListener('focusin', note);
    document.addEventListener('pointerdown', forget);
    return () => {
      document.removeEventListener('focusin', note);
      document.removeEventListener('pointerdown', forget);
    };
  }, [page]);

  useEffect(() => {
    const id = last.current;
    if (!active || id === null || document.activeElement !== document.body) {
      return;
    }
    const entry = page.current?.querySelector(
      `[data-entry="${CSS.escape(id)}"]`,
    );
    const button = entry?.matches('button')
      ? (entry as HTMLElement)
      : entry?.querySelector<HTMLElement>('button');
    (button ?? heading.current)?.focus({ preventScroll: true });
  }, [active, shown, page, heading]);
};
