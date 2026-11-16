import {
  Bookmark,
  Clock3,
  Flame,
  Moon,
  Scissors,
  Sun,
  Wand2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import { BackToTop } from './components/BackToTop';
import { BottomTabBar } from './components/BottomTabBar';
import { ComparisonSection } from './components/ComparisonSection';
import { CompareCard } from './components/CompareCard';
import { ControlsPanel } from './components/ControlsPanel';
import { ExampleChips } from './components/ExampleChips';
import { ExportBar } from './components/ExportBar';
import { HistoryDrawer } from './components/HistoryDrawer';
import { HookCard } from './components/HookCard';
import { ModeToggle } from './components/ModeToggle';
import { PlatformSelector } from './components/PlatformSelector';
import { RoastCard } from './components/RoastCard';
import { ScriptInput } from './components/ScriptInput';
import { ScriptOutline } from './components/ScriptOutline';
import { SkeletonCard } from './components/SkeletonCard';
import { TemplateSheet } from './components/TemplateSheet';
import { PlanSheet } from './components/PlanSheet';
import { UsageMeter } from './components/UsageMeter';
import { type ScriptTemplate } from './data/templates';
import { useAccount } from './hooks/useAccount';
import { useHistory } from './hooks/useHistory';
import { usePageMeta } from './hooks/usePageMeta';
import { useSavedHooks } from './hooks/useSavedHooks';
import { SavedHooksDrawer } from './components/SavedHooksDrawer';
import { PreviewHookCard } from './components/PreviewHookCard';
import { SayItPractice } from './components/SayItPractice';
import { SharedHookCard } from './components/SharedHookCard';
import { remaining } from './utils/account';
import { trackEvent } from './utils/analytics';
import { readDraft, writeDraft } from './utils/draft';
import { parseSharedHook, type SharedHook } from './utils/shareLink';
import {
  expandHook,
  generateHooks,
  HookLabApiError,
  rewriteHook,
} from './services/hooksApi';
import { languages, modes } from './types/hooks';
import type {
  Audience,
  GenerateHooksRequest,
  HistoryEntry,
  HookLanguage,
  HookResult,
  HookWindow,
  Intensity,
  Mode,
  Platform,
  RewriteDirection,
  RoastCritique,
  Tone,
  CompareHooksResponse,
  ScriptOutline as ScriptOutlineData,
} from './types/hooks';

const skeletonItems = Array.from({ length: 10 }, (_, index) => index);
type ThemePreference = 'default' | 'night';

// Links from the home page can preselect a mode or language, or ask for the
// saved idea to be run straight away (?run=1).
const readEntryParams = () => {
  const params = new URLSearchParams(window.location.search);
  const mode = params.get('mode');
  const language = params.get('lang');

  return {
    mode: modes.find((value) => value === mode),
    language: languages.find((value) => value === language),
    run: params.get('run') === '1',
  };
};

function App() {
  const [initialDraft] = useState(readDraft);
  const [entry] = useState(readEntryParams);
  const [script, setScript] = useState(initialDraft.script);
  const [platform, setPlatform] = useState<Platform>(initialDraft.platform);
  const [tone, setTone] = useState<Tone>(initialDraft.tone);
  const [audience, setAudience] = useState<Audience>(initialDraft.audience);
  const [intensity, setIntensity] = useState<Intensity>(initialDraft.intensity);
  const [language, setLanguage] = useState<HookLanguage>(
    entry.language ?? initialDraft.language,
  );
  const [hookWindow, setHookWindow] = useState<HookWindow>(
    initialDraft.hookWindow,
  );
  const [mode, setMode] = useState<Mode>(entry.mode ?? initialDraft.mode);
  const [hookB, setHookB] = useState(initialDraft.hookB);
  const [niche, setNiche] = useState(initialDraft.niche);
  const [sharedHook, setSharedHook] = useState<SharedHook | null>(() =>
    parseSharedHook(window.location.search),
  );
  const [hooks, setHooks] = useState<HookResult[]>([]);
  const [roast, setRoast] = useState<RoastCritique | null>(null);
  const [compareResult, setCompareResult] =
    useState<CompareHooksResponse | null>(null);
  const [roastOriginalHook, setRoastOriginalHook] = useState('');
  const [previousHooks, setPreviousHooks] = useState<
    Partial<Record<HookResult['framework'], HookResult>>
  >({});
  const [currentRequest, setCurrentRequest] =
    useState<GenerateHooksRequest | null>(null);
  const [successfulResultId, setSuccessfulResultId] = useState(0);
  const [inputError, setInputError] = useState<string | null>(null);
  const [surfaceError, setSurfaceError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [rewritingFramework, setRewritingFramework] = useState<
    HookResult['framework'] | null
  >(null);
  const [expandingKeys, setExpandingKeys] = useState<Set<string>>(new Set());
  const resultVersion = useRef(0);
  const expansionRequests = useRef(new Set<string>());
  const [expandErrors, setExpandErrors] = useState<Record<string, string>>({});
  const [scriptOutline, setScriptOutline] = useState<ScriptOutlineData | null>(
    null,
  );
  const [isOutlineOpen, setIsOutlineOpen] = useState(false);
  const closeOutline = useCallback(() => setIsOutlineOpen(false), []);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);
  const closeLibrary = useCallback(() => setIsLibraryOpen(false), []);
  const [isTemplateSheetOpen, setIsTemplateSheetOpen] = useState(false);
  const [themePreference, setThemePreference] = useState<ThemePreference>(() =>
    document.documentElement.dataset.theme === 'night' ? 'night' : 'default',
  );
  const resultsRef = useRef<HTMLDivElement>(null);
  const loadingRef = useRef<HTMLDivElement>(null);
  const [previewHooks, setPreviewHooks] = useState<HookResult[]>([]);
  const [practiceHook, setPracticeHook] = useState<HookResult | null>(null);
  const closePractice = useCallback(() => setPracticeHook(null), []);
  const { entries, saveEntry, deleteEntry, clearEntries } = useHistory();
  const library = useSavedHooks();
  const account = useAccount();
  const [isPlanOpen, setIsPlanOpen] = useState(false);
  const openPlan = useCallback(() => {
    trackEvent('pro_interest', { source: 'app' });
    setIsPlanOpen(true);
  }, []);
  const closePlan = useCallback(() => setIsPlanOpen(false), []);
  const cutsLeft = remaining(account.status, 'generate');
  const autoRunStarted = useRef(false);

  usePageMeta('HookLab.AI – Cut 10 hooks for your next video', '/app');
  const resultPlatform = currentRequest?.platform ?? platform;
  const resultHookA = currentRequest?.script ?? script;
  const resultHookB = currentRequest?.hookB ?? hookB;
  const winnerHook = compareResult?.winner === 'B' ? resultHookB : resultHookA;

  const minLength = mode === 'roast' ? 5 : 20;

  const canSubmit = useMemo(() => {
    if (isLoading || cutsLeft === 0) return false;

    const isHookAValid =
      script.trim().length >= minLength && script.trim().length <= 3000;
    if (mode === 'compare') {
      const isHookBValid =
        hookB.trim().length >= minLength && hookB.trim().length <= 3000;
      return isHookAValid && isHookBValid;
    }
    return isHookAValid;
  }, [script, hookB, isLoading, minLength, mode, cutsLeft]);

  const sortedHooks = useMemo(
    () =>
      [...hooks].sort((first, second) => {
        if (first.best_pick === second.best_pick) {
          return 0;
        }

        return first.best_pick ? -1 : 1;
      }),
    [hooks],
  );

  const buildRequest = (): GenerateHooksRequest => ({
    script: script.trim(),
    hookB: mode === 'compare' ? hookB.trim() : undefined,
    platform,
    tone,
    audience,
    intensity,
    language,
    hookWindow,
    mode,
    ...(niche.trim() ? { niche: niche.trim() } : {}),
  });

  useEffect(() => {
    const hasResults = compareResult !== null || hooks.length > 0;

    if (successfulResultId === 0 || isLoading || !hasResults) {
      return;
    }

    const resultsElement = resultsRef.current;
    if (!resultsElement) {
      return;
    }

    const frameId = window.requestAnimationFrame(() => {
      const prefersReducedMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)',
      ).matches;

      resultsElement.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [compareResult, hooks.length, isLoading, successfulResultId]);

  useEffect(() => {
    // Once hooks are cut from the current text, the draft is finished: keep it
    // on screen, but don't bring it back on the next visit. New edits save again.
    const isFinished =
      currentRequest !== null &&
      script.trim() === currentRequest.script &&
      hookB.trim() === (currentRequest.hookB ?? hookB.trim());
    const draft = {
      script: isFinished ? '' : script,
      hookB: isFinished ? '' : hookB,
      platform,
      tone,
      audience,
      intensity,
      language,
      hookWindow,
      mode,
      niche,
    };

    if (isFinished) {
      writeDraft(draft);
      return;
    }

    const timeout = window.setTimeout(() => writeDraft(draft), 400);

    return () => window.clearTimeout(timeout);
  }, [
    currentRequest,
    script,
    hookB,
    platform,
    tone,
    audience,
    intensity,
    language,
    hookWindow,
    mode,
    niche,
  ]);

  useEffect(() => {
    // Keep the address bar clean so a refresh doesn't reopen the shared hook
    // or repeat a run that was asked for from the home page.
    if (parseSharedHook(window.location.search)) {
      trackEvent('shared_link_opened');
    }
    if (window.location.search) {
      window.history.replaceState(window.history.state, '', '/app');
    }
  }, []);

  const hasPreview = previewHooks.length > 0;
  useEffect(() => {
    const element = loadingRef.current;
    if (!hasPreview || !element) return;
    if (element.getBoundingClientRect().top < window.innerHeight * 0.6) return;

    element.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'auto'
        : 'smooth',
      block: 'start',
    });
  }, [hasPreview]);

  useEffect(() => {
    if (themePreference === 'night') {
      document.documentElement.dataset.theme = 'night';
    } else {
      delete document.documentElement.dataset.theme;
    }
  }, [themePreference]);

  const handleError = (caughtError: unknown): void => {
    if (caughtError instanceof HookLabApiError) {
      if (caughtError.code === 'daily_limit') {
        trackEvent('limit_reached');
      }

      if (caughtError.status === 400) {
        setInputError(caughtError.message);
        return;
      }

      setSurfaceError(caughtError.message);
      return;
    }

    setSurfaceError('Something went wrong on our end. Try again.');
  };

  const trackGenerated = (request: GenerateHooksRequest): void =>
    trackEvent('hooks_generated', {
      mode: request.mode,
      platform: request.platform,
      language: request.language,
      hookWindow: request.hookWindow,
      hasNiche: Boolean(request.niche),
    });

  const cutHooks = async (): Promise<void> => {
    const request = buildRequest();

    if (isLoading) return;

    if (!canSubmit) {
      // Out of cuts for today: the notice under the button already says so.
      if (cutsLeft !== 0) {
        setInputError(
          `Script must be between ${minLength} and 3000 characters.`,
        );
      }
      return;
    }

    setIsLoading(true);
    resultVersion.current += 1;
    expansionRequests.current.clear();
    setExpandingKeys(new Set());
    setInputError(null);
    setSurfaceError(null);
    setPreviousHooks({});
    setExpandErrors({});
    setIsOutlineOpen(false);

    try {
      // Generate and Roast stream hooks in as they are written; Compare returns once.
      const response = await generateHooks(
        request,
        request.mode === 'compare' ? undefined : setPreviewHooks,
      );

      if (response.mode === 'compare') {
        setHooks([]);
        setRoast(null);
        setRoastOriginalHook('');
        setCompareResult(response.compare);
        setCurrentRequest(request);
        setSuccessfulResultId((currentId) => currentId + 1);
        saveEntry(request, undefined, undefined, response.compare);
        trackGenerated(request);
      } else if (response.mode === 'roast') {
        setHooks(response.hooks);
        setRoast(response.roast);
        setRoastOriginalHook(request.script);
        setCompareResult(null);
        setCurrentRequest(request);
        setSuccessfulResultId((currentId) => currentId + 1);
        saveEntry(request, response.hooks, response.roast);
        trackGenerated(request);
      } else {
        setHooks(response.hooks);
        setRoast(null);
        setRoastOriginalHook('');
        setCompareResult(null);
        setCurrentRequest(request);
        setSuccessfulResultId((currentId) => currentId + 1);
        saveEntry(request, response.hooks);
        trackGenerated(request);
      }
    } catch (caughtError) {
      const outOfCuts =
        caughtError instanceof HookLabApiError &&
        caughtError.code === 'daily_limit';

      // Hitting the limit leaves the hooks already on screen untouched.
      if (outOfCuts) {
        trackEvent('limit_reached');
      } else {
        setHooks([]);
        setRoast(null);
        setCompareResult(null);
        setRoastOriginalHook('');
        handleError(caughtError);
      }
    } finally {
      setIsLoading(false);
      setPreviewHooks([]);
    }
  };

  // Arriving from the home page with an idea: run it once, without a second tap.
  const cutHooksRef = useRef(cutHooks);
  cutHooksRef.current = cutHooks;
  useEffect(() => {
    if (!entry.run || autoRunStarted.current) return;
    autoRunStarted.current = true;
    void cutHooksRef.current();
  }, [entry.run]);

  const rewriteCard = async (
    hook: HookResult,
    direction: RewriteDirection,
  ): Promise<void> => {
    setSurfaceError(null);
    setRewritingFramework(hook.framework);

    try {
      const rewritten = await rewriteHook({
        hook: hook.text,
        framework: hook.framework,
        direction,
        platform: resultPlatform,
        hookWindow: currentRequest?.hookWindow ?? hookWindow,
      });
      trackEvent('hook_rewritten', { direction, platform: resultPlatform });

      setPreviousHooks((currentPreviousHooks) => ({
        ...currentPreviousHooks,
        [hook.framework]: currentPreviousHooks[hook.framework] ?? hook,
      }));
      setHooks((currentHooks) =>
        currentHooks.map((currentHook) =>
          currentHook.framework === hook.framework
            ? {
                ...currentHook,
                text: rewritten.text,
                why: rewritten.why,
                scores: rewritten.scores,
                // Drop the old overlay rather than pair it with new wording.
                on_screen_text: rewritten.on_screen_text,
                visual: rewritten.visual,
              }
            : currentHook,
        ),
      );
    } catch (caughtError) {
      handleError(caughtError);
    } finally {
      setRewritingFramework(null);
    }
  };

  const expandSelectedHook = async (
    key: string,
    hookText: string,
    framework: string,
    originalScript: string,
  ): Promise<void> => {
    if (expansionRequests.current.has(key)) return;
    expansionRequests.current.add(key);
    const version = resultVersion.current;
    setExpandingKeys(new Set(expansionRequests.current));
    setExpandErrors((currentErrors) => {
      const nextErrors = { ...currentErrors };
      delete nextErrors[key];
      return nextErrors;
    });

    try {
      const response = await expandHook({
        hook: hookText,
        framework,
        platform: resultPlatform,
        originalScript,
        tone: currentRequest?.tone ?? tone,
        audience: currentRequest?.audience ?? audience,
      });

      if (version !== resultVersion.current) return;
      setScriptOutline(response.outline);
      trackEvent('outline_built', { platform: resultPlatform });
      setIsOutlineOpen(true);
    } catch (caughtError) {
      if (version !== resultVersion.current) return;
      const message =
        caughtError instanceof HookLabApiError
          ? caughtError.message
          : 'Something went wrong on our end. Try again.';

      setExpandErrors((currentErrors) => ({
        ...currentErrors,
        [key]: message,
      }));
    } finally {
      if (version === resultVersion.current) {
        expansionRequests.current.delete(key);
        setExpandingKeys(new Set(expansionRequests.current));
      }
    }
  };

  const undoRewrite = (hook: HookResult): void => {
    const previousHook = previousHooks[hook.framework];

    if (!previousHook) {
      return;
    }

    setHooks((currentHooks) =>
      currentHooks.map((currentHook) =>
        currentHook.framework === hook.framework ? previousHook : currentHook,
      ),
    );
    setPreviousHooks((currentPreviousHooks) => {
      const nextPreviousHooks = { ...currentPreviousHooks };

      delete nextPreviousHooks[hook.framework];
      return nextPreviousHooks;
    });
  };

  const restoreHistoryEntry = (entry: HistoryEntry): void => {
    resultVersion.current += 1;
    expansionRequests.current.clear();
    setExpandingKeys(new Set());
    setIsOutlineOpen(false);
    setScript(entry.script);
    setHookB(entry.hookB ?? '');
    setPlatform(entry.platform);
    setTone(entry.tone);
    setAudience(entry.audience);
    setIntensity(entry.intensity);
    setLanguage(entry.language);
    setHookWindow(entry.hookWindow);
    setMode(entry.mode);
    setNiche(entry.niche ?? '');
    setHooks(entry.hooks ?? []);
    setRoast(entry.roast ?? null);
    setCompareResult(entry.compare ?? null);
    setRoastOriginalHook(entry.roast ? entry.script : '');
    setCurrentRequest({
      script: entry.script,
      hookB: entry.hookB,
      platform: entry.platform,
      tone: entry.tone,
      audience: entry.audience,
      intensity: entry.intensity,
      language: entry.language,
      hookWindow: entry.hookWindow,
      mode: entry.mode,
      niche: entry.niche,
    });
    setInputError(null);
    setSurfaceError(null);
    setPreviousHooks({});
    setExpandErrors({});
  };

  const selectTemplate = (template: ScriptTemplate): void => {
    trackEvent('template_used', { platform: template.defaults.platform });
    setScript(template.script);
    setPlatform(template.defaults.platform);
    setTone(template.defaults.tone);
    setAudience(template.defaults.audience);
    setLanguage(template.defaults.language);
    setHookWindow(template.defaults.hookWindow);
    setMode('generate');
    setInputError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleModeChange = (nextMode: Mode): void => {
    setMode(nextMode);
    setInputError(null);
  };

  const toggleThemePreference = (): void => {
    setThemePreference((currentPreference) => {
      const nextPreference =
        currentPreference === 'night' ? 'default' : 'night';
      try {
        localStorage.setItem('hooklab_theme_preference', nextPreference);
      } catch {
        /* Theme still works for this session. */
      }
      return nextPreference;
    });
  };

  const hasResults = compareResult !== null || sortedHooks.length > 0;
  const modeHints: Record<Mode, string> = {
    generate: 'Paste your script or video idea. You get 10 hook options.',
    roast:
      'Paste a hook you already have. You get a grade, fixes and 10 rewrites.',
    compare: 'Paste two hooks. See which one wins and why.',
  };
  const headerButton =
    'grid h-11 w-11 place-items-center rounded-md border border-white/10 text-muted transition hover:border-cyan/50 hover:text-cyan active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan';

  return (
    <main className="min-h-screen bg-bg text-primary">
      <div className="mx-auto flex min-h-screen w-full max-w-[1440px] flex-col px-4 pb-[calc(88px+env(safe-area-inset-bottom,0px))] pt-3 sm:px-6 md:pb-8 md:pt-4 lg:px-8">
        <header className="border-b border-border pb-3 md:pb-4">
          <h1 className="sr-only">HookLab.AI hook generator</h1>
          <div className="flex items-center justify-between gap-3">
            <Link
              to="/"
              aria-label="HookLab.AI home"
              className="-my-2 inline-flex min-h-11 items-center font-mono text-xs font-medium uppercase tracking-[0.22em] text-amber focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
            >
              HookLab.AI
            </Link>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsLibraryOpen(true)}
                aria-label={`Open saved hooks (${library.savedHooks.length})`}
                title="Saved hooks"
                className="inline-flex min-h-11 items-center gap-2 rounded-md border border-white/10 px-3 text-sm text-muted transition hover:border-cyan/50 hover:text-cyan active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan"
              >
                <Bookmark size={17} aria-hidden="true" />
                <span className="hidden sm:inline">Saved</span>
                <span className="text-cyan">{library.savedHooks.length}</span>
              </button>
              <button
                type="button"
                onClick={() => setIsHistoryOpen(true)}
                aria-label="Open history"
                title="History"
                className={headerButton}
              >
                <Clock3 size={18} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={toggleThemePreference}
                aria-label={
                  themePreference === 'night'
                    ? 'Use default theme'
                    : 'Use night theme'
                }
                aria-pressed={themePreference === 'night'}
                title="Theme"
                className={headerButton}
              >
                {themePreference === 'night' ? (
                  <Sun size={18} aria-hidden="true" />
                ) : (
                  <Moon size={18} aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </header>

        <section className="grid flex-1 gap-8 py-5 md:py-6 xl:grid-cols-[minmax(380px,0.8fr)_minmax(0,1.2fr)] xl:gap-10">
          <div className="min-w-0 xl:sticky xl:top-6 xl:self-start">
            <form
              className="space-y-5"
              onSubmit={(event) => {
                event.preventDefault();
                void cutHooks();
              }}
              onKeyDown={(event) => {
                if (
                  event.key === 'Enter' &&
                  (event.metaKey || event.ctrlKey) &&
                  canSubmit
                ) {
                  event.preventDefault();
                  void cutHooks();
                }
              }}
            >
              <div className="hidden md:block">
                <ModeToggle
                  mode={mode}
                  disabled={isLoading}
                  onChange={handleModeChange}
                />
              </div>
              <div className="space-y-3">
                <p className="text-sm leading-6 text-secondary">
                  {modeHints[mode]}
                  {mode === 'generate' ? (
                    <>
                      {' '}
                      <button
                        type="button"
                        onClick={() => handleModeChange('roast')}
                        className="text-amber underline-offset-4 transition-colors hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
                      >
                        Already have a hook? Roast it.
                      </button>
                    </>
                  ) : null}
                </p>
                <ScriptInput
                  value={script}
                  onChange={setScript}
                  hookB={hookB}
                  onHookBChange={setHookB}
                  language={language}
                  mode={mode}
                  disabled={isLoading}
                />
                {inputError ? (
                  <p className="text-sm text-amber">{inputError}</p>
                ) : null}
                <ExampleChips
                  mode={mode}
                  onLoadScript={(s) => {
                    setScript(s);
                  }}
                  onLoadCompare={(a, b) => {
                    setScript(a);
                    setHookB(b);
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setIsTemplateSheetOpen(true)}
                    className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-amber/40 px-3 text-xs text-amber transition hover:border-amber hover:bg-amber/10 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
                  >
                    <Wand2 size={14} aria-hidden="true" />
                    Browse templates
                  </button>
                </ExampleChips>
              </div>
              <PlatformSelector
                selectedPlatform={platform}
                onChange={setPlatform}
                disabled={isLoading}
              />
              <ControlsPanel
                tone={tone}
                audience={audience}
                intensity={intensity}
                language={language}
                hookWindow={hookWindow}
                niche={niche}
                disabled={isLoading}
                onToneChange={setTone}
                onAudienceChange={setAudience}
                onIntensityChange={setIntensity}
                onLanguageChange={setLanguage}
                onHookWindowChange={setHookWindow}
                onNicheChange={setNiche}
              />
              <div className="space-y-2">
                <button
                  type="submit"
                  disabled={!canSubmit}
                  className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg px-5 py-3 font-display text-base font-semibold text-bg transition hover:brightness-110 active:scale-[0.99] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-muted disabled:active:scale-100 ${
                    mode === 'roast'
                      ? 'bg-red'
                      : mode === 'compare'
                        ? 'bg-cyan'
                        : 'bg-amber'
                  }`}
                >
                  {mode === 'roast' ? (
                    <>
                      <Flame size={18} aria-hidden="true" />
                      Roast My Hook
                    </>
                  ) : mode === 'compare' ? (
                    <>
                      <Scissors size={18} aria-hidden="true" />
                      Compare Hooks
                    </>
                  ) : (
                    <>
                      <Scissors size={18} aria-hidden="true" />
                      Cut 10 Hooks
                    </>
                  )}
                </button>
                <UsageMeter status={account.status} onOpenPlan={openPlan} />
                <p className="hidden text-center text-xs text-muted md:block">
                  Ctrl/⌘ + Enter to run · Unfinished drafts are saved in this
                  browser
                </p>
              </div>
            </form>
          </div>

          <section className="min-w-0" aria-live="polite" aria-busy={isLoading}>
            <div className="mb-4 flex min-h-11 items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-primary">
                  {compareResult ? 'Comparison' : 'Your hooks'}
                </h2>
                <p className="text-xs text-muted">
                  {isLoading
                    ? mode === 'roast'
                      ? 'Roasting your hook…'
                      : mode === 'compare'
                        ? 'Comparing your hooks…'
                        : 'Writing 10 hooks…'
                    : compareResult
                      ? 'Winner picked'
                      : hooks.length > 0
                        ? `${hooks.length} options · best pick first · scores are AI estimates, not view predictions`
                        : 'Results appear here'}
                </p>
              </div>
              {!isLoading && hasResults && currentRequest ? (
                <ExportBar
                  hooks={compareResult ? [] : sortedHooks}
                  request={currentRequest}
                  roast={compareResult ? undefined : (roast ?? undefined)}
                  compare={compareResult ?? undefined}
                />
              ) : null}
            </div>

            {surfaceError ? (
              <div
                role="alert"
                className="mb-5 rounded-md border border-amber/35 bg-amber/10 px-4 py-3 font-mono text-sm text-amber"
              >
                {surfaceError}
              </div>
            ) : null}
            {library.error ? (
              <p role="alert" className="mb-4 text-sm text-amber">
                {library.error}
              </p>
            ) : null}

            {isLoading ? (
              <div
                ref={loadingRef}
                className="grid scroll-mt-24 gap-4 md:grid-cols-2 md:scroll-mt-0 2xl:grid-cols-3"
              >
                {previewHooks.map((hook) => (
                  <PreviewHookCard key={hook.framework} hook={hook} />
                ))}
                {skeletonItems.slice(previewHooks.length).map((item) => (
                  <SkeletonCard key={item} />
                ))}
              </div>
            ) : compareResult ? (
              <div
                ref={resultsRef}
                className="scroll-mt-24 space-y-4 md:scroll-mt-0"
              >
                <CompareCard
                  compare={compareResult}
                  hookA={resultHookA}
                  hookB={resultHookB}
                  platform={resultPlatform}
                  winnerSaved={library.isSaved(winnerHook, resultPlatform)}
                  improvedSaved={library.isSaved(
                    compareResult.improvedHook,
                    resultPlatform,
                  )}
                  onSaveWinner={() =>
                    library.toggle(winnerHook, 'COMPARE WINNER', resultPlatform)
                  }
                  onSaveImproved={() =>
                    library.toggle(
                      compareResult.improvedHook,
                      'IMPROVED HOOK',
                      resultPlatform,
                    )
                  }
                  isExpandingWinner={expandingKeys.has('compare-winner')}
                  expandError={expandErrors['compare-winner']}
                  onExpandWinner={() => {
                    const originalContext = winnerHook;

                    void expandSelectedHook(
                      'compare-winner',
                      winnerHook,
                      `COMPARE WINNER ${compareResult.winner}`,
                      originalContext,
                    );
                  }}
                />
              </div>
            ) : sortedHooks.length > 0 ? (
              <div
                ref={resultsRef}
                className="scroll-mt-24 space-y-4 md:scroll-mt-0"
              >
                {roast ? (
                  <RoastCard roast={roast} originalHook={roastOriginalHook} />
                ) : null}
                <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
                  {sortedHooks.map((hook, index) => (
                    <HookCard
                      key={hook.framework}
                      hook={hook}
                      index={index}
                      platform={resultPlatform}
                      hookWindow={currentRequest?.hookWindow ?? hookWindow}
                      saved={library.isSaved(hook.text, resultPlatform)}
                      onSave={() =>
                        library.toggle(
                          hook.text,
                          hook.framework,
                          resultPlatform,
                        )
                      }
                      canUndo={Boolean(previousHooks[hook.framework])}
                      isRewriting={rewritingFramework === hook.framework}
                      isExpanding={expandingKeys.has(hook.framework)}
                      expandError={expandErrors[hook.framework]}
                      onRewrite={(direction) => {
                        void rewriteCard(hook, direction);
                      }}
                      onUndo={() => undoRewrite(hook)}
                      onPractice={() => setPracticeHook(hook)}
                      onExpand={() => {
                        void expandSelectedHook(
                          hook.framework,
                          hook.text,
                          hook.framework,
                          currentRequest?.script ?? script,
                        );
                      }}
                    />
                  ))}
                </div>
              </div>
            ) : sharedHook ? (
              <SharedHookCard
                hook={sharedHook}
                onRoast={() => {
                  setScript(sharedHook.text);
                  setPlatform(sharedHook.platform);
                  setMode('roast');
                  setInputError(null);
                  setSharedHook(null);
                }}
                onDismiss={() => setSharedHook(null)}
              />
            ) : (
              <div className="space-y-8">
                <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-white/10 px-6 py-10 text-center">
                  <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-tr from-red/10 to-amber/10">
                    <Scissors
                      className="h-7 w-7 text-amber"
                      aria-hidden="true"
                    />
                  </div>
                  <h3 className="mb-2 text-lg font-semibold text-primary">
                    Ready when you are
                  </h3>
                  <p className="max-w-sm text-sm leading-6 text-muted">
                    Paste your script, try an example, or browse templates. Your
                    hooks will show up here.
                  </p>
                </div>
                <ComparisonSection />
              </div>
            )}
          </section>
        </section>
      </div>

      <BottomTabBar
        mode={mode}
        disabled={isLoading}
        onChange={handleModeChange}
      />

      <TemplateSheet
        isOpen={isTemplateSheetOpen}
        onClose={() => setIsTemplateSheetOpen(false)}
        onSelect={selectTemplate}
        disabled={isLoading}
      />

      <BackToTop />
      <SavedHooksDrawer
        isOpen={isLibraryOpen}
        hooks={library.savedHooks}
        error={library.error}
        onClose={closeLibrary}
        onRemove={library.remove}
        onLabels={library.setLabels}
        onUse={(hook) => {
          setScript(hook.text);
          setPlatform(hook.platform);
          setMode('roast');
          setInputError(null);
          setIsLibraryOpen(false);
          window.scrollTo({
            top: 0,
            behavior: window.matchMedia('(prefers-reduced-motion: reduce)')
              .matches
              ? 'auto'
              : 'smooth',
          });
        }}
        onCompare={(first, second) => {
          setScript(first.text);
          setHookB(second.text);
          setPlatform(first.platform);
          setMode('compare');
          setInputError(null);
          setIsLibraryOpen(false);
          window.scrollTo({
            top: 0,
            behavior: window.matchMedia('(prefers-reduced-motion: reduce)')
              .matches
              ? 'auto'
              : 'smooth',
          });
        }}
      />

      <PlanSheet isOpen={isPlanOpen} onClose={closePlan} />

      <SayItPractice
        hook={practiceHook}
        hookWindow={currentRequest?.hookWindow ?? hookWindow}
        onClose={closePractice}
        onPracticed={(fit) => trackEvent('practice_finished', { fit })}
      />

      <ScriptOutline
        isOpen={isOutlineOpen}
        outline={scriptOutline}
        onClose={closeOutline}
      />

      <HistoryDrawer
        isOpen={isHistoryOpen}
        entries={entries}
        onClose={() => setIsHistoryOpen(false)}
        onRestore={restoreHistoryEntry}
        onDelete={deleteEntry}
        onClear={clearEntries}
      />
    </main>
  );
}

export default App;
