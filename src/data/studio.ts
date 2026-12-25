import type { EntryStatus } from '../types/calendar';
import type { Effort, IdeaStart, Purpose } from '../types/studio';

export const effortLabels: Record<Effort, string> = {
  quick: 'Quick to make',
  medium: 'Half a day',
  big: 'Bigger shoot',
};

export const ideaStartLabels: Record<IdeaStart, string> = {
  today: 'My day',
  question: "A viewer's question",
  idea: 'An idea I have',
  series: 'A series',
};

/** What to type for each start. "My day" has examples per kind of creator. */
export const ideaStartFields: Record<
  Exclude<IdeaStart, 'today'>,
  { label: string; example: string; missing: string }
> = {
  question: {
    label: 'What did someone ask you?',
    example: 'How do you find cheap hostels that are safe?',
    missing: 'Type the question first.',
  },
  idea: {
    label: 'What is your idea so far?',
    example: 'Something about packing light for a weekend',
    missing: 'Type your idea first, a few words are enough.',
  },
  series: {
    label: 'What is the series about?',
    example: 'Weekend trips under ₹3000',
    missing: 'Type what the series is about first.',
  },
};

export const purposeLabels: Record<Purpose, string> = {
  reach: 'New viewers',
  trust: 'Builds trust',
  connect: 'Shows you',
  convert: 'Brings work',
};

export const entryStatusLabels: Record<EntryStatus, string> = {
  draft: 'Draft',
  todo: 'To film',
  filmed: 'Filmed',
  posted: 'Posted',
};
