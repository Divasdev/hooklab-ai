import type { ContentType, ProjectStatus } from '../types/projects';

/** Wording for projects, in the order a video goes through. */
export const statusLabels: Record<ProjectStatus, string> = {
  idea: 'Idea',
  in_progress: 'In progress',
  ready_to_record: 'Ready to record',
  recorded: 'Recorded',
  published: 'Published',
};

export const contentTypeLabels: Record<ContentType, string> = {
  talking_head: 'Talking to camera',
  voiceover: 'Voiceover',
  tutorial: 'Tutorial',
  vlog: 'Vlog',
  skit: 'Skit',
  demo: 'Demo or review',
  text_on_screen: 'Text on screen',
};
