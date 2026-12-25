// Paid plans without a browser: who has Pro and until when, messages from the
// payment provider in every order, forged ones, sign-ins that aren't valid, and
// daily allowances across accounts. The site's real server code talks to the real
// migrations and to a payment provider played on this computer.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHmac, generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { build } from 'esbuild';

import {
  localBillingKey,
  localBillingSettings,
  signMessage,
  startLocalBilling,
} from './local-billing.mjs';
import { actAs, actAsServer, startSupabase } from './supabase-local.mjs';

const supabase = await startSupabase();
const { db } = supabase;

// Everything that isn't this computer is refused and remembered.
const outside = [];
const realFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (url.hostname !== '127.0.0.1') {
    outside.push(url.host);
    throw new TypeError(`Tests never contact ${url.host}`);
  }
  return realFetch(input, init);
};
const provider = await startLocalBilling();

const written = [];
for (const name of ['info', 'warn', 'error']) {
  console[name] = (...parts) => written.push(parts.join(' '));
}

const { outputFiles } = await build({
  stdin: {
    contents: [
      ...['account', 'entitlements', 'http', 'identity', 'license', 'limits'],
      ...['session', 'billing/config', 'billing/routes', 'billing/service'],
      ...['billing/razorpay', 'billing/store'],
    ]
      .map((file) => `export * from './src/server/${file}.ts';`)
      .join('\n'),
    resolveDir: process.cwd(),
    loader: 'ts',
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
});
const app = await import(
  `data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`
);

const licenseSecret = 'test-license-secret-long-enough';
const settings = {
  VITE_SUPABASE_URL: supabase.url,
  VITE_SUPABASE_PUBLISHABLE_KEY: supabase.key,
  SUPABASE_SECRET_KEY: supabase.secretKey,
  LICENSE_SECRET: licenseSecret,
  DAILY_REQUEST_BUDGET: '0',
  ...localBillingSettings,
};
for (const name of ['VERCEL', 'VERCEL_ENV', 'NODE_ENV']) {
  delete process.env[name];
}
Object.assign(process.env, settings);
const withSettings = async (change, work) => {
  Object.assign(process.env, change);
  try {
    return await work();
  } finally {
    for (const name of Object.keys(change)) delete process.env[name];
    Object.assign(process.env, settings);
  }
};

// The site's own addresses, answered by its own code.
const site = createServer(async (request, response) => {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const raw = Buffer.concat(chunks);
  if (request.url === '/api/billing-webhook') {
    const { status, reply } = await app.receiveWebhook(
      raw,
      (name) => request.headers[name] ?? null,
    );
    app.sendJson(response, status, reply);
    return;
  }
  const body = raw.length > 0 ? JSON.parse(raw) : {};
  if (request.url === '/api/billing') {
    await app.handleBillingRequest(request, response, body);
  } else if (request.url === '/api/account') {
    await app.handleAccountRequest(request, response, body);
  } else {
    await app.withQuota(body.action, request, response, async () => ({
      status: body.fail ? 502 : 200,
      payload: {},
    }));
  }
});
await new Promise((resolve) => site.listen(0, '127.0.0.1', resolve));
const siteUrl = `http://127.0.0.1:${site.address().port}`;
provider.webhookUrl = `${siteUrl}/api/billing-webhook`;

/** One browser: its cookie, and whoever is signed in. */
const openBrowser = (
  ip = `203.0.113.${1 + Math.floor(Math.random() * 250)}`,
) => {
  const browser = { cookie: '', token: null, key: null };
  const ask = async (path, body) => {
    const response = await realFetch(`${siteUrl}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': ip,
        ...(browser.cookie ? { Cookie: browser.cookie } : {}),
        ...(browser.token ? { Authorization: `Bearer ${browser.token}` } : {}),
        ...(browser.key ? { 'X-HookLab-License': browser.key } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const cookie = response.headers.get('set-cookie');
    if (cookie) browser.cookie = cookie.split(';')[0];
    return { status: response.status, body: await response.json() };
  };
  return Object.assign(browser, {
    account: async () => (await ask('/api/account')).body,
    billing: (body) => ask('/api/billing', body),
    use: (action, more) => ask('/api/ai', { action, ...more }),
    signIn: async (email) => {
      const response = await realFetch(
        `${supabase.url}/auth/v1/token?grant_type=password`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password: 'password123' }),
        },
      );
      browser.token = (await response.json()).access_token;
    },
  });
};
let people = 0;
const newPerson = async () => {
  people += 1;
  const email = `person${people}@example.com`;
  const id = await supabase.addUser(email, 'password123', 'Person');
  const browser = openBrowser();
  await browser.account();
  await browser.signIn(email);
  return Object.assign(browser, { email, id });
};
/** Someone with a payment page open, and the provider's side of it. */
const newOrder = async (plan = 'pro_monthly') => {
  const person = await newPerson();
  const { status, body } = await person.billing({ action: 'start', plan });
  assert.equal(status, 200, JSON.stringify(body));
  return { person, url: body.url, sub: provider.latest() };
};
const stateOf = async (person) =>
  (await person.billing()).body.subscriptions[0]?.state ?? null;
const planOf = async (person) => (await person.account()).plan;

const dayMs = 86_400_000;
const nowS = () => Math.floor(Date.now() / 1000);
/** The same account seen at another time. */
const planAt = async (userId, now) =>
  app.decideEntitlement(
    { subscriptions: await app.getBillingStore().access(userId) },
    app.getRules(process.env, now),
  );

// --- Who has Pro: the rules by themselves -------------------------------------
{
  const now = Date.UTC(2026, 11, 25);
  const rules = { now, graceDays: 3, production: false };
  const standing = (change) => ({
    ...{ mode: 'test', status: 'active', refunded: false },
    ...{ paidUntil: now + dayMs, ...change },
  });
  const past = { paidUntil: now - dayMs };
  const cases = [
    [{}, 'active', now + dayMs],
    [past, 'active', now + 2 * dayMs],
    [{ paidUntil: now - 3 * dayMs }, 'stopped', null],
    [{ ...past, status: 'pending' }, 'retrying', now + 2 * dayMs],
    [{ paidUntil: now - 4 * dayMs, status: 'pending' }, 'stopped', null],
    [{ ...past, status: 'halted' }, 'stopped', null],
    [{ status: 'paused' }, 'paused', now + dayMs],
    [{ ...past, status: 'paused' }, 'stopped', null],
    [{ status: 'cancelled' }, 'ending', now + dayMs],
    [{ ...past, status: 'cancelled' }, 'ended', null],
    [{ status: 'completed' }, 'ending', now + dayMs],
    [{ ...past, status: 'completed' }, 'ended', null],
    [{ paidUntil: null, status: 'created' }, 'unpaid', null],
    [{ paidUntil: null, status: 'authenticated' }, 'unpaid', null],
    [{ paidUntil: null, status: 'active' }, 'unpaid', null],
    [{ paidUntil: null, status: 'expired' }, 'ended', null],
    // Given back: no days of grace on top.
    [{ ...past, refunded: true }, 'stopped', null],
    [{ paidUntil: null, refunded: true }, 'stopped', null],
  ];
  for (const [change, state, until] of cases) {
    const label = JSON.stringify(change);
    assert.equal(app.subscriptionState(standing(change), rules), state, label);
    assert.equal(app.proUntil(standing(change), rules), until, label);
  }
  // The last millisecond that was paid for counts, the next one doesn't.
  const edge = standing({ status: 'cancelled', paidUntil: now });
  assert.equal(app.proUntil(edge, { ...rules, now: now - 1 }), now);
  assert.equal(app.proUntil(edge, rules), null);

  const decide = (input, change) =>
    app.decideEntitlement(input, { ...rules, ...change });
  assert.deepEqual(decide({}), { plan: 'free', source: 'free', until: null });
  // A key goes first; when it is over, the subscription takes its place.
  const both = { keyExpiresAt: now + 5, subscriptions: [standing({})] };
  assert.equal(decide(both).source, 'key');
  assert.equal(
    decide({ ...both, keyExpiresAt: now - 5 }).source,
    'subscription',
  );
  assert.equal(
    decide({
      subscriptions: [standing(past), standing({ paidUntil: now + 9 * dayMs })],
    }).until,
    now + 9 * dayMs,
    'The one that lasts longest counts',
  );
  // A test payment is worth nothing on the real site.
  const real = { production: true };
  assert.equal(decide({ subscriptions: [standing({})] }, real).plan, 'free');
  const live = standing({ mode: 'live' });
  assert.equal(decide({ subscriptions: [live] }, real).plan, 'pro');
}

// --- Settings: closed unless everything is there --------------------------------
{
  const config = (change = {}) =>
    app.getBillingConfig({ ...settings, ...change });
  assert.deepEqual(config().problems, []);
  assert.equal(config().open, true);
  assert.equal(config().mode, 'test');

  const nothing = app.getBillingConfig({});
  assert.equal(nothing.open, false);
  assert.equal(nothing.provider, null);
  assert.deepEqual(nothing.prices, [], 'No price is made up');
  for (const name of [
    ...['SUPABASE_SECRET_KEY', 'RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET'],
    ...['RAZORPAY_WEBHOOK_SECRET', 'VITE_SUPABASE_URL'],
  ]) {
    const without = config({ [name]: ' ' });
    assert.equal(without.open, false, name);
    assert.ok(without.problems.includes(`${name} is not set`), name);
  }

  // Live keys do nothing at all without the switch, and only "true" is on.
  const liveKeys = { RAZORPAY_KEY_ID: 'rzp_live_abc' };
  for (const value of [undefined, '', '1', 'yes', 'TRUE', 'false']) {
    const live = config({ ...liveKeys, ALLOW_LIVE_PAYMENTS: value });
    assert.equal(live.open, false, `ALLOW_LIVE_PAYMENTS=${value}`);
    assert.equal(live.provider, null, 'Nothing can even be sent');
  }
  const allowed = config({ ...liveKeys, ALLOW_LIVE_PAYMENTS: 'true' });
  assert.equal(allowed.open, true);
  assert.equal(allowed.mode, 'live');
  assert.equal(allowed.provider.mode, 'live');
  for (const place of [
    { VERCEL_ENV: 'production' },
    { NODE_ENV: 'production' },
    { VERCEL: '1' },
  ]) {
    const test = config({ ...place, ALLOW_LIVE_PAYMENTS: 'true' });
    assert.equal(test.open, false, 'Test keys are refused on the real site');
    assert.equal(test.provider, null);
  }
  assert.equal(
    config({ VERCEL_ENV: 'preview', NODE_ENV: 'production' }).open,
    true,
  );

  const yearlyOnly = config({ RAZORPAY_PLAN_MONTHLY: '' });
  assert.deepEqual(
    yearlyOnly.offers.map(({ plan }) => plan),
    ['pro_yearly'],
  );
  assert.equal(yearlyOnly.open, false, 'A price that nobody can pay is a slip');
  const oneOnly = config({
    RAZORPAY_PLAN_YEARLY: '',
    BILLING_YEARLY_AMOUNT: '',
  });
  assert.equal(oneOnly.open, true, 'One plan is enough');
  for (const amount of ['199.00', '-5', '0', '₹199', '1e3']) {
    const wrong = config({ BILLING_MONTHLY_AMOUNT: amount });
    assert.equal(wrong.open, false, amount);
    assert.ok(!wrong.prices.some(({ plan }) => plan === 'pro_monthly'));
  }
  assert.equal(app.getGraceDays({}), 3);
  assert.equal(app.getGraceDays({ BILLING_GRACE_DAYS: '0' }), 0);
  assert.equal(app.getGraceDays({ BILLING_GRACE_DAYS: '400' }), 3);

  const secrets = [
    ...[settings.RAZORPAY_KEY_SECRET, settings.RAZORPAY_WEBHOOK_SECRET],
    settings.SUPABASE_SECRET_KEY,
  ];
  const texts = JSON.stringify([
    config({ ...liveKeys }).problems,
    config({ BILLING_MONTHLY_AMOUNT: 'x' }).problems,
  ]);
  for (const secret of secrets) assert.ok(!texts.includes(secret));
}

// --- The owner's checklist: npm run billing:check --------------------------------
{
  const check = (env, ...args) =>
    new Promise((resolve) => {
      execFile(
        process.execPath,
        [join(process.cwd(), 'scripts/billing-check.mjs'), ...args],
        // A folder without settings files, so none of anyone's own are read.
        { cwd: tmpdir(), env: { PATH: process.env.PATH, ...env } },
        (error, stdout, stderr) =>
          resolve({ code: error?.code ?? 0, text: stdout + stderr }),
      );
    });
  const [nothing, ready, real] = await Promise.all([
    check({}),
    check(settings),
    check(settings, '--production'),
  ]);
  assert.equal(nothing.code, 1);
  assert.match(nothing.text, /- RAZORPAY_KEY_SECRET is not set/);
  assert.equal(ready.code, 0, ready.text);
  assert.match(ready.text, /test mode/);
  assert.equal(real.code, 1);
  assert.match(real.text, /test keys are not accepted on the production site/);
  for (const { text } of [nothing, ready, real]) {
    for (const name of [
      'SUPABASE_SECRET_KEY',
      'RAZORPAY_KEY_ID',
      'RAZORPAY_KEY_SECRET',
      'RAZORPAY_WEBHOOK_SECRET',
    ]) {
      assert.ok(!text.includes(settings[name]), `${name} is not printed`);
    }
  }
}

// --- Who is signed in ------------------------------------------------------------
{
  const encode = (value) =>
    Buffer.from(JSON.stringify(value)).toString('base64url');
  const elliptic = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const other = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const publish = ({ publicKey }, kid, alg) => ({
    ...publicKey.export({ format: 'jwk' }),
    ...{ kid, alg, key_ops: ['verify'] },
  });
  const userId = randomUUID();
  const seen = [];
  let failing = false;
  let known = true;
  const service = createServer((request, response) => {
    seen.push(request.url);
    const reply = (status, value) => {
      response.writeHead(status, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify(value));
    };
    if (failing) reply(503, {});
    else if (request.url.endsWith('jwks.json')) {
      reply(200, {
        keys: [publish(elliptic, 'one', 'ES256'), publish(rsa, 'two', 'RS256')],
      });
    } else reply(known ? 200 : 403, { id: userId });
  });
  await new Promise((resolve) => service.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${service.address().port}`;
  const env = { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: 'pk' };

  const claims = (change) => ({
    ...{ sub: userId, role: 'authenticated', aud: 'authenticated' },
    ...{ iss: `${url}/auth/v1`, exp: nowS() + 3600, ...change },
  });
  const token = (header, body, signer) => {
    const text = `${encode({ typ: 'JWT', ...header })}.${encode(body)}`;
    return `${text}.${signer(Buffer.from(text)).toString('base64url')}`;
  };
  const by =
    ({ privateKey }) =>
    (data) =>
      sign('sha256', data, { key: privateKey, dsaEncoding: 'ieee-p1363' });
  const check = (value, options) =>
    app.checkSession(
      { headers: value ? { authorization: `Bearer ${value}` } : {} },
      { env, ...options },
    );
  const one = { alg: 'ES256', kid: 'one' };
  const valid = token(one, claims(), by(elliptic));
  const yes = { ok: true, userId };
  const no = { ok: false, reason: 'invalid' };

  assert.deepEqual(await check(null), { ok: false, reason: 'none' });
  assert.deepEqual(await check(valid), yes);
  assert.deepEqual(
    await check(token({ alg: 'RS256', kid: 'two' }, claims(), by(rsa))),
    yes,
  );
  assert.deepEqual(seen, ['/auth/v1/.well-known/jwks.json'], 'Asked once');

  const publicText = elliptic.publicKey.export({ type: 'spki', format: 'pem' });
  const withSecret = (secret) => (data) =>
    createHmac('sha256', secret).update(data).digest();
  known = false;
  const forged = {
    'signed by someone else': token(one, claims(), by(other)),
    'another person written in': [
      valid.split('.')[0],
      encode(claims({ sub: randomUUID() })),
      valid.split('.')[2],
    ].join('.'),
    'no signature': token({ alg: 'none' }, claims(), () => Buffer.alloc(0)),
    'the public key used as a secret': token(
      { alg: 'HS256', kid: 'one' },
      claims(),
      withSecret(publicText),
    ),
    'the wrong kind of key': token(
      { alg: 'RS256', kid: 'one' },
      claims(),
      by(rsa),
    ),
    'a real signature under another name': token(
      { alg: 'RS256', kid: 'one' },
      claims(),
      by(elliptic),
    ),
    expired: token(one, claims({ exp: nowS() - 1 }), by(elliptic)),
    'not valid yet': token(one, claims({ nbf: nowS() + 900 }), by(elliptic)),
    'from another project': token(
      one,
      claims({ iss: 'https://other.supabase.co/auth/v1' }),
      by(elliptic),
    ),
    'a server key': token(one, claims({ role: 'service_role' }), by(elliptic)),
    'not a person': token(one, claims({ sub: 'admin' }), by(elliptic)),
    'an unknown key': token({ ...one, kid: 'x' }, claims(), by(other)),
    nonsense: 'a.b.c',
    'not a token': 'hello',
  };
  for (const [label, value] of Object.entries(forged)) {
    assert.deepEqual(await check(value), no, label);
    assert.deepEqual(await check(value, { strict: true }), no, label);
  }
  // Signed out a minute ago: the signature still fits, the service knows better.
  assert.deepEqual(await check(valid, { strict: true }), no);
  known = true;
  assert.deepEqual(await check(valid, { strict: true }), yes);

  // Older projects share a secret, which only the service itself has.
  const older = token({ alg: 'HS256' }, claims(), withSecret('x'));
  seen.length = 0;
  assert.deepEqual(await check(older), yes);
  assert.deepEqual(await check(older), yes);
  assert.deepEqual(seen, ['/auth/v1/user'], 'The answer holds for a minute');
  const later = Date.now() + 61_000;
  assert.deepEqual(await check(older, { now: later }), yes);
  assert.equal(seen.length, 2);
  // The answer is about one person: it must be the one in the token.
  const swapped = token(
    { alg: 'HS256' },
    claims({ sub: randomUUID() }),
    withSecret('x'),
  );
  assert.deepEqual(await check(swapped), no);

  failing = true;
  const away = { ok: false, reason: 'unreachable' };
  assert.deepEqual(await check(valid), yes, 'The published key is known');
  assert.deepEqual(await check(valid, { strict: true }), away);
  const fresh = token({ alg: 'HS256' }, claims({ n: 1 }), withSecret('x'));
  assert.deepEqual(await check(fresh), away);
  assert.deepEqual(
    await check(valid, { env: {} }),
    { ok: false, reason: 'none' },
    'A site without accounts has nobody signed in',
  );
  service.closeAllConnections();
  service.close();
}

// --- What a guest and a stranger can do -------------------------------------------
{
  const guest = openBrowser();
  const { status, body } = await guest.billing();
  assert.equal(status, 200);
  assert.equal(body.open, true);
  assert.deepEqual(body.prices, [
    { plan: 'pro_monthly', amount: 12_300, currency: 'INR' },
    { plan: 'pro_yearly', amount: 123_000, currency: 'INR' },
  ]);
  assert.deepEqual([body.subscriptions, body.payments], [[], []]);
  const start = { action: 'start', plan: 'pro_monthly' };
  assert.equal((await guest.billing(start)).body.code, 'session');
  // Naming an account isn't being it.
  const person = await newPerson();
  const claim = { ...start, userId: person.id, user_id: person.id };
  assert.equal((await guest.billing(claim)).status, 401);
  guest.token = `${person.token.slice(0, -4)}AAAA`;
  assert.equal((await guest.billing(start)).status, 401);
  assert.equal((await guest.billing()).status, 401);
  assert.equal((await guest.use('generate')).body.code, 'session');
  assert.equal((await guest.account()).plan, 'free', 'The page still works');

  const { rows } = await db.query('select 1 from billing_subscriptions');
  assert.equal(rows.length, 0, 'None of that left a trace');
  assert.deepEqual(provider.requests, []);
  assert.equal((await person.billing({ action: 'start' })).status, 400);
  assert.equal((await person.billing({ action: 'give-me-pro' })).status, 400);
}

// --- From the plan page to Pro -----------------------------------------------------
{
  const { person, url, sub } = await newOrder();
  assert.equal(url, `${provider.url}/pay/${sub.id}`);
  assert.deepEqual(
    provider.requests.splice(0),
    ['GET /v1/plans/plan_LocalMonthly', 'POST /v1/subscriptions'],
    'The price is compared before anyone pays',
  );
  assert.equal(await planOf(person), 'free');
  assert.equal(await stateOf(person), 'unpaid');

  // Coming back from the payment page proves nothing, whatever is sent along.
  await (await realFetch(url)).text();
  for (const body of [
    { action: 'success', razorpay_payment_id: 'pay_1', plan: 'pro' },
    { action: 'start', plan: 'pro_monthly', status: 'active', paid: true },
  ]) {
    await person.billing(body);
    assert.equal(await planOf(person), 'free');
  }
  assert.equal(
    provider.subscriptions.size,
    1,
    'Asking again gives the same payment page',
  );

  await provider.charge(sub.id);
  const { body } = await person.billing();
  assert.equal(body.subscriptions.length, 1);
  const [mine] = body.subscriptions;
  assert.equal(mine.state, 'active');
  assert.equal(mine.renewsAt, sub.current_end * 1000);
  assert.equal(mine.proUntil, sub.current_end * 1000);
  assert.equal(mine.checkoutUrl, null);
  assert.equal(body.payments.length, 1);
  assert.equal(body.payments[0].status, 'paid');
  const status = await person.account();
  assert.equal(status.plan, 'pro');
  assert.equal(status.proSource, 'subscription');
  assert.equal(status.usage.voice.limit, 10);
  assert.equal((await person.use('voice')).status, 200, 'Pro-only works');
  const again = await person.billing({ action: 'start', plan: 'pro_yearly' });
  assert.equal(again.body.code, 'already_subscribed');

  // Only for them: another account, and a guest in the same browser, have none.
  const stranger = await newPerson();
  assert.equal(await planOf(stranger), 'free');
  assert.deepEqual((await stranger.billing()).body.payments, []);
  const theirToken = person.token;
  person.token = null;
  assert.equal((await person.account()).plan, 'free');
  assert.equal((await person.use('voice')).body.code, 'pro_only');
  person.token = theirToken;

  // The same message again, under its own id and under a new one.
  const charged = provider.sent.find(
    ({ event }) => event === 'subscription.charged',
  );
  const before = (await person.billing()).body;
  for (const id of [charged.id, 'evt_new', '', 'x'.repeat(5000)]) {
    const message = { ...charged, id };
    if (!id) delete message.id;
    await provider.deliver(message);
    assert.equal(message.reply.outcome, 'duplicate');
  }
  assert.deepEqual((await person.billing()).body, before);
  assert.equal(await stateOf(stranger), null);

  // Renewal: one more period, counted from the end of the last.
  const firstEnd = sub.current_end;
  await provider.charge(sub.id);
  const renewed = (await person.billing()).body;
  assert.equal(renewed.subscriptions[0].renewsAt, sub.current_end * 1000);
  assert.ok(sub.current_end > firstEnd);
  assert.equal(renewed.payments.length, 2);
}

// --- Messages nobody should believe -------------------------------------------------
{
  const { person, sub } = await newOrder();
  provider.holdMessages = true;
  await provider.charge(sub.id);
  provider.holdMessages = false;
  const [, , charged] = provider.held.splice(0);
  const deliver = async (change) => {
    const { status, reply } = await provider.deliver({ ...charged, ...change });
    return [status, reply.outcome];
  };
  const secret = settings.RAZORPAY_WEBHOOK_SECRET;
  const bad = [401, 'signature'];
  assert.deepEqual(await deliver({ signature: '' }), bad);
  assert.deepEqual(await deliver({ signature: 'nonsense' }), bad);
  assert.deepEqual(await deliver({ signature: '0'.repeat(64) }), bad);
  assert.deepEqual(
    await deliver({ signature: signMessage(charged.body, `${secret}x`) }),
    bad,
  );
  assert.deepEqual(
    await deliver({ signature: signMessage(charged.body, '') }),
    bad,
    'Signed with an empty secret',
  );
  assert.deepEqual(
    await deliver({ body: charged.body.replace('12300', '12301') }),
    bad,
    'One changed digit',
  );
  assert.deepEqual(
    await deliver({ body: `${charged.body} ` }),
    bad,
    'The signature covers the bytes, not the meaning',
  );
  const signed = (body) => ({ body, signature: signMessage(body) });
  assert.deepEqual(await deliver(signed('not json')), [200, 'not_json']);
  assert.deepEqual(await deliver(signed('{}')), [200, 'format']);
  assert.deepEqual(await deliver(signed('x'.repeat(300_000))), [
    413,
    'too_large',
  ]);
  assert.equal(await planOf(person), 'free', 'None of it gave Pro');

  await withSettings({ RAZORPAY_WEBHOOK_SECRET: '' }, async () =>
    assert.deepEqual(await deliver({}), [503, 'not_set_up']),
  );
  // The database is away: say no, so that it comes again.
  supabase.failing.add('billing_apply');
  assert.deepEqual(await deliver({}), [503, 'not_saved']);
  supabase.failing.clear();
  // While the secret is being changed, messages signed with the old one count.
  await withSettings(
    {
      RAZORPAY_WEBHOOK_SECRET: 'the-new-secret',
      RAZORPAY_WEBHOOK_SECRET_PREVIOUS: secret,
    },
    async () => assert.deepEqual(await deliver({}), [200, 'applied']),
  );
  assert.equal(await planOf(person), 'pro', 'The real one did');

  // Razorpay sends other things too; they are noted and change nothing.
  const other = JSON.stringify({
    ...{ event: 'payment.captured', payload: {}, created_at: nowS() },
  });
  assert.deepEqual(await deliver({ ...signed(other), id: 'evt_other' }), [
    200,
    'ignored',
  ]);
}

// --- Money that doesn't fit ----------------------------------------------------------
{
  const wrongMoney = [
    { amount: 100 },
    { amount: 12_299 },
    { currency: 'USD' },
    { amount: 1_230_000 },
  ];
  for (const change of wrongMoney) {
    const { person, sub } = await newOrder();
    await provider.charge(sub.id, { change });
    assert.equal(await planOf(person), 'free', JSON.stringify(change));
    const { payments } = (await person.billing()).body;
    assert.equal(payments[0].status, 'mismatch', 'It is shown, not hidden');
  }
  // Paid, but for another plan than the one that was agreed.
  const { person, sub } = await newOrder('pro_yearly');
  sub.plan_id = 'plan_LocalMonthly';
  await provider.charge(sub.id, { change: { amount: 123_000 } });
  assert.equal(await planOf(person), 'free');
  // Only authorised, or failed: no money arrived.
  for (const status of ['authorized', 'failed', 'created']) {
    const order = await newOrder();
    await provider.charge(order.sub.id, { change: { status } });
    assert.equal(await planOf(order.person), 'free', status);
  }
  // Only "charged" tells about new money. Other messages may repeat a payment.
  const early = await newOrder();
  const month = 30 * 86_400;
  const from = nowS();
  const payment = {
    ...{ id: 'pay_early', amount: 12_300, currency: 'INR' },
    ...{ status: 'captured', captured: true, amount_refunded: 0 },
    created_at: from,
  };
  const during = (start, status) => ({
    ...{ id: early.sub.id, plan_id: early.sub.plan_id, status },
    ...{ current_start: start, current_end: start + month },
  });
  const tell = (event, subscription) =>
    provider.send(event, { subscription, payment });
  await tell('subscription.activated', during(from, 'active'));
  assert.equal(await planOf(early.person), 'free', 'Not charged yet');
  await tell('subscription.charged', during(from, 'active'));
  const { paidUntil } = await stateOf(early.person);
  assert.equal(await planOf(early.person), 'pro');
  await tell('subscription.pending', during(from + month, 'pending'));
  assert.equal((await stateOf(early.person)).paidUntil, paidUntil);
  // Someone else's subscription in the same Razorpay account.
  const strange = await provider.send('subscription.charged', {
    subscription: {
      ...{ id: 'sub_strange', plan_id: 'plan_LocalMonthly', status: 'active' },
      notes: { hooklab_checkout: randomUUID() },
    },
  });
  assert.deepEqual(
    [strange.status, strange.reply.outcome],
    [200, 'unknown_subscription'],
  );
  assert.ok(written.some((line) => line.includes('sub_strange')));

  // The page and Razorpay disagree about the price: nobody gets to pay.
  provider.plans.plan_LocalMonthly.amount = 99_900;
  const buyer = await newPerson();
  const order = { action: 'start', plan: 'pro_monthly' };
  await withSettings({ BILLING_MONTHLY_AMOUNT: '12400' }, async () => {
    const refused = await buyer.billing(order);
    assert.equal(refused.body.code, 'not_possible');
  });
  assert.ok(written.some((line) => line.includes('12400 INR a month')));
  provider.plans.plan_LocalMonthly.amount = 12_300;
  provider.plans.plan_LocalMonthly.period = 'weekly';
  await withSettings({ BILLING_CURRENCY: 'usd' }, async () =>
    assert.equal((await buyer.billing(order)).body.code, 'not_possible'),
  );
  provider.plans.plan_LocalMonthly.period = 'monthly';
}

// --- Every order of messages gives the same result ------------------------------------
{
  const orders = (list) =>
    list.length < 2
      ? [list]
      : list.flatMap((item, index) =>
          orders(list.toSpliced(index, 1)).map((rest) => [item, ...rest]),
        );
  const start = Date.now() - 40 * dayMs;
  const monthMs = 30 * dayMs;
  const second = 1000;
  let made = 0;
  /** What the server would make of these messages, for a new subscription. */
  const outcomeOf = async (messages) => {
    made += 1;
    const ref = `sub_order${made}`;
    const userId = await supabase.addUser(`order${made}@example.com`, 'x', '');
    return actAsServer(db, async (tx) => {
      const { rows } = await tx.query(
        `select billing_start($1, 'razorpay', 'test', 'pro_monthly',
                              'plan_LocalMonthly', 12300, 'INR') as made`,
        [userId],
      );
      await tx.query(`select billing_attach($1, $2, $3, 'https://x', now())`, [
        ...[userId, rows[0].made.id, ref],
      ]);
      for (const [index, message] of messages.entries()) {
        const mark = `${made}-${index}`;
        const event = {
          ...{ provider: 'razorpay', id: `evt_${mark}`, kind: 'test' },
          hash: Buffer.from(mark.padEnd(32)).toString('hex'),
          ...(message.refund
            ? {}
            : { subscriptionRef: ref, planRef: 'plan_LocalMonthly' }),
          ...message,
        };
        if (event.payment) {
          event.payment = { ...event.payment, ref: `${ref}_${message.pay}` };
        }
        if (event.refund) {
          event.refund = {
            ...event.refund,
            paymentRef: `${ref}_${message.pay}`,
          };
        }
        await tx.query('select billing_apply($1)', [event]);
      }
      const { rows: after } = await tx.query(
        `select (value - 'id') as standing
         from jsonb_array_elements(billing_access($1))`,
        [userId],
      );
      return after[0]?.standing ?? null;
    });
  };
  const at = (time, status, more = {}) => ({
    at: start + time,
    status,
    ...more,
  });
  const paid = (pay, from, change = {}) => ({
    pay,
    payment: {
      ...{ amount: 12_300, currency: 'INR', state: 'captured', refunded: 0 },
      ...{ periodStart: start + from, periodEnd: start + from + monthMs },
      ...{ at: start + from, ...change },
    },
  });
  const refund = (pay, time, amount) => ({
    ...{ at: start + time, pay, refund: { amount } },
  });
  const stories = {
    'first payment': [
      at(0, 'authenticated'),
      at(second, 'active'),
      at(second, 'active', paid('one', 0)),
    ],
    'a failed renewal that works on the second try': [
      at(second, 'active', paid('one', 0)),
      at(monthMs, 'pending', paid('two', monthMs, { state: 'failed' })),
      at(monthMs + dayMs, 'active', paid('three', monthMs)),
      at(monthMs + dayMs, 'active'),
    ],
    'renewal fails for good': [
      at(second, 'active', paid('one', 0)),
      at(monthMs, 'pending'),
      at(monthMs + dayMs, 'pending'),
      at(monthMs + 3 * dayMs, 'halted'),
    ],
    'cancelled after paying': [
      at(second, 'active', paid('one', 0)),
      at(dayMs, 'cancelled', { endedAt: start + dayMs }),
      at(second, 'active'),
    ],
    'a word from later, after the end': [
      at(second, 'active', paid('one', 0)),
      at(dayMs, 'cancelled', { endedAt: start + dayMs }),
      at(2 * dayMs, 'active'),
    ],
    'renewed, then given back in two parts': [
      at(second, 'active', paid('one', 0)),
      at(monthMs, 'active', paid('two', monthMs)),
      refund('two', monthMs + dayMs, 6_000),
      refund('two', monthMs + 2 * dayMs, 12_300),
    ],
    'given back and cancelled in the same second': [
      at(second, 'active', paid('one', 0)),
      refund('one', dayMs, 12_300),
      at(dayMs, 'cancelled'),
      at(dayMs, 'active'),
    ],
  };
  const expected = {
    'first payment': ['active', monthMs, false],
    'a failed renewal that works on the second try': [
      ...['active', 2 * monthMs, false],
    ],
    'renewal fails for good': ['halted', monthMs, false],
    'cancelled after paying': ['cancelled', monthMs, false],
    'a word from later, after the end': ['cancelled', monthMs, false],
    'renewed, then given back in two parts': ['active', monthMs, true],
    'given back and cancelled in the same second': ['cancelled', null, true],
  };
  for (const [name, messages] of Object.entries(stories)) {
    const [status, until, refunded] = expected[name];
    for (const [index, order] of orders(messages).entries()) {
      assert.deepEqual(
        await outcomeOf(order),
        {
          ...{ mode: 'test', plan: 'pro_monthly', status, refunded },
          paidUntil: until === null ? null : start + until,
        },
        `${name}, order ${index + 1}`,
      );
    }
  }
}

// --- A renewal that fails, days of grace, and what follows ------------------------------
{
  const start = nowS() - 30 * 86_400 - 3600;
  const { person, sub } = await newOrder();
  await provider.charge(sub.id, { at: start });
  const paidUntil = (start + 30 * 86_400) * 1000;
  // The paid month ended an hour ago and nothing has been heard yet.
  assert.equal(await planOf(person), 'pro');
  await provider.failRenewal(sub.id);
  assert.equal(await stateOf(person), 'retrying');
  const { body } = await person.billing();
  assert.equal(body.subscriptions[0].proUntil, paidUntil + 3 * dayMs);
  assert.equal(body.payments[0].status, 'failed');
  assert.equal(
    (await planAt(person.id, paidUntil + 3 * dayMs - 1)).plan,
    'pro',
  );
  assert.equal((await planAt(person.id, paidUntil + 3 * dayMs)).plan, 'free');
  await withSettings({ BILLING_GRACE_DAYS: '0' }, async () =>
    assert.equal(await planOf(person), 'free', 'The owner decides how long'),
  );

  await provider.failRenewal(sub.id, { halt: true });
  assert.equal(await stateOf(person), 'stopped');
  assert.equal(await planOf(person), 'free');
  assert.equal((await person.use('voice')).body.code, 'pro_only');
  const again = await person.billing({ action: 'start', plan: 'pro_monthly' });
  assert.equal(
    again.body.code,
    'already_subscribed',
    'Two subscriptions would both charge once the card works again',
  );
  // They pay with another card after all.
  sub.current_end = start + 30 * 86_400;
  // Messages carry whole seconds; nobody pays in the second the last try failed.
  await provider.charge(sub.id, { at: nowS() + 1 });
  assert.equal(await planOf(person), 'pro');
  assert.equal(await stateOf(person), 'active');
}

// --- Cancelling ------------------------------------------------------------------------
{
  const { person, sub } = await newOrder();
  await provider.charge(sub.id);
  const [{ id, proUntil }] = (await person.billing()).body.subscriptions;
  const cancel = { action: 'cancel', id };

  const stranger = await newPerson();
  assert.equal((await stranger.billing(cancel)).body.code, 'not_found');
  assert.equal(
    (await stranger.billing({ action: 'check', id })).body.code,
    'not_found',
  );
  assert.equal(sub.status, 'active');
  provider.down = true;
  assert.equal((await person.billing(cancel)).body.code, 'provider');
  assert.equal(
    await stateOf(person),
    'active',
    'Not cancelled, and it says so',
  );
  provider.down = false;

  // The page knows at once, even while the message is still on its way.
  provider.holdMessages = true;
  const { status, body } = await person.billing(cancel);
  assert.equal(status, 200);
  assert.equal(body.subscriptions[0].state, 'ending');
  assert.equal(body.subscriptions[0].proUntil, proUntil);
  assert.equal(body.subscriptions[0].renewsAt, null);
  provider.holdMessages = false;
  await provider.release();
  assert.equal(await stateOf(person), 'ending');
  assert.equal(await planOf(person), 'pro', 'What was paid for stays');
  assert.equal(
    (await planAt(person.id, proUntil)).plan,
    'free',
    'Then it ends',
  );
  assert.equal((await person.billing(cancel)).status, 200, 'Twice is fine');
  const early = await person.billing({ action: 'start', plan: 'pro_monthly' });
  assert.equal(early.body.code, 'already_subscribed', 'No paying twice');

  // Cancelled there, but the answer got lost: asking again finds it done.
  const lost = await newOrder();
  await provider.charge(lost.sub.id);
  provider.holdMessages = true;
  await provider.end(lost.sub.id);
  provider.held.length = 0;
  provider.holdMessages = false;
  const [mine] = (await lost.person.billing()).body.subscriptions;
  assert.equal(mine.state, 'active');
  const done = await lost.person.billing({ action: 'cancel', id: mine.id });
  assert.equal(done.body.subscriptions[0].state, 'ending');

  // Selling is closed again: those who have a subscription can still leave.
  const closing = await newOrder();
  await provider.charge(closing.sub.id);
  await withSettings(
    { BILLING_MONTHLY_AMOUNT: '', BILLING_YEARLY_AMOUNT: '' },
    async () => {
      const [{ id: theirs }] = (await closing.person.billing()).body
        .subscriptions;
      const left = await closing.person.billing({
        ...{ action: 'cancel', id: theirs },
      });
      assert.equal(left.status, 200);
      assert.equal(left.body.open, false);
      assert.deepEqual(left.body.prices, []);
    },
  );
  assert.equal(closing.sub.status, 'cancelled');
}

// --- Refunds, the end, and pages nobody paid on -----------------------------------------
{
  const { person, sub } = await newOrder();
  const first = await provider.charge(sub.id);
  await provider.refund(first.id, 5_000);
  assert.equal(
    await planOf(person),
    'pro',
    'A part given back changes nothing',
  );
  await provider.refund(first.id);
  assert.equal(await planOf(person), 'free', 'All of it ends Pro');
  const { body } = await person.billing();
  assert.equal(body.subscriptions[0].state, 'stopped');
  assert.equal(body.subscriptions[0].refunded, true);
  assert.equal(body.payments[0].refunded, 12_300);

  // Refunded before the payment itself was heard of.
  const early = await newOrder();
  provider.holdMessages = true;
  const payment = await provider.charge(early.sub.id);
  await provider.refund(payment.id);
  provider.holdMessages = false;
  await provider.release((messages) => messages.toReversed());
  assert.equal(await planOf(early.person), 'free');

  for (const status of ['completed', 'expired']) {
    const last = await newOrder();
    if (status === 'completed') await provider.charge(last.sub.id);
    await provider.end(last.sub.id, status);
    assert.equal(
      await planOf(last.person),
      status === 'completed' ? 'pro' : 'free',
      status,
    );
    assert.equal(
      await stateOf(last.person),
      status === 'completed' ? 'ending' : null,
    );
  }

  // Changing from the monthly to the yearly page closes the first one.
  const picky = await newOrder();
  const yearly = { action: 'start', plan: 'pro_yearly' };
  assert.equal((await picky.person.billing(yearly)).status, 200);
  assert.equal(picky.sub.status, 'cancelled');
  assert.equal(provider.latest().plan_id, 'plan_LocalYearly');
  const shown = (await picky.person.billing()).body.subscriptions;
  assert.deepEqual(
    shown.map(({ plan, state }) => [plan, state]),
    [['pro_yearly', 'unpaid']],
  );
  // But not when it was paid a moment ago and we hadn't heard.
  const quick = await newOrder();
  provider.holdMessages = true;
  await provider.charge(quick.sub.id);
  const refused = await quick.person.billing(yearly);
  assert.equal(refused.body.code, 'already_subscribed');
  assert.equal(quick.sub.status, 'active', 'What was paid is not cancelled');
  assert.equal(await planOf(quick.person), 'pro');
  provider.holdMessages = false;
  const { length } = provider.held;
  assert.equal((await provider.release()).length, length);
  assert.equal(await stateOf(quick.person), 'active');

  // Ten payment pages a day are enough for anyone.
  const busy = await newPerson();
  for (let turn = 0; turn < 10; turn += 1) {
    const plan = turn % 2 ? 'pro_yearly' : 'pro_monthly';
    assert.equal((await busy.billing({ action: 'start', plan })).status, 200);
  }
  const eleventh = await busy.billing({ action: 'start', plan: 'pro_monthly' });
  assert.equal(eleventh.body.code, 'too_many_checkouts');
}

// --- Messages that never arrive ------------------------------------------------------------
{
  const { person, sub } = await newOrder();
  provider.holdMessages = true;
  await provider.charge(sub.id);
  const lost = provider.held.splice(0);
  provider.holdMessages = false;
  assert.equal(await planOf(person), 'free');
  const [{ id }] = (await person.billing()).body.subscriptions;
  const checked = await person.billing({ action: 'check', id });
  assert.equal(checked.body.subscriptions[0].state, 'active');
  assert.equal(await planOf(person), 'pro', 'The server asked Razorpay itself');
  const soon = await person.billing({ action: 'check', id });
  assert.equal(soon.body.code, 'checked_just_now');
  // They turn up after all, and the payment is still counted once.
  for (const message of lost) await provider.deliver(message);
  assert.equal((await person.billing()).body.payments.length, 1);
  assert.equal(await stateOf(person), 'active');

  // Paying, seen by a check before anything was paid, isn't held up by it.
  const waiting = await newOrder();
  const [unpaid] = (await waiting.person.billing()).body.subscriptions;
  await waiting.person.billing({ action: 'check', id: unpaid.id });
  assert.equal(await stateOf(waiting.person), 'unpaid');
  await provider.charge(waiting.sub.id);
  assert.equal(await stateOf(waiting.person), 'active');

  // Razorpay made the subscription, but our own note of it failed.
  const unlucky = await newPerson();
  supabase.failing.add('billing_attach');
  const start = { action: 'start', plan: 'pro_monthly' };
  assert.equal((await unlucky.billing(start)).body.code, 'unavailable');
  supabase.failing.clear();
  await provider.charge(provider.latest().id);
  assert.equal(await planOf(unlucky), 'pro', 'Found by the id we gave it');
}

// --- One allowance per day, whoever is signed in ---------------------------------------------
{
  const { person: asha, email } = await (async () => {
    const person = await newPerson();
    return { person, email: person.email };
  })();
  const { token } = asha;
  const other = await newPerson();
  const works = async (browser, action = 'generate') =>
    (await browser.use(action)).status === 200;
  const left = async (browser, action = 'generate') => {
    const { used, limit } = (await browser.account()).usage[action];
    return limit - used;
  };
  const wait = () =>
    // Past the limit per minute, which isn't what this is about.
    void (Date.now = (
      (now) => () =>
        now() + 60_000
    )(Date.now));
  const realNow = Date.now;

  // As a guest, then signed in, then as someone else, then as a guest again.
  asha.token = null;
  assert.ok(await works(asha));
  asha.token = token;
  assert.equal(await left(asha), 2, 'Signing in keeps the count');
  assert.ok(await works(asha));
  asha.token = other.token;
  assert.equal(await left(asha), 1, 'So does another account');
  assert.ok(await works(asha));
  for (const who of [null, token, other.token, null]) {
    asha.token = who;
    assert.equal(await left(asha), 0);
    const { status, body } = await asha.use('generate');
    assert.deepEqual([status, body.code], [429, 'daily_limit']);
  }
  // The same account on a second device: it has used two.
  const phone = openBrowser();
  await phone.account();
  await phone.signIn(email);
  assert.equal(await left(phone), 2);
  assert.ok(await works(phone));
  assert.ok(await works(phone));
  assert.ok(!(await works(phone)), 'Accounts are counted on every device');
  phone.token = null;
  assert.equal(await left(phone), 1, 'This browser has used two itself');

  // A request that fails is given back on both sides.
  const careful = await newPerson();
  await careful.use('expand', { fail: true });
  assert.equal(await left(careful, 'expand'), 2);
  careful.token = null;
  assert.equal(await left(careful, 'expand'), 2);

  // Whatever people do in one browser, it never gets more than one allowance.
  wait();
  const shared = openBrowser();
  await shared.account();
  const accounts = [null, token, other.token, careful.token];
  let given = 0;
  for (let turn = 0; turn < 40; turn += 1) {
    if (turn % 7 === 6) wait();
    shared.token = accounts[(turn * 7 + (turn >> 2)) % accounts.length];
    if (await works(shared, 'rewrite')) given += 1;
  }
  assert.equal(given, 5);

  // Paying lifts the limit at once and is counted for the account only.
  wait();
  const { person: payer, sub } = await newOrder();
  for (let turn = 0; turn < 3; turn += 1) assert.ok(await works(payer));
  assert.ok(!(await works(payer)));
  Date.now = realNow;
  await provider.charge(sub.id);
  wait();
  wait();
  assert.equal(await left(payer), 97, 'What was used today still counts');
  assert.ok(await works(payer));
  payer.token = null;
  assert.equal(await left(payer), 0, 'Signing out gives no free ones on top');
  Date.now = realNow;

  // Two people behind one connection don't touch each other's allowance.
  const [one, two] = [openBrowser('198.51.100.9'), openBrowser('198.51.100.9')];
  for (const browser of [one, two]) await browser.account();
  await one.use('ideas');
  assert.equal(await left(one, 'ideas'), 2);
  assert.equal(await left(two, 'ideas'), 3);
}

// --- Pro keys work as before -------------------------------------------------------------------
{
  const key = app.createLicenseKey(licenseSecret, { days: 5, id: 'keyholder' });
  const guest = openBrowser();
  guest.key = key;
  const calls = supabase.requests.length;
  const status = await guest.account();
  assert.equal(status.plan, 'pro');
  assert.equal(status.proSource, 'key');
  assert.ok(status.licenseExpiresAt > Date.now());
  assert.equal((await guest.use('plan')).status, 200);

  // Signed in with a key: the key decides, and nothing has to be looked up.
  const person = await newPerson();
  person.key = key;
  const before = supabase.requests.length;
  supabase.failing.add('/');
  assert.equal((await person.account()).usage.plan.used, 1, 'The same counter');
  assert.equal((await person.use('plan')).status, 200);
  supabase.failing.clear();
  assert.equal(supabase.requests.length, before);
  person.key = null;
  assert.equal((await person.account()).plan, 'free');
  assert.equal((await person.account()).usage.generate.used, 0);

  person.key = 'HL1-wrong';
  const wrong = await person.account();
  assert.equal(wrong.plan, 'free');
  assert.match(wrong.licenseError, /Pro key/);
  assert.ok(calls <= before);

  // Without any of the new settings everything is as it was.
  await withSettings(
    Object.fromEntries(
      Object.keys(settings)
        .filter((name) => !/LICENSE|BUDGET/.test(name))
        .map((name) => [name, '']),
    ),
    async () => {
      const visitor = openBrowser();
      assert.equal((await visitor.account()).billingOpen, false);
      visitor.key = key;
      assert.equal((await visitor.use('plan')).status, 200);
      const { body } = await visitor.billing();
      assert.deepEqual(body, {
        ...{ open: false, mode: null, prices: [] },
        ...{ subscriptions: [], payments: [] },
      });
    },
  );
}

// --- When something doesn't answer ----------------------------------------------------------------
{
  const { person, sub } = await newOrder();
  await provider.charge(sub.id);
  supabase.failing.add('billing_access');
  const status = await person.account();
  assert.equal(status.plan, 'free');
  assert.equal(status.planUnsure, true, 'Not "you have no Pro"');
  const { status: code, body } = await person.use('voice');
  assert.equal(code, 503, 'Not "this is a Pro feature"');
  assert.notEqual(body.code, 'pro_only');
  assert.equal((await person.use('ask')).status, 200, 'The free part goes on');
  supabase.failing.clear();
  assert.equal(await planOf(person), 'pro');

  supabase.failing.add('billing_overview');
  assert.equal((await person.billing()).body.code, 'unavailable');
  supabase.failing.clear();
  supabase.failing.add('/auth/v1/user');
  assert.equal(
    (await person.billing({ action: 'start', plan: 'pro_monthly' })).status,
    503,
  );
  supabase.failing.clear();
}

// --- The database's own rules ------------------------------------------------------------------------
{
  const { person, sub } = await newOrder();
  await provider.charge(sub.id);
  const stranger = await newPerson();
  const own = ['customers', 'subscriptions', 'payments'].map(
    (name) => `billing_${name}`,
  );
  const as = (userId, sql, values) =>
    actAs(db, userId, (tx) => tx.query(sql, values));
  const refused = (promise, label) =>
    assert.rejects(promise, { code: '42501' }, label);
  for (const table of own) {
    const { rows } = await as(person.id, `select user_id from ${table}`);
    assert.equal(rows.length, 1, `Their own ${table}`);
    const theirs = await as(stranger.id, `select 1 from ${table}`);
    assert.equal(theirs.rows.length, 0, `Nobody else's ${table}`);
    await refused(as(null, `select 1 from ${table}`), `A guest and ${table}`);
  }
  for (const table of [...own, 'billing_events']) {
    const { rows } = await db.query(
      `select relrowsecurity as protected from pg_class where relname = $1`,
      [table],
    );
    assert.equal(rows[0].protected, true, table);
    for (const [who, run] of [
      ['its owner', (sql) => as(person.id, sql)],
      ['a guest', (sql) => as(null, sql)],
      ['the server key', (sql) => actAsServer(db, (tx) => tx.query(sql))],
    ]) {
      const column = table === 'billing_events' ? 'outcome' : 'provider';
      await refused(run(`update ${table} set ${column} = 'x'`), who);
      await refused(run(`delete from ${table}`), who);
      await refused(run(`insert into ${table} default values`), who);
    }
  }
  await refused(as(person.id, 'select 1 from billing_events'), 'Events');

  // The functions are for the server. Everything else gets a refusal.
  const { rows: functions } = await db.query(
    `select p.oid::regprocedure::text as name, p.prosecdef as definer,
            has_function_privilege('anon', p.oid, 'execute') as guest,
            has_function_privilege('authenticated', p.oid, 'execute') as person,
            has_function_privilege('service_role', p.oid, 'execute') as server
     from pg_proc p where p.pronamespace = 'public'::regnamespace
       and p.proname like 'billing_%'`,
  );
  assert.equal(functions.length, 7);
  for (const { name, ...rights } of functions) {
    assert.deepEqual(
      rights,
      { definer: true, guest: false, person: false, server: true },
      name,
    );
  }
  await refused(
    as(person.id, 'select billing_access($1)', [stranger.id]),
    'Asking about someone else',
  );
  // As the browser would: the address exists, but not for this key.
  const response = await realFetch(
    `${supabase.url}/rest/v1/rpc/billing_apply`,
    {
      method: 'POST',
      headers: {
        ...{ apikey: supabase.key, 'Content-Type': 'application/json' },
        Authorization: `Bearer ${person.token}`,
      },
      body: JSON.stringify({ p_event: { provider: 'razorpay' } }),
    },
  );
  assert.equal(response.status, 403);

  // An account that is still being charged can't just disappear.
  const remove = () =>
    db.query('delete from auth.users where id = $1', [person.id]);
  await assert.rejects(remove(), /subscription_running/);
  const [{ id }] = (await person.billing()).body.subscriptions;
  await person.billing({ action: 'cancel', id });
  await remove();
  const { rows: kept } = await db.query(
    `select p.user_id, p.amount from billing_payments p
     join billing_subscriptions s on s.id = p.subscription_id
     where s.provider_ref = $1`,
    [sub.id],
  );
  assert.deepEqual(kept, [{ user_id: null, amount: 12_300 }]);
  await provider.refund(sub.invoices[0].payment_id);
  assert.equal(provider.sent.at(-1).reply.outcome, 'applied');
}

// --- What is kept and what is written down --------------------------------------------------------------
{
  const { rows } = await db.query(
    `select (select json_agg(e)::text from billing_events e) as events,
            (select json_agg(p)::text from billing_payments p) as payments,
            (select json_agg(s)::text from billing_subscriptions s) as subs`,
  );
  const everything = Object.values(rows[0]).join() + written.join('\n');
  for (const personal of ['payer@example.com', '+910000000000']) {
    assert.ok(!everything.includes(personal), `${personal} is not kept`);
  }
  const logs = written.join('\n');
  for (const secret of [
    ...[settings.RAZORPAY_KEY_SECRET, settings.RAZORPAY_WEBHOOK_SECRET],
    ...[settings.SUPABASE_SECRET_KEY, 'person1@example.com', 'eyJ'],
  ]) {
    assert.ok(!logs.includes(secret), 'No secret and no person in the log');
  }
  assert.ok(localBillingKey.startsWith('rzp_test_'));
  assert.deepEqual(outside, [], 'Nothing outside was contacted');
  assert.equal(provider.held.length, 0);
}

site.closeAllConnections();
site.close();
await provider.close();
await supabase.close();
console.log(
  'Entitlements, settings, sessions, webhooks in every order, refunds, cancelling, allowances across accounts and database rules for paid plans passed.',
);
