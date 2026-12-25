// Opt-in integration test. Only expiring, randomly namespaced probe counters
// are touched, even when the connection belongs to a production project.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const result = await build({
  entryPoints: [
    fileURLToPath(new URL('../src/server/limits.ts', import.meta.url)),
  ],
  platform: 'node',
  bundle: true,
  format: 'esm',
  write: false,
});
const {
  getDefaultStore,
  getUpstashConfig,
  readUsage,
  reserve,
  upstashPipeline,
} = await import(
  'data:text/javascript;base64,' +
    Buffer.from(result.outputFiles[0].text).toString('base64')
);

const config = getUpstashConfig(process.env);
assert.ok(config, 'Set the Upstash REST URL and write token to run this test.');
const prefix = 'hl:probe:' + randomUUID() + ':';
const scoped = (k) => prefix + k;
const client = () => {
  const redis = getDefaultStore();
  return {
    claim: (q) =>
      redis.claim({
        ...q,
        burst: scoped(q.burst),
        daily: scoped(q.daily),
        global: scoped(q.global),
        ...(q.shared ? { shared: scoped(q.shared) } : {}),
        ...(q.browser ? { browser: scoped(q.browser) } : {}),
      }),
    get: (keys) => redis.get(keys.map(scoped)),
    claimRetry: (key, budget) => redis.claimRetry(scoped(key), budget),
    refund: (keys) => redis.refund(keys.map(scoped)),
  };
};
const now = Date.now();
const run = async () => {
  const visitor = { plan: 'free', id: 'first' };
  const opts = (time = now) => ({
    env: { DAILY_REQUEST_BUDGET: '10' },
    now: time,
    store: client(),
  });
  const read = async (time) => (await readUsage(visitor, opts(time))).usage;
  assert.equal((await read()).generate.used, 0);
  for (const [index, [action, limit]] of Object.entries({
    generate: 3,
    rewrite: 5,
    expand: 2,
  }).entries()) {
    const time = now - (now % 86_400_000) + index * 60_000;
    const results = await Promise.all(
      Array.from({ length: limit + 1 }, () =>
        reserve(action, visitor, opts(time)),
      ),
    );
    const accepted = results.filter((r) => r.ok);
    assert.equal(accepted.length, limit);
    assert.equal(results.find((r) => !r.ok).code, 'daily_limit');
    assert.deepEqual((await read())[action], { used: limit, limit });
    await accepted[0].release(400);
    await accepted[0].release(400);
    assert.equal((await read())[action].used, limit - 1);
    const retried = await reserve(action, visitor, opts(time));
    assert.equal(retried.ok, true);
    assert.ok(await retried.reserveAttempt());
    await retried.release(200);
    assert.equal((await read())[action].used, limit);
  }
  const visitor2 = { plan: 'free', id: 'second' };
  const busy = await reserve('generate', visitor2, opts());
  assert.equal(busy.code, 'busy');
  assert.equal((await readUsage(visitor2, opts())).usage.generate.used, 0);
  const tomorrow = now + 86_400_000;
  assert.equal((await read(tomorrow)).generate.used, 0);
  const next = await reserve('generate', visitor, opts(tomorrow));
  assert.ok(await next.reserveAttempt());
  const retries = await Promise.all(
    Array.from({ length: 10 }, () => next.reserveAttempt()),
  );
  assert.equal(retries.filter(Boolean).length, 9);
  assert.equal((await read(tomorrow)).generate.used, 1);
  await next.release(502);
  assert.equal((await read(tomorrow)).generate.used, 0);
  assert.equal(
    (await reserve('expand', visitor2, opts(tomorrow))).code,
    'busy',
  );
  // Ten people's worth of outlines on one connection, then no more.
  const person = (n) => ({ plan: 'free', id: `p${n}`, network: 'campus' });
  const later = now + 2 * 86_400_000;
  const crowd = (n) =>
    reserve('expand', person(n), {
      ...opts(later),
      env: { DAILY_REQUEST_BUDGET: '0' },
    });
  const people = await Promise.all(
    Array.from({ length: 25 }, (_, n) => crowd(n)),
  );
  assert.equal(people.filter((result) => result.ok).length, 20);
  assert.equal(people.find((r) => !r.ok).code, 'shared_network');
  await people.find((result) => result.ok).release(502);
  assert.equal((await crowd(99)).ok, true, 'A refund frees the connection too');
  // Someone signed in counts for their account and for the browser they use.
  const account = (id, browser, plan = 'free') => ({ plan, id, browser });
  const useAs = (visitor, minute) =>
    reserve('generate', visitor, {
      ...opts(later + minute * 60_000),
      env: { DAILY_REQUEST_BUDGET: '0' },
    });
  assert.equal((await useAs(account('u1', 'b1'), 0)).usage.used, 1);
  assert.equal((await useAs(account('u2', 'b1'), 1)).usage.used, 2);
  assert.equal((await useAs({ plan: 'free', id: 'b1' }, 2)).usage.used, 3);
  assert.equal((await useAs(account('u1', 'b1'), 3)).code, 'daily_limit');
  assert.equal((await useAs(account('u3', 'b1', 'pro'), 4)).usage.used, 1);
  assert.equal((await useAs(account('u1', 'b2'), 5)).usage.used, 2);
  const day = new Date(now).toISOString().slice(0, 10);
  const [ttl] = await upstashPipeline(config, [['TTL', scoped('hl:g:' + day)]]);
  assert.ok(ttl > 0 && ttl <= 172800, 'Redis counters must expire');
  console.log(
    'Redis passed: separate clients, simultaneous 3/5/2 caps, refunds, retries, site budget, shared connections, accounts, next UTC day, TTL.',
  );
};
run().catch((error) => {
  // Do not print environment variables, HTTP headers or the compiled bundle.
  console.error('Redis check failed:', error.message);
  process.exitCode = 1;
});
