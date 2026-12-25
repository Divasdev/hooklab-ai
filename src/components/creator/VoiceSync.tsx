import type { VoiceProfile } from '../../types/creator';
import type { VoiceSync as Sync } from '../../hooks/useVoiceSync';
import { Notice } from '../Notice';
import { quietButton, secondaryButton } from '../styles';

/** Keeps the learned voice in the account, or deletes it there. */
export function VoiceSync({
  sync,
  voice,
}: {
  sync: Sync;
  voice: VoiceProfile;
}) {
  const { step, copy, busy, problem } = sync;
  const isOn = step !== null && step !== 'off' && step !== 'forget';

  return (
    <div className="mt-6 border-t border-white/10 pt-4">
      <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-sm leading-6 text-primary">
        <input
          type="checkbox"
          checked={isOn}
          disabled={busy || step === null}
          onChange={() => (isOn ? sync.stop() : sync.start())}
          className="mt-1 h-4 w-4 shrink-0 accent-amber"
        />
        <span>
          Keep my voice in my account
          <span className="block text-secondary">
            Then it is there on your other devices too. Only the description
            above is kept, never the scripts you pasted or your chats. Turn this
            off to delete the copy in your account.
          </span>
        </span>
      </label>
      <p role="status" className="text-sm leading-6 text-secondary">
        {busy
          ? 'Saving…'
          : step === 'same'
            ? 'Saved in your account.'
            : step === 'push' && !problem
              ? 'The copy in your account is older than this one.'
              : ''}
      </p>
      {step === 'ask' && copy && !busy ? (
        <div className="mt-2 rounded-lg bg-surface-elevated p-4">
          <p className="text-sm font-semibold text-primary">
            This device and your account have a different voice. Which one is
            right?
          </p>
          <dl className="mt-3 grid gap-x-8 gap-y-4 text-sm leading-6 sm:grid-cols-2">
            <div className="min-w-0">
              <dt className="text-secondary">On this device</dt>
              <dd className="mt-1 text-primary">{voice.summary}</dd>
              <dd className="mt-3">
                <button
                  type="button"
                  onClick={sync.keepMine}
                  className={secondaryButton}
                >
                  Keep this one
                </button>
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-secondary">In your account</dt>
              <dd className="mt-1 text-primary">{copy.voice.summary}</dd>
              <dd className="mt-3">
                <button
                  type="button"
                  onClick={sync.keepCopy}
                  className={secondaryButton}
                >
                  Keep the account's
                </button>
              </dd>
            </div>
          </dl>
        </div>
      ) : null}
      {problem || (step === 'push' && !busy) ? (
        <div className="mt-2">
          {problem ? (
            <Notice
              action={
                <button
                  type="button"
                  onClick={sync.retry}
                  className={quietButton}
                >
                  Try again
                </button>
              }
            >
              {problem}
            </Notice>
          ) : (
            <button
              type="button"
              onClick={sync.retry}
              className={`${quietButton} -mx-2`}
            >
              Save this one in my account
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
}
