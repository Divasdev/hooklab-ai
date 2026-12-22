import assert from 'node:assert/strict';
import { build } from 'esbuild';

// Daily allowances, the service-wide budget and Pro keys. Nothing here calls
// the AI model or the network. Redis responses are mocked at the HTTP boundary.
const load = async (file) => {
  const result = await build({
    entryPoints: [file],
    bundle: true,
    platform: 'node',
    format: 'esm',
    write: false,
  });
  return import(
    `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`
  );
};

const {
  createMemoryStore,
  getDailyBudget,
  getDefaultStore,
  getPlanBudget,
  isWaitlistOpen,
  nextResetAt,
  normalizeEmail,
  readUsage,
  reserve,
  resolveVisitor,
  saveWaitlistEmail,
  sharedNetworkFactor,
} = await load('src/server/limits.ts');
const { createLicenseKey, verifyLicenseKey } = await load(
  'src/server/license.ts',
);
const { planLimits } = await load('src/types/plans.ts');
assert.deepEqual(planLimits.free, {
  generate: 3,
  rewrite: 5,
  expand: 2,
  ideas: 3,
  ask: 15,
  voice: 0,
  plan: 0,
});
assert.deepEqual(planLimits.pro, {
  generate: 100,
  rewrite: 200,
  expand: 100,
  ideas: 40,
  ask: 200,
  voice: 10,
  plan: 10,
});

const secret = 'test-secret-that-is-long-enough';
const now = Date.UTC(2026, 10, 16, 12, 0, 0);
const minute = 60_000;
const originalWarn = console.warn;
console.warn = () => {};

// --- Pro keys -------------------------------------------------------------
const key = createLicenseKey(secret, { days: 30, id: 'creator01', now });
assert.match(key, /^HL1-creator01-20261216-[a-f0-9]{24}$/);
const valid = verifyLicenseKey(key, secret, { now });
assert.equal(valid.ok, true);
assert.equal(valid.id, 'creator01');
assert.equal(verifyLicenseKey(` ${key} `, secret, { now }).ok, true);
assert.deepEqual(
  verifyLicenseKey(key, 'another-secret-that-is-long', { now }),
  {
    ok: false,
    reason: 'invalid',
  },
);
assert.equal(
  verifyLicenseKey(key.replace('20261216', '20301216'), secret, { now }).reason,
  'invalid',
  'Extending the expiry breaks the signature',
);
assert.equal(
  verifyLicenseKey(key, secret, { now: now + 31 * 86_400_000 }).reason,
  'expired',
);
assert.equal(
  verifyLicenseKey(key, secret, { now, revokedIds: ['creator01'] }).reason,
  'revoked',
);
assert.equal(
  verifyLicenseKey('not-a-key', secret, { now }).reason,
  'malformed',
);
assert.equal(verifyLicenseKey(key, undefined, { now }).reason, 'disabled');
assert.equal(verifyLicenseKey(key, 'short', { now }).reason, 'disabled');
assert.throws(() => createLicenseKey('short', { days: 30 }));
assert.throws(() => createLicenseKey(secret, { days: 0 }));

// --- Visitors -------------------------------------------------------------
const env = { LICENSE_SECRET: secret, DAILY_REQUEST_BUDGET: '0' };
const free = resolveVisitor({ ip: '203.0.113.9' }, env, now);
assert.equal(free.plan, 'free');
assert.ok(!free.id.includes('203.0.113.9'), 'Raw IPs never reach the store');
assert.notEqual(free.id, resolveVisitor({ ip: '203.0.113.10' }, env, now).id);
const pro = resolveVisitor({ ip: '203.0.113.9', licenseKey: key }, env, now);
assert.equal(pro.plan, 'pro');
assert.equal(pro.id, 'pro_creator01');
const rejected = resolveVisitor(
  { ip: '203.0.113.9', licenseKey: 'HL1-nope' },
  env,
  now,
);
assert.equal(rejected.plan, 'free');
assert.equal(rejected.id, free.id);
assert.match(rejected.licenseError, /Pro key/);

