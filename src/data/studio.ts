import type { Effort, PlannedVideo, Purpose } from '../types/studio';
import type { Verdict, VideoStatus } from '../utils/workspace';

export const effortLabels: Record<Effort, string> = {
  quick: 'Quick to make',
  medium: 'Half a day',
  big: 'Bigger shoot',
};

export const purposeLabels: Record<Purpose, string> = {
  reach: 'New viewers',
  trust: 'Builds trust',
  connect: 'Shows you',
  convert: 'Brings work',
};

export const statusLabels: Record<VideoStatus, string> = {
  todo: 'To film',
  filmed: 'Filmed',
  posted: 'Posted',
};

export const verdictLabels: Record<Verdict, string> = {
  worked: 'Worked',
  average: 'Average',
  flopped: "Didn't work",
};

/** Hand-written example shown where the weekly plan is locked. */
export const exampleWeek: Array<
  Pick<PlannedVideo, 'title' | 'purpose' | 'hook' | 'effort'> & { day: string }
> = [
  {
    day: 'Mon',
    title: 'What one night in Kasol really cost me',
    purpose: 'reach',
    effort: 'quick',
    hook: 'Everyone says Kasol is cheap. Here is my actual bill.',
  },
  {
    day: 'Wed',
    title: 'The wrong bus I took, on camera',
    purpose: 'connect',
    effort: 'quick',
    hook: 'This is me realising the bus is going the other way.',
  },
  {
    day: 'Fri',
    title: 'How I check a hostel before I pay',
    purpose: 'trust',
    effort: 'medium',
    hook: 'I never pay for a hostel before asking this one question.',
  },
];
