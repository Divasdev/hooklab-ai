/**
 * Getting Pro, keeping it and leaving it, in a real browser on a computer and a
 * phone at the same time: npm run test:ui:billing
 *
 * The site runs its real code. The database, the AI and the payment provider are
 * stand-ins on this computer, so no money moves and nobody outside is asked.
 */
import assert from 'node:assert/strict';

import { startSite } from './site-with-accounts.mjs';
import {
  launchBrowser,
  makeOutput,
  openWindow,
  runJourneys,
} from './ui-tools.mjs';

const output = await makeOutput('billing');
const site = await startSite({ sampleAi: true, billing: true });
const { supabase, billing } = site;
const browser = await launchBrowser();
const open = (width) =>
  openWindow(browser, { baseURL: site.url, width, output });

const day = 86_400;
const now = () => Math.floor(Date.now() / 1000);

const onPlan = ({ page, button }) => {
  const plan = page.locator('#plan');
  return {
    plan,
    title: (name) => plan.getByRole('heading', { name }).waitFor(),
    payments: plan.getByRole('listitem').filter({ hasText: 'Payment number' }),
    show: async () => {
      await page.goto('/settings#plan');
      await plan.getByRole('heading', { name: /plan, today/ }).waitFor();
    },
    /** Goes to the payment page, which opens in a tab of its own. */
    order: async (name = 'Get Pro') => {
      const opening = page.waitForEvent('popup');
      await button(name).click();
      const shop = await opening;
      await shop.waitForURL(/\/pay\/sub_/);
      return shop;
    },
  };
};

const signedIn = async (width, name) => {
  const visitor = await open(width);
  const email = `${name}-${width}@example.com`;
  await supabase.addUser(email, 'password123', 'Asha');
  await visitor.signIn(email);
  return { visitor, email };
};
/** This person's subscription at the provider, whatever the others do. */
const theirs = async (email) => {
  const { rows } = await supabase.db.query(
    `select s.provider_ref from public.billing_subscriptions s
     join auth.users u on u.id = s.user_id
     where u.email = $1 order by s.created_at desc limit 1`,
    [email],
  );
  return rows[0].provider_ref;
};

/** Compare, pay, use, cancel; then someone else on the same computer. */
const buyAndLeave = async (width) => {
  const { visitor, email } = await signedIn(width, 'buyer');
  const { page, button, box, fits } = visitor;
  const { plan, title, payments, show, order } = onPlan(visitor);
  await show();
  await plan.getByRole('row', { name: /^Cuts a day 3 100/ }).waitFor();
  await button('₹1,230 a year').waitFor();
  await button('₹123 a month').click();
  await fits('compare');

  // Looking at the payment page, or closing it, gives nobody Pro.
  const shop = await order();
  await shop.getByText('123.00 INR, monthly').waitFor();
  await title('Waiting for your payment');
  await fits('waiting');
  assert.equal(await payments.count(), 0);
  await plan.getByRole('heading', { name: 'Free plan, today' }).waitFor();
  await shop.close();

  // Back through the link, and this time they pay. The page notices by itself.
  const again = page.waitForEvent('popup');
  await plan.getByRole('link', { name: 'Open the payment page' }).click();
  const till = await again;
  await till.getByRole('button', { name: 'Pay (works)' }).click();
  await till.getByText(/HookLab answered 200/).waitFor();
  await till.close();
  await title('Pro, monthly, is active');
  await plan.getByRole('heading', { name: 'Pro plan, today' }).waitFor();
  await plan.getByText(/It renews by itself on/).waitFor();
  assert.equal(await payments.count(), 1);
  await payments.getByText('Paid', { exact: true }).waitFor();
  await payments.getByText(/ to /).waitFor();
  await fits('active');

  // It is the account that has Pro, not this browser.
  const reply = await page.evaluate(async () => {
    const session = JSON.parse(localStorage.getItem('hooklab-session'));
    const ask = (headers) =>
      fetch('/api/account', { headers }).then((response) => response.json());
    return {
      account: await ask({ Authorization: `Bearer ${session.access_token}` }),
      guest: await ask({}),
    };
  });
  assert.equal(reply.account.plan, 'pro');
  assert.equal(reply.account.proSource, 'subscription');
  assert.equal(reply.guest.plan, 'free');

  // Leaving takes one question, and keeps what was paid for.
  // Deleting the account would leave the provider charging, so it is said here.
  const warning = page.getByText(/You have a running subscription\./);
  await warning.waitFor();
  await button('Cancel subscription').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByText(/Pro stays on until/).waitFor();
  await fits('cancel');
  await button('Keep it', dialog).click();
  await dialog.waitFor({ state: 'hidden' });
  await button('Cancel subscription').click();
  await button('Cancel subscription', dialog).click();
  await visitor.toast('No more payments will be taken.');
  await title(/^Pro ends on /);
  await plan.getByRole('heading', { name: 'Pro plan, today' }).waitFor();
  assert.equal(await button('Cancel subscription').count(), 0);
  assert.equal(await warning.count(), 0);
  assert.equal(
    billing.subscriptions.get(await theirs(email)).status,
    'cancelled',
  );
  await page.reload();
  await title(/^Pro ends on /);
  await fits('ending');

  // The next person on this computer has the free plan and sees no payment.
  await visitor.signOut();
  await supabase.addUser(`other-${width}@example.com`, 'password123', 'Ravi');
  await visitor.signIn(`other-${width}@example.com`);
  await show();
  await plan.getByRole('heading', { name: 'Free plan, today' }).waitFor();
  await button('Get Pro').waitFor();
  assert.equal(await payments.count(), 0);
  await box('Have a Pro key?').waitFor();
  assert.deepEqual(visitor.errors, []);
  await visitor.context.close();
};

