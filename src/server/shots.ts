import type { CreatorContext } from '../types/creator.js';
import {
  cameraMoves,
  kitItems,
  productionLimits,
  shotAngles,
  shotSizes,
  type KitItem,
  type ShotIdea,
} from '../types/production.js';
import type { ShotsResponse } from '../types/studio.js';
import { fitToKit } from '../utils/shotKit.js';
import { cleanLine, cleanList, isRecord } from './creatorContext.js';
import { readScenes, readSettings, settingLines } from './scripts.js';
import {
  honestyRules,
  object,
  strayScript,
  text,
  textList,
  type Body,
  type Task,
} from './studioTask.js';

const kitWords: Record<KitItem, string> = {
  tripod: 'a tripod or stand',
  light: 'a light',
  mic: 'a separate microphone',
  gimbal: 'a gimbal',
  helper: 'a second person who can hold the camera',
};

const kitLines = (kit: KitItem[], limits: string): string => {
  const missing = kitItems.filter((item) => !kit.includes(item));
  return [
    `THE CREATOR HAS: a phone${kit.map((item) => `, ${kitWords[item]}`).join('')}.`,
    ...(missing.length > 0
      ? [
          `THE CREATOR DOES NOT HAVE: ${missing.map((item) => kitWords[item]).join(', ')}. Never suggest a shot that needs one of these.`,
        ]
      : []),
    ...(limits ? [`ALSO KEEP TO THIS LIMIT: "${limits}"`] : []),
  ].join('\n');
};

const oneOf = <T>(allowed: readonly T[], value: unknown): T | undefined =>
  allowed.find((item) => item === value);

export const shotsTask = (
  body: Body,
  creator: CreatorContext | null,
): Task<ShotsResponse> | { error: string } => {
  const settings = readSettings(body, creator);
  if ('error' in settings) return settings;
  const scenes = readScenes(body);
  if (!scenes.some(({ spoken, visual }) => spoken || visual)) {
    return { error: 'Write the script first, then plan how to film it.' };
  }
  const wanted = Array.isArray(body.kit) ? body.kit : [];
  const kit = kitItems.filter((item) => wanted.includes(item));
  const limits = cleanLine(body.limits, productionLimits.limits);
  return {
    system: `
You plan how one creator films a finished script for a short vertical video, scene by scene.

${settingLines(settings)}
${kitLines(kit, limits)}

Return exactly ${scenes.length} items in "shots", one for each scene, in the same order.
- "size": how much is in the frame. "wide" shows the person and the place, "medium" from the waist up, "close" the face, "detail" hands or an object.
- "angle": "eye", "low" (from below), "high" (from above), "top" (straight down) or "pov" (through the creator's eyes).
- "move": "still", "handheld", "push" (moving closer) or "follow".
- Change the size or the angle between neighbouring scenes, so the cut feels meant.
- "props": things to have ready for this scene, separated by commas. Only things the script mentions or that are lying around at home. An empty string when none are needed.
- "broll": 1 to 3 extra clips to cut in, each at most 12 words, each something the creator can film today near where the scene is filmed. No stock footage, no other people's videos.
- Do not change or repeat the spoken words.
- Write "props" and "broll" in the language of the script.
${honestyRules}
`.trim(),
    user: `THE SCRIPT:\n${scenes
      .map(
        (scene, index) =>
          `Scene ${index + 1} (${scene.part}): ${scene.spoken || '(nothing is said)'}\nShot so far: ${scene.visual || '(not decided)'}`,
      )
      .join('\n\n')}`,
    schema: object({
      shots: {
        type: 'ARRAY',
        items: object({
          size: { type: 'STRING', enum: [...shotSizes] },
          angle: { type: 'STRING', enum: [...shotAngles] },
          move: { type: 'STRING', enum: [...cameraMoves] },
          props: text,
          broll: textList(1, 3),
        }),
        minItems: scenes.length,
        maxItems: scenes.length,
      },
    }),
    maxOutputTokens: 8192,
    parse: (value) => {
      const items = Array.isArray(value.shots) ? value.shots : [];
      // A missing one would put every later suggestion on the wrong scene.
      if (items.length !== scenes.length) return null;
      const shots = items.flatMap((item): ShotIdea[] => {
        if (!isRecord(item)) return [];
        const size = oneOf(shotSizes, item.size);
        const angle = oneOf(shotAngles, item.angle);
        const move = oneOf(cameraMoves, item.move);
        if (!size || !angle || !move) return [];
        const props = cleanLine(item.props, productionLimits.props);
        return [
          {
            ...fitToKit({ size, angle, move }, kit),
            props: strayScript.test(props) ? '' : props,
            broll: cleanList(item.broll, 3, productionLimits.item).filter(
              (line) => !strayScript.test(line),
            ),
          },
        ];
      });
      return shots.length === scenes.length ? { shots } : null;
    },
  };
};