// --- Daily allowance ------------------------------------------------------
// Each request lands in its own minute so the burst limit stays out of the way.
{
  const store = createMemoryStore(() => now);
  const limit = planLimits.free.generate;
  for (let i = 0; i < limit; i += 1) {
    const reservation = await reserve('generate', free, {
      env,
      store,
      now: now + i * minute,
    });
    assert.equal(reservation.ok, true);
    assert.equal(reservation.usage.used, i + 1);
    assert.equal(reservation.usage.limit, limit);
    assert.equal(reservation.usage.resetAt, nextResetAt(now));
    await reservation.release(200);
  }
  const denied = await reserve('generate', free, {
    env,
    store,
    now: now + limit * minute,
  });
  assert.equal(denied.ok, false);
  assert.equal(denied.code, 'daily_limit');
  assert.equal(denied.usage.used, limit);

  // Other actions and other visitors have their own allowance.
  assert.equal(
    (await reserve('rewrite', free, { env, store, now: now + 20 * minute })).ok,
    true,
  );
  const other = resolveVisitor({ ip: '203.0.113.10' }, env, now);
  assert.equal(
    (await reserve('generate', other, { env, store, now })).ok,
    true,
  );

  // A Pro key lifts the same person's limit.
  assert.equal(
    (await reserve('generate', pro, { env, store, now: now + 21 * minute })).ok,
    true,
  );

  const { usage } = await readUsage(free, { env, store, now });
  assert.deepEqual(usage.generate, { used: limit, limit });
  assert.deepEqual(usage.rewrite, { used: 1, limit: planLimits.free.rewrite });

  // The allowance comes back the next UTC day.
  assert.equal(
    (await reserve('generate', free, { env, store, now: now + 86_400_000 })).ok,
    true,
  );
}

// --- Failed requests are refunded ------------------------------------------
{
  const store = createMemoryStore(() => now);
  const failed = await reserve('generate', free, { env, store, now });
  await failed.release(502);
  const invalid = await reserve('generate', free, { env, store, now });
  await invalid.release(400);
  const validRequest = await reserve('generate', free, { env, store, now });
  await validRequest.release(200);
  await invalid.release(400);
  const { usage } = await readUsage(free, { env, store, now });
  assert.equal(
    usage.generate.used,
    1,
    'A reservation can be refunded only once',
  );
}

for (const [action, limit] of Object.entries(planLimits.free)) {
  const store = createMemoryStore(() => now);
  if (limit === 0) {
    // Pro only: turned away before the store, the budget or the model is used.
    const denied = await reserve(action, free, {
      env,
      now,
      store: { claim: () => assert.fail('The store must not be touched') },
    });
    assert.equal(denied.code, 'pro_only');
    assert.equal((await reserve(action, pro, { env, store, now })).ok, true);
    continue;
  }
  // The per-minute limit is checked on its own below.
  if (limit >= 8) continue;
  const results = await Promise.all(
    Array.from({ length: limit + 1 }, () =>
      reserve(action, free, { env, store, now }),
    ),
  );
  assert.equal(results.filter((r) => r.ok).length, limit);
  assert.equal(results.find((r) => !r.ok).code, 'daily_limit');
  assert.equal(
    (await readUsage(free, { env, store, now })).usage[action].used,
    limit,
  );
}

