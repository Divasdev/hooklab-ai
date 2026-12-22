/**
 * The dev site joined to the stand-in for Supabase, for browser tests. Settings
 * come from here, never from .env.local, and the AI keys are blanked, so
 * nothing in a test can reach a real project or use real quota.
 */
import { fileURLToPath } from 'node:url';

import { createServer } from 'vite';

import { startSupabase } from './supabase-local.mjs';

export const startSite = async (options) => {
  const supabase = await startSupabase(options);
  for (const name of Object.keys(process.env)) {
    if (/^(GEMINI|ANTHROPIC|UPSTASH|KV_REST|VITE_)/.test(name)) {
      delete process.env[name];
    }
  }
  const blank = ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'LICENSE_SECRET'];
  for (let number = 2; number <= 5; number += 1) {
    blank.push(`GEMINI_API_KEY_${number}`);
  }
  blank.push('UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN');
  blank.push('KV_REST_API_URL', 'KV_REST_API_TOKEN');
  blank.push('VITE_PRO_CHECKOUT_URL', 'VITE_PRO_PRICE');
  for (const name of blank) process.env[name] = '';
  process.env.VITE_SUPABASE_URL = supabase.url;
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = supabase.key;

  const vite = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)),
    server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
    logLevel: 'error',
  });
  await vite.listen();
  const { port } = vite.httpServer.address();
  return {
    supabase,
    url: `http://127.0.0.1:${port}`,
    close: async () => {
      await vite.close();
      await supabase.close();
    },
  };
};
