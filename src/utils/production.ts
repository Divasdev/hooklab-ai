import {
  cameraMoveLabels,
  firstChecklist,
  kitLabels,
  shortLabel,
  shotAngleLabels,
  shotSizeLabels,
} from '../data/production';
import {
  cameraMoves,
  kitItems,
  productionLimits,
  shotAngles,
  shotSizes,
  textSizes,
  type ListItem,
  type Production,
  type ProductionContent,
  type ProductionPlan,
  type ProductionProgress,
  type Shot,
  type ShotIdea,
  type Take,
  type TextPlacement,
} from '../types/production';
import type { Scene, ScriptContent } from '../types/scripts';
import { createId } from './localStore';
import { isRecord, partLabels, sceneSeconds, scriptTiming } from './scripts';

// --- Reading what was stored ----------------------------------------------------

const cut = (value: unknown, limit: number): string =>
  typeof value === 'string' ? value.slice(0, limit) : '';
const oneOf = <T>(allowed: readonly T[], value: unknown): T | undefined =>
  allowed.find((item) => item === value);
const percent = (value: unknown, otherwise: number): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(100, Math.max(0, Math.round(value * 10) / 10))
    : otherwise;

const firstPlacement: TextPlacement = {
  x: 50,
  y: 30,
  size: 'medium',
  box: false,
};
export const emptyShot: Shot = {
  size: '',
  angle: '',
  move: '',
  place: '',
  props: '',
  note: '',
  broll: [],
  text: firstPlacement,
};

const parseItems = (value: unknown, limit: number): ListItem[] => {
  const seen = new Set<string>();
  return (Array.isArray(value) ? value : [])
    .flatMap((item) => {
      if (!isRecord(item)) return [];
      const id = cut(item.id, 80);
      if (!id || seen.has(id)) return [];
      seen.add(id);
      return [{ id, text: cut(item.text, productionLimits.item) }];
    })
    .slice(0, limit);
};

const parseShot = (value: unknown): Shot => {
  const shot = isRecord(value) ? value : {};
  const text = isRecord(shot.text) ? shot.text : {};
  return {
    size: oneOf(shotSizes, shot.size) ?? '',
    angle: oneOf(shotAngles, shot.angle) ?? '',
    move: oneOf(cameraMoves, shot.move) ?? '',
    place: cut(shot.place, productionLimits.place),
    props: cut(shot.props, productionLimits.props),
    note: cut(shot.note, productionLimits.note),
    broll: parseItems(shot.broll, productionLimits.broll),
    text: {
      x: percent(text.x, firstPlacement.x),
      y: percent(text.y, firstPlacement.y),
      size: oneOf(textSizes, text.size) ?? firstPlacement.size,
      box: text.box === true,
    },
  };
};

/** Entries under short ids, which is all a stored record may contain. */
const entriesOf = (value: unknown, limit: number): Array<[string, unknown]> =>
  Object.entries(isRecord(value) ? value : {})
    .filter(([id]) => id.length <= 80)
    .slice(0, limit);

export const parsePlan = (value: unknown): ProductionPlan => {
  const plan = isRecord(value) ? value : {};
  return {
    kit: kitItems.filter(
      (item) => Array.isArray(plan.kit) && plan.kit.includes(item),
    ),
    limits: cut(plan.limits, productionLimits.limits),
    shots: Object.fromEntries(
      entriesOf(plan.shots, productionLimits.shots).map(([id, shot]) => [
        id,
        parseShot(shot),
      ]),
    ),
    checklist: Array.isArray(plan.checklist)
      ? parseItems(plan.checklist, productionLimits.checklist)
      : firstChecklist,
  };
};

