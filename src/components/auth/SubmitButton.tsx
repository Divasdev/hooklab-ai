import { LoaderCircle } from 'lucide-react';

import { primaryButton } from '../styles';

export function SubmitButton({
  busy,
  label,
  busyLabel,
}: {
  busy: boolean;
  label: string;
  busyLabel: string;
}) {
  return (
    <button
      type="submit"
      disabled={busy}
      className={`${primaryButton} min-h-12 w-full text-base`}
    >
      {busy ? (
        <LoaderCircle size={17} className="animate-spin" aria-hidden="true" />
      ) : null}
      {busy ? busyLabel : label}
    </button>
  );
}
