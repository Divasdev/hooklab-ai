/**
 * The dev site joined to the stand-in for Supabase, for "npm run dev:local" and
 * browser tests. Settings come from here, never from .env.local: every name in
 * .env.example is blanked first, so nothing can reach a real project or use real
 * quota. They last as long as this process and are never written to a file.
 */
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createServer } from 'vite';

import { sampleKey, sampleLabel, startSampleAi } from './local-ai.mjs';
import { localBillingSettings, startLocalBilling } from './local-billing.mjs';
import { startLocalMail } from './local-mail.mjs';
import { startSupabase } from './supabase-local.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

const blankSettings = () => {
  const documented = readFileSync(
    new URL('../.env.example', import.meta.url),
    'utf8',
  ).matchAll(/^(?:#\s*)?([A-Z][A-Z0-9_]+)=/gm);
  const names = new Set([...documented].map(([, name]) => name));
  // An older name some .env.local files still use.
  names.add('VITE_SUPABASE_ANON_KEY');
  // An empty value beats the one in .env.local; a missing one would not.
  for (const name of names) process.env[name] = '';
};

/**
 * Vite rebuilds its cache of packages whenever the list of plugins differs, and
 * that list depends on the options below. Sites sharing one cache would pull it
 * out from under each other, and from under "npm run dev": pages then stay empty.
 */
const ownCache = () => {
  const folder = mkdtempSync(join(tmpdir(), 'hooklab-vite-'));
  process.on('exit', () => rmSync(folder, { recursive: true, force: true }));
  return folder;
};

/**
 * With an empty cache the first visitor waits until every package and page is
 * built. That is part of starting, not of what a test measures, so it is done
 * before the site says it is ready.
 */
const buildPages = async (vite) => {
  const pages = readdirSync(join(root, 'src/pages'))
    .filter((name) => name.endsWith('.tsx'))
    .map((name) => `/src/pages/${name}`);
  await Promise.all(
    ['/src/main.tsx', ...pages].map((path) => vite.warmupRequest(path)),
  );
  await vite.waitForRequestsIdle();
  const { depsOptimizer } = vite.environments.client;
  await depsOptimizer?.scanProcessing;
  await Promise.all(
    Object.values(depsOptimizer?.metadata.depInfoList ?? {}).map(
      ({ processing }) => processing,
    ),
  );
};

/** A strip on every page, so a sample is never mistaken for the real thing. */
const sampleNotice = {
  name: 'hooklab-sample-notice',
  transformIndexHtml: () => [
    {
      tag: 'div',
      attrs: {
        'data-local-mode': '',
        style:
          'position:fixed;left:50%;bottom:0;transform:translateX(-50%);z-index:9999;padding:2px 10px;border-radius:6px 6px 0 0;background:#fff;color:#111;font:12px/1.5 system-ui;pointer-events:none;white-space:nowrap',
      },
      children: sampleLabel,
      injectTo: 'body',
    },
  ],
};

/** The site as a guest finds it without any settings: no accounts, no AI key. */
export const startGuestSite = async () => {
  blankSettings();
  const vite = await createServer({
    root,
    cacheDir: ownCache(),
    server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
    logLevel: 'error',
  });
  await vite.listen();
  await buildPages(vite);
  return {
    url: `http://127.0.0.1:${vite.httpServer.address().port}`,
    close: () => vite.close(),
  };
};

export const startSite = async ({
  sampleAi = false,
  /** Paid plans through the local simulator. Without it they aren't set up. */
  billing = false,
  notice = false,
  /** Lets the site "send" mail: it is caught here and shown at /__mail. */
  mail = false,
  onMail,
  port = 0,
  /** For working on the code: reload pages when a file changes. */
  live = false,
  ...supabaseOptions
} = {}) => {
  const supabase = await startSupabase(supabaseOptions);
  const ai = sampleAi ? startSampleAi() : null;
  const payments = billing ? await startLocalBilling() : null;
  const post = mail ? startLocalMail(onMail) : null;
  blankSettings();
  const licenseSecret = randomBytes(24).toString('hex');
  Object.assign(process.env, {
    VITE_SUPABASE_URL: supabase.url,
    VITE_SUPABASE_PUBLISHABLE_KEY: supabase.key,
    ...(ai ? { GEMINI_API_KEY: sampleKey, LICENSE_SECRET: licenseSecret } : {}),
    ...(payments
      ? { ...localBillingSettings, SUPABASE_SECRET_KEY: supabase.secretKey }
      : {}),
  });

  const vite = await createServer({
    root,
    cacheDir: ownCache(),
    plugins: [
      ...(notice ? [sampleNotice] : []),
      ...(post ? [post.plugin] : []),
    ],
    server: {
      host: '127.0.0.1',
      port,
      ...(live ? {} : { hmr: false, watch: null }),
    },
    logLevel: 'error',
  });
  await vite.listen();
  // Ready means ready: stopping during this first scan prints a scary error.
  if (live) await vite.environments.client.depsOptimizer?.scanProcessing;
  else await buildPages(vite);
  const url = `http://127.0.0.1:${vite.httpServer.address().port}`;
  if (payments) payments.webhookUrl = `${url}/api/billing-webhook`;
  if (post) Object.assign(process.env, post.settings(url));
  return {
    supabase,
    ai,
    billing: payments,
    mail: post,
    url,
    /** A Pro key that only this run accepts. */
    createProKey: async () => {
      const { createLicenseKey } = await vite.ssrLoadModule(
        '/src/server/license.ts',
      );
      return createLicenseKey(licenseSecret, { days: 1, id: 'localtest' });
    },
    close: async () => {
      await vite.close();
      // In the opposite order of starting: each put its own fetch on top.
      post?.stop();
      await payments?.close();
      ai?.stop();
      await supabase.close();
    },
  };
};