/** What can happen to a subscription while its owner isn't looking. */
const laterOn = async () => {
  const { visitor, email } = await signedIn(1024, 'later');
  const { page, button, fits } = visitor;
  const { plan, title, payments, show, order } = onPlan(visitor);
  await show();
  await button('₹123 a month').click();
  const shop = await order();
  const ref = await theirs(email);

  // Paid, but the message is late: it says so, and asking again settles it.
  billing.quiet = ref;
  await shop.getByRole('button', { name: 'Pay (works)' }).click();
  await shop.getByText(/^Done/).waitFor();
  await shop.close();
  billing.quiet = null;
  await button('Check again').click();
  await title('Pro, monthly, is active');

  // The month is over and the renewal fails.
  const sub = billing.subscriptions.get(ref);
  const start = now() - 30 * day - 3600;
  await supabase.db.query(
    `update public.billing_payments p set period_start = to_timestamp($2), period_end = to_timestamp($3)
     from public.billing_subscriptions s where s.id = p.subscription_id and s.provider_ref = $1`,
    [ref, start, start + 30 * day],
  );
  Object.assign(sub, { current_start: start, current_end: start + 30 * day });
  await billing.failRenewal(ref);
  await page.reload();
  await title("The last payment didn't go through");
  await plan.getByRole('heading', { name: 'Pro plan, today' }).waitFor();
  await payments.getByText("Didn't go through").waitFor();
  await fits('retrying');

  // All tries used up: Pro stops, and cancelling is still possible.
  await billing.failRenewal(ref, { at: now() + 1, halt: true });
  await page.reload();
  await title('Pro has stopped');
  await plan.getByRole('heading', { name: 'Free plan, today' }).waitFor();
  assert.equal(await button('Get Pro').count(), 0, 'Not a second one');
  await fits('stopped');

  // Paid with another card after all, and then given back.
  sub.current_end = now() - 60;
  const payment = await billing.charge(ref, { at: now() + 2 });
  await page.reload();
  await title('Pro, monthly, is active');
  await billing.refund(payment.id);
  await page.reload();
  await title('Pro has stopped');
  await plan.getByText(/given back, so Pro ended/).waitFor();
  await payments.first().getByText('Given back').waitFor();

  // Razorpay is away: nothing changes and it says so.
  billing.down = true;
  try {
    await button('Cancel subscription').click();
    await button('Cancel subscription', page.getByRole('dialog')).click();
    await plan.getByText(/Razorpay didn't answer/).waitFor();
  } finally {
    billing.down = false;
  }
  await fits('provider-away');
  await button('Cancel subscription').click();
  await button('Cancel subscription', page.getByRole('dialog')).click();
  await title('Your Pro subscription has ended');
  // Over is over, so they can start a new one.
  await button('Get Pro').waitFor();
  await fits('ended');

  // No connection: the page says so, and is right again afterwards.
  await page.route('**/api/billing', (route) => route.abort());
  await button('Get Pro').click();
  await plan.getByText(/Couldn't reach HookLab/).waitFor();
  await page.unroute('**/api/billing');
  assert.deepEqual(visitor.errors, []);
  await visitor.context.close();
};

/** A guest sees the price, signs in and lands where they were. */
const guest = async () => {
  const visitor = await open(768);
  const { page, button, box, fits } = visitor;
  await page.goto('/#pricing');
  await page.getByRole('link', { name: 'See the price and get Pro' }).click();
  await page.waitForURL(/\/app\/you#plan$/);
  const { plan, title } = onPlan(visitor);
  await button('₹1,230 a year').click();
  await fits('guest');
  await plan.getByRole('link', { name: 'Sign in to get Pro' }).click();
  await page.waitForURL(/\/login/);
  await supabase.addUser('guest@example.com', 'password123', 'Asha');
  await box('Email').fill('guest@example.com');
  await page.getByLabel('Password', { exact: true }).fill('password123');
  await button('Sign in').click();
  const skip = button('Skip for now');
  await skip.or(button('Get Pro')).first().waitFor();
  if (await skip.isVisible()) {
    await skip.click();
    await page.goto('/settings#plan');
  }

  // The browser blocks the new tab: the page offers the link instead.
  await page.evaluate(() => {
    window.open = () => null;
  });
  await button('₹1,230 a year').click();
  await button('Get Pro').click();
  await title('Waiting for your payment');
  await plan.getByText(/₹1,230 a year/).waitFor();
  await plan.getByRole('link', { name: 'Open the payment page' }).waitFor();

  // They change their mind before paying.
  await button('Cancel this').click();
  await button('Cancel the payment', page.getByRole('dialog')).click();
  await visitor.toast('Nothing was charged.');
  await button('Get Pro').waitFor();

  // A key still works, and needs no subscription.
  await box('Have a Pro key?').fill(await site.createProKey());
  await button('Activate').click();
  await plan.getByText(/Pro is active on this device/).waitFor();
  assert.equal(await button('Get Pro').count(), 0);
  await button('Remove the key from this device').click();
  await button('Get Pro').waitFor();

  assert.deepEqual(visitor.errors, []);
  await visitor.context.close();
};

const passed = await runJourneys(
  {
    'computer: buy and leave': () => buyAndLeave(1440),
    'phone: buy and leave': () => buyAndLeave(375),
    'renewals, refunds and failures': laterOn,
    'guest, blocked tab and Pro key': guest,
  },
  { browser, output, only: process.argv[2] },
);
await browser.close();
await site.close();
process.exit(passed ? 0 : 1);
