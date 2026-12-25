import assert from 'node:assert/strict';
import { cp, mkdtemp, readdir, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

// Vercel compiles each serverless file on its own and runs it as native ESM,
// so every relative import needs a .js extension. Vite and tsc don't catch a
// missing one; this check loads each function the way production does.
const root = resolve('.');
const work = await mkdtemp(join(tmpdir(), 'hooklab-functions-'));

const listTs = async (dir) =>
  (await readdir(join(root, dir), { recursive: true }))
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.d.ts'))
    .map((file) => join(dir, file));

try {
  await cp(join(root, 'package.json'), join(work, 'package.json'));
  await symlink(join(root, 'node_modules'), join(work, 'node_modules'), 'dir');
  const files = (
    await Promise.all(
      ['api', 'src/server', 'src/utils', 'src/types'].map(listTs),
    )
  ).flat();
  await build({
    entryPoints: files.map((file) => join(root, file)),
    outdir: work,
    outbase: root,
    format: 'esm',
    platform: 'node',
    bundle: false,
    logLevel: 'error',
  });

  await cp(join(root, 'src/server/fonts'), join(work, 'src/server/fonts'), {
    recursive: true,
  });

  const functions = (await readdir(join(root, 'api'))).filter((file) =>
    file.endsWith('.ts'),
  );
  for (const file of functions) {
    const url = pathToFileURL(join(work, 'api', file.replace(/\.ts$/, '.js')));
    const module = await import(url.href).catch((error) => {
      assert.fail(`api/${file} fails to load in production: ${error.message}`);
    });
    // The payment webhook needs the raw bytes, so it exports its method instead.
    assert.equal(
      typeof (file === 'billing-webhook.ts' ? module.POST : module.default),
      'function',
      `api/${file} default export`,
    );
  }

  // Share images read font files at run time, which a bare import can't check.
  const { default: drawImage } = await import(
    pathToFileURL(join(work, 'api', 'og.js')).href
  );
  const sent = { status: 0, body: null };
  const response = {
    setHeader: () => response,
    status: (code) => {
      sent.status = code;
      return response;
    },
    json: (value) => response.send(value),
    send: (value) => {
      sent.body = value;
      return response;
    },
  };
  await drawImage(
    {
      url: '/api/og?h=%E0%A4%A8%E0%A4%AE%E0%A4%B8%E0%A5%8D%E0%A4%A4%E0%A5%87&p=TikTok',
    },
    response,
  );
  assert.equal(sent.status, 200, 'api/og draws an image');
  assert.equal(sent.body.subarray(1, 4).toString(), 'PNG');

  console.log(
    `All ${functions.length} serverless functions load as native ESM.`,
  );
} finally {
  await rm(work, { recursive: true, force: true });
}
