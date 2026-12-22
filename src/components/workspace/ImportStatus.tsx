import type { ImportProgress, ImportResult } from '../../utils/guestImport';

const things = (count: number): string =>
  `${count} ${count === 1 ? 'item' : 'items'}`;

const describeResult = ({
  added,
  known,
  failed,
  skippedHistory,
}: ImportResult): string =>
  [
    added > 0 ? `Copied ${things(added)} into your account.` : '',
    known > 0
      ? `${things(known)} ${known === 1 ? 'was' : 'were'} already there.`
      : '',
    skippedHistory > 0
      ? `${things(skippedHistory)} of history ${skippedHistory === 1 ? 'was' : 'were'} left out, because history is switched off in Settings.`
      : '',
    failed > 0
      ? `${things(failed)} couldn't be copied. ${failed === 1 ? 'It is' : 'They are'} still in this browser, so you can try again.`
      : '',
  ]
    .filter(Boolean)
    .join(' ') || 'There was nothing new to copy.';

/** How copying the guest's work is going, or how it went. */
export function ImportStatus({
  progress,
  result,
}: {
  progress: ImportProgress | null;
  result: ImportResult | null;
}) {
  if (progress) {
    const { done, total } = progress;
    return (
      <div className="w-full max-w-sm">
        <p className="text-sm tabular-nums text-secondary">
          Copying {done} of {total}…
        </p>
        <div
          role="progressbar"
          aria-label="Copying your work"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={done}
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"
        >
          <div
            className="h-full origin-left rounded-full bg-cyan transition-transform"
            style={{ transform: `scaleX(${total ? done / total : 0})` }}
          />
        </div>
      </div>
    );
  }
  return result ? (
    <p role="status" className="text-sm leading-6 text-secondary">
      {describeResult(result)}
    </p>
  ) : null;
}
