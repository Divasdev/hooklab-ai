/**
 * What is still missing before Pro can be sold, by name: npm run billing:check
 *
 * Reads the settings from the environment, then .env.local, then .env, the way the
 * site would. It prints names and never values, and contacts nobody. Add
 * --production to check them by the rules of the real site.
 */
import { build } from 'esbuild';

import { readSetting } from './env.mjs';

const isForProduction = process.argv.includes('--production');
const names = [
  ...['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY'],
  ...['SUPABASE_SECRET_KEY', 'RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET'],
  ...['RAZORPAY_WEBHOOK_SECRET', 'RAZORPAY_WEBHOOK_SECRET_PREVIOUS'],
  ...['BILLING_MONTHLY_AMOUNT', 'RAZORPAY_PLAN_MONTHLY'],
  ...['BILLING_YEARLY_AMOUNT', 'RAZORPAY_PLAN_YEARLY'],
  ...['BILLING_CURRENCY', 'BILLING_GRACE_DAYS', 'ALLOW_LIVE_PAYMENTS'],
];
const env = Object.fromEntries(names.map((name) => [name, readSetting(name)]));
if (isForProduction) env.VERCEL_ENV = 'production';

const { outputFiles } = await build({
  entryPoints: [
    new URL('../src/server/billing/config.ts', import.meta.url).pathname,
  ],
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
});
const { getBillingConfig } = await import(
  `data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`
);

const { open, mode, problems } = getBillingConfig(env);
const place = isForProduction ? 'on the real site' : 'here';
if (open) {
  console.log(
    mode === 'live'
      ? `Everything is set. Pro can be bought ${place}, with real money.`
      : `Everything is set. Pro can be bought ${place} in test mode; no money moves.`,
  );
} else {
  console.log(`Pro can't be bought ${place} yet:`);
  for (const problem of problems) console.log(`- ${problem}`);
  console.log('\nEach setting is explained in .env.example.');
  process.exitCode = 1;
}
