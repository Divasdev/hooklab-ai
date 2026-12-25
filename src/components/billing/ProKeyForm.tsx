import { LoaderCircle } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';

import { useAccount } from '../../hooks/useAccount';
import { activateLicenseKey } from '../../utils/account';
import { trackEvent } from '../../utils/analytics';
import { field, fieldLabel, secondaryButton } from '../styles';

/** Where a Pro key is entered. It needs no account. */
export function ProKeyForm() {
  const { status, licenseKey } = useAccount();
  const [keyInput, setKeyInput] = useState('');
  const [checking, setChecking] = useState(false);
  const [keyError, setKeyError] = useState<string | null>(null);
  const keyId = useId();

  const activate = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (checking) return;

    setChecking(true);
    setKeyError(null);
    const result = await activateLicenseKey(keyInput);
    setChecking(false);

    if (result.ok) {
      setKeyInput('');
      trackEvent('pro_key_added');
    } else {
      setKeyError(result.error);
    }
  };

  return (
    <form onSubmit={(event) => void activate(event)} noValidate>
      <label htmlFor={keyId} className={fieldLabel}>
        Have a Pro key?
      </label>
      <div className="flex gap-2">
        <input
          id={keyId}
          type="text"
          value={keyInput}
          onChange={(event) => setKeyInput(event.target.value)}
          placeholder="HL1-…"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-invalid={keyError ? true : undefined}
          aria-describedby={
            keyError ? `${keyId}-error ${keyId}-hint` : `${keyId}-hint`
          }
          className={field}
        />
        <button
          type="submit"
          disabled={checking || keyInput.trim().length === 0}
          className={`${secondaryButton} shrink-0`}
        >
          {checking ? (
            <LoaderCircle
              size={16}
              className="animate-spin"
              aria-hidden="true"
            />
          ) : null}
          Activate
        </button>
      </div>
      <p id={`${keyId}-hint`} className="mt-2 text-sm text-secondary">
        A key works in the browser where you add it, so add it on each device.
      </p>
      {keyError ? (
        <p
          id={`${keyId}-error`}
          role="alert"
          className="mt-2 text-sm text-amber"
        >
          {keyError}
        </p>
      ) : licenseKey && status?.licenseError ? (
        <p role="alert" className="mt-2 text-sm text-amber">
          The key saved on this device stopped working: {status.licenseError}
        </p>
      ) : null}
    </form>
  );
}