// --- People who share one connection ---------------------------------------
{
  const store = createMemoryStore(() => now);
  const person = (n) =>
    resolveVisitor(
      { ip: '198.51.100.7', browserId: String(n).padStart(32, '0') },
      env,
      now,
    );
  const use = (visitor, minutes = 0) =>
    reserve('expand', visitor, { env, store, now: now + minutes * minute });

  assert.notEqual(person(1).id, person(2).id);
  assert.equal(person(1).network, person(2).network);
  assert.ok(!person(1).id.includes('0000'), 'The cookie value is hashed too');

  // The first person using everything leaves the second one untouched.
  for (let i = 0; i < planLimits.free.expand; i += 1) {
    assert.equal((await use(person(1))).ok, true);
  }
  assert.equal((await use(person(1))).code, 'daily_limit');
  assert.equal((await use(person(2))).ok, true);

  // Clearing the cookie over and over stops at the connection's own limit.
  let accepted = planLimits.free.expand + 1;
  for (let n = 3; n < 100; n += 1) {
    const result = await use(person(n));
    if (!result.ok) {
      assert.equal(result.code, 'shared_network');
      break;
    }
    accepted += 1;
  }
  assert.equal(accepted, planLimits.free.expand * sharedNetworkFactor);
  assert.equal(
    (await readUsage(person(99), { env, store, now })).usage.expand.used,
    0,
    'Being turned away by the connection limit costs nothing',
  );

  // Pro is not held back by the network it happens to be on.
  assert.equal(pro.network, undefined);
  assert.equal((await use(pro)).ok, true);

  // A failed request gives the connection its place back too.
  const second = createMemoryStore(() => now);
  const failing = await reserve('expand', person(1), {
    env,
    store: second,
    now,
  });
  await failing.release(502);
  const day = new Date(now).toISOString().slice(0, 10);
  assert.deepEqual(
    await second.get([`hl:n:${day}:expand:${person(1).network}`]),
    [0],
  );
}

// --- Free use can't take the budget Pro customers paid for ------------------
{
  const store = createMemoryStore(() => now);
  const budgetEnv = { ...env, DAILY_REQUEST_BUDGET: '10' };
  assert.equal(getPlanBudget(budgetEnv, 'free'), 8);
  assert.equal(getPlanBudget(budgetEnv, 'pro'), 10);
  assert.equal(getPlanBudget({ DAILY_REQUEST_BUDGET: '10' }, 'free'), 10);
  assert.equal(getPlanBudget(env, 'free'), 0, '0 still means no cap');
  const results = [];
  for (let n = 0; n < 9; n += 1) {
    const visitor = resolveVisitor({ ip: `198.51.100.${n}` }, budgetEnv, now);
    results.push(
      await reserve('generate', visitor, { env: budgetEnv, store, now }),
    );
  }
  assert.equal(results.filter((result) => result.ok).length, 8);
  assert.equal(results[8].code, 'busy');
  const paid = { env: budgetEnv, store, now };
  assert.equal((await reserve('generate', pro, paid)).ok, true);
  assert.equal((await reserve('generate', pro, paid)).ok, true);
  assert.equal((await reserve('generate', pro, paid)).code, 'busy');
}

// --- Burst limit ----------------------------------------------------------
{
  const store = createMemoryStore(() => now);
  const results = [];
  for (let i = 0; i < 10; i += 1) {
    const action = i < 5 ? 'rewrite' : i < 8 ? 'generate' : 'expand';
    results.push(await reserve(action, free, { env, store, now }));
  }
  assert.equal(results.filter((result) => result.ok).length, 8);
  assert.equal(results[9].code, 'slow_down');
  assert.equal(
    (await reserve('expand', free, { env, store, now: now + minute })).ok,
    true,
    'The burst window clears after a minute',
  );
}

