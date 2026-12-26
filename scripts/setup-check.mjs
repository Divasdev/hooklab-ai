/**
 * Which parts of HookLab are set up, and what is missing, by name:
 *   npm run setup:check
 *   npm run setup:check -- --production   by the rules of the real site
 *
 * Reads the settings from the environment, then .env.local, then .env. It prints
 * names and never values, and contacts nobody, so it can't tell whether a key works.
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { readSetting } from './env.mjs';

const isSecretKey = (key) => {
  if (key.startsWith('sb_secret_')) return true;
  try {
    const [, claims] = key.split('.');
    return JSON.parse(Buffer.from(claims, 'base64url')).role === 'service_role';
  } catch {
    return false;
  }
};
const siteAddress = /^https:\/\/[^/\s]+\/?$/;
/** Text copied from an example, such as your_key_here or your-domain.com. */
const isExample = (value) => /(^|[^a-z])your[-_]|placeholder/i.test(value);

/** One entry per part: what is missing or wrong, and whether launch needs it. */
export const checkSetup = (read, { isForProduction = false } = {}) => {
  const get = (name) => read(name)?.trim() ?? '';
  const isReal = (name) => Boolean(get(name)) && !isExample(get(name));
  const missing = (...names) =>
    names
      .filter((name) => !isReal(name))
      .map((name) =>
        get(name)
          ? `${name} still holds the example text`
          : `${name} isn't set`,
      );

  const usesClaude = get('AI_PROVIDER').toLowerCase() === 'claude';
  const geminiKeys = ['', '_1', '_2', '_3', '_4', '_5'].map(
    (end) => `GEMINI_API_KEY${end}`,
  );
  const hasRedis = ['UPSTASH_REDIS_REST', 'KV_REST_API'].some(
    (name) => get(`${name}_URL`) && get(`${name}_TOKEN`),
  );
  const publicSecrets = [
    'VITE_SUPABASE_PUBLISHABLE_KEY',
    'VITE_SUPABASE_ANON_KEY',
  ]
    .filter((name) => isSecretKey(get(name)))
    .map(
      (name) =>
        `${name} holds a secret key that every visitor could read. Replace that key in Supabase now`,
    );

  const mail = [
    'MAIL_PROVIDER',
    'RESEND_API_KEY',
    'MAIL_FROM',
    'MAIL_SITE_URL',
  ];
  const reader = ['RESEARCH_READER_ENABLED', 'RESEARCH_SIGNING_SECRET'];

  const parts = [
    {
      name: 'AI',
      isRequired: true,
      problems: [
        ...(geminiKeys.some(isReal) ||
        (usesClaude && isReal('ANTHROPIC_API_KEY'))
          ? []
          : missing('GEMINI_API_KEY')),
        ...(usesClaude
          ? missing('ANTHROPIC_API_KEY').map(
              (problem) => `${problem}, so Gemini is used`,
            )
          : []),
      ],
    },
    {
      name: 'Daily limits (Upstash Redis)',
      isRequired: true,
      problems: hasRedis
        ? []
        : [
            `UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN aren't set${
              isForProduction ? '' : ' (only the real site needs them)'
            }`,
          ],
    },
    {
      name: 'Accounts (Supabase)',
      isRequired: true,
      problems: [
        ...missing('VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY'),
        ...(get('VITE_SUPABASE_ANON_KEY') &&
        !get('VITE_SUPABASE_PUBLISHABLE_KEY')
          ? [
              "VITE_SUPABASE_ANON_KEY is an older name and isn't read: use VITE_SUPABASE_PUBLISHABLE_KEY",
            ]
          : []),
        ...publicSecrets,
      ],
    },
    {
      name: 'Contact address on the privacy and terms pages',
      isRequired: true,
      problems: missing('VITE_CONTACT_EMAIL'),
    },
    {
      name: 'Pro keys',
      isRequired: false,
      needs: ['LICENSE_SECRET'],
      problems: missing('LICENSE_SECRET'),
    },
    {
      name: 'Pro waitlist',
      isRequired: false,
      needs: ['PRO_WAITLIST_ENABLED=true'],
      problems:
        get('PRO_WAITLIST_ENABLED').toLowerCase() === 'true'
          ? []
          : ["PRO_WAITLIST_ENABLED isn't true"],
    },
    {
      name: 'Emails for team invitations (Resend)',
      isRequired: false,
      needs: mail,
      problems: [
        ...missing(...mail),
        ...(get('MAIL_PROVIDER') &&
        get('MAIL_PROVIDER').toLowerCase() !== 'resend'
          ? ['MAIL_PROVIDER has to be resend']
          : []),
        ...(get('MAIL_SITE_URL') && !siteAddress.test(get('MAIL_SITE_URL'))
          ? ['MAIL_SITE_URL has to be an https address without a path']
          : []),
      ],
    },
    {
      name: 'Reading web pages for research',
      isRequired: false,
      needs: reader,
      problems: [
        ...missing(...reader),
        ...(get('RESEARCH_READER_ENABLED') &&
        get('RESEARCH_READER_ENABLED') !== 'true'
          ? ["RESEARCH_READER_ENABLED isn't true"]
          : []),
        ...(get('RESEARCH_SIGNING_SECRET') &&
        get('RESEARCH_SIGNING_SECRET').length < 32
          ? ['RESEARCH_SIGNING_SECRET needs 32 characters or more']
          : []),
      ],
    },
  ];
  // An optional part is off, and not half done, while none of its settings is there.
  return parts.map((part) => ({
    ...part,
    isOff:
      !part.isRequired &&
      part.needs.every((name) => !get(name.replace(/=.*/, ''))),
  }));
};

const main = () => {
  const isForProduction = process.argv.includes('--production');
  const parts = checkSetup(readSetting, { isForProduction });

  for (const { name, isRequired, isOff, needs, problems } of parts) {
    const state =
      problems.length === 0
        ? 'ready  '
        : isOff
          ? 'off    '
          : isRequired
            ? 'MISSING'
            : 'PARTLY ';
    console.log(`${state} ${name}`);
    for (const line of isOff ? [`Needs ${needs.join(', ')}`] : problems) {
      console.log(`          ${line}`);
    }
  }

  // Selling Pro has rules of its own; npm run billing:check knows them.
  const billing = spawnSync(
    process.execPath,
    [
      fileURLToPath(new URL('./billing-check.mjs', import.meta.url)),
      ...(isForProduction ? ['--production'] : []),
    ],
    { encoding: 'utf8' },
  );
  console.log(
    `${billing.status === 0 ? 'ready  ' : 'off    '} Selling Pro (Razorpay)`,
  );
  for (const line of billing.stdout.trim().split('\n')) {
    if (line) console.log(`          ${line}`);
  }

  console.log('\nWhat each part is for, in order: docs/PHASE_8_SETUP.md');
  if (parts.some((part) => part.isRequired && part.problems.length > 0)) {
    process.exitCode = 1;
  }
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
