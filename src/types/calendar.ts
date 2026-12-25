import type { Platform } from './hooks';
import type { Purpose, VideoIdea } from './studio';

/** "draft" is a thought with or without a day; the rest is really planned. */
export const entryStatuses = ['draft', 'todo', 'filmed', 'posted'] as const;
export type EntryStatus = (typeof entryStatuses)[number];

/**
 * One video in the calendar. A day without a time is that day wherever the
 * creator is. With a time it is one moment, so its zone is kept with it; the
 * calendar shows it in its own zone (utils/planEntries).
 */
export interface PlanEntry {
  /** Made by the browser, so adding the same entry twice makes one. */
  id: string;
  title: string;
  status: EntryStatus;
  platform: Platform | null;
  purpose: Purpose | null;
  /** The day it goes online, "2026-12-22". Null until that is decided. */
  day: string | null;
  /** "18:30", with the zone it was meant in. */
  time: string | null;
  zone: string | null;
  filmDay: string | null;
  filmMinutes: number | null;
  notes: string;
  /** The idea it came from: first line, shots, what is still missing. */
  idea: VideoIdea | null;
  projectId: string | null;
  scriptId: string | null;
  createdAt: number;
}

export type EntryChange = Partial<Omit<PlanEntry, 'id' | 'createdAt'>>;

export const calendarViews = ['list', 'week', 'month'] as const;
export type CalendarView = (typeof calendarViews)[number];

export const entryLimits = {
  title: 120,
  notes: 2000,
  minFilmMinutes: 5,
  maxFilmMinutes: 600,
  /** In an account, and in a guest's browser. */
  account: 3000,
  guest: 300,
} as const;
