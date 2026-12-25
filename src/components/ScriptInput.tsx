import {
  maxScriptLength,
  minScriptLength,
  type HookLanguage,
  type Mode,
} from '../types/hooks';

interface ScriptInputProps {
  value: string;
  onChange: (value: string) => void;
  hookB?: string;
  onHookBChange?: (value: string) => void;
  language: HookLanguage;
  mode?: Mode;
  disabled?: boolean;
}

const placeholders: Record<HookLanguage, string> = {
  English: 'Paste your video script or describe your idea...',
  Hinglish: 'Apna video script ya idea yahan paste karo...',
  Hindi: 'अपनी वीडियो स्क्रिप्ट या आइडिया यहाँ लिखें...',
};

const hookPlaceholders: Record<HookLanguage, string> = {
  English: 'Paste your existing hook here...',
  Hinglish: 'Apna existing hook yahan paste karo...',
  Hindi: 'अपना मौजूदा हुक यहाँ पेस्ट करें...',
};

const labels: Record<Mode, string> = {
  generate: 'Your script',
  roast: 'Your hook',
  compare: 'Hook A',
};

export function ScriptInput({
  value,
  onChange,
  hookB = '',
  onHookBChange,
  language,
  mode = 'generate',
  disabled = false,
}: ScriptInputProps) {
  const placeholder =
    mode === 'generate' ? placeholders[language] : hookPlaceholders[language];
  const minLength = minScriptLength[mode];

  if (mode === 'compare') {
    return (
      <div className="grid gap-3 sm:grid-cols-2 md:gap-4">
        <label className="block">
          <span className="mb-2 block text-xs font-medium text-secondary">
            {labels.compare}
          </span>
          <textarea
            value={value}
            disabled={disabled}
            onChange={(event) => onChange(event.target.value)}
            placeholder={placeholder}
            minLength={minLength}
            rows={6}
            className="min-h-[132px] w-full resize-y rounded-md border border-white/10 border-t-2 border-t-cyan bg-surface px-4 py-4 text-base leading-7 text-primary shadow-panel outline-none transition-colors placeholder:text-muted focus:border-cyan focus:ring-2 focus:ring-cyan/30 disabled:cursor-not-allowed disabled:opacity-70 md:min-h-[160px] md:px-5 md:py-5"
          />
        </label>
        <label className="block">
          <span className="mb-2 block text-xs font-medium text-secondary">
            Hook B
          </span>
          <textarea
            value={hookB}
            disabled={disabled}
            onChange={(event) => onHookBChange?.(event.target.value)}
            placeholder={placeholder}
            minLength={minLength}
            rows={6}
            className="min-h-[132px] w-full resize-y rounded-md border border-white/10 border-t-2 border-t-cyan bg-surface px-4 py-4 text-base leading-7 text-primary shadow-panel outline-none transition-colors placeholder:text-muted focus:border-cyan focus:ring-2 focus:ring-cyan/30 disabled:cursor-not-allowed disabled:opacity-70 md:min-h-[160px] md:px-5 md:py-5"
          />
        </label>
      </div>
    );
  }

  return (
    <div>
      <label className="block">
        <span className="mb-2 block text-xs font-medium text-secondary">
          {labels[mode]}
        </span>
        <textarea
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          minLength={minLength}
          rows={mode === 'roast' ? 4 : 5}
          className={`w-full resize-y rounded-md border border-white/10 border-t-2 bg-surface px-4 py-4 text-base leading-7 text-primary shadow-panel outline-none transition-colors placeholder:text-muted focus:border-cyan focus:ring-2 focus:ring-cyan/30 disabled:cursor-not-allowed disabled:opacity-70 md:px-5 md:py-5 ${
            mode === 'roast'
              ? 'min-h-[112px] border-t-red focus:border-t-red md:min-h-[120px]'
              : 'min-h-[160px] border-t-amber focus:border-t-amber md:min-h-[160px]'
          }`}
        />
      </label>
      {value.trim().length > 0 && (
        <span className="mt-1 block text-right text-xs tabular-nums text-secondary">
          {value.trim().length} of {maxScriptLength}
        </span>
      )}
    </div>
  );
}
