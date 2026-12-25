import type { CreatorContext } from '../types/creator.js';
import {
  languages,
  platforms,
  tones,
  type HookLanguage,
  type Platform,
  type Tone,
} from '../types/hooks.js';
import { contentTypes, type ContentType } from '../types/projects.js';
import {
  sceneEdits,
  sceneParts,
  scriptLengths,
  scriptLimits,
  type SceneDraft,
  type SceneEdit,
  type ScenePart,
  type ScriptBrief,
  type ScriptLength,
} from '../types/scripts.js';
import {
  purposes,
  type Purpose,
  type SceneResponse,
  type ScriptResponse,
} from '../types/studio.js';
import { wordsForSeconds } from '../utils/speakTime.js';
import {
  buildCreatorNotes,
  cleanLine,
  isRecord,
  languageDirections,
} from './creatorContext.js';
import type { GeminiSchema } from './geminiSchemas.js';
import { findUnsupportedNumbers } from './relevance.js';
import {
  cleanReply,
  honestyRules,
  object,
  strayScript,
  text,
  type Body,
  type Task,
} from './studioTask.js';

const formatGuides: Record<ContentType, string> = {
  talking_head: 'the creator talks to the camera, with a few cutaway shots',
  voiceover: 'the voice runs over footage; the creator need not be in shot',
  tutorial: 'steps the viewer can follow, each one shown while it is said',
  vlog: 'moments of a day or trip, spoken as they happen',
  skit: 'a small acted scene; give every line to a named role',
  demo: 'one thing is shown working, with an honest opinion',
  text_on_screen:
    'the text on screen carries the video; spoken words are few or none',
};

const goalGuides: Record<Purpose, string> = {
  reach: 'be clear to someone who has never seen this creator',
  trust: 'show skill or honesty',
  connect: 'show who the creator is',
  convert: 'lead to work, sales or follows without sounding like an advert',
};

const toneGuides: Record<Tone, string> = {
  Punchy: 'short sentences, high energy, no wasted words',
  Clean: 'clear and calm, no hype',
  Controversial: 'challenges a common belief, and says why',
  Story: 'pulls the viewer into one moment, told in order',
};

/** Fewer, longer scenes read better aloud than many short ones. */
const sceneCounts: Record<ScriptLength, [number, number]> = {
  15: [3, 4],
  30: [4, 5],
  45: [4, 6],
  60: [5, 8],
  90: [6, 10],
};

export interface ScriptSettings {
  creator?: CreatorContext;
  platform: Platform;
  language: HookLanguage;
  seconds: ScriptLength;
  brief: ScriptBrief;
}

const oneOf = <T>(allowed: readonly T[], value: unknown): T | undefined =>
  allowed.find((item) => item === value);

export const readSettings = (
  body: Body,
  creator: CreatorContext | null,
): ScriptSettings | { error: string } => {
  const brief = isRecord(body.brief) ? body.brief : {};
  const platform = oneOf(platforms, body.platform);
  const language = oneOf(languages, body.language);
  const seconds = oneOf(scriptLengths, body.seconds);
  const tone = oneOf(tones, brief.tone);
  const format = oneOf(contentTypes, brief.format);
  const goal = oneOf(purposes, brief.goal);
  if (!platform || !language || !seconds || !tone || !format || !goal) {
    return { error: 'One or more settings are invalid.' };
  }
  return {
    ...(creator ? { creator } : {}),
    platform,
    language,
    seconds,
    brief: {
      idea: cleanReply(brief.idea, scriptLimits.idea),
      facts: cleanReply(brief.facts, scriptLimits.facts),
      hook: cleanLine(brief.hook, scriptLimits.hook),
      audience: cleanLine(brief.audience, scriptLimits.audience),
      cta: cleanLine(brief.cta, scriptLimits.cta),
      tone,
      format,
      goal,
    },
  };
};

const languageRule: Record<HookLanguage, string> = {
  English: 'Write "spoken", "on_screen_text" and "fill_in" in English.',
  Hinglish:
    'Write "spoken", "on_screen_text", "visual" and "fill_in" in Hinglish, in Latin script. A shot reads like "Bus ki khidki se pahad ka shot".',
  Hindi:
    'Write "spoken", "on_screen_text", "visual" and "fill_in" in Hindi, in Devanagari script.',
};

export const settingLines = ({
  creator,
  platform,
  language,
  brief,
}: ScriptSettings): string =>
  [
    ...(creator
      ? [buildCreatorNotes(creator)]
      : ['CARE: no health, money or safety advice that could harm someone.']),
    `PLATFORM: ${platform}, vertical video.`,
    `LANGUAGE: ${languageDirections[language]}`,
    `TONE: ${brief.tone}: ${toneGuides[brief.tone]}.`,
    `FORMAT: ${formatGuides[brief.format]}.`,
    `THE VIDEO SHOULD: ${goalGuides[brief.goal]}.`,
    ...(brief.audience ? [`VIEWERS: ${brief.audience}`] : []),
  ].join('\n');

