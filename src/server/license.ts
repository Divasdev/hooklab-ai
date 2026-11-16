import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * Pro keys are signed, not stored: `HL1-<id>-<YYYYMMDD>-<signature>`.
 * The server can check one with only LICENSE_SECRET, so the paid tier needs no
 * database. This file has no local imports so scripts can load it directly.
 */
export type LicenseCheck =
  | { ok: true; id: string; expiresAt: number }
  | {
      ok: false;
      reason: 'disabled' | 'malformed' | 'invalid' | 'expired' | 'revoked';
    };

const prefix = 'HL1';
const minSecretLength = 16;
const keyPattern = /^HL1-([a-z0-9]{6,16})-(\d{8})-([a-f0-9]{24})$/;

const sign = (secret: string, id: string, day: string): string =>
  createHmac('sha256', secret)
    .update(`${prefix}-${id}-${day}`)
    .digest('hex')
    .slice(0, 24);

const toDay = (date: Date): string =>
  date.toISOString().slice(0, 10).replace(/-/g, '');

// A key stays valid through the end of its expiry day (UTC).
const dayEnd = (day: string): number =>
  Date.UTC(
    Number(day.slice(0, 4)),
    Number(day.slice(4, 6)) - 1,
    Number(day.slice(6, 8)) + 1,
  ) - 1;

export const isLicenseSecretUsable = (secret: string | undefined): boolean =>
  typeof secret === 'string' && secret.trim().length >= minSecretLength;

export const createLicenseKey = (
  secret: string,
  options: { days: number; id?: string; now?: number },
): string => {
  if (!isLicenseSecretUsable(secret)) {
    throw new Error(
      `LICENSE_SECRET must be at least ${minSecretLength} characters.`,
    );
  }
  if (!Number.isInteger(options.days) || options.days < 1) {
    throw new Error('days must be a whole number of 1 or more.');
  }

  const id = options.id ?? randomBytes(6).toString('hex').slice(0, 10);
  if (!/^[a-z0-9]{6,16}$/.test(id)) {
    throw new Error('id must be 6-16 lowercase letters or digits.');
  }

  const expires = new Date(
    (options.now ?? Date.now()) + options.days * 86_400_000,
  );
  const day = toDay(expires);

  return `${prefix}-${id}-${day}-${sign(secret.trim(), id, day)}`;
};

export const verifyLicenseKey = (
  key: string | undefined,
  secret: string | undefined,
  options: { now?: number; revokedIds?: readonly string[] } = {},
): LicenseCheck => {
  if (!isLicenseSecretUsable(secret)) return { ok: false, reason: 'disabled' };

  const match = keyPattern.exec(key?.trim() ?? '');
  if (!match) return { ok: false, reason: 'malformed' };

  const [, id, day, signature] = match;
  const expected = Buffer.from(sign((secret as string).trim(), id, day));
  const received = Buffer.from(signature);
  if (
    expected.length !== received.length ||
    !timingSafeEqual(expected, received)
  ) {
    return { ok: false, reason: 'invalid' };
  }

  if (options.revokedIds?.includes(id)) return { ok: false, reason: 'revoked' };

  const expiresAt = dayEnd(day);
  if (!Number.isFinite(expiresAt) || expiresAt < (options.now ?? Date.now())) {
    return { ok: false, reason: 'expired' };
  }

  return { ok: true, id, expiresAt };
};

export const licenseErrorMessages: Record<
  Exclude<LicenseCheck, { ok: true }>['reason'],
  string
> = {
  disabled: 'Pro keys are not switched on yet.',
  malformed: "That doesn't look like a HookLab Pro key. Check for typos.",
  invalid: "That key isn't valid. Check for typos.",
  expired: 'That Pro key has expired.',
  revoked: 'That Pro key is no longer active.',
};
