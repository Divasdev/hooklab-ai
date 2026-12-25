import { useCallback, useRef, useState } from 'react';

import { errorMessage } from '../services/api';
import { rewriteHook } from '../services/hooksApi';
import type {
  GenerateHooksRequest,
  HookFramework,
  HookResult,
  RewriteHookRequest,
} from '../types/hooks';
import { applyRewrite, editHook, toggleShortlist } from '../utils/hookSet';
import { showToast } from '../utils/toast';
import { buildCreatorContext } from '../utils/workspace';

export type RewriteWish = Pick<
  RewriteHookRequest,
  'task' | 'direction' | 'instruction'
>;

const undoLimit = 20;
type UndoStacks = Partial<Record<HookFramework, HookResult[]>>;

const without = <T>(set: ReadonlySet<T>, item: T): ReadonlySet<T> => {
  const next = new Set(set);
  next.delete(item);
  return next;
};

/** The hooks on screen, and everything a creator can do to one of them. */
export const useHookSet = (onError: (message: string) => void) => {
  const [hooks, setHooks] = useState<HookResult[]>([]);
  const [undo, setUndo] = useState<UndoStacks>({});
  const [locked, setLocked] = useState<ReadonlySet<HookFramework>>(new Set());
  const [busy, setBusy] = useState<ReadonlySet<HookFramework>>(new Set());
  const [shortlist, setShortlist] = useState<string[]>([]);
  const version = useRef(0);
  /** Changes with every set, so nothing half typed moves to a new hook. */
  const [id, setId] = useState(0);
  const latest = useRef(hooks);
  latest.current = hooks;

  /** Shows another set. Replies meant for the old one no longer count. */
  const show = useCallback(
    (next: HookResult[], keep: ReadonlySet<HookFramework> = new Set()) => {
      version.current += 1;
      latest.current = next;
      setId(version.current);
      setHooks(next);
      setUndo((stacks) =>
        Object.fromEntries(
          Object.entries(stacks).filter(([name]) =>
            keep.has(name as HookFramework),
          ),
        ),
      );
      setLocked(keep);
      setBusy(new Set());
      setShortlist((names) =>
        names.filter((name) => keep.has(name as HookFramework)),
      );
    },
    [],
  );

  const replace = useCallback((before: HookResult, after: HookResult): void => {
    const swap = (list: HookResult[]) =>
      list.map((hook) => (hook.framework === before.framework ? after : hook));
    latest.current = swap(latest.current);
    setHooks(swap);
    setUndo((stacks) => ({
      ...stacks,
      [before.framework]: [...(stacks[before.framework] ?? []), before].slice(
        -undoLimit,
      ),
    }));
  }, []);

  const edit = (hook: HookResult, text: string): void => {
    if (text.trim() !== hook.text) replace(hook, editHook(hook, text));
  };

  const undoLast = (framework: HookFramework): void => {
    const stack = undo[framework];
    const previous = stack?.[stack.length - 1];
    if (!stack || !previous) return;
    setHooks((current) =>
      current.map((hook) => (hook.framework === framework ? previous : hook)),
    );
    setUndo({ ...undo, [framework]: stack.slice(0, -1) });
  };

  /** True once the reply is on the card. */
  const rewrite = async (
    hook: HookResult,
    wish: RewriteWish,
    request: Pick<
      GenerateHooksRequest,
      'script' | 'platform' | 'language' | 'hookWindow'
    >,
  ): Promise<boolean> => {
    const asked = version.current;
    const { framework } = hook;
    if (busy.has(framework)) return false;
    setBusy((current) => new Set(current).add(framework));
    try {
      const reply = await rewriteHook({
        ...wish,
        hook: hook.text,
        framework,
        script: request.script,
        platform: request.platform,
        language: request.language,
        hookWindow: request.hookWindow,
        creator: buildCreatorContext(),
      });
      // New hooks may have arrived meanwhile; this is for the old set.
      if (asked !== version.current) return false;
      const now = latest.current.find((item) => item.framework === framework);
      if (!now) return false;
      if (now.text !== hook.text) {
        // What the creator typed since then is worth more than the reply.
        showToast('You changed this hook meanwhile, so yours was kept.', {
          action: {
            label: 'Use the new one',
            run: () => {
              const current = latest.current.find(
                (item) => item.framework === framework,
              );
              if (asked === version.current && current) {
                replace(current, applyRewrite(current, reply));
              }
            },
          },
        });
        return false;
      }
      replace(now, applyRewrite(now, reply));
      return true;
    } catch (error) {
      if (asked === version.current) onError(errorMessage(error));
      return false;
    } finally {
      if (asked === version.current) {
        setBusy((current) => without(current, framework));
      }
    }
  };

  return {
    id,
    hooks,
    locked,
    busy,
    shortlist: shortlist.flatMap(
      (name) => hooks.find(({ framework }) => framework === name) ?? [],
    ),
    show,
    edit,
    rewrite,
    undo: undoLast,
    canUndo: (framework: HookFramework): boolean =>
      Boolean(undo[framework]?.length),
    toggleLock: (framework: HookFramework): void =>
      setLocked((current) =>
        current.has(framework)
          ? without(current, framework)
          : new Set(current).add(framework),
      ),
    toggleShortlist: (framework: HookFramework): void =>
      setShortlist((names) => toggleShortlist(names, framework)),
    clearShortlist: (): void => setShortlist([]),
  };
};