export const parseProgress = (value: unknown): ProductionProgress => {
  const progress = isRecord(value) ? value : {};
  const seen = new Set<string>();
  return {
    takes: (Array.isArray(progress.takes) ? progress.takes : [])
      .flatMap((item): Take[] => {
        if (!isRecord(item)) return [];
        const id = cut(item.id, 80);
        const sceneId = cut(item.sceneId, 80);
        if (!id || !sceneId || seen.has(id)) return [];
        seen.add(id);
        const at = cut(item.at, 40);
        return [
          {
            id,
            sceneId,
            good: item.good === true,
            note: cut(item.note, productionLimits.takeNote),
            seconds:
              typeof item.seconds === 'number' && item.seconds >= 0
                ? Math.round(item.seconds * 10) / 10
                : null,
            at: Number.isFinite(Date.parse(at))
              ? at
              : new Date(0).toISOString(),
          },
        ];
      })
      .slice(0, productionLimits.takes),
    done: Object.fromEntries(
      entriesOf(progress.done, 1000).flatMap(([id, done]) =>
        done === true ? [[id, true as const]] : [],
      ),
    ),
  };
};

export const parseProduction = (value: unknown): Production | null => {
  if (!isRecord(value)) return null;
  const scriptId = cut(value.scriptId, 80);
  if (!scriptId) return null;
  return {
    scriptId,
    revision: Number.isInteger(value.revision) ? (value.revision as number) : 1,
    plan: parsePlan(value.plan),
    progress: parseProgress(value.progress),
  };
};

export const newProduction = (): ProductionContent => ({
  plan: parsePlan(null),
  progress: parseProgress(null),
});

// --- Looking at it ----------------------------------------------------------------

export const shotOf = ({ shots }: ProductionPlan, sceneId: string): Shot =>
  shots[sceneId] ?? emptyShot;

export const takesOf = (
  { takes }: ProductionProgress,
  sceneId: string,
): Take[] => takes.filter((take) => take.sceneId === sceneId);

/** A scene is filmed once one of its takes is good enough to use. */
export const isFilmed = (
  { takes }: ProductionProgress,
  sceneId: string,
): boolean => takes.some((take) => take.sceneId === sceneId && take.good);

export const countFilmed = (
  progress: ProductionProgress,
  scenes: Scene[],
): number => scenes.filter(({ id }) => isFilmed(progress, id)).length;

export interface PlannedScene {
  scene: Scene;
  /** Its number in the script, whatever order it is filmed in. */
  number: number;
  shot: Shot;
}
export interface PlaceGroup {
  place: string;
  scenes: PlannedScene[];
}

const placeKey = (place: string): string =>
  place.trim().replace(/\s+/g, ' ').toLocaleLowerCase();

export const planScenes = (
  scenes: Scene[],
  plan: ProductionPlan,
): PlannedScene[] =>
  scenes.map((scene, index) => ({
    scene,
    number: index + 1,
    shot: shotOf(plan, scene.id),
  }));

/** The scenes in filming order: everything at one place before the next. */
export const groupByPlace = (
  scenes: Scene[],
  plan: ProductionPlan,
): PlaceGroup[] => {
  const groups = new Map<string, PlaceGroup>();
  for (const planned of planScenes(scenes, plan)) {
    const key = placeKey(planned.shot.place);
    const group = groups.get(key) ?? {
      place: planned.shot.place.trim(),
      scenes: [],
    };
    group.scenes.push(planned);
    groups.set(key, group);
  }
  // Scenes without a place come last: they still need a decision.
  return [...groups]
    .sort(([a], [b]) => Number(!a) - Number(!b))
    .map(([, g]) => g);
};

/** "Close, from below, handheld" */
export const describeCamera = ({
  size,
  angle,
  move,
}: Pick<Shot, 'size' | 'angle' | 'move'>): string => {
  const parts = [
    size && shortLabel(shotSizeLabels[size]),
    angle && shotAngleLabels[angle],
    move && cameraMoveLabels[move],
  ].filter(Boolean);
  return parts
    .map((part, index) => (index === 0 ? part : part.toLocaleLowerCase()))
    .join(', ');
};

const hasNotes = (shot: Shot): boolean =>
  Boolean(
    shot.size ||
    shot.angle ||
    shot.move ||
    shot.place.trim() ||
    shot.props.trim() ||
    shot.note.trim() ||
    shot.broll.length > 0,
  );

export interface Leftover {
  id: string;
  shot: Shot;
  takes: Take[];
}

