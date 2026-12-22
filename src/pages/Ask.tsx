import { ArrowUp, Check, Copy, Scissors, SquarePen } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';

import { Notice } from '../components/Notice';
import { PageHeader } from '../components/PageHeader';
import { ProfileLine } from '../components/ProfileLine';
import { quietButton, secondaryButton, textLink } from '../components/styles';
import { chatStarters } from '../data/creators';
import { useAccount } from '../hooks/useAccount';
import { useLocalStore } from '../hooks/useLocalStore';
import { errorMessage } from '../services/api';
import { askPartner } from '../services/studioApi';
import type { CreatorProfile } from '../types/creator';
import { studioLimits, type ChatMessage } from '../types/studio';
import { formatResetIn, remaining } from '../utils/account';
import { countEvent } from '../utils/appEvents';
import { copyToClipboard } from '../utils/clipboard';
import type { OpenCreate } from '../utils/handoff';
import { createId } from '../utils/localStore';
import { chatStore, chatTurnLimit, type ChatTurn } from '../utils/workspace';

interface AskProps {
  profile: CreatorProfile;
  active: boolean;
  onCreate: OpenCreate;
}

const addTurn = (turn: Omit<ChatTurn, 'id'>): void => {
  chatStore.set((turns) =>
    [...turns, { ...turn, id: createId() }].slice(-chatTurnLimit),
  );
};

/** The recent turns, oldest first, as the server expects them. */
const toMessages = (turns: ChatTurn[]): ChatMessage[] =>
  turns
    .slice(-studioLimits.chatTurns)
    .map(({ role, text }) => ({ role, text }));

