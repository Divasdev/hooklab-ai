import type { ProductionPlan, ShotIdea } from '../types/production';
import type { Scene, SceneDraft, SceneEdit, Script } from '../types/scripts';
import type { FactCheck, SentSource } from '../types/research';
import type {
  FactsRequest,
  FactsResponse,
  SceneRequest,
  SceneResponse,
  ScriptRequest,
  ScriptResponse,
  ShotsRequest,
  ShotsResponse,
} from '../types/studio';
import { buildCreatorContext } from '../utils/workspace';
import { isRecord, postMetered } from './api';

const path = '/api/studio';

const isSceneDraft = (value: unknown): value is SceneDraft =>
  isRecord(value) &&
  typeof value.spoken === 'string' &&
  typeof value.on_screen_text === 'string' &&
  typeof value.visual === 'string';

const isScript = (value: unknown): value is ScriptResponse =>
  isRecord(value) &&
  typeof value.title === 'string' &&
  Array.isArray(value.scenes) &&
  value.scenes.length > 0 &&
  value.scenes.every(isSceneDraft);

const isScene = (value: unknown): value is SceneResponse =>
  isRecord(value) && isSceneDraft(value.scene);

type Settings = Pick<Script, 'platform' | 'language' | 'seconds' | 'brief'>;

/** Works without a profile too: a script says what it is about by itself. */
const settingsOf = ({ platform, language, seconds, brief }: Settings) => ({
  creator: buildCreatorContext(),
  platform,
  language,
  seconds,
  brief,
});

const sceneTexts = (scenes: Scene[]): SceneRequest['scenes'] =>
  scenes.map(({ part, spoken, onScreen, visual }) => ({
    part,
    spoken,
    onScreen,
    visual,
  }));

export const writeScript = (script: Settings): Promise<ScriptResponse> => {
  const request: ScriptRequest = { action: 'script', ...settingsOf(script) };
  return postMetered(path, request, isScript);
};

export const editScene = async (
  script: Settings & { scenes: Scene[] },
  sceneId: string,
  edit: SceneEdit,
  instruction = '',
): Promise<SceneDraft> => {
  const request: SceneRequest = {
    action: 'scene',
    ...settingsOf(script),
    scenes: sceneTexts(script.scenes),
    index: script.scenes.findIndex(({ id }) => id === sceneId),
    edit,
    ...(edit === 'custom' ? { instruction } : {}),
  };
  return (await postMetered(path, request, isScene)).scene;
};

const isShotIdea = (value: unknown): value is ShotIdea =>
  isRecord(value) &&
  typeof value.size === 'string' &&
  typeof value.angle === 'string' &&
  typeof value.move === 'string' &&
  typeof value.props === 'string' &&
  Array.isArray(value.broll);

/** How to film each scene, by the scene's id. */
export const suggestShots = async (
  script: Settings & { scenes: Scene[] },
  { kit, limits }: Pick<ProductionPlan, 'kit' | 'limits'>,
): Promise<Map<string, ShotIdea>> => {
  const { scenes } = script;
  const request: ShotsRequest = {
    action: 'shots',
    ...settingsOf(script),
    scenes: sceneTexts(scenes),
    kit,
    limits,
  };
  const { shots } = await postMetered(
    path,
    request,
    (value): value is ShotsResponse =>
      isRecord(value) &&
      Array.isArray(value.shots) &&
      value.shots.length === scenes.length &&
      value.shots.every(isShotIdea),
  );
  return new Map(scenes.map(({ id }, index) => [id, shots[index]]));
};

/** Which statements in a script the creator's notes and sources back. */
export const checkScriptFacts = async (
  script: Settings & { scenes: Scene[] },
  sources: SentSource[],
): Promise<FactCheck[]> => {
  const { platform, language, seconds, brief, scenes } = script;
  // Who the creator is makes no difference here, so it isn't sent.
  const request: FactsRequest = {
    action: 'facts',
    ...{ platform, language, seconds, brief },
    scenes: sceneTexts(scenes),
    sources,
  };
  const { facts } = await postMetered(
    path,
    request,
    (value): value is FactsResponse =>
      isRecord(value) && Array.isArray(value.facts),
  );
  return facts;
};
