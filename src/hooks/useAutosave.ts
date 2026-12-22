import { useCallback, useEffect, useRef, useState } from 'react';

export type SaveState = 'saved' | 'waiting' | 'saving' | 'failed';

/**
 * Saves text a moment after typing stops, one save at a time, and once more
 * when the page is left. The text on screen is never replaced by a reply.
 */
export const useAutosave = (
  initial: string,
  save: (text: string) => Promise<unknown>,
) => {
  const [text, setText] = useState(initial);
  const [state, setState] = useState<SaveState>('saved');
  const latest = useRef(initial);
  const stored = useRef(initial);
  const running = useRef(false);
  const timer = useRef<number>();
  const saveRef = useRef(save);
  saveRef.current = save;

  // Newer text from another device, unless something here is still unsaved.
  useEffect(() => {
    if (running.current || latest.current !== stored.current) return;
    latest.current = initial;
    stored.current = initial;
    setText(initial);
  }, [initial]);

  const flush = useCallback(async (): Promise<void> => {
    window.clearTimeout(timer.current);
    if (running.current || latest.current === stored.current) return;
    running.current = true;
    const sent = latest.current;
    setState('saving');
    try {
      await saveRef.current(sent);
      stored.current = sent;
      setState(latest.current === sent ? 'saved' : 'waiting');
    } catch {
      setState('failed');
      return;
    } finally {
      running.current = false;
    }
    // Typed on while the save was under way.
    if (latest.current !== stored.current) await flush();
  }, []);

  const change = useCallback(
    (next: string): void => {
      latest.current = next;
      setText(next);
      setState(next === stored.current ? 'saved' : 'waiting');
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flush(), 900);
    },
    [flush],
  );

  useEffect(() => {
    const onHide = (): void => void flush();
    // Closing a phone app gives no other warning than this.
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      void flush();
    };
  }, [flush]);

  useEffect(() => {
    if (state === 'saved') return;
    const warn = (event: BeforeUnloadEvent): void => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [state]);

  return { text, state, change, flush };
};