/** Notes and takes of scenes that are no longer in the script. */
export const leftovers = (
  { plan, progress }: ProductionContent,
  scenes: Scene[],
): Leftover[] => {
  const present = new Set(scenes.map(({ id }) => id));
  const ids = new Set([
    ...Object.keys(plan.shots).filter((id) => hasNotes(plan.shots[id])),
    ...progress.takes.map(({ sceneId }) => sceneId),
  ]);
  return [...ids]
    .filter((id) => !present.has(id))
    .map((id) => ({
      id,
      shot: shotOf(plan, id),
      takes: takesOf(progress, id),
    }));
};

// --- Changing it ------------------------------------------------------------------

export const changeShot = (
  content: ProductionContent,
  sceneId: string,
  change: (shot: Shot) => Partial<Shot>,
): ProductionContent => {
  const shot = shotOf(content.plan, sceneId);
  return {
    ...content,
    plan: {
      ...content.plan,
      shots: {
        ...content.plan.shots,
        [sceneId]: { ...shot, ...change(shot) },
      },
    },
  };
};

export const addItem = (
  items: ListItem[],
  text: string,
  limit: number,
): ListItem[] => {
  const line = text.trim().slice(0, productionLimits.item);
  return line && items.length < limit
    ? [...items, { id: createId(), text: line }]
    : items;
};

export const setDone = (
  content: ProductionContent,
  id: string,
  isDone: boolean,
): ProductionContent => {
  const done = { ...content.progress.done };
  if (isDone) done[id] = true;
  else delete done[id];
  return { ...content, progress: { ...content.progress, done } };
};

const changeTakes = (
  content: ProductionContent,
  change: (takes: Take[]) => Take[],
): ProductionContent => ({
  ...content,
  progress: { ...content.progress, takes: change(content.progress.takes) },
});

export const addTake = (
  content: ProductionContent,
  sceneId: string,
  fields: Partial<Pick<Take, 'good' | 'note' | 'seconds'>> = {},
): ProductionContent =>
  changeTakes(content, (takes) =>
    takes.length >= productionLimits.takes
      ? takes
      : [
          ...takes,
          {
            id: createId(),
            sceneId,
            good: false,
            note: '',
            seconds: null,
            at: new Date().toISOString(),
            ...fields,
          },
        ],
  );

export const changeTake = (
  content: ProductionContent,
  id: string,
  change: Partial<Pick<Take, 'good' | 'note'>>,
): ProductionContent =>
  changeTakes(content, (takes) =>
    takes.map((take) => (take.id === id ? { ...take, ...change } : take)),
  );

export const removeTake = (
  content: ProductionContent,
  id: string,
): ProductionContent =>
  changeTakes(content, (takes) => takes.filter((take) => take.id !== id));

/** Ticking a scene off on set, without writing anything about the take. */
export const setFilmed = (
  content: ProductionContent,
  sceneId: string,
  isDone: boolean,
): ProductionContent => {
  const takes = takesOf(content.progress, sceneId);
  if (!isDone) {
    return changeTakes(content, (all) =>
      all.flatMap((take) =>
        take.sceneId !== sceneId || !take.good
          ? [take]
          : // A take that only said "done" says nothing any more.
            take.note.trim() || take.seconds !== null
            ? [{ ...take, good: false }]
            : [],
      ),
    );
  }
  const last = takes.at(-1);
  return last
    ? changeTake(content, last.id, { good: true })
    : addTake(content, sceneId, { good: true });
};

/** Adds a suggestion. What the creator already decided is never replaced. */
export const withIdea = (shot: Shot, idea: ShotIdea): Partial<Shot> => {
  const known = new Set(shot.broll.map(({ text }) => placeKey(text)));
  return {
    size: shot.size || idea.size,
    angle: shot.angle || idea.angle,
    move: shot.move || idea.move,
    props: shot.props.trim() ? shot.props : idea.props,
    broll: idea.broll
      .filter((text) => !known.has(placeKey(text)))
      .reduce(
        (items, text) => addItem(items, text, productionLimits.broll),
        shot.broll,
      ),
  };
};