// --- Service-wide daily budget ---------------------------------------------
{
  const store = createMemoryStore(() => now);
  const budgetEnv = { ...env, DAILY_REQUEST_BUDGET: '3' };
  const visitors = ['a', 'b', 'c', 'd'].map((ip) =>
    resolveVisitor({ ip }, budgetEnv, now),
  );
  for (const visitor of visitors.slice(0, 3)) {
    const reservation = await reserve('generate', visitor, {
      env: budgetEnv,
      store,
      now,
    });
    assert.equal(reservation.ok, true);
    await reservation.release(200);
  }
  const overBudget = await reserve('generate', visitors[3], {
    env: budgetEnv,
    store,
    now,
  });
  assert.equal(overBudget.code, 'busy');
  const { usage } = await readUsage(visitors[3], {
    env: budgetEnv,
    store,
    now,
  });
  assert.equal(usage.generate.used, 0, 'A busy service does not charge anyone');

  // A request that reached the model still counts against the budget when it
  // fails; one rejected as invalid input does not.
  const second = createMemoryStore(() => now);
  const upstream = await reserve('generate', visitors[0], {
    env: budgetEnv,
    store: second,
    now,
  });
  assert.ok(await upstream.reserveAttempt());
  await upstream.release(400);
  const invalid = await reserve('generate', visitors[1], {
    env: budgetEnv,
    store: second,
    now,
  });
  await invalid.release(400);
  for (const visitor of visitors.slice(0, 2)) {
    assert.equal(
      (
        await reserve('generate', visitor, {
          env: budgetEnv,
          store: second,
          now,
        })
      ).ok,
      true,
    );
  }
  assert.equal(
    (
      await reserve('generate', visitors[2], {
        env: budgetEnv,
        store: second,
        now,
      })
    ).code,
    'busy',
  );
}
{
  const store = createMemoryStore(() => now);
  const opts = { env: { DAILY_REQUEST_BUDGET: '2' }, store, now };
  const first = await reserve('generate', free, opts);
  assert.ok(await first.reserveAttempt());
  assert.ok(await first.reserveAttempt());
  assert.equal(
    await first.reserveAttempt(),
    false,
    'Retry blocked at site budget',
  );
  await first.release(502);
  assert.equal((await readUsage(free, opts)).usage.generate.used, 0);
  assert.equal((await reserve('rewrite', pro, opts)).code, 'busy');
}
assert.equal(getDailyBudget({}), 1000);
assert.equal(getDailyBudget({ DAILY_REQUEST_BUDGET: '250' }), 250);
assert.equal(getDailyBudget({ DAILY_REQUEST_BUDGET: '0' }), 0);
assert.equal(getDailyBudget({ DAILY_REQUEST_BUDGET: 'lots' }), 1000);
assert.equal(getDailyBudget({ DAILY_REQUEST_BUDGET: '0.5' }), 1000);

assert.throws(
  () => getDefaultStore({ VERCEL_ENV: 'production' }),
  /shared quota/,
);
assert.throws(
  () =>
    getDefaultStore({ NODE_ENV: 'production', KV_REST_API_URL: 'https://x' }),
  /shared quota/,
);
assert.doesNotThrow(() =>
  getDefaultStore({ VERCEL_ENV: 'preview', NODE_ENV: 'production' }),
);

// --- Waitlist -------------------------------------------------------------
assert.equal(normalizeEmail('  Creator@Example.COM '), 'creator@example.com');
assert.equal(normalizeEmail('not-an-email'), null);
assert.equal(normalizeEmail('a@b'), null);
assert.equal(normalizeEmail(42), null);
assert.equal(isWaitlistOpen({}), false);
assert.equal(
  isWaitlistOpen({ KV_REST_API_URL: 'https://x', KV_REST_API_TOKEN: 't' }),
  false,
);
assert.equal(
  isWaitlistOpen({
    KV_REST_API_URL: 'https://x',
    KV_REST_API_TOKEN: 't',
    PRO_WAITLIST_ENABLED: 'true',
  }),
  true,
);
assert.equal(
  await saveWaitlistEmail('a@example.com', 'test', { env: {} }),
  'closed',
);

