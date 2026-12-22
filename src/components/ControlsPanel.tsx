import { ChevronDown, SlidersHorizontal } from 'lucide-react';
import { useId, useState } from 'react';

import {
  audiences,
  hookWindows,
  intensities,
  languages,
  tones,
  type Audience,
  type HookLanguage,
  type HookWindow,
  type Intensity,
  type Tone,
} from '../types/hooks';
import { ChoiceGroup } from './ChoiceGroup';
import { Reveal } from './Reveal';

interface ControlsPanelProps {
  tone: Tone;
  audience: Audience;
  intensity: Intensity;
  language: HookLanguage;
  hookWindow: HookWindow;
  niche: string;
  /** From the creator's profile; used when the field is left empty. */
  profileNiche?: string;
  disabled?: boolean;
  onToneChange: (tone: Tone) => void;
  onAudienceChange: (audience: Audience) => void;
  onIntensityChange: (intensity: Intensity) => void;
  onLanguageChange: (language: HookLanguage) => void;
  onHookWindowChange: (hookWindow: HookWindow) => void;
  onNicheChange: (niche: string) => void;
}

export function ControlsPanel({
  tone,
  audience,
  intensity,
  language,
  hookWindow,
  niche,
  profileNiche = '',
  disabled = false,
  onToneChange,
  onAudienceChange,
  onIntensityChange,
  onLanguageChange,
  onHookWindowChange,
  onNicheChange,
}: ControlsPanelProps) {
  const [isOpen, setIsOpen] = useState(false);
  const panelId = useId();

  return (
    <section className="rounded-lg border border-white/10 bg-surface/70">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen((open) => !open)}
        className="flex min-h-12 w-full items-center gap-3 rounded-lg px-4 py-2 text-left transition-colors hover:bg-white/[0.03] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
      >
        <SlidersHorizontal
          size={16}
          className="shrink-0 text-amber"
          aria-hidden="true"
        />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-primary">
            Fine-tune
          </span>
          <span className="block truncate text-xs text-muted">
            {niche.trim() || profileNiche
              ? `${niche.trim() || profileNiche} · `
              : ''}
            {tone} · {audience} · {intensity} · {language} · {hookWindow} sec
          </span>
        </span>
        <ChevronDown
          size={18}
          aria-hidden="true"
          className={`shrink-0 text-muted transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>
      <Reveal open={isOpen} id={panelId}>
        <div className="grid gap-4 border-t border-white/10 px-4 pb-4 pt-4 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <span className="mb-2 block text-xs font-medium text-muted">
              Niche for this video{' '}
              <span className="font-normal">(optional)</span>
            </span>
            <input
              type="text"
              value={niche}
              maxLength={60}
              disabled={disabled}
              onChange={(event) => onNicheChange(event.target.value)}
              placeholder={profileNiche || 'e.g. home cooking, UPSC prep'}
              className="min-h-11 w-full rounded-md border border-white/10 bg-bg/60 px-3 text-sm text-primary outline-none transition-colors placeholder:text-muted focus:border-cyan focus:ring-2 focus:ring-cyan/30 disabled:opacity-60"
            />
          </label>
          <ChoiceGroup
            label="Tone"
            values={tones}
            selectedValue={tone}
            disabled={disabled}
            onChange={onToneChange}
          />
          <ChoiceGroup
            label="Audience"
            values={audiences}
            selectedValue={audience}
            disabled={disabled}
            onChange={onAudienceChange}
          />
          <ChoiceGroup
            label="Intensity"
            values={intensities}
            selectedValue={intensity}
            disabled={disabled}
            onChange={onIntensityChange}
          />
          <ChoiceGroup
            label="Language"
            values={languages}
            selectedValue={language}
            disabled={disabled}
            onChange={onLanguageChange}
          />
          <ChoiceGroup
            label="Hook length"
            values={hookWindows}
            selectedValue={hookWindow}
            disabled={disabled}
            formatValue={(value) => `${value} sec`}
            onChange={onHookWindowChange}
          />
        </div>
      </Reveal>
    </section>
  );
}