/** Gives the notes and takes of a deleted scene to one that is still there. */
export const moveNotes = (
  content: ProductionContent,
  from: string,
  to: string,
): ProductionContent => {
  const { [from]: source = emptyShot, ...shots } = content.plan.shots;
  const target = shots[to] ?? emptyShot;
  const join = (a: string, b: string, by: string, limit: number): string =>
    [a.trim(), b.trim()].filter(Boolean).join(by).slice(0, limit);
  const merged: Shot = {
    ...target,
    size: target.size || source.size,
    angle: target.angle || source.angle,
    move: target.move || source.move,
    place: target.place.trim() ? target.place : source.place,
    props: join(target.props, source.props, ', ', productionLimits.props),
    note: join(target.note, source.note, '\n', productionLimits.note),
    broll: [...target.broll, ...source.broll].slice(0, productionLimits.broll),
    text: shots[to] ? target.text : source.text,
  };
  return changeTakes(
    {
      ...content,
      plan: { ...content.plan, shots: { ...shots, [to]: merged } },
    },
    (takes) =>
      takes.map((take) =>
        take.sceneId === from ? { ...take, sceneId: to } : take,
      ),
  );
};

export const dropNotes = (
  content: ProductionContent,
  id: string,
): ProductionContent => {
  const shots = { ...content.plan.shots };
  delete shots[id];
  return changeTakes(
    { ...content, plan: { ...content.plan, shots } },
    (takes) => takes.filter(({ sceneId }) => sceneId !== id),
  );
};

/** Takes back moving or deleting the notes of these scenes. */
export const restoreNotes = (
  now: ProductionContent,
  before: ProductionContent,
  ids: string[],
): ProductionContent => {
  const shots = { ...now.plan.shots };
  for (const id of ids) {
    if (before.plan.shots[id]) shots[id] = before.plan.shots[id];
    else delete shots[id];
  }
  const old = before.progress.takes.filter(({ sceneId }) =>
    ids.includes(sceneId),
  );
  const known = new Set(old.map(({ id }) => id));
  return changeTakes({ ...now, plan: { ...now.plan, shots } }, (takes) => [
    ...old,
    ...takes.filter(({ id }) => !known.has(id)),
  ]);
};

// --- Taking it along --------------------------------------------------------------

const line = (label: string, text: string): string[] =>
  text.trim() ? [`${label}: ${text.trim()}`] : [];

/** Shooting notes in filming order, to read or tick off on set. */
export const toShootingNotes = (
  script: ScriptContent,
  { plan, progress }: ProductionContent,
): string => {
  const { seconds } = scriptTiming(script.scenes, script.seconds);
  const box = (id: string): string => (progress.done[id] ? '[x]' : '[ ]');
  const groups = groupByPlace(script.scenes, plan);
  return [
    `SHOOTING NOTES: ${script.title}`,
    `${script.platform}, about ${seconds} s, ${script.scenes.length} scenes, ${countFilmed(progress, script.scenes)} filmed`,
    ...line('Kit', plan.kit.map((item) => kitLabels[item]).join(', ')),
    ...line('Limits', plan.limits),
    '',
    'BEFORE YOU FILM',
    ...plan.checklist.map(({ id, text }) => `${box(id)} ${text}`),
    '',
    ...groups.flatMap(({ place, scenes }) => [
      ...(groups.length > 1 || place
        ? [`PLACE: ${place || 'not decided yet'}`, '']
        : []),
      ...scenes.flatMap(({ scene, number, shot }) => {
        const takes = takesOf(progress, scene.id);
        return [
          `${isFilmed(progress, scene.id) ? '[x]' : '[ ]'} SCENE ${number}, ${partLabels[scene.part]} (about ${sceneSeconds(scene)} s)`,
          ...line('Say', scene.spoken),
          ...line('On screen', scene.onScreen),
          ...line('Shot', scene.visual),
          ...line('Camera', describeCamera(shot)),
          ...line('Props', shot.props),
          ...line('Note', shot.note),
          ...shot.broll.map(({ id, text }) => `${box(id)} B-roll: ${text}`),
          ...takes.map(
            (take, index) =>
              `Take ${index + 1}${take.good ? ' (use this)' : ''}${take.seconds === null ? '' : `, ${take.seconds} s`}${take.note.trim() ? `: ${take.note.trim()}` : ''}`,
          ),
          '',
        ];
      }),
    ]),
  ]
    .join('\n')
    .trimEnd()
    .concat('\n');
};