const originalFetch = globalThis.fetch;
const originalEnv = process.env;
try {
  const commands = [];
  globalThis.fetch = async (url, init) => {
    assert.equal(String(url), 'https://redis.example/pipeline');
    assert.equal(init.headers.Authorization, 'Bearer token');
    const batch = JSON.parse(init.body);
    commands.push(...batch);
    return new Response(JSON.stringify(batch.map(() => ({ result: 1 }))));
  };
  const redisEnv = {
    PRO_WAITLIST_ENABLED: 'true',
    UPSTASH_REDIS_REST_URL: 'https://redis.example/',
    UPSTASH_REDIS_REST_TOKEN: 'token',
  };
  assert.equal(
    await saveWaitlistEmail('a@example.com', 'pricing', { env: redisEnv, now }),
    'saved',
  );
  assert.deepEqual(commands[0], [
    'SADD',
    'hl:waitlist:emails',
    'a@example.com',
  ]);
  assert.equal(commands[1][0], 'RPUSH');
  assert.deepEqual(JSON.parse(commands[1][2]), {
    email: 'a@example.com',
    source: 'pricing',
    at: '2026-11-16T12:00:00.000Z',
  });

  globalThis.fetch = async () => new Response('down', { status: 500 });
  assert.equal(
    await saveWaitlistEmail('a@example.com', 'pricing', { env: redisEnv }),
    'failed',
  );

  // Production must never grant new allowances or report empty usage when
  // Redis is missing, offline, or returns a malformed response.
  const { withQuota, usageHeader } = await load('src/server/http.ts');
  const { handleAccountRequest } = await load('src/server/account.ts');
  const request = {
    method: 'GET',
    headers: { 'x-forwarded-for': '203.0.113.5' },
  };
  const events = [];
  const mockResponse = () => ({
    headers: {},
    setHeader(name, value) {
      this.headers[name] = value;
    },
    removeHeader(name) {
      delete this.headers[name];
    },
    end(value) {
      this.body = JSON.parse(value);
      events.push('end');
    },
  });
  const blocked = async (status) => {
    const response = mockResponse();
    await withQuota('generate', request, response, async () =>
      assert.fail('Unexpected Gemini call'),
    );
    assert.equal(response.statusCode, status);
    assert.equal(response.headers[usageHeader], undefined);
    return response;
  };
  process.env = { VERCEL_ENV: 'production' };
  assert.equal((await blocked(503)).headers['Retry-After'], '30');
  Object.assign(process.env, redisEnv);
  for (const reply of [
    () => new Response('offline', { status: 500 }),
    () => Response.json([{ error: 'Redis failed' }]),
    () => Response.json([{ result: [] }]),
    () => Response.json([]),
    () => {
      throw new Error('timeout');
    },
  ]) {
    globalThis.fetch = async () => reply();
    await blocked(503);
    const response = mockResponse();
    await handleAccountRequest(request, response);
    assert.equal(response.statusCode, 503);
    assert.equal(response.body.usage, undefined);
  }
  globalThis.fetch = async () => Response.json([{ result: 'daily_limit' }]);
  const denied = await blocked(429);
  assert.equal(denied.body.usage.used, 3);
  assert.equal(denied.body.code, 'daily_limit');

  for (const streamed of [false, true]) {
    events.length = 0;
    globalThis.fetch = async (_, init) => {
      const [[command, script, keyCount]] = JSON.parse(init.body);
      assert.equal(command, 'EVAL');
      if (script.includes('DECR')) {
        await new Promise((resolve) => setTimeout(resolve, 1));
        events.push('refunded');
        assert.equal(keyCount, streamed ? 2 : 3);
      } else {
        events.push('reserved');
      }
      return Response.json([{ result: 1 }]);
    };
    const response = mockResponse();
    const status = streamed ? 502 : 400;
    await withQuota('generate', request, response, async (reserveAttempt) => {
      if (streamed) assert.ok(await reserveAttempt());
      return { status, streamed, payload: { error: 'failed' } };
    });
    assert.deepEqual(events, ['reserved', 'refunded', 'end']);
    assert.equal(streamed ? response.body.status : response.statusCode, status);
    assert.equal(response.headers[usageHeader], undefined);
  }

  // A new browser gets a random id once; a returning one keeps it.
  globalThis.fetch = async () => Response.json([{ result: 1 }]);
  const visit = async (headers) => {
    const response = mockResponse();
    let visitor;
    await withQuota(
      'generate',
      { method: 'POST', headers: { ...request.headers, ...headers } },
      response,
      async (_reserve, who) => {
        visitor = who;
        return { status: 200, payload: {} };
      },
    );
    return { visitor, cookie: response.headers['Set-Cookie'] };
  };
  const first = await visit({ 'x-forwarded-proto': 'https' });
  assert.match(
    first.cookie,
    /^hl_id=[a-f0-9]{32}; Path=\/; Max-Age=\d+; HttpOnly; SameSite=Lax; Secure$/,
  );
  assert.equal(first.visitor.id, first.visitor.network);
  const cookie = `other=1; ${first.cookie.split(';')[0]}`;
  const again = await visit({ cookie });
  assert.equal(again.cookie, undefined);
  assert.match(again.visitor.id, /^b_/);
  assert.equal((await visit({ cookie })).visitor.id, again.visitor.id);
  assert.match(
    (await visit({ cookie: 'hl_id=forged' })).cookie,
    /^hl_id=/,
    'A malformed id is replaced',
  );
  assert.ok(!(await visit({})).cookie.includes('Secure'), 'Works on http too');

  // Pro-only actions tell the app to show the Pro page, not a limit message.
  const proOnly = mockResponse();
  await withQuota('plan', request, proOnly, async () =>
    assert.fail('Unexpected AI call'),
  );
  assert.equal(proOnly.statusCode, 403);
  assert.equal(proOnly.body.code, 'pro_only');

  // --- Anonymous counts -----------------------------------------------------
  const sent = [];
  let seenToday = 1;
  globalThis.fetch = async (_, init) => {
    const batch = JSON.parse(init.body);
    sent.push(...batch);
    return Response.json(batch.map(() => ({ result: seenToday })));
  };
  const track = async (body, headers = { cookie }) => {
    sent.length = 0;
    const response = mockResponse();
    await handleAccountRequest(
      { method: 'POST', headers: { ...request.headers, ...headers } },
      response,
      { action: 'event', ...body },
    );
    return response.statusCode;
  };
  assert.equal(await track({ event: 'setup_done', detail: 'travel' }), 200);
  const keys = () => sent.map(([command, key]) => `${command} ${key}`);
  assert.ok(keys().some((key) => /INCR hl:e:[\d-]+:setup_done$/.test(key)));
  assert.ok(keys().some((key) => /:setup_done:travel$/.test(key)));
  assert.ok(keys().some((key) => /SADD hl:u:[\d-]+:active/.test(key)));
  assert.ok(!keys().some((key) => key.endsWith(':value')));
  assert.equal(await track({ event: 'hook_posted', detail: 'my script' }), 200);
  assert.ok(!JSON.stringify(sent).includes('my script'), 'No free text stored');
  assert.ok(keys().some((key) => key.endsWith(':value')));
  assert.equal(await track({ event: 'hook_posted' }, {}), 200);
  assert.ok(!keys().some((key) => key.startsWith('SADD')));
  assert.equal(await track({ event: 'password' }), 400);
  assert.equal(sent.length, 0);
  seenToday = 201;
  assert.equal(await track({ event: 'hook_copied' }), 200);
  assert.equal(sent.length, 2, 'One browser cannot flood the counts');
  globalThis.fetch = async () => {
    throw new Error('offline');
  };
  assert.equal(await track({ event: 'hook_copied' }), 200);

  // --- Uptime check -----------------------------------------------------------
  const { handleHealthRequest } = await load('src/server/health.ts');
  const health = async (healthEnv) => {
    const response = mockResponse();
    await handleHealthRequest(request, response, healthEnv);
    return [response.statusCode, response.body];
  };
  const live = { ...redisEnv, GEMINI_API_KEY: 'k', VERCEL_ENV: 'production' };
  assert.deepEqual(await health(live), [
    503,
    { ok: false, ai: true, limits: false },
  ]);
  globalThis.fetch = async () => Response.json([{ result: 'PONG' }]);
  assert.deepEqual(await health(live), [
    200,
    { ok: true, ai: true, limits: true },
  ]);
  assert.equal((await health({ ...live, GEMINI_API_KEY: '' }))[0], 503);
  assert.equal(
    (await health({ GEMINI_API_KEY: 'k', VERCEL_ENV: 'production' }))[0],
    503,
    'Production without Redis turns visitors away',
  );
} finally {
  process.env = originalEnv;
  globalThis.fetch = originalFetch;
  console.warn = originalWarn;
}

console.log(
  'Daily allowances, shared networks, cookies, Pro budget, refunds, burst, Pro key, waitlist, event and health tests passed.',
);
