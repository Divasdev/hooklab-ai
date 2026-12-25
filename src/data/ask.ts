import type { AskSubject } from '../types/ask';

/** First questions about one piece of work. */
export const workStarters: Record<AskSubject, string[]> = {
  project: [
    'What is still missing for this video?',
    'Suggest another video from this idea',
    'When should I post this?',
  ],
  script: [
    'Make the opening stronger',
    'Which scene is the weakest?',
    'What do my sources not back up?',
  ],
  topic: [
    'What do my sources say about this?',
    'Suggest a video from these notes',
    'What should I still look up?',
  ],
};