const materialLines = ({ brief }: ScriptSettings): string =>
  [
    `IDEA:\n"""\n${brief.idea || brief.hook}\n"""`,
    brief.facts
      ? `REAL DETAILS FROM THE CREATOR, the only facts you may state:\n"""\n${brief.facts}\n"""`
      : 'The creator gave no extra details, so any price, date, result or personal experience the script needs must be a blank ___.',
  ].join('\n\n');

const sceneRules = `- "spoken": exactly what the creator says out loud, in short natural sentences. No camera notes, no speaker labels, no emoji.
- "on_screen_text": caption for this scene, at most 8 words. It adds to the spoken words instead of repeating them.
- "visual": one sentence on what the viewer sees, filmable by one person with a phone.
- "fill_in": when "spoken" or "on_screen_text" has a blank ___, say in one short sentence what real detail goes there. Otherwise an empty string.`;

const sceneFields: Record<string, GeminiSchema> = {
  spoken: text,
  on_screen_text: text,
  visual: text,
  fill_in: text,
};

const sceneSchema = object({ scene: object(sceneFields) });

const scriptSchema = (seconds: ScriptLength): GeminiSchema => {
  const [minItems, maxItems] = sceneCounts[seconds];
  return object({
    title: text,
    scenes: {
      type: 'ARRAY',
      items: object({
        part: { type: 'STRING', enum: [...sceneParts] },
        ...sceneFields,
      }),
      minItems,
      maxItems,
    },
  });
};

const devanagari = /\p{Script=Devanagari}/u;

/** The model sometimes answers in the wrong script, which is no use at all. */
const isInLanguage = (line: string, language: HookLanguage): boolean =>
  !strayScript.test(line) &&
  (line.length < 12 || devanagari.test(line) === (language === 'Hindi'));

/** Everything the creator said, which is all a figure may come from. */
const sourceOf = ({ brief }: ScriptSettings, extra = ''): string =>
  [brief.idea, brief.facts, brief.hook, brief.cta, extra].join(' \n ');

export const parseScene = (
  value: unknown,
  part: ScenePart,
  /** Null accepts any language. */
  language: HookLanguage | null,
  source: string,
  /** Text the creator chose, which may be in another script. */
  theirs = '',
): SceneDraft | null => {
  if (!isRecord(value)) return null;
  const spoken = cleanReply(value.spoken, scriptLimits.spoken);
  const onScreen = cleanLine(value.on_screen_text, scriptLimits.onScreen);
  const visual = cleanLine(value.visual, scriptLimits.visual);
  if (!spoken && !onScreen && !visual) return null;
  const written = theirs ? spoken.replace(theirs, '') : spoken;
  if (language && !isInLanguage(written, language)) return null;
  if (strayScript.test(`${onScreen} ${visual}`)) return null;
  const fillIn = cleanLine(value.fill_in, 200);
  const numbers = findUnsupportedNumbers(source, `${spoken} \n ${onScreen}`);
  return {
    part,
    spoken,
    on_screen_text: onScreen,
    visual,
    ...(fillIn ? { fill_in: fillIn } : {}),
    ...(numbers.length > 0 ? { check_numbers: numbers.slice(0, 5) } : {}),
  };
};

/** The chosen line is the creator's decision, so it is put back if reworded. */
const withHook = (scene: SceneDraft, hook: string): SceneDraft =>
  !hook || scene.spoken.startsWith(hook) ? scene : { ...scene, spoken: hook };

export const scriptTask = (
  body: Body,
  creator: CreatorContext | null,
): Task<ScriptResponse> | { error: string } => {
  const settings = readSettings(body, creator);
  if ('error' in settings) return settings;
  const { brief, seconds, language } = settings;
  if (brief.idea.length < 10 && brief.hook.length < 10) {
    return { error: 'Describe the video in a sentence first.' };
  }
  const [fewest, most] = sceneCounts[seconds];
  return {
    system: `
You write complete scripts for short videos that one creator reads out loud and films alone.

${settingLines(settings)}
LENGTH: ${seconds} seconds. That is about ${wordsForSeconds(seconds)} spoken words in total, with the opening line counted. Stay close to it.

Write ${fewest} to ${most} scenes, in order:
- "opening" is the first scene and stops the scroll. ${
      brief.hook
        ? 'Its "spoken" starts with OPENING LINE, word for word. Add at most one short sentence after it.'
        : 'Its first sentence is at most 15 words.'
    }
- "body" scenes each move the video on by one step. Do not repeat the opening.
- "payoff" gives what the opening promised. There is exactly one.
- ${
      brief.cta
        ? '"cta" is the last scene. It asks for CALL TO ACTION in one natural sentence.'
        : 'Do not write a "cta" scene, and do not ask viewers to like, follow or comment.'
    }
Rules:
${sceneRules}
- "title": what the video is about, at most 10 words. For the creator's own list, not clickbait.
- ${languageRule[language]}
${honestyRules}
`.trim(),
    user: `${materialLines(settings)}${
      brief.hook ? `\n\nOPENING LINE:\n"""\n${brief.hook}\n"""` : ''
    }${brief.cta ? `\n\nCALL TO ACTION: ${brief.cta}` : ''}\n\nWrite the script.`,
    schema: scriptSchema(seconds),
    maxOutputTokens: 8192,
    parse: (value) => {
      if (!Array.isArray(value.scenes)) return null;
      const source = sourceOf(settings);
      const scenes: SceneDraft[] = [];
      for (const item of value.scenes) {
        const wanted = isRecord(item)
          ? oneOf(sceneParts, item.part)
          : undefined;
        if (wanted === 'cta' && !brief.cta) continue;
        const part =
          scenes.length === 0
            ? 'opening'
            : !wanted || wanted === 'opening'
              ? 'body'
              : wanted;
        const scene = parseScene(
          item,
          part,
          language,
          source,
          part === 'opening' ? brief.hook : '',
        );
        if (!scene) return null;
        scenes.push(scenes.length === 0 ? withHook(scene, brief.hook) : scene);
      }
      if (scenes.length < 3) return null;
      if (!scenes.some(({ part }) => part === 'payoff')) {
        const last = scenes.map(({ part }) => part).lastIndexOf('body');
        if (last >= 0) scenes[last] = { ...scenes[last], part: 'payoff' };
      }
      return {
        title:
          cleanLine(value.title, scriptLimits.title) ||
          cleanLine(brief.hook || brief.idea, 70),
        scenes: scenes.slice(0, most),
      };
    },
  };
};

