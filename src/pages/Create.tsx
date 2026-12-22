import { Flame, PencilLine, Scissors, Wand2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import { BackToTop } from '../components/BackToTop';
import { CompareCard } from '../components/CompareCard';
import { ControlsPanel } from '../components/ControlsPanel';
import { ExampleChips } from '../components/ExampleChips';
import { ExportBar } from '../components/ExportBar';
import { HookCard } from '../components/HookCard';
import { ModeToggle } from '../components/ModeToggle';
import { Notice } from '../components/Notice';
import { PageHeader } from '../components/PageHeader';
import { PlatformSelector } from '../components/PlatformSelector';
import { PreviewHookCard } from '../components/PreviewHookCard';
import { ActiveProject } from '../components/projects/ActiveProject';
import { HookProjectControl } from '../components/projects/HookProjectControl';
import { RoastCard } from '../components/RoastCard';
import { SayItPractice } from '../components/SayItPractice';
import { ScriptInput } from '../components/ScriptInput';
import { ScriptOutline } from '../components/ScriptOutline';
import { SharedHookCard } from '../components/SharedHookCard';
import { SkeletonCard } from '../components/SkeletonCard';
import { quietButton, textLink } from '../components/styles';
import { TemplateSheet } from '../components/TemplateSheet';
import { UsageMeter } from '../components/UsageMeter';
import { projectPath, readId, studioPath } from '../config/routes';
import type { ScriptTemplate } from '../data/templates';
import { useAccount } from '../hooks/useAccount';
import { useAccountId } from '../hooks/useAccountData';
import { ownRun, useHistory } from '../hooks/useHistory';
import { useLocalStore } from '../hooks/useLocalStore';
import { useProject } from '../hooks/useProjects';
import { useSavedHooks } from '../hooks/useSavedHooks';
import { errorMessage } from '../services/api';
import { cloudMessage } from '../services/cloud';
import {
  expandHook,
  generateHooks,
  HookLabApiError,
  rewriteHook,
} from '../services/hooksApi';
import { languages, modes } from '../types/hooks';
import type {
  Audience,
  CompareHooksResponse,
  GenerateHooksRequest,
  HookLanguage,
  HookResult,
  HookWindow,
  Intensity,
  Mode,
  Platform,
  RewriteDirection,
  RoastCritique,
  ScriptOutline as ScriptOutlineData,
  Tone,
} from '../types/hooks';
import type { NewProjectHook, Project } from '../types/projects';
import { projectHandoff } from '../utils/projects';
import { remaining } from '../utils/account';
import { trackEvent } from '../utils/analytics';
import { countEvent } from '../utils/appEvents';
import { defaultsStore } from '../utils/creatorDna';
import { writeDraft } from '../utils/draft';
import { openingDraft } from '../utils/openingDraft';
import type { CreateHandoff, OpenedEntry } from '../utils/handoff';
import { parseSharedHook, type SharedHook } from '../utils/shareLink';
import {
  buildCreatorContext,
  isPosted,
  profileStore,
  resultsStore,
  togglePosted,
} from '../utils/workspace';

const skeletonItems = Array.from({ length: 10 }, (_, index) => index);
// As many columns as fit without squeezing a card's row of buttons.
const resultGrid =
  'grid gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,21.5rem),1fr))]';

const smoothly = (): ScrollBehavior =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ? 'auto'
    : 'smooth';

// Links can preselect a mode, a language or a project, or ask for the saved
// idea to be run straight away (?run=1).
const readEntryParams = (search: string) => {
  const params = new URLSearchParams(search);
  const mode = params.get('mode');
  const language = params.get('lang');

  return {
    mode: modes.find((value) => value === mode),
    language: languages.find((value) => value === language),
    run: params.get('run') === '1',
    project: readId(params.get('project')),
  };
};

interface CreateProps {
  /** The page stays mounted while hidden, so a running cut is never lost. */
  active: boolean;
  handoff: CreateHandoff | null;
}

export function Create({ active, handoff }: CreateProps) {
  const navigate = useNavigate();
  const { search } = useLocation();
  const hasAccount = useAccountId() !== '';
  const profile = useLocalStore(profileStore);
  const defaults = useLocalStore(defaultsStore);
  const posted = useLocalStore(resultsStore);
  const [initialDraft] = useState(() => openingDraft(hasAccount, profile));
  const [entry] = useState(() => readEntryParams(search));
  /** The project the next hooks are for. The address shows it too. */
  const [projectId, setProjectId] = useState(
    hasAccount ? (entry.project ?? initialDraft.projectId) : null,
  );
  /** A project opened by its address, whose idea still has to be filled in. */
  const [projectToFill, setProjectToFill] = useState(
    hasAccount && entry.project !== initialDraft.projectId
      ? entry.project
      : null,
  );
  /** The project the text on screen was written for. */
  const textProject = useRef(initialDraft.projectId);
  /** The project the results on screen were made for, whatever is chosen now. */
  const [resultProjectId, setResultProjectId] = useState<string | null>(null);
  const project = useProject(projectId ?? undefined);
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
  const [rewriting, setRewriting] = useState<
    ReadonlySet<HookResult['framework']>
  >(new Set());
  const [expandingKeys, setExpandingKeys] = useState<Set<string>>(new Set());
  const resultVersion = useRef(0);
  const expansionRequests = useRef(new Set<string>());
  const [expandErrors, setExpandErrors] = useState<Record<string, string>>({});
  const [scriptOutline, setScriptOutline] = useState<ScriptOutlineData | null>(
    null,
  );
  const [isOutlineOpen, setIsOutlineOpen] = useState(false);
  const closeOutline = useCallback(() => setIsOutlineOpen(false), []);
  const [isTemplateSheetOpen, setIsTemplateSheetOpen] = useState(false);
  // Text that a hand-off pushed out of the editor, so it can be brought back.
  const [replaced, setReplaced] = useState<{
    script: string;
    hookB: string;
    mode: Mode;
    projectId: string | null;
  } | null>(null);
  const [fillIn, setFillIn] = useState('');
  const resultsRef = useRef<HTMLDivElement>(null);
  const loadingRef = useRef<HTMLDivElement>(null);
  const [previewHooks, setPreviewHooks] = useState<HookResult[]>([]);
  const [practiceHook, setPracticeHook] = useState<HookResult | null>(null);
  const closePractice = useCallback(() => setPracticeHook(null), []);
  const { saveEntry } = useHistory();
  const library = useSavedHooks();
  const account = useAccount();
  const cutsLeft = remaining(account.status, 'generate');
  const autoRunStarted = useRef(false);

  const resultPlatform = currentRequest?.platform ?? platform;
  const resultHookA = currentRequest?.script ?? script;
  const resultHookB = currentRequest?.hookB ?? hookB;
  const winnerHook = compareResult?.winner === 'B' ? resultHookB : resultHookA;

  const minLength = mode === 'roast' ? 5 : 20;

  const canSubmit = useMemo(() => {
    // Until the chosen project's idea is in, the text belongs to another one.
    if (isLoading || cutsLeft === 0 || projectToFill) return false;

    const isHookAValid =
      script.trim().length >= minLength && script.trim().length <= 3000;
    if (mode === 'compare') {
      const isHookBValid =
        hookB.trim().length >= minLength && hookB.trim().length <= 3000;
      return isHookAValid && isHookBValid;
    }
    return isHookAValid;
  }, [script, hookB, isLoading, minLength, mode, cutsLeft, projectToFill]);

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

  const extraNiche = niche.trim() === profile?.niche ? '' : niche.trim();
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
    ...(extraNiche ? { niche: extraNiche } : {}),
    creator: buildCreatorContext(),
  });

  const activeRef = useRef(active);
  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  useEffect(() => {
    const hasResults = compareResult !== null || hooks.length > 0;

    if (successfulResultId === 0 || isLoading || !hasResults) {
      return;
    }

    const resultsElement = resultsRef.current;
    if (!resultsElement || !activeRef.current) {
      return;
    }

    const frameId = window.requestAnimationFrame(() => {
      resultsElement.scrollIntoView({ behavior: smoothly(), block: 'start' });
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
      projectId: isFinished
        ? null
        : projectToFill
          ? textProject.current
          : projectId,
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
    projectId,
    projectToFill,
  ]);

  const projectIdRef = useRef(projectId);
  const chooseProject = useCallback((id: string | null): void => {
    // The ref is read by the effect below before the next render.
    projectIdRef.current = id;
    setProjectId(id);
  }, []);

  useEffect(() => {
    if (!active) return;
    const asked = readEntryParams(search);
    if (asked.mode) setMode(asked.mode);
    if (asked.language) setLanguage(asked.language);
    const shared = parseSharedHook(search);
    if (shared) {
      setSharedHook(shared);
      trackEvent('shared_link_opened');
    }
    if (hasAccount && asked.project && asked.project !== projectIdRef.current) {
      chooseProject(asked.project);
      setProjectToFill(asked.project);
    }
    // Keep the address bar clean so a refresh doesn't reopen the shared hook
    // or repeat a run that was asked for from the home page. The project stays.
    const address = hasAccount
      ? studioPath(projectIdRef.current)
      : '/app/create';
    if (!address.endsWith(search) || (search === '' && address.includes('?'))) {
      void navigate(address, { replace: true });
    }
  }, [active, search, hasAccount, chooseProject, navigate]);

  const hasPreview = previewHooks.length > 0;
  useEffect(() => {
    const element = loadingRef.current;
    if (!hasPreview || !element || !activeRef.current) return;
    if (element.getBoundingClientRect().top < window.innerHeight * 0.6) return;

    element.scrollIntoView({ behavior: smoothly(), block: 'start' });
  }, [hasPreview]);

  // Changing the profile changes what new hooks are written for. Work that has
  // started keeps its settings in an account, where the profile can also change
  // on another device.
  const preferred = hasAccount ? defaults : profile;
  const seenPreferred = useRef(preferred);
  const hasStarted = hasAccount && Boolean(script.trim() || projectId);
  useEffect(() => {
    if (!preferred || preferred === seenPreferred.current) return;
    seenPreferred.current = preferred;
    if (hasStarted) return;
    if (preferred.platform) setPlatform(preferred.platform);
    if (preferred.language) setLanguage(preferred.language);
    if ('hookWindow' in preferred && preferred.hookWindow) {
      setHookWindow(preferred.hookWindow);
    }
    if ('tone' in preferred && preferred.tone) setTone(preferred.tone);
  }, [preferred, hasStarted]);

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

    setSurfaceError(errorMessage(caughtError));
  };

  const trackGenerated = (request: GenerateHooksRequest): void => {
    countEvent('hooks_made');
    trackEvent('hooks_generated', {
      mode: request.mode,
      platform: request.platform,
      language: request.language,
      hookWindow: request.hookWindow,
      hasNiche: Boolean(request.niche ?? request.creator?.profile.niche),
    });
  };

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

    // Settled now: the project can be switched while the hooks are written.
    const owner = ownRun(projectId);
    setIsLoading(true);
    setReplaced(null);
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
      setResultProjectId(owner.projectId);

      if (response.mode === 'compare') {
        setHooks([]);
        setRoast(null);
        setRoastOriginalHook('');
        setCompareResult(response.compare);
        setCurrentRequest(request);
        setSuccessfulResultId((currentId) => currentId + 1);
        saveEntry(request, { compare: response.compare }, owner);
        trackGenerated(request);
      } else if (response.mode === 'roast') {
        setHooks(response.hooks);
        setRoast(response.roast);
        setRoastOriginalHook(request.script);
        setCompareResult(null);
        setCurrentRequest(request);
        setSuccessfulResultId((currentId) => currentId + 1);
        saveEntry(
          request,
          { hooks: response.hooks, roast: response.roast },
          owner,
        );
        trackGenerated(request);
      } else {
        setHooks(response.hooks);
        setRoast(null);
        setRoastOriginalHook('');
        setCompareResult(null);
        setCurrentRequest(request);
        setSuccessfulResultId((currentId) => currentId + 1);
        saveEntry(request, { hooks: response.hooks }, owner);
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
    const version = resultVersion.current;
    setSurfaceError(null);
    setRewriting((current) => new Set(current).add(hook.framework));

    try {
      const rewritten = await rewriteHook({
        hook: hook.text,
        framework: hook.framework,
        direction,
        platform: resultPlatform,
        hookWindow: currentRequest?.hookWindow ?? hookWindow,
        creator: buildCreatorContext(),
      });
      // New hooks may have arrived meanwhile; this rewrite is for the old set.
      if (version !== resultVersion.current) return;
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
                check_numbers: rewritten.check_numbers,
              }
            : currentHook,
        ),
      );
    } catch (caughtError) {
      if (version === resultVersion.current) {
        setSurfaceError(errorMessage(caughtError));
      }
    } finally {
      setRewriting((current) => {
        const next = new Set(current);
        next.delete(hook.framework);
        return next;
      });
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
        language: currentRequest?.language ?? language,
        creator: buildCreatorContext(),
      });

      if (version !== resultVersion.current) return;
      setScriptOutline(response.outline);
      trackEvent('outline_built', { platform: resultPlatform });
      setIsOutlineOpen(true);
    } catch (caughtError) {
      if (version !== resultVersion.current) return;
      setExpandErrors((currentErrors) => ({
        ...currentErrors,
        [key]: errorMessage(caughtError),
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

  const restoreHistoryEntry = (entry: OpenedEntry): void => {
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
    setResultProjectId(hasAccount ? (entry.projectId ?? null) : null);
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

  const applyHandoff = (next: CreateHandoff): void => {
    const isFinished =
      script.trim().length === 0 || script.trim() === currentRequest?.script;
    setReplaced(
      isFinished
        ? null
        : { script, hookB, mode, projectId: textProject.current },
    );
    // Text for one project must never be cut as another one's.
    const nextProject =
      (next.kind === 'write' ? next.project?.id : next.entry.projectId) ?? null;
    textProject.current = hasAccount ? nextProject : null;
    chooseProject(textProject.current);
    setProjectToFill(null);
    setFillIn(next.kind === 'write' ? (next.fillIn ?? '') : '');
    setSharedHook(null);

    if (next.kind === 'restore') {
      restoreHistoryEntry(next.entry);
      return;
    }
    setScript(next.script);
    setHookB(next.hookB ?? '');
    setMode(next.mode ?? 'generate');
    if (next.platform) setPlatform(next.platform);
    if (next.language) setLanguage(next.language);
    setInputError(null);
    setSurfaceError(null);
  };
  const applyHandoffRef = useRef(applyHandoff);
  applyHandoffRef.current = applyHandoff;
  const appliedHandoff = useRef<CreateHandoff | null>(null);
  useEffect(() => {
    if (!handoff || handoff === appliedHandoff.current) return;
    appliedHandoff.current = handoff;
    applyHandoffRef.current(handoff);
  }, [handoff]);

  useEffect(() => {
    if (!projectId) return;
    if (project.data && projectToFill === project.data.id) {
      applyHandoffRef.current(projectHandoff(project.data));
    } else if (project.error && !project.data) {
      const previous =
        textProject.current === projectId ? null : textProject.current;
      textProject.current = previous;
      chooseProject(previous);
      setProjectToFill(null);
      setSurfaceError(cloudMessage(project.error));
      void navigate(studioPath(previous), { replace: true });
    }
  }, [
    projectId,
    projectToFill,
    project.data,
    project.error,
    chooseProject,
    navigate,
  ]);

  /** Puts the text on screen in a project, or in none. */
  const switchProject = (next: Project | null): void => {
    if (next && !script.trim()) {
      applyHandoff(projectHandoff(next));
    } else {
      textProject.current = next?.id ?? null;
      chooseProject(textProject.current);
      setProjectToFill(null);
    }
    void navigate(studioPath(next?.id), { replace: true });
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
    setFillIn('');
    window.scrollTo({ top: 0, behavior: smoothly() });
  };

  const handleModeChange = (nextMode: Mode): void => {
    setMode(nextMode);
    setInputError(null);
  };

  const projectControl = hasAccount
    ? (hook: NewProjectHook) => (
        <HookProjectControl hook={hook} projectId={resultProjectId} />
      )
    : undefined;

  const hasResults = compareResult !== null || sortedHooks.length > 0;
  const modeHints: Record<Mode, string> = {
    generate: 'Paste your script or video idea. You get 10 hook options.',
    roast:
      'Paste a hook you already have. You get a grade, fixes and 10 rewrites.',
    compare: 'Paste two hooks. See which one wins and why.',
  };

  return (
    <div>
      <PageHeader title={hasAccount ? 'Hook Studio' : 'Create'}>
        {hasAccount ? (
          <ActiveProject
            projectId={projectId}
            title={project.data?.title}
            newProject={{ originalIdea: script.trim(), platform }}
            onChange={switchProject}
          />
        ) : null}
      </PageHeader>

      <div className="mt-4 grid gap-8 xl:grid-cols-[24rem_minmax(0,1fr)]">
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
            <ModeToggle
              mode={mode}
              disabled={isLoading}
              onChange={handleModeChange}
            />
            <div className="space-y-3">
              {replaced ? (
                <p
                  role="status"
                  className="flex flex-wrap items-center gap-x-2 text-sm text-secondary"
                >
                  Your unfinished text was swapped out.
                  <button
                    type="button"
                    onClick={() => {
                      setScript(replaced.script);
                      setHookB(replaced.hookB);
                      setMode(replaced.mode);
                      if (replaced.projectId !== projectId) {
                        textProject.current = replaced.projectId;
                        chooseProject(replaced.projectId);
                        void navigate(studioPath(replaced.projectId), {
                          replace: true,
                        });
                      }
                      setFillIn('');
                      setReplaced(null);
                    }}
                    className={`${textLink} min-h-11`}
                  >
                    Bring it back
                  </button>
                </p>
              ) : null}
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
              {fillIn ? (
                <p className="flex gap-2 text-sm leading-6 text-amber">
                  <PencilLine
                    size={15}
                    aria-hidden="true"
                    className="mt-1 shrink-0"
                  />
                  <span>
                    <span className="font-semibold">Add this first:</span>{' '}
                    {fillIn}
                  </span>
                </p>
              ) : null}
              <ScriptInput
                value={script}
                onChange={(value) => {
                  setScript(value);
                  if (!value.trim()) setFillIn('');
                }}
                hookB={hookB}
                onHookBChange={setHookB}
                language={language}
                mode={mode}
                disabled={isLoading}
              />
              {inputError ? (
                <p role="alert" className="text-sm text-amber">
                  {inputError}
                </p>
              ) : null}
              <ExampleChips
                mode={mode}
                onLoadScript={(s) => {
                  setScript(s);
                  setFillIn('');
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
              profileNiche={profile?.niche}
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
                className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg px-5 py-3 text-base font-semibold text-bg transition hover:brightness-110 active:scale-[0.99] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-muted disabled:active:scale-100 ${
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
                    Roast my hook
                  </>
                ) : mode === 'compare' ? (
                  <>
                    <Scissors size={18} aria-hidden="true" />
                    Compare hooks
                  </>
                ) : (
                  <>
                    <Scissors size={18} aria-hidden="true" />
                    Cut 10 hooks
                  </>
                )}
              </button>
              <UsageMeter status={account.status} />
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
              {!isLoading && hasResults && resultProjectId ? (
                <ResultProject projectId={resultProjectId} />
              ) : null}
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
            <div className="mb-5">
              <Notice
                action={
                  <button
                    type="button"
                    onClick={() => setSurfaceError(null)}
                    className={quietButton}
                  >
                    Dismiss
                  </button>
                }
              >
                {surfaceError}
              </Notice>
            </div>
          ) : null}
          {library.error ? (
            <p role="alert" className="mb-4 text-sm text-amber">
              {library.error}
            </p>
          ) : null}

          {isLoading ? (
            <div ref={loadingRef} className={`${resultGrid} scroll-mt-4`}>
              {previewHooks.map((hook) => (
                <PreviewHookCard key={hook.framework} hook={hook} />
              ))}
              {skeletonItems.slice(previewHooks.length).map((item) => (
                <SkeletonCard key={item} />
              ))}
            </div>
          ) : compareResult ? (
            <div ref={resultsRef} className="scroll-mt-4 space-y-4">
              <CompareCard
                compare={compareResult}
                hookA={resultHookA}
                hookB={resultHookB}
                platform={resultPlatform}
                projectControl={projectControl}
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
            <div ref={resultsRef} className="scroll-mt-4 space-y-4">
              {roast ? (
                <RoastCard roast={roast} originalHook={roastOriginalHook} />
              ) : null}
              <div className={resultGrid}>
                {sortedHooks.map((hook, index) => (
                  <HookCard
                    key={hook.framework}
                    hook={hook}
                    index={index}
                    platform={resultPlatform}
                    hookWindow={currentRequest?.hookWindow ?? hookWindow}
                    saved={library.isSaved(hook.text, resultPlatform)}
                    onSave={() =>
                      library.toggle(hook.text, hook.framework, resultPlatform)
                    }
                    projectControl={projectControl?.({
                      text: hook.text,
                      framework: hook.framework,
                      platform: resultPlatform,
                      language: currentRequest?.language,
                      hookWindow: currentRequest?.hookWindow,
                      scores: hook.scores,
                      why: hook.why,
                      onScreenText: hook.on_screen_text,
                      visual: hook.visual,
                    })}
                    canUndo={Boolean(previousHooks[hook.framework])}
                    isRewriting={rewriting.has(hook.framework)}
                    isExpanding={expandingKeys.has(hook.framework)}
                    expandError={expandErrors[hook.framework]}
                    onRewrite={(direction) => {
                      void rewriteCard(hook, direction);
                    }}
                    onUndo={() => undoRewrite(hook)}
                    onPractice={() => setPracticeHook(hook)}
                    posted={isPosted(posted, hook.text, resultPlatform)}
                    onPosted={() => {
                      const added = togglePosted({
                        text: hook.text,
                        framework: hook.framework,
                        platform: resultPlatform,
                      });
                      if (added) countEvent('hook_posted');
                    }}
                    onBad={(reason) => countEvent('hook_bad', reason)}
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
            <p className="max-w-[52ch] text-sm leading-6 text-secondary">
              Each hook comes with why it works, what to show in the first
              frame, and how long it takes to say. No script yet?{' '}
              <Link to="/app" className={textLink}>
                Get an idea for today
              </Link>
            </p>
          )}
        </section>
      </div>

      {/* Dialogs lock scrolling, so they only open while this page is showing. */}
      <TemplateSheet
        isOpen={active && isTemplateSheetOpen}
        onClose={() => setIsTemplateSheetOpen(false)}
        onSelect={selectTemplate}
        disabled={isLoading}
      />

      <BackToTop />
      <SayItPractice
        hook={active ? practiceHook : null}
        hookWindow={currentRequest?.hookWindow ?? hookWindow}
        onClose={closePractice}
        onPracticed={(fit) => trackEvent('practice_finished', { fit })}
      />

      <ScriptOutline
        isOpen={active && isOutlineOpen}
        outline={scriptOutline}
        onClose={closeOutline}
      />
    </div>
  );
}

function ResultProject({ projectId }: { projectId: string }) {
  const { data } = useProject(projectId);
  return data ? (
    <p className="mt-1 text-sm text-secondary">
      Made for{' '}
      <Link to={projectPath(projectId)} className={textLink}>
        {data.title}
      </Link>
    </p>
  ) : null;
}
