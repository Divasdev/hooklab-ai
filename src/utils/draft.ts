import { readId } from '../config/routes';
import { scopedKey } from '../lib/accountScope';
import {
  audiences,
  hookWindows,
  intensities,
  languages,
  modes,
  platforms,
  tones,
  type Audience,
  type HookLanguage,
  type HookWindow,
  type Intensity,
  type Mode,
  type Platform,
  type Tone,
} from '../types/hooks';

export const draftKey = 'hooklab_draft';

export interface Draft {
  script: string;
  hookB: string;
  platform: Platform;
  tone: Tone;
  audience: Audience;
  intensity: Intensity;
  language: HookLanguage;
  hookWindow: HookWindow;
  mode: Mode;
  niche: string;
  /** The project the text was written for. Always null for guests. */
  projectId: string | null;
}

export const defaultDraft: Draft = {
  script: '',
  hookB: '',
  platform: 'YouTube Shorts',
  tone: 'Punchy',
  audience: 'Everyone',
  intensity: 'Sharp',
  language: 'English',
  hookWindow: 5,
  mode: 'generate',
  niche: '',
  projectId: null,
};

const pick = <T>(allowed: readonly T[], value: unknown, fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

// Each field falls back on its own, so one stale value never discards the script.
export const parseDraft = (
  raw: string | null,
  /** Used where nothing valid was stored, e.g. the profile's platform. */
  preferred: Partial<Draft> = {},
): Draft => {
  const fallback: Draft = { ...defaultDraft, ...preferred };
  if (!raw) return fallback;

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return fallback;
  }

  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return fallback;
  }

  const record = value as Record<string, unknown>;
  const text = (field: unknown): string =>
    typeof field === 'string' ? field.slice(0, 3000) : '';

  return {
    script: text(record.script),
    hookB: text(record.hookB),
    platform: pick(platforms, record.platform, fallback.platform),
    tone: pick(tones, record.tone, fallback.tone),
    audience: pick(audiences, record.audience, fallback.audience),
    intensity: pick(intensities, record.intensity, fallback.intensity),
    language: pick(languages, record.language, fallback.language),
    hookWindow: pick(hookWindows, record.hookWindow, fallback.hookWindow),
    mode: pick(modes, record.mode, fallback.mode),
    niche: text(record.niche).slice(0, 60),
    projectId: readId(text(record.projectId)),
  };
};

export const readDraft = (preferred: Partial<Draft> = {}): Draft => {
  try {
    return parseDraft(
      window.localStorage.getItem(scopedKey(draftKey)),
      preferred,
    );
  } catch {
    return { ...defaultDraft, ...preferred };
  }
};

export const writeDraft = (draft: Draft): void => {
  try {
    window.localStorage.setItem(scopedKey(draftKey), JSON.stringify(draft));
  } catch {
    /* Drafts are a convenience; the editor keeps working without storage. */
  }
};
