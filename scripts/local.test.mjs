// "npm run dev:local" without a browser: the site, the local accounts and the
// sample AI together, and proof that none of it can be switched on elsewhere.
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { sampleKey, sampleLabel } from './local-ai.mjs';
import { mailKey, mailPath } from './local-mail.mjs';
import { startSite } from './site-with-accounts.mjs';

const quiet = ['info', 'warn', 'error'].map((name) => [name, console[name]]);
for (const [name] of quiet) console[name] = () => {};

// Real-looking settings must lose to the local ones.
process.env.GEMINI_API_KEY = 'a-real-looking-key';
process.env.GEMINI_API_KEY_2 = 'another-real-looking-key';
process.env.UPSTASH_REDIS_REST_URL = 'https://real.example.com';

const site = await startSite({ sampleAi: true, notice: true });
try {
  const { ai, supabase, url } = site;
  assert.match(
    url,
    /^http:\/\/127\.0\.0\.1:/,
    'Only this computer can open it',
  );
  assert.equal(process.env.GEMINI_API_KEY_2, '');
  assert.equal(process.env.UPSTASH_REDIS_REST_URL, '');

  const page = await (await fetch(`${url}/app`)).text();
  assert.ok(page.includes(sampleLabel), 'Every page says the AI is a sample');

  const post = async (path, body, headers = {}) => {
    const response = await fetch(`${url}/api/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
    return {
      status: response.status,
      usage: JSON.parse(response.headers.get('X-HookLab-Usage') ?? 'null'),
      body: await response.json(),
    };
  };
  const hooks = (change) => ({
    ...{ script: 'A slow weekend in Jaipur with one backpack and my mother' },
    ...{ platform: 'Instagram Reels', tone: 'Punchy', audience: 'Everyone' },
    ...{ intensity: 'Sharp', hookWindow: 5, mode: 'generate' },
    ...{ language: 'English', ...change },
  });

  // The site's own checks and limits stay in the way.
  assert.equal(
    (await post('generate-hooks', hooks({ tone: 'x' }))).status,
    400,
  );
  for (const language of ['English', 'Hinglish', 'Hindi']) {
    const { status, body, usage } = await post(
      'generate-hooks',
      hooks({ language }),
    );
    assert.equal(status, 200, language);
    assert.equal(body.hooks.length, 10);
    assert.ok(body.hooks.every(({ why }) => why.startsWith('Sample')));
    assert.equal(
      /\p{Script=Devanagari}/u.test(body.hooks[0].text),
      language === 'Hindi',
    );
    assert.equal(usage.limit, 3);
  }
  const over = await post('generate-hooks', hooks());
  assert.equal(over.status, 429, 'The daily allowance still counts');
  const licence = { 'X-HookLab-License': await site.createProKey() };
  const compare = hooks({ mode: 'compare', hookB: 'Jaipur, but slowly.' });
  assert.equal((await post('generate-hooks', compare, licence)).status, 200);
  const roast = await post('generate-hooks', hooks({ mode: 'roast' }), licence);
  assert.equal(roast.body.roast.bullets.length, 4);

  // The same question gets the same answer.
  const [first, second] = [
    await post('generate-hooks', hooks(), licence),
    await post('generate-hooks', hooks(), licence),
  ];
  assert.deepEqual(first.body, second.body);
  assert.ok(ai.requests.length > 0);

  // Nothing leaves the computer, not even with a real key.
  await assert.rejects(fetch('https://example.com/'), /never contacts/);
  await assert.rejects(
    fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/x:generateContent?key=real',
      { method: 'POST', body: '{}' },
    ),
    /never contacts/,
  );
  assert.equal(ai.blocked.length, 2);
  assert.ok(supabase.url.startsWith('http://127.0.0.1:'));
} finally {
  await site.close();
}
for (const [name, original] of quiet) console[name] = original;

// The code that ships never mentions the local tools, so there is no address,
// setting or header that could ask for them.
const shipped = (
  await Promise.all(
    ['src', 'api'].map(async (folder) =>
      (await readdir(folder, { recursive: true }))
        .filter((file) => /\.(ts|tsx)$/.test(file))
        .map((file) => join(folder, file)),
    ),
  )
).flat();
for (const file of [...shipped, 'index.html', 'vite.config.ts']) {
  const code = await readFile(file, 'utf8');
  for (const mark of [
    ...[sampleKey, sampleLabel, 'local-ai', 'supabase-local'],
    ...[mailKey, mailPath, 'local-mail'],
  ]) {
    assert.ok(!code.includes(mark), `${file} knows about "${mark}"`);
  }
}
console.log('Local mode works, stays on this computer and cannot ship.');
