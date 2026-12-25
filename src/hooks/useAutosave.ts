import { useCallback, useEffect, useRef, useState } from 'react';

import { mergeText } from '../utils/mergeChanges';
import { showToast } from '../utils/toast';

export type SaveState = 'saved' | 'waiting' | 'saving' | 'failed';

/**
 * Saves text a moment after typing stops, one save at a time, and once more
 * when the page is left. `save` gets the text and what was stored before, as
 * far as this page knows. It may give back what is stored now, when someone else
 * wrote in it, too; then that is shown, with what was typed meanwhile.
 */
export const useAutosave = (
  initial: string,
  save: (text: string, seen: string) => Promise<string | void>,
) => {
  const [text, setText] = useState(initial);
  const [state, setState] = useState<SaveState>('saved');
  const latest = useRef(initial);
  const stored = useRef(initial);
  const running = useRef(false);
  const timer = useRef<number>();
  const told = useRef(false);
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
      const now = (await saveRef.current(sent, stored.current)) ?? sent;
      stored.current = now;
      if (now !== sent) {
        latest.current = mergeText(sent, latest.current, now);
        setText(latest.current);
        if (!told.current) {
          showToast(
            'This text was changed somewhere else, too. Both versions are kept.',
          );
        }
        told.current = true;
      }
      setState(latest.current === now ? 'saved' : 'waiting');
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
