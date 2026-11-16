import { randomBytes } from 'node:crypto';

import { createLicenseKey, verifyLicenseKey } from '../src/server/license.ts';
import { readSetting } from './env.mjs';

// Creates a HookLab Pro key to send to a paying customer.
//   npm run license -- --days 31
//   npm run license -- --days 365 --id priya2026
//   npm run license -- --check HL1-...
//   npm run license -- --new-secret
const args = process.argv.slice(2);
const option = (name) => {
  const index = args.indexOf(`--${name}`);
  return index === -1 ? undefined : args[index + 1];
};

if (args.includes('--new-secret')) {
  console.log(`LICENSE_SECRET=${randomBytes(32).toString('base64url')}`);
  console.log(
    '\nAdd this line to .env.local and to the Vercel project environment variables.\nChanging it later invalidates every key already issued.',
  );
  process.exit(0);
}

const secret = readSetting('LICENSE_SECRET');
if (!secret) {
  console.error(
    'LICENSE_SECRET is not set. Run `npm run license -- --new-secret` first.',
  );
  process.exit(1);
}

const keyToCheck = option('check');
if (keyToCheck) {
  const result = verifyLicenseKey(keyToCheck, secret);
  console.log(
    result.ok
      ? `Valid. Customer id ${result.id}, expires ${new Date(result.expiresAt).toISOString().slice(0, 10)}.`
      : `Not valid: ${result.reason}.`,
  );
  process.exit(result.ok ? 0 : 1);
}

try {
  const days = Number(option('days') ?? 31);
  const key = createLicenseKey(secret, { days, id: option('id') });
  const check = verifyLicenseKey(key, secret);
  console.log(key);
  console.log(
    `\nPro for ${days} days (until ${new Date(check.expiresAt).toISOString().slice(0, 10)}), customer id ${check.id}.`,
  );
  console.log(
    'The customer pastes it under "Have a Pro key?" in the app. To cancel a key early, add its customer id to REVOKED_LICENSE_IDS.',
  );
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