const editRules: Record<Exclude<SceneEdit, 'custom'>, string> = {
  shorten:
    'Say the same in about two thirds of the words. Keep every fact and the point of the scene.',
  clarify:
    'Make it understood at first hearing: one idea per sentence, plain words, nothing assumed.',
  conversational:
    'Make it sound like talking to a friend: natural word order, contractions, no written phrases.',
};

export const readScenes = (body: Body) =>
  (Array.isArray(body.scenes) ? body.scenes : [])
    .filter(isRecord)
    .slice(0, scriptLimits.scenes)
    .map((scene) => ({
      part: oneOf(sceneParts, scene.part) ?? 'body',
      spoken: cleanReply(scene.spoken, scriptLimits.spoken),
      onScreen: cleanLine(scene.onScreen, scriptLimits.onScreen),
      visual: cleanLine(scene.visual, scriptLimits.visual),
    }));

export const sceneTask = (
  body: Body,
  creator: CreatorContext | null,
): Task<SceneResponse> | { error: string } => {
  const settings = readSettings(body, creator);
  if ('error' in settings) return settings;
  const edit = oneOf(sceneEdits, body.edit);
  const instruction = cleanLine(body.instruction, scriptLimits.instruction);
  const scenes = readScenes(body);
  const index = Number(body.index);
  const scene = Number.isInteger(index) ? scenes[index] : undefined;
  if (!edit || !scene) return { error: 'Choose a scene to change first.' };
  if (edit === 'custom' && instruction.length < 3) {
    return { error: 'Say what should change in this scene.' };
  }
  const hasText = Boolean(scene.spoken || scene.onScreen || scene.visual);
  if (!hasText && edit !== 'custom') {
    return { error: 'This scene is empty. Say what should happen in it.' };
  }
  const { language } = settings;
  return {
    system: `
You are editing one scene of a short video script that one creator reads out loud and films alone.

${settingLines(settings)}

Change only scene ${index + 1}, which is the "${scene.part}" scene. It must still follow the scene before it and lead into the one after it. Return it as "scene".
WHAT TO CHANGE: ${
      edit === 'custom'
        ? `the creator asked for this: "${instruction}". Do that and leave the rest of the scene as it is.`
        : editRules[edit]
    }
Rules:
${sceneRules}
- Keep every ___ that is still needed. Never fill one in yourself.
- ${languageRule[language]}
${honestyRules}
`.trim(),
    user: `${materialLines(settings)}

THE SCRIPT:
${scenes
  .map(
    (item, at) =>
      `Scene ${at + 1} (${item.part})${at === index ? ' <- CHANGE THIS ONE' : ''}: ${item.spoken || '(nothing is said)'}`,
  )
  .join('\n')}

SCENE ${index + 1} NOW:
"""
${scene.spoken}
"""
On screen: ${scene.onScreen || '(nothing)'}
Visual: ${scene.visual || '(nothing)'}`,
    schema: sceneSchema,
    parse: (value) => {
      // What the creator already wrote or asked for counts as theirs.
      const written = scenes
        .map(({ spoken, onScreen }) => `${spoken} \n ${onScreen}`)
        .join(' \n ');
      const changed = parseScene(
        value.scene,
        scene.part,
        // A scene the creator wrote in another script may stay in it.
        isInLanguage(scene.spoken, language) ? language : null,
        sourceOf(settings, `${written} \n ${instruction}`),
      );
      if (!changed) return null;
      // An edit that empties the scene is a failed edit, not a short one.
      return scene.spoken && !changed.spoken ? null : { scene: changed };
    },
  };
};
