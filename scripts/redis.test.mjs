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
  const day = new Date(now).toISOString().slice(0, 10);
  const [ttl] = await upstashPipeline(config, [['TTL', scoped('hl:g:' + day)]]);
  assert.ok(ttl > 0 && ttl <= 172800, 'Redis counters must expire');
  console.log(
    'Redis passed: separate clients, simultaneous 3/5/2 caps, refunds, retries, site budget, next UTC day, TTL.',
  );
};
run().catch((error) => {
  // Do not print environment variables, HTTP headers or the compiled bundle.
  console.error('Redis check failed:', error.message);
  process.exitCode = 1;
});
