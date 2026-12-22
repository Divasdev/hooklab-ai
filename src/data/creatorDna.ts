import type { ContentGoal } from '../types/account';
import type { AudienceLevel, PersonalityTrait } from '../types/creator';
import type { HookWindow, Tone } from '../types/hooks';

/** Wording for Creator DNA, shared by the setup steps and the full page. */
export const goalNames: Record<ContentGoal, string> = {
  reach: 'Reach new people',
  authority: 'Be known as an expert',
  community: 'Build a community',
  leads: 'Get clients or leads',
  products: 'Sell products',
  educate: 'Teach something',
  brand: 'Build my name',
};

export const traitNames: Record<PersonalityTrait, string> = {
  educational: 'Educational',
  funny: 'Funny',
  professional: 'Professional',
  conversational: 'Conversational',
  bold: 'Bold',
  emotional: 'Emotional',
  sarcastic: 'Sarcastic',
  motivational: 'Motivational',
  storytelling: 'Storytelling',
  direct: 'Direct',
};

export const levelNames: Record<AudienceLevel, string> = {
  beginner: 'Beginners',
  intermediate: 'Know the basics',
  advanced: 'Advanced',
  mixed: 'A mix',
};

export const toneNames: Record<Tone, string> = {
  Punchy: 'Punchy',
  Clean: 'Clean',
  Controversial: 'Controversial',
  Story: 'Story',
};

export const windowNames: Record<HookWindow, string> = {
  5: '5 seconds',
  8: '8 seconds',
};
