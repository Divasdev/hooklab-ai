/**
 * The whole app on this computer, with nothing to set up: npm run dev:local
 *
 * It starts the site, a stand-in for Supabase (accounts and database), a sample
 * AI and a stand-in for the payment provider. It only listens on 127.0.0.1, needs no keys, never reads your
 * .env.local settings and never contacts an outside service.
 */
import { startSite } from './site-with-accounts.mjs';

const site = await startSite({
  sampleAi: true,
  billing: true,
  notice: true,
  live: true,
  port: Number(process.env.PORT ?? 5180),
  onEmail: ({ to, type, link }) =>
    console.log(
      `\n  Email that would have been sent to ${to} (${type}):\n  ${link}`,
    ),
  mail: true,
  onMail: ({ to, subject, text }) =>
    console.log(
      `\n  Mail caught for ${to}: ${subject}\n  ${/http\S+/.exec(text)?.[0] ?? ''}`,
    ),
});
const { supabase } = site;
await supabase.addUser('creator@example.com', 'password123', 'Asha');
await supabase.addUser('second@example.com', 'password123', 'Ravi');

console.log(`
HookLab on this computer: ${site.url}

  Sign in   ${site.url}/login
            creator@example.com / password123
            second@example.com  / password123  (to check nothing is shared)
            or create an account; no email is sent
  Pro key   ${await site.createProKey()}
            works for this run only
  Pro plan  subscribe in Settings > Plan and usage. The payment page is a
            simulator on this computer with buttons for what can happen later:
            renewal, failed payment, refund, cancellation. No money moves.
  Mail      ${site.url}/__mail
            team invitations are caught there; nothing is sent
  AI        sample replies, marked "Sample". No key or quota is used.

Accounts and everything saved in them are kept in memory and are gone when this
stops. What you do as a guest stays in your browser, as on the real site.
Press Ctrl+C to stop.`);

let stopping = false;
const stop = async () => {
  if (stopping) return;
  stopping = true;
  // Open pages can hold a connection for a while; don't wait for them.
  setTimeout(() => process.exit(0), 3000).unref();
  await site.close();
  console.log('\nStopped. The local accounts are gone.');
  process.exit(0);
};
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, stop);
