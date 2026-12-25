// Everything that can be checked without an AI key, a database or a browser:
//   npm run check
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';

const checks = [
  // The slowest first, so nothing waits for it at the end.
  ['build', 'test:pages'],
  ['lint'],
  ['test:database', 'db:check'],
  ['test:accounts'],
  ['test:billing'],
  ['test:teams'],
  ['test:functions'],
  ['test:limits'],
  ['test:local'],
  ['test:studio'],
  ['test:client'],
  ['test:scripts'],
  ['test:production'],
  ['test:calendar'],
  ['test:posts'],
  ['test:research'],
  ['test:results'],
  ['test:results:ai'],
  ['test:results:accounts'],
  ['test:deals'],
  ['test:stats'],
  ['test:setup'],
  ['test:features'],
  ['test:share'],
  ['test:relevance'],
];

const run = (script) =>
  new Promise((resolve) => {
    const child = spawn('npm', ['run', '--silent', script], {
      shell: process.platform === 'win32',
    });
    let output = '';
    child.stdout.on('data', (part) => (output += part));
    child.stderr.on('data', (part) => (output += part));
    child.on('error', (error) => resolve({ ok: false, output: String(error) }));
    child.on('close', (code) => resolve({ ok: code === 0, output }));
  });

const failed = [];
const worker = async () => {
  for (let steps = checks.shift(); steps; steps = checks.shift()) {
    for (const script of steps) {
      const started = Date.now();
      const { ok, output } = await run(script);
      const seconds = ((Date.now() - started) / 1000).toFixed(1);
      console.log(`${ok ? 'ok    ' : 'FAILED'} ${script} (${seconds} s)`);
      if (!ok) {
        failed.push(script);
        console.log(output.trim());
        break;
      }
    }
  }
};
const workers = Math.max(2, Math.min(4, availableParallelism() - 1));
await Promise.all(Array.from({ length: workers }, worker));

if (failed.length > 0) {
  console.error(`\nNot ready: ${failed.join(', ')} failed.`);
  process.exit(1);
}
console.log('\nAll checks passed.');
