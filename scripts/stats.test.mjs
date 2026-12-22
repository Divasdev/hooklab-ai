// Runs the stats report against a small stand-in for Upstash.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { promisify } from 'node:util';
import { build } from 'esbuild';

const dayAgo = (count) =>
  new Date(Date.now() - count * 86_400_000).toISOString().slice(0, 10);
const counts = {
  [`hl:e:${dayAgo(0)}:ideas_made`]: '7',
  [`hl:e:${dayAgo(1)}:setup_done:travel`]: '3',
  [`hl:e:${dayAgo(2)}:setup_done:travel`]: '2',
  [`hl:e:${dayAgo(1)}:setup_done:food`]: '1',
};
const sets = {
  [`hl:u:${dayAgo(0)}:active`]: ['id-a', 'id-new'],
  [`hl:u:${dayAgo(3)}:active`]: ['id-b'],
  [`hl:u:${dayAgo(7)}:value`]: ['id-a', 'id-gone'],
  [`hl:u:${dayAgo(13)}:value`]: ['id-b', 'id-a'],
  [`hl:u:${dayAgo(14)}:value`]: ['id-too-old'],
};
const writes = [];
const run = ([name, ...keys]) => {
  if (name === 'MGET') return keys.map((key) => counts[key] ?? null);
  if (name === 'SCARD') return sets[keys[0]]?.length ?? 0;
  if (name === 'SUNION') {
    return [...new Set(keys.flatMap((key) => sets[key] ?? []))];
  }
  writes.push(name);
  return null;
};
const server = createServer(async (request, response) => {
  let body = '';
  for await (const part of request) body += part;
  response.end(
    JSON.stringify(
      JSON.parse(body).map((command) => ({ result: run(command) })),
    ),
  );
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

try {
  const { stdout } = await promisify(execFile)(
    process.execPath,
    ['scripts/stats.mjs', '3'],
    {
      env: {
        ...process.env,
        UPSTASH_REDIS_REST_URL: `http://127.0.0.1:${server.address().port}`,
        UPSTASH_REDIS_REST_TOKEN: 'test',
      },
    },
  );
  const today = stdout.split('\n')[1].split(/\s+/);
  assert.deepEqual(today.slice(0, 6), [dayAgo(0), '2', '0', '0', '7', '0']);
  assert.match(stdout, /What people make: travel 5, food 1/);
  assert.match(stdout, /Came back: 2 of the 3 people .*\(67%\)/);
  assert.doesNotMatch(stdout, /id-/, 'Ids are never printed');
  assert.deepEqual(writes, [], 'The report only reads');
} finally {
  server.close();
}

// The report has its own list of names; it must match what the app counts.
const bundle = await build({
  entryPoints: ['src/types/events.ts'],
  bundle: true,
  format: 'esm',
  write: false,
});
const { appEvents } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);
const report = await readFile('scripts/stats.mjs', 'utf8');
for (const [event, options] of Object.entries(appEvents)) {
  assert.ok(report.includes(`${event}: '`), `${event} is in the report`);
  for (const option of options) {
    assert.ok(report.includes(`'${option}'`), `${event}: ${option}`);
  }
}

console.log('Stats report tests passed.');
