/** The owner's list of what is set up: npm run setup:check */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { checkSetup } from './setup-check.mjs';

const script = join(process.cwd(), 'scripts/setup-check.mjs');
const run = (env, ...args) =>
  new Promise((resolve) => {
    execFile(
      process.execPath,
      [script, ...args],
      // A folder without settings files, so none of anyone's own are read.
      { cwd: tmpdir(), env: { PATH: process.env.PATH, ...env } },
      (error, stdout, stderr) =>
        resolve({ code: error?.code ?? 0, text: stdout + stderr }),
    );
  });

const required = {
  GEMINI_API_KEY: 'value-of-gemini',
  KV_REST_API_URL: 'https://value-of-redis.example',
  KV_REST_API_TOKEN: 'value-of-redis-token',
  VITE_SUPABASE_URL: 'https://value-of-project.supabase.co',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_value',
  VITE_CONTACT_EMAIL: 'value-of-address@example.com',
};

const [nothing, ready] = await Promise.all([
  run({}),
  run({ ...required, RESEND_API_KEY: 'value-of-resend' }, '--production'),
]);
assert.equal(nothing.code, 1);
assert.match(nothing.text, /MISSING AI\n\s+GEMINI_API_KEY isn't set/);
assert.match(nothing.text, /off\s+Pro keys\n\s+Needs LICENSE_SECRET/);
assert.equal(ready.code, 0, ready.text);
assert.match(ready.text, /ready\s+Accounts/);
assert.match(ready.text, /PARTLY\s+Emails for team/, 'Half done is not off');
assert.ok(!/value-of|sb_publishable_/.test(ready.text), 'No value is printed');

const part = (settings, name) =>
  checkSetup((key) => settings[key]).find((entry) =>
    entry.name.startsWith(name),
  );
assert.match(
  part({ VITE_SUPABASE_ANON_KEY: 'x' }, 'Accounts').problems.join(),
  /older name/,
);
// A value copied from the example file isn't a setting.
const copied = {
  ...required,
  GEMINI_API_KEY: 'your_gemini_api_key_here',
  VITE_SUPABASE_URL: 'https://your-project-ref.supabase.co',
};
assert.deepEqual(part(copied, 'AI').problems, [
  'GEMINI_API_KEY still holds the example text',
]);
assert.deepEqual(part(copied, 'Accounts').problems, [
  'VITE_SUPABASE_URL still holds the example text',
]);
assert.deepEqual(part(required, 'Accounts').problems, []);
const claims = Buffer.from('{"role":"service_role"}').toString('base64url');
for (const key of ['sb_secret_x', `x.${claims}.x`]) {
  const { problems } = part(
    { ...required, VITE_SUPABASE_PUBLISHABLE_KEY: key },
    'Accounts',
  );
  assert.match(problems.join(), /holds a secret key/);
  assert.ok(!problems.join().includes(key));
}
assert.match(
  part(
    { RESEARCH_READER_ENABLED: 'true', RESEARCH_SIGNING_SECRET: 'short' },
    'Reading',
  ).problems.join(),
  /32 characters/,
);
assert.match(
  part({ MAIL_SITE_URL: 'https://a.example/join' }, 'Emails').problems.join(),
  /without a path/,
);

console.log('The setup check names what is missing and prints no value.');
