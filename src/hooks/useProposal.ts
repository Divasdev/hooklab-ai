import { useCallback } from 'react';

import { getWorkspaceId } from '../lib/accountScope';
import { cloudMessage } from '../services/cloud';
import { ScriptConflict } from '../services/scriptService';
import type { Scene, Script } from '../types/scripts';
import {
  changeProposal,
  type ChatTurn,
  type ProposalUndo,
  type StoredProposal,
} from '../utils/chat';
import { newEntry, placeAt } from '../utils/planEntries';
import { contentOf, sceneFromDraft } from '../utils/scripts';
import { unsavedScriptsStore } from '../utils/scriptSession';
import { useWorkspaceId } from './useAccountData';
import { useCalendar, useCalendarZone } from './useCalendar';
import { useSavedIdeas } from './useSavedIdeas';
import { useScriptStorage, useShowScript } from './useScripts';

/** Said to the creator as it is. */
class Refusal extends Error {}

const isSameScene = (
  a: Pick<Scene, 'spoken' | 'onScreen' | 'visual'>,
  b: Pick<Scene, 'spoken' | 'onScreen' | 'visual'>,
): boolean =>
  a.spoken === b.spoken && a.onScreen === b.onScreen && a.visual === b.visual;

export interface ProposalActions {
  /** Makes the change. Null when it worked, otherwise what to tell them. */
  accept: (turn: ChatTurn) => Promise<string | null>;
  undo: (turn: ChatTurn) => Promise<string | null>;
}

/**
 * Turns an accepted suggestion into a real change, and back again. Everything is
 * looked up at that moment: what the chat remembers may be long out of date.
 */
export function useProposal(): ProposalActions {
  const workspace = useWorkspaceId();
  const storage = useScriptStorage();
  const showScript = useShowScript();
  const ideas = useSavedIdeas();
  const calendar = useCalendar();
  const { zone } = useCalendarZone();

  /** Replaces one scene of the newest text. The old text stays a version. */
  const putScene = useCallback(
    async (
      scriptId: string,
      sceneId: string,
      change: (scene: Scene) => Scene,
    ): Promise<Scene> => {
      const isOwner = (): boolean => getWorkspaceId() === workspace;
      if (
        unsavedScriptsStore.get().some(({ script }) => script.id === scriptId)
      ) {
        throw new Refusal(
          "This script has changes that aren't saved yet. Open it, wait for “Saved”, and try again.",
        );
      }
      const newest = await storage.load(scriptId);
      const scene = newest.scenes.find(({ id }) => id === sceneId);
      if (!scene) {
        throw new Refusal('That scene is gone, so there is nothing to change.');
      }
      const next = change(scene);
      if (!isOwner()) throw new Refusal('Another workspace is open now.');
      await storage.addVersion(scriptId, 'ai_scene', contentOf(newest));
      let saved: Script;
      try {
        saved = await storage.save(scriptId, newest.revision, {
          ...contentOf(newest),
          scenes: newest.scenes.map((item) =>
            item.id === sceneId ? next : item,
          ),
        });
      } catch (error) {
        if (!(error instanceof ScriptConflict)) throw error;
        throw new Refusal(
          'The script was changed somewhere else just now. Look at it and try again.',
        );
      }
      if (isOwner()) showScript(saved);
      return scene;
    },
    [storage, showScript, workspace],
  );

  const run = useCallback(
    async (
      turn: ChatTurn,
      work: (
        proposal: StoredProposal,
      ) => Promise<Pick<StoredProposal, 'state' | 'undo'>>,
    ): Promise<string | null> => {
      if (!turn.proposal) return null;
      try {
        const change = await work(turn.proposal);
        // The chat of the next person must not hear about it.
        if (getWorkspaceId() === workspace) changeProposal(turn.id, change);
        return null;
      } catch (error) {
        return error instanceof Refusal ? error.message : cloudMessage(error);
      }
    },
    [workspace],
  );

  const notSaved = "That didn't work, so nothing was changed.";

  const accept = useCallback(
    (turn: ChatTurn) =>
      run(turn, async (proposal) => {
        // The same answer always makes the same thing, however often it's used.
        const id = `ask:${turn.id}`;
        const { about } = turn;
        const projectId = about?.type === 'project' ? about.id : null;
        let undo: ProposalUndo;
        if (proposal.kind === 'idea') {
          const isSaved = await ideas.save(
            { ...proposal.idea, id },
            projectId ? { projectId } : undefined,
          );
          if (!isSaved) throw new Refusal(notSaved);
          undo = { kind: 'idea', ideaId: id };
        } else if (proposal.kind === 'scene') {
          const { scriptId, sceneId, draft } = proposal;
          const before = await putScene(scriptId, sceneId, (scene) => ({
            ...sceneFromDraft(draft, scene.id),
            part: scene.part,
            hold: scene.hold,
          }));
          undo = { kind: 'scene', before };
        } else if (proposal.kind === 'plan') {
          const isAdded = await calendar.add(
            newEntry({
              id,
              title: proposal.title,
              projectId,
              scriptId: about?.type === 'script' ? about.id : null,
              ...placeAt(proposal.day, proposal.time, zone),
            }),
          );
          if (!isAdded) throw new Refusal(notSaved);
          undo = { kind: 'plan', entryId: id };
        } else {
          const entry = calendar.entries.find(
            (item) => item.id === proposal.entryId,
          );
          if (!entry) {
            throw new Refusal("That video isn't in your calendar any more.");
          }
          const { day, time, zone: meantIn } = entry;
          const isMoved = await calendar.change(
            entry.id,
            placeAt(proposal.day, proposal.time, zone),
          );
          if (!isMoved) throw new Refusal(notSaved);
          undo = { kind: 'move', before: { day, time, zone: meantIn } };
        }
        return { state: 'done', undo };
      }),
    [run, ideas, calendar, zone, putScene],
  );

  const undo = useCallback(
    (turn: ChatTurn) =>
      run(turn, async (proposal) => {
        const back = proposal.undo;
        if (back?.kind === 'idea') {
          const idea = ideas.ideas.find(({ id }) => id === back.ideaId);
          if (idea && !(await ideas.remove(idea))) throw new Refusal(notSaved);
        } else if (back?.kind === 'scene' && proposal.kind === 'scene') {
          const { scriptId, sceneId, draft } = proposal;
          await putScene(scriptId, sceneId, (scene) => {
            if (!isSameScene(scene, sceneFromDraft(draft))) {
              throw new Refusal(
                'You changed this scene since. Its older texts are under Earlier versions in the script.',
              );
            }
            return back.before;
          });
        } else if (back?.kind === 'plan') {
          const entry = calendar.entries.find(({ id }) => id === back.entryId);
          if (entry && !(await calendar.remove(entry))) {
            throw new Refusal(notSaved);
          }
        } else if (back?.kind === 'move' && proposal.kind === 'move') {
          const isMoved = await calendar.change(proposal.entryId, back.before);
          if (!isMoved) throw new Refusal(notSaved);
        }
        return { state: 'open', undo: undefined };
      }),
    [run, ideas, calendar, putScene],
  );

  return { accept, undo };
}