function Answer({
  turn,
  onCreate,
}: {
  turn: ChatTurn;
  onCreate: (script: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1500);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const idea = turn.video_idea;

  return (
    <div>
      <p className="whitespace-pre-wrap break-words text-base leading-7 text-primary">
        {turn.text}
      </p>
      <div className="-ml-2 mt-1 flex flex-wrap items-center gap-x-2">
        <button
          type="button"
          onClick={() => {
            void copyToClipboard(turn.text).then(setCopied);
          }}
          className={quietButton}
        >
          {copied ? (
            <Check size={15} aria-hidden="true" />
          ) : (
            <Copy size={15} aria-hidden="true" />
          )}
          {copied ? 'Copied' : 'Copy'}
        </button>
        {idea ? (
          <button
            type="button"
            onClick={() => onCreate(idea)}
            className={`${quietButton} !text-amber`}
          >
            <Scissors size={15} aria-hidden="true" />
            Write hooks for this
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function Ask({ profile, active, onCreate }: AskProps) {
  const { status } = useAccount();
  const turns = useLocalStore(chatStore);
  const [question, setQuestion] = useState('');
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  // A new chat must not receive the answer to a question from the old one.
  const chat = useRef(0);

  const left = remaining(status, 'ask');
  const last = turns[turns.length - 1];
  const unanswered = last?.role === 'user' && !waiting;

  useEffect(() => {
    if (!active || turns.length === 0) return;
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [active, turns.length, waiting]);

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 180)}px`;
  }, [question, active]);

  const answer = async (): Promise<void> => {
    const current = chat.current;
    setWaiting(true);
    setError(null);
    try {
      const response = await askPartner(toMessages(chatStore.get()));
      if (current !== chat.current) return;
      addTurn({
        role: 'assistant',
        text: response.reply,
        suggestions: response.suggestions,
        ...(response.video_idea ? { video_idea: response.video_idea } : {}),
      });
      countEvent('ask_answered');
    } catch (caught) {
      if (current === chat.current) setError(errorMessage(caught));
    } finally {
      if (current === chat.current) setWaiting(false);
    }
  };

  const ask = (text: string): void => {
    const asked = text.trim().slice(0, studioLimits.question);
    if (!asked || waiting || left === 0) return;
    // An unanswered question is replaced, so there are never two in a row.
    if (unanswered) chatStore.set((all) => all.slice(0, -1));
    addTurn({ role: 'user', text: asked });
    setQuestion('');
    void answer();
  };

  const startOver = (): void => {
    chat.current += 1;
    chatStore.set([]);
    setWaiting(false);
    setError(null);
    inputRef.current?.focus();
  };

  const suggestions =
    turns.length === 0
      ? chatStarters[profile.type]
      : last?.role === 'assistant'
        ? (last.suggestions ?? [])
        : [];

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-13rem)] max-w-3xl flex-col md:min-h-[calc(100dvh-6rem)]">
      <PageHeader
        title="Ask"
        action={
          turns.length > 0 ? (
            <button
              type="button"
              onClick={startOver}
              className={secondaryButton}
            >
              <SquarePen size={16} aria-hidden="true" />
              New chat
            </button>
          ) : null
        }
      >
        <ProfileLine profile={profile} from="/app/ask" />
      </PageHeader>

      <div role="log" aria-label="Chat" className="mt-6 flex-1 space-y-7">
        {turns.length === 0 ? (
          <p className="max-w-[55ch] text-base leading-7 text-secondary">
            Ask about anything you're stuck on: what to film, how to shoot it
            alone, a script, a caption, a reply to a brand. It knows what you
            make, but not today's trends, so check facts and prices before you
            say them.
          </p>
        ) : null}
        {turns.map((turn) =>
          turn.role === 'user' ? (
            <div key={turn.id} className="flex justify-end">
              <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-surface-elevated px-4 py-2.5 text-base leading-7 text-primary">
                <span className="sr-only">You: </span>
                {turn.text}
              </p>
            </div>
          ) : (
            <Answer
              key={turn.id}
              turn={turn}
              onCreate={(script) =>
                onCreate({
                  kind: 'write',
                  script,
                  platform: profile.platform,
                  language: profile.language,
                })
              }
            />
          ),
        )}
        {waiting ? (
          <div role="status" aria-label="Writing an answer">
            <div className="shimmer h-4 w-11/12 rounded bg-white/10" />
            <div className="shimmer mt-3 h-4 w-10/12 rounded bg-white/10" />
            <div className="shimmer mt-3 h-4 w-1/2 rounded bg-white/10" />
          </div>
        ) : null}
        {unanswered ? (
          <Notice
            action={
              left === 0 ? null : (
                <button
                  type="button"
                  onClick={() => void answer()}
                  className={secondaryButton}
                >
                  Try again
                </button>
              )
            }
          >
            {error ?? "That question didn't get an answer."}
          </Notice>
        ) : null}
        {suggestions.length > 0 && !waiting ? (
          <div className="flex flex-wrap gap-2">
            {suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                disabled={left === 0}
                onClick={() => ask(suggestion)}
                className="min-h-11 rounded-2xl border border-white/15 px-4 py-2 text-left text-sm leading-5 text-primary transition hover:border-cyan/60 hover:text-cyan focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber disabled:opacity-50"
              >
                {suggestion}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <form
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          ask(question);
        }}
        className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom,0px))] z-10 -mx-4 mt-6 border-t border-white/10 bg-bg px-4 pb-3 pt-3 sm:mx-0 sm:px-0 md:bottom-0"
      >
        <label htmlFor={inputId} className="sr-only">
          Your question
        </label>
        <div className="flex items-end gap-2">
          <textarea
            ref={inputRef}
            id={inputId}
            rows={1}
            value={question}
            maxLength={studioLimits.question}
            placeholder={
              left === 0 ? 'No questions left today' : 'Ask about your videos'
            }
            disabled={left === 0}
            onChange={(event) => setQuestion(event.target.value)}
            onKeyDown={(event) => {
              if (
                event.key === 'Enter' &&
                !event.shiftKey &&
                // Hindi keyboards use Enter to pick a word.
                !event.nativeEvent.isComposing &&
                !window.matchMedia('(pointer: coarse)').matches
              ) {
                event.preventDefault();
                ask(question);
              }
            }}
            className="min-h-12 min-w-0 flex-1 resize-none rounded-xl border border-white/15 bg-surface px-4 py-3 text-base leading-6 text-primary outline-none transition-colors placeholder:text-muted focus:border-cyan disabled:opacity-60"
          />
          <button
            type="submit"
            aria-label="Send"
            disabled={!question.trim() || waiting || left === 0}
            className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-amber text-bg transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber disabled:bg-white/10 disabled:text-secondary"
          >
            <ArrowUp size={20} aria-hidden="true" />
          </button>
        </div>
        {left !== null && left <= 5 && status ? (
          <p className="mt-2 text-xs text-secondary">
            {left === 0
              ? `New questions come in ${formatResetIn(status.resetAt)}.`
              : `${left} ${left === 1 ? 'question' : 'questions'} left today.`}
            {status.plan === 'free' ? (
              <>
                {' '}
                <Link to="/app/you#plan" className={textLink}>
                  See Pro limits
                </Link>
              </>
            ) : null}
          </p>
        ) : null}
      </form>
      <div ref={endRef} />
    </div>
  );
}
