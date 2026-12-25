// Brand deals without a browser: money without rounding, totals per currency,
// what is late where, who may see what, and a media kit that only holds what
// was approved. Real Postgres with the real migrations; nothing leaves this
// computer, and no part of this can move money.
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { build } from 'esbuild';

import { actAs, startSupabase } from './supabase-local.mjs';

// First, because its database looks for a browser when it starts.
const supabase = await startSupabase();
const { db } = supabase;

const storage = new Map();
const localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete(key),
};
globalThis.localStorage = localStorage;
globalThis.window = Object.assign(new EventTarget(), {
  localStorage,
  location: { origin: 'https://hooklab.test' },
});

const { outputFiles } = await build({
  stdin: {
    contents: [
      'data/currencies',
      'lib/accountScope',
      'lib/supabase',
      'services/accountExport',
      'services/authService',
      'services/calendarService',
      'services/dealService',
      'services/projectService',
      'services/scriptService',
      'types/account',
      'types/deals',
      'utils/deals',
      'utils/mediaKit',
      'utils/money',
      'utils/scripts',
      'utils/timeZone',
    ]
      .map((file) => `export * from './src/${file}.ts';`)
      .join('\n'),
    resolveDir: process.cwd(),
    loader: 'ts',
  },
  bundle: true,
  platform: 'browser',
  format: 'esm',
  write: false,
  define: {
    'process.env.NODE_ENV': '"production"',
    'import.meta.env': JSON.stringify({
      DEV: false,
      VITE_SUPABASE_URL: supabase.url,
      VITE_SUPABASE_PUBLISHABLE_KEY: supabase.key,
    }),
  },
  logLevel: 'error',
});
const folder = await mkdtemp(join(tmpdir(), 'hooklab-deals-'));
await writeFile(join(folder, 'app.mjs'), outputFiles[0].text);
const app = await import(pathToFileURL(join(folder, 'app.mjs')).href);
const warnings = [];
console.warn = (...parts) => warnings.push(parts.join(' '));
/** Someone's own deals and kit, as every signed-in person has them. */
const own = app.dealsOf(null);
const ownKit = { team: null, creatorId: null };

const today = '2026-12-25';
const at = '2026-12-01T10:00:00.000Z';
const makeDeal = (fields = {}) => ({
  id: crypto.randomUUID(),
  ...{ brand: 'Masala Co', title: '', stage: 'lead', contactId: null },
  ...{ brief: '', notes: '', nextStep: '', nextDay: null },
  ...{ startDay: null, endDay: null, createdAt: at, updatedAt: at },
  ...fields,
});
const makeDeliverable = (dealId, fields = {}) => ({
  ...{ id: crypto.randomUUID(), dealId, title: 'One Reel', details: '' },
  ...{ platform: null, status: 'todo', dueDay: null, deliveredDay: null },
  ...{ link: '', projectId: null, scriptId: null, createdAt: at },
  ...fields,
});
const makePayment = (dealId, fields = {}) => ({
  ...{ id: crypto.randomUUID(), dealId, label: '', status: 'expected' },
  ...{ amount: 100, currency: 'INR', dueDay: null, invoicedDay: null },
  ...{ paidDay: null, invoiceNumber: '', createdAt: at },
  ...fields,
});

// --- Amounts: whole minor units, never a guess ------------------------------------
{
  const { readAmount, amountText, formatMoney, amountMessage } = app;
  const read = (text, currency = 'INR') =>
    readAmount(text, currency).amount ?? readAmount(text, currency).problem;
  for (const [text, currency, wanted] of [
    ['150000', 'INR', 15_000_000],
    ['1,50,000', 'INR', 15_000_000],
    ['1 50 000', 'INR', 15_000_000],
    ['₹1,50,000.50', 'INR', 15_000_050],
    ['Rs. 1500', 'INR', 150_000],
    ['Rs.1500', 'INR', 150_000],
    ['1500/-', 'INR', 150_000],
    ['1500 INR', 'INR', 150_000],
    ['0.1', 'USD', 10],
    ['.5', 'USD', 50],
    ['19.99', 'USD', 1999],
    ['$1,234.56', 'USD', 123_456],
    // Floating point would make these 113 and 3582.
    ['1.14', 'EUR', 114],
    ['35.83', 'EUR', 3583],
    ['5000', 'JPY', 5000],
    ['1.234', 'KWD', 1234],
    ['12.5', 'KWD', 12_500],
    ['10000000000', 'INR', 1_000_000_000_000],
  ]) {
    assert.equal(read(text, currency), wanted, `${text} ${currency}`);
  }
  for (const [text, currency, problem] of [
    ['', 'INR', 'empty'],
    ['  ', 'INR', 'empty'],
    ['abc', 'INR', 'format'],
    ['-500', 'INR', 'format'],
    ['1.50.000', 'INR', 'format'],
    // Twelve and a half, or a typing mistake?
    ['12,50', 'EUR', 'format'],
    ['1,5', 'INR', 'format'],
    ['1e5', 'INR', 'format'],
    // Another currency's sign next to a chosen currency.
    ['$500', 'INR', 'format'],
    ['500 USD', 'INR', 'format'],
    // 1.500 is fifteen hundred to some and one and a half to others.
    ['1.500', 'EUR', 'decimals'],
    ['100.5', 'JPY', 'decimals'],
    ['0', 'INR', 'zero'],
    ['0.00', 'INR', 'zero'],
    ['10000000000.01', 'INR', 'too_large'],
    ['9'.repeat(25), 'INR', 'too_large'],
  ]) {
    assert.equal(read(text, currency), problem, `${text} ${currency}`);
    assert.ok(amountMessage(problem, currency).length > 10);
  }

  // Rupees are grouped the Indian way, everything else in thousands.
  assert.equal(
    formatMoney({ amount: 15_000_000, currency: 'INR' }),
    '₹1,50,000',
  );
  assert.equal(
    formatMoney({ amount: 1_234_567_890, currency: 'INR' }),
    '₹1,23,45,678.90',
  );
  assert.equal(
    formatMoney({ amount: 15_000_000, currency: 'USD' }),
    '$150,000',
  );
  assert.equal(formatMoney({ amount: 5000, currency: 'JPY' }), '¥5,000');
  assert.match(formatMoney({ amount: 1234, currency: 'KWD' }), /1\.234$/);
  assert.match(formatMoney({ amount: 1234, currency: 'CAD' }), /^CA\$/);
  assert.equal(formatMoney({ amount: 5, currency: 'USD' }), '$0.05');

  // What is shown can be typed again and means the same, in every currency.
  for (const currency of app.currencies) {
    for (const amount of [1, 10, 999, 1000, 123_456_789, 1_000_000_000_000]) {
      const text = amountText({ amount, currency });
      assert.equal(read(text, currency), amount, `${text} ${currency}`);
      const shown = formatMoney({ amount, currency });
      if (currency === 'INR' || currency === 'USD') {
        assert.equal(read(shown, currency), amount, shown);
      }
    }
  }
  assert.deepEqual(
    ['INR', 'JPY', 'KWD', 'KRW', 'BHD', 'IDR', 'LBP'].map(app.decimalsOf),
    [2, 0, 3, 0, 3, 2, 2],
    'By the standard, also where browsers differ from it',
  );
  assert.equal(new Set(app.currencies).size, app.currencies.length);
  assert.ok(app.usualCurrencies.every(app.isCurrency));
  assert.ok(!app.isCurrency('XXX') && !app.isCurrency('inr'));
}

// --- Totals: per currency, never together ------------------------------------------
{
  const { totalsOf, uncovered } = app;
  const payments = [
    makePayment('a', { amount: 100_00, dueDay: '2026-12-24' }),
    makePayment('a', { amount: 50_00, dueDay: today }),
    makePayment('a', {
      ...{ amount: 30_00, status: 'invoiced', invoicedDay: '2026-12-01' },
      dueDay: '2026-12-20',
    }),
    makePayment('a', { amount: 20_00, status: 'invoiced', invoicedDay: today }),
    makePayment('a', { amount: 7_00, status: 'paid', paidDay: today }),
    makePayment('a', {
      amount: 999_00,
      status: 'cancelled',
      dueDay: '2020-01-01',
    }),
    makePayment('b', { amount: 5000, currency: 'JPY' }),
    makePayment('b', {
      amount: 1500,
      currency: 'KWD',
      status: 'paid',
      paidDay: today,
    }),
  ];
  assert.deepEqual(totalsOf(payments, today), [
    {
      currency: 'INR',
      open: 200_00,
      invoiced: 50_00,
      late: 130_00,
      paid: 7_00,
    },
    { currency: 'JPY', open: 5000, invoiced: 0, late: 0, paid: 0 },
    { currency: 'KWD', open: 0, invoiced: 0, late: 0, paid: 1500 },
  ]);
  assert.deepEqual(totalsOf([], today), []);
  assert.deepEqual(
    totalsOf([makePayment('a', { status: 'cancelled' })], today),
    [],
    'Only cancelled payments leave nothing to show',
  );
  // As many payments as an account can have, each as large as it can be.
  const [most] = totalsOf(
    Array.from({ length: 3000 }, () =>
      makePayment('a', { amount: app.dealLimits.amount }),
    ),
    today,
  );
  assert.ok(Number.isSafeInteger(most.open));

  const fee = { id: 'a', amount: 300_00, currency: 'INR' };
  const inRupees = payments.slice(0, 6);
  assert.deepEqual(uncovered(fee, inRupees), {
    amount: 93_00,
    currency: 'INR',
  });
  assert.equal(uncovered({ ...fee, amount: 200_00 }, inRupees).amount, -7_00);
  assert.equal(uncovered(undefined, inRupees), null);
  assert.equal(
    uncovered(fee, payments),
    null,
    'With a payment in yen there is no honest answer',
  );
}

// --- What is late depends on where the creator is ------------------------------------
{
  const { paymentState, isLateDeliverable, todayIn } = app;
  // 11 pm on 1 January in New York is already the 2nd in India.
  const moment = Date.parse('2027-01-02T04:00:00Z');
  const [newYork, india] = ['America/New_York', 'Asia/Kolkata'].map((zone) =>
    todayIn(zone, moment),
  );
  const payment = makePayment('a', { dueDay: '2027-01-01' });
  assert.equal(paymentState(payment, newYork), 'expected');
  assert.equal(paymentState(payment, india), 'late');
  const deliverable = makeDeliverable('a', { dueDay: '2027-01-01' });
  assert.equal(isLateDeliverable(deliverable, newYork), false);
  assert.equal(isLateDeliverable(deliverable, india), true);
  assert.equal(
    isLateDeliverable({ ...deliverable, status: 'delivered' }, india),
    false,
  );
  for (const status of ['paid', 'cancelled']) {
    assert.equal(paymentState({ ...payment, status }, '2030-01-01'), status);
  }
  assert.equal(
    paymentState(makePayment('a'), '2030-01-01'),
    'expected',
    'Without a due day nothing is late',
  );

  // A status and its days always fit together.
  const { withPaymentStatus, withDeliverableStatus } = app;
  const invoiced = withPaymentStatus(payment, 'invoiced', today);
  assert.deepEqual(invoiced, {
    ...{ status: 'invoiced', invoicedDay: today, paidDay: null },
  });
  const paid = withPaymentStatus(invoiced, 'paid', '2026-12-30');
  assert.deepEqual(paid, {
    ...{ status: 'paid', invoicedDay: today, paidDay: '2026-12-30' },
  });
  assert.equal(
    withPaymentStatus(paid, 'paid', '2027-02-02').paidDay,
    '2026-12-30',
  );
  assert.equal(withPaymentStatus(paid, 'invoiced', today).paidDay, null);
  assert.equal(withPaymentStatus(paid, 'expected', today).invoicedDay, null);
  assert.deepEqual(withDeliverableStatus(deliverable, 'delivered', today), {
    ...{ status: 'delivered', deliveredDay: today },
  });
  assert.equal(
    withDeliverableStatus({ deliveredDay: today }, 'todo', today).deliveredDay,
    null,
  );
}

// --- What is due soon -----------------------------------------------------------------
{
  const open = makeDeal({
    brand: 'Open',
    nextStep: 'Call',
    nextDay: '2026-12-26',
  });
  const lost = makeDeal({ brand: 'Lost', stage: 'lost', nextDay: today });
  const closed = makeDeal({ brand: 'Closed', stage: 'closed' });
  const all = {
    deals: [open, lost, closed],
    deliverables: [
      makeDeliverable(open.id, { title: 'Late one', dueDay: '2026-12-20' }),
      makeDeliverable(open.id, { title: 'Last day', dueDay: '2027-01-08' }),
      makeDeliverable(open.id, { title: 'Too far', dueDay: '2027-01-09' }),
      makeDeliverable(open.id, { title: 'No day' }),
      makeDeliverable(open.id, {
        ...{ title: 'Done', dueDay: today, status: 'delivered' },
        deliveredDay: today,
      }),
      makeDeliverable(lost.id, { title: 'Never', dueDay: today }),
      makeDeliverable('gone', { title: 'Of a deleted deal', dueDay: today }),
    ],
    payments: [
      makePayment(closed.id, { label: 'Second half', dueDay: '2026-12-24' }),
      makePayment(open.id, { dueDay: today, status: 'paid', paidDay: today }),
    ],
  };
  assert.deepEqual(
    app
      .dueItems(all, today)
      .map(({ brand, text, isLate }) => [...[brand, text, isLate]]),
    [
      ['Open', 'Late one', true],
      ['Closed', 'Second half', true],
      ['Open', 'Call', false],
      ['Open', 'Last day', false],
    ],
    'Late first; money still counts after a deal is closed',
  );
}

// --- From a deliverable to a project, a script and the calendar -------------------------
{
  const deal = makeDeal({ brief: 'Say it is fresh.' });
  const reel = makeDeliverable(deal.id, {
    ...{
      title: 'Masala box Reel',
      details: '30 seconds',
      dueDay: '2027-01-02',
    },
  });
  const draft = app.projectFor(deal, reel, 'TikTok');
  assert.equal(draft.title, 'Masala Co: Masala box Reel');
  assert.equal(
    draft.originalIdea,
    'Masala box Reel\n\n30 seconds\n\nSay it is fresh.',
  );
  assert.equal(draft.platform, 'TikTok');
  const long = app.projectFor(
    makeDeal({ brand: 'B'.repeat(120), brief: 'x'.repeat(8000) }),
    makeDeliverable('a', {
      title: 'T'.repeat(120),
      platform: 'YouTube Shorts',
    }),
    'TikTok',
  );
  assert.deepEqual(
    [long.title.length, long.originalIdea.length, long.platform],
    [120, 3000, 'YouTube Shorts'],
  );
  const entry = app.entryFor(deal, reel);
  assert.deepEqual(
    [entry.id, entry.day, entry.time, entry.title],
    [`deal:${reel.id}`, '2027-01-02', null, 'Masala Co: Masala box Reel'],
  );

  const script = (id, projectId, status) => ({ id, projectId, status });
  const scripts = [
    script('1', 'p', 'draft'),
    script('2', 'p', 'approved'),
    script('3', 'q', 'approved'),
  ];
  const scriptId = (fields) =>
    app.scriptOf({ projectId: null, scriptId: null, ...fields }, scripts)?.id;
  assert.equal(scriptId({ projectId: 'p' }), '2', 'An approved one first');
  assert.equal(scriptId({ projectId: 'p', scriptId: '1' }), '1');
  assert.equal(scriptId({ projectId: 'p', scriptId: 'gone' }), '2');
  assert.equal(scriptId({ scriptId: '3' }), '3');
  assert.equal(scriptId({ projectId: 'empty' }), undefined);
  assert.equal(scriptId({}), undefined);
}

// --- The media kit holds what was approved and nothing else ------------------------------
{
  const { kitFromDna, kitPage, kitHtml, kitText, parseMediaKit } = app;
  const allOf = (kit) => {
    const page = kitPage(kit);
    return [JSON.stringify(page), kitHtml(page), kitText(page)];
  };
  const first = kitFromDna(
    {
      ...app.emptyDna,
      ...{ creator_name: 'Asha Rao', bio: 'SecretBio', niche: 'SecretNiche' },
      ...{
        target_audience: 'SecretAudience',
        content_pillars: ['SecretTopic'],
      },
      preferred_platforms: ['TikTok'],
    },
    'secret@example.com',
  );
  assert.equal(first.name.text, 'Asha Rao');
  assert.equal(app.hasContent(first), false);
  for (const text of allOf(first)) {
    assert.doesNotMatch(text, /Asha|Secret|secret|TikTok/, 'Nothing by itself');
  }

  const row = (fields) => ({
    id: crypto.randomUUID(),
    approved: true,
    ...fields,
  });
  const everything = parseMediaKit({
    name: { text: 'NAME', approved: true },
    bio: { text: 'BIO', approved: true },
    audience: { text: 'AUDIENCE', approved: true },
    contact: { text: 'CONTACT@example.com', approved: true },
    topics: { items: ['TOPIC'], approved: true },
    platforms: { items: ['PLATFORM'], approved: true },
    numbers: [row({ label: 'LABEL', value: '12,400', day: '2026-12-03' })],
    posts: [row({ title: 'POST', link: 'https://example.com/LINK' })],
  });
  const marks = [
    ...[/NAME/, /BIO/, /AUDIENCE/, /CONTACT/, /TOPIC/, /PLATFORM/],
    ...[/LABEL: 12,400 \(3 December 2026\)/, /POST[^]*LINK|LINK[^]*POST/],
  ];
  const names = [
    ...['name', 'bio', 'audience', 'contact', 'topics', 'platforms'],
    ...['numbers', 'posts'],
  ];
  for (const text of allOf(everything)) {
    for (const mark of marks) assert.match(text, mark);
  }
  // Take the tick off one at a time: that part is gone, the others stay.
  names.forEach((name, index) => {
    const part = everything[name];
    const kit = {
      ...everything,
      [name]: Array.isArray(part)
        ? part.map((item) => ({ ...item, approved: false }))
        : { ...part, approved: false },
    };
    for (const text of allOf(kit)) {
      marks.forEach((mark, other) =>
        other === index
          ? assert.doesNotMatch(text, mark, `${name} is not approved`)
          : assert.match(text, mark),
      );
    }
  });

  // Only a real "true" is a yes, and half a number says nothing.
  for (const approved of ['true', 1, 'yes', null, undefined, {}]) {
    const kit = parseMediaKit({ bio: { text: 'BIO', approved } });
    assert.equal(kit.bio.approved, false, String(approved));
  }
  for (const number of [
    { label: 'LABEL', value: '12', day: null },
    { label: 'LABEL', value: ' ', day: today },
    { label: '', value: '12', day: today },
    { label: 'LABEL', value: '12', day: '2026-02-31' },
  ]) {
    assert.equal(
      app.hasContent(parseMediaKit({ numbers: [row(number)] })),
      false,
    );
  }
  // Emptying a part takes the tick off, so new words need a new one.
  const emptied = app.dropEmptyTicks({
    ...everything,
    bio: { text: ' ', approved: true },
    topics: { items: [], approved: true },
    numbers: [{ ...everything.numbers[0], day: null }],
  });
  assert.deepEqual(
    [emptied.bio, emptied.topics, emptied.numbers[0], emptied.name].map(
      ({ approved }) => approved,
    ),
    [false, false, false, true],
  );

  // The file is only text and links: nothing in it can run or load.
  const nasty = kitHtml(
    kitPage(
      parseMediaKit({
        name: { text: '</title><script>alert(1)</script>', approved: true },
        bio: { text: '<img src=x onerror="alert(1)">', approved: true },
        contact: { text: 'javascript:alert(1)', approved: true },
        posts: [
          row({ title: 'Bad', link: 'javascript:alert(1)' }),
          row({ title: 'Odd', link: 'https://example.com/"onclick="x' }),
        ],
      }),
    ),
  );
  assert.doesNotMatch(nasty, /<script|<img|href="javascript|" ?onclick/i);
  assert.doesNotMatch(nasty, />Bad</);
  assert.match(nasty, /&lt;img src=x onerror=&quot;/);
  assert.doesNotMatch(nasty, /src=(?!x)|@import|url\(/);
  // Whatever is found in storage becomes a kit that can be shown.
  for (const odd of [
    null,
    'x',
    [],
    { numbers: 'x', posts: [null, { id: 1 }] },
  ]) {
    assert.equal(app.hasContent(parseMediaKit(odd)), false);
  }
}

// --- Stored for one account: saving, changing, deleting ------------------------------------
const asha = await supabase.addUser('asha@example.com', 'password123', 'Asha');
const ravi = await supabase.addUser('ravi@example.com', 'password123', 'Ravi');
const become = async (email, id) => {
  await app.signIn(email, 'password123');
  app.setAccountId(id);
};
const failsAs = (promise, problem) =>
  assert.rejects(promise, (error) => {
    assert.equal(error.problem, problem, error.message);
    return true;
  });
let deal;
let reel;
{
  await become('asha@example.com', asha);
  const contact = {
    ...{ id: crypto.randomUUID(), name: 'Meera', role: 'Brand manager' },
    ...{ email: 'meera@example.com', phone: '', notes: '' },
  };
  await own.contacts.add(contact);
  deal = makeDeal({
    contactId: contact.id,
    brief: 'BRIEF-TEXT',
    title: 'Launch',
  });
  await own.deals.add(deal);
  await own.deals.add({ ...deal, brand: 'Pressed twice' });
  const [stored, ...more] = await own.deals.list();
  assert.equal(more.length, 0, 'Adding again makes nothing new');
  assert.equal(stored.brand, 'Masala Co');
  assert.equal(stored.contactId, contact.id);

  const project = await app.createProjectFrom(
    app.projectFor(deal, makeDeliverable(deal.id), 'TikTok'),
    'deal:x',
  );
  reel = makeDeliverable(deal.id, {
    ...{ dueDay: '2027-01-02', projectId: project.id, platform: 'TikTok' },
  });
  await own.deliverables.add(reel);
  assert.deepEqual(await own.deliverables.list(), [
    { ...reel, createdAt: (await own.deliverables.list())[0].createdAt },
  ]);
  await app.cloudCalendar.add([app.entryFor(deal, reel)]);
  assert.equal(await app.cloudCalendar.add([app.entryFor(deal, reel)]), 0);

  await own.fees.add({ id: deal.id, amount: 1e12, currency: 'INR' });
  const payment = makePayment(deal.id, { amount: 999_999_999_999 });
  await own.payments.add(payment);
  const [read] = await own.payments.list();
  assert.equal(read.amount, 999_999_999_999, 'Large amounts stay exact');
  await own.payments.change(
    payment.id,
    app.withPaymentStatus(payment, 'paid', today),
  );
  // Changing one thing leaves the rest as another device set it.
  await own.deals.change(deal.id, { stage: 'agreed' });
  await own.deals.change(deal.id, { notes: 'Two rounds' });
  const [changed] = await own.deals.list();
  assert.deepEqual([changed.stage, changed.notes], ['agreed', 'Two rounds']);

  // The media kit: two devices at once, and the newest is never overwritten.
  assert.equal(await app.loadMediaKit(ownKit), null);
  const kit = app.parseMediaKit({ bio: { text: 'Kit bio', approved: true } });
  assert.equal((await app.saveMediaKit(ownKit, 0, kit)).revision, 1);
  assert.equal((await app.saveMediaKit(ownKit, 1, kit)).revision, 2);
  for (const old of [0, 1]) {
    await assert.rejects(app.saveMediaKit(ownKit, old, kit), (error) => {
      assert.equal(error.name, 'NewerVersion');
      assert.equal(error.newest.revision, 2);
      return true;
    });
  }

  const { brandDeals } = JSON.parse(
    await app.buildAccountExport(asha, 'asha@example.com'),
  );
  assert.equal(brandDeals.deals[0].brief, 'BRIEF-TEXT');
  assert.equal(brandDeals.deals[0].fee.amount, 1e12);
  assert.equal(brandDeals.deals[0].payments[0].status, 'paid');
  assert.equal(brandDeals.deals[0].deliverables[0].projectId, project.id);
  assert.equal(brandDeals.contacts[0].email, 'meera@example.com');
  assert.equal(brandDeals.mediaKit.bio.text, 'Kit bio');

  // Someone else sees none of it and can't get at it with the ids.
  await become('ravi@example.com', ravi);
  for (const kind of [
    ...['contacts', 'deals', 'deliverables', 'fees'],
    'payments',
  ]) {
    assert.deepEqual(await own[kind].list(), [], kind);
  }
  assert.equal(await app.loadMediaKit(ownKit), null);
  await failsAs(own.deals.change(deal.id, { brand: 'x' }), 'missing');
  await failsAs(own.payments.change(payment.id, { amount: 1 }), 'missing');
  await own.deals.remove(deal.id);
  await failsAs(own.deliverables.add(makeDeliverable(deal.id)), 'missing');
  await failsAs(own.payments.add(makePayment(deal.id)), 'missing');
  await failsAs(own.deals.add(makeDeal({ contactId: contact.id })), 'missing');
  const his = makeDeal({ brand: 'His' });
  await own.deals.add(his);
  await failsAs(
    own.deliverables.add(makeDeliverable(his.id, { projectId: project.id })),
    'missing',
  );

  await become('asha@example.com', asha);
  assert.equal((await own.deals.list()).length, 1, 'Still there');
  // The service is down: said as such, and nothing is half done.
  supabase.failing.add('/deals');
  await failsAs(own.deals.list(), 'offline');
  supabase.failing.clear();

  // A deleted project or contact leaves the deal in place.
  await app.deleteProject(project.id);
  assert.equal((await own.deliverables.list())[0].projectId, null);
  await own.contacts.remove(contact.id);
  assert.equal((await own.deals.list())[0].contactId, null);
  assert.ok(
    warnings.every((text) => !/BRIEF-TEXT|Masala|meera/i.test(text)),
    'Failures are logged without what was typed',
  );
}

// --- The rules of the database, for a person ---------------------------------------------------
const as = (user) => (sql, values) =>
  actAs(db, user, (tx) => tx.query(sql, values));
const [byAsha, byRavi, byNobody] = [as(asha), as(ravi), as(null)];
const refused = (promise, code, label) =>
  assert.rejects(promise, (error) => {
    assert.equal(error.code, code, `${label}: ${error.message}`);
    return true;
  });
const notAllowed = '42501';
const noSuchRow = '23503';
const badValue = '23514';
const tables = [
  ...['deal_contacts', 'deals', 'deal_deliverables', 'deal_fees'],
  ...['deal_payments', 'media_kits'],
];
{
  await byAsha(`insert into deal_contacts (name) values ('Meera')`);
  for (const table of tables) {
    await refused(byNobody(`select 1 from ${table}`), notAllowed, table);
    assert.ok((await byAsha(`select 1 from ${table}`)).rows.length > 0, table);
    // Statements without a filter: nothing of Asha's may change or go.
    const hers = async () =>
      (
        await db.query(
          `select to_jsonb(t) as row from ${table} t where user_id = $1`,
          [asha],
        )
      ).rows;
    const before = await hers();
    const column = {
      ...{ deal_contacts: 'name', deals: 'brand', deal_payments: 'label' },
      ...{ deal_deliverables: 'title', deal_fees: 'currency' },
      media_kits: 'content',
    }[table];
    const value = { deal_fees: "'USD'", media_kits: "'{}'" }[table] ?? "'x'";
    await byRavi(`update ${table} set ${column} = ${value}`);
    await byRavi(`delete from ${table}`);
    assert.deepEqual(await hers(), before, `Ravi changes nothing in ${table}`);
    // Not even the owner can hand a row to someone else, or to a team.
    for (const owner of [
      `user_id = '${ravi}'`,
      `team_id = gen_random_uuid()`,
    ]) {
      await refused(
        byAsha(`update ${table} set ${owner}`),
        notAllowed,
        `${table} ${owner}`,
      );
    }
  }
  for (const [table, columns, values] of [
    ['deal_contacts', 'name', "'x'"],
    ['deals', 'brand', "'x'"],
    ['deal_deliverables', 'deal_id, title', `'${deal.id}', 'x'`],
    ['deal_payments', 'deal_id, amount, currency', `'${deal.id}', 1, 'INR'`],
    ['media_kits', 'content', "'{}'"],
  ]) {
    await refused(
      byRavi(
        `insert into ${table} (user_id, ${columns}) values ('${asha}', ${values})`,
      ),
      notAllowed,
      `Ravi writes in Asha's name into ${table}`,
    );
    await refused(
      byRavi(
        `insert into ${table} (user_id, team_id, ${columns}) values (null, null, ${values})`,
      ),
      notAllowed,
      `${table} without an owner`,
    );
  }

  const hisDeal = (
    await byRavi(`insert into deals (brand) values ('His') returning id`)
  ).rows[0].id;
  const script = (
    await byAsha(
      `insert into scripts (title, platform, language) values ('Hers', 'TikTok', 'Hindi') returning id`,
    )
  ).rows[0].id;
  await refused(
    byRavi(
      `insert into deal_deliverables (deal_id, title, script_id) values ($1, 'x', $2)`,
      [hisDeal, script],
    ),
    noSuchRow,
    "Asha's script on Ravi's deliverable",
  );
  await refused(
    byRavi(`update deal_deliverables set deal_id = $1`, [hisDeal]),
    notAllowed,
    'A deliverable stays with its deal',
  );

  // What makes no sense isn't stored.
  const pay = (columns, values) =>
    byAsha(
      `insert into deal_payments (deal_id, amount, currency${columns}) values ('${deal.id}', ${values})`,
    );
  for (const [columns, values, label] of [
    ['', "0, 'INR'", 'nothing'],
    ['', "-5, 'INR'", 'less than nothing'],
    ['', "1000000000001, 'INR'", 'too much'],
    ['', "1, 'inr'", 'a currency in small letters'],
    ['', "1, 'XYZ'", 'a made-up currency'],
    [', status', "1, 'INR', 'late'", 'late is worked out, not stored'],
    [', status', "1, 'INR', 'paid'", 'paid without a day'],
    [', paid_day', "1, 'INR', '2026-01-01'", 'a day but not paid'],
    [', status', "1, 'INR', 'invoiced'", 'an invoice without a day'],
  ]) {
    await refused(pay(columns, values), badValue, label);
  }
  for (const [sql, label] of [
    [`insert into deals (brand) values (' ')`, 'no brand'],
    [`insert into deals (brand, stage) values ('x', 'won')`, 'unknown stage'],
    [
      `insert into deals (brand, start_day, end_day) values ('x', '2026-02-02', '2026-02-01')`,
      'ends before it starts',
    ],
    [
      `insert into deal_deliverables (deal_id, title, link) values ('${deal.id}', 'x', 'javascript:alert(1)')`,
      'a link that runs something',
    ],
    [
      `insert into deal_deliverables (deal_id, title, status) values ('${deal.id}', 'x', 'delivered')`,
      'delivered without a day',
    ],
  ]) {
    await refused(byAsha(sql), badValue, label);
  }
  await refused(
    byAsha(
      `insert into deal_fees (deal_id, amount, currency) values ($1, 1, 'INR')`,
      [deal.id],
    ),
    '23505',
    'one fee per deal',
  );

  // The app and the database know the same currencies.
  const { rows } = await db.query(
    `select code from unnest($1::text[]) code where not private.is_currency(code)`,
    [app.currencies],
  );
  assert.deepEqual(rows, []);
  const list = (
    await db.query(`select prosrc from pg_proc where proname = 'is_currency'`)
  ).rows[0].prosrc.match(/\b[A-Z]{3}\b/g);
  assert.deepEqual(list, app.currencies);

  // Full is full: per deal, and per person.
  await refused(
    byAsha(
      `insert into deal_payments (deal_id, amount, currency)
       select $1, 1, 'INR' from generate_series(1, 100)`,
      [deal.id],
    ),
    'P0001',
    'payments of one deal',
  );
  // A stranger isn't told how full someone else's deal is.
  await db.query(
    `insert into deal_payments (user_id, deal_id, amount, currency, label)
     select $1, $2, 1, 'INR', 'filler' from generate_series(2, 100)`,
    [asha, deal.id],
  );
  for (const [owner, code] of [
    [asha, notAllowed],
    [ravi, noSuchRow],
  ]) {
    await refused(
      byRavi(
        `insert into deal_payments (user_id, deal_id, amount, currency) values ($1, $2, 1, 'INR')`,
        [owner, deal.id],
      ),
      code,
      'a full deal of someone else',
    );
  }
  await db.query(`delete from deal_payments where label = 'filler'`);
  await refused(
    byRavi(
      `insert into deals (brand) select 'x' from generate_series(1, 1000)`,
    ),
    'P0001',
    'deals of one person',
  );
}

// --- Two teams and a private account ------------------------------------------------------------
{
  const ids = {};
  for (const name of ['owner', 'admin', 'editor', 'viewer', 'rival']) {
    ids[name] = await supabase.addUser(`${name}@example.com`, 'password123');
  }
  const people = Object.fromEntries(
    Object.entries(ids).map(([name, id]) => [name, as(id)]),
  );
  const { owner, admin, editor, viewer, rival } = people;
  const only = async (promise) => Object.values((await promise).rows[0])[0];
  const team = await only(owner(`select create_team('Studio')`));
  const other = await only(rival(`select create_team('Rivals')`));
  for (const role of ['admin', 'editor', 'viewer']) {
    await db.query('insert into team_members values ($1, $2, $3)', [
      ...[team, ids[role], role],
    ]);
  }
  /** Nobody in Studio: another team's owner, and Ravi without a team. */
  const strangers = { rival, ravi: byRavi };

  const insert = (by, table, row) => {
    const names = Object.keys(row);
    return only(
      by(
        `insert into ${table} (${names.join(', ')})
         values (${names.map((_, index) => `$${index + 1}`).join(', ')})
         returning ${table === 'deal_fees' ? 'deal_id' : 'id'}`,
        Object.values(row),
      ),
    );
  };
  const teamDeal = await insert(editor, 'deals', {
    ...{ team_id: team, brand: 'Team deal' },
  });
  assert.deepEqual(
    (await editor('select user_id, team_id from deals')).rows,
    [{ user_id: null, team_id: team }],
    "Nobody's account holds a team's deal",
  );
  const part = { team_id: team, deal_id: teamDeal };
  const money = { ...part, amount: 500, currency: 'INR' };
  const kitContent = { bio: { text: 'Studio kit', approved: true } };
  const studioCreator = await only(
    editor('select id from creator_profiles where team_id = $1', [team]),
  );
  const rows = {
    deals: { team_id: team, brand: 'x' },
    deal_contacts: { team_id: team, name: 'x' },
    deal_deliverables: { ...part, title: 'x' },
    deal_payments: money,
    deal_fees: money,
    media_kits: {
      ...{ team_id: team, creator_profile_id: studioCreator },
      content: JSON.stringify(kitContent),
    },
  };

  // Who adds, reads, changes and deletes what. Every role tries everything.
  const everyone = ['owner', 'admin', 'editor', 'viewer'];
  const writers = ['owner', 'admin', 'editor'];
  const managers = ['owner', 'admin'];
  const rules = {
    deals: { read: everyone, write: writers, remove: managers },
    deal_contacts: { read: everyone, write: writers, remove: writers },
    deal_deliverables: { read: everyone, write: writers, remove: writers },
    deal_payments: { read: managers, write: managers, remove: managers },
    deal_fees: { read: managers, write: managers, remove: managers },
    media_kits: { read: everyone, write: writers, remove: writers },
  };
  const changes = {
    ...{ deals: "notes = 'x'", deal_contacts: "notes = 'x'" },
    ...{ deal_deliverables: "details = 'x'", deal_payments: "label = 'x'" },
    ...{ deal_fees: 'amount = 501', media_kits: "content = '{}'" },
  };
  assert.deepEqual(Object.keys(rules).sort(), [...tables].sort());
  for (const [table, rule] of Object.entries(rules)) {
    for (const [name, by] of Object.entries({ ...people, ...strangers })) {
      const label = `${name} and ${table}`;
      if (rule.write.includes(name)) {
        await insert(by, table, rows[table]);
      } else {
        await refused(insert(by, table, rows[table]), notAllowed, label);
        await insert(owner, table, rows[table]);
      }
      const count = async (sql) => (await by(sql, [team])).rows.length;
      const reads = await count(`select 1 from ${table} where team_id = $1`);
      assert.equal(reads > 0, rule.read.includes(name), `${label}: reads`);
      const changed = await count(
        `update ${table} set ${changes[table]} where team_id = $1 returning 1`,
      );
      assert.equal(changed > 0, rule.write.includes(name), `${label}: changes`);
      const filter = `team_id = $1 ${table === 'deals' ? "and brand = 'x'" : ''}`;
      const removed = await count(
        `delete from ${table} where ${filter} returning 1`,
      );
      assert.equal(
        removed > 0,
        rule.remove.includes(name),
        `${label}: deletes`,
      );
      await db.query(`delete from ${table} where ${filter}`, [team]);
    }
  }

  // A deliverable points at the team's own project and script, and no others.
  const videoOf = async (by, team_id) => {
    const owned = team_id ? { team_id } : {};
    const project_id = await insert(by, 'projects', {
      ...{ ...owned, title: 'Reel', platform: 'TikTok' },
    });
    const script_id = await insert(by, 'scripts', {
      ...{ ...owned, project_id, title: 'Words', platform: 'TikTok' },
      ...{ language: 'Hindi', status: 'approved' },
    });
    return { project_id, script_id };
  };
  const video = await videoOf(editor, team);
  const deliverable = await insert(editor, 'deal_deliverables', {
    ...{ ...part, title: 'Team Reel' },
    ...video,
  });
  // The editor works in the other team as well and may read all of these.
  await db.query(`insert into team_members values ($1, $2, 'editor')`, [
    ...[other, ids.editor],
  ]);
  for (const [whose, wrong] of [
    ['another team', await videoOf(rival, other)],
    ['the editor alone', await videoOf(editor)],
    ['a private account', await videoOf(byRavi)],
  ]) {
    for (const [column, id] of Object.entries(wrong)) {
      const label = `${column} of ${whose}`;
      await refused(
        insert(editor, 'deal_deliverables', {
          ...{ ...part, title: 'x' },
          [column]: id,
        }),
        noSuchRow,
        `a new deliverable with the ${label}`,
      );
      await refused(
        editor(`update deal_deliverables set ${column} = $1 where id = $2`, [
          ...[id, deliverable],
        ]),
        noSuchRow,
        `a deliverable changed to the ${label}`,
      );
    }
  }
  // And nobody's own deliverable points at the team's.
  const ownDeal = await insert(editor, 'deals', { brand: 'Mine' });
  for (const [column, id] of Object.entries(video)) {
    await refused(
      insert(editor, 'deal_deliverables', {
        ...{ deal_id: ownDeal, title: 'x', [column]: id },
      }),
      noSuchRow,
      `a personal deliverable with the team's ${column}`,
    );
  }
  // The same for deals, contacts and creators.
  const rivalDeal = await insert(rival, 'deals', {
    ...{ team_id: other, brand: 'Rival deal' },
  });
  const rivalContact = await insert(rival, 'deal_contacts', {
    ...{ team_id: other, name: 'Rival contact' },
  });
  const rivalCreator = await only(
    rival('select id from creator_profiles where team_id = $1', [other]),
  );
  for (const [table, row, label] of [
    [
      'deal_deliverables',
      { title: 'x', deal_id: teamDeal },
      "a personal deliverable on the team's deal",
    ],
    [
      'deal_deliverables',
      { title: 'x', team_id: team, deal_id: rivalDeal },
      "a deliverable on another team's deal",
    ],
    [
      'deal_deliverables',
      { title: 'x', team_id: team, deal_id: ownDeal },
      "a team's deliverable on a personal deal",
    ],
    [
      'deals',
      { brand: 'x', team_id: team, contact_id: rivalContact },
      "another team's contact",
    ],
    [
      'media_kits',
      { team_id: team, creator_profile_id: rivalCreator },
      "a kit for another team's creator",
    ],
  ]) {
    await refused(insert(editor, table, row), noSuchRow, label);
  }
  await refused(
    insert(editor, 'media_kits', { team_id: team }),
    badValue,
    'a team kit for nobody',
  );
  await refused(
    insert(editor, 'media_kits', { creator_profile_id: studioCreator }),
    badValue,
    "a personal kit for a team's creator",
  );
  for (const table of ['deals', 'deal_deliverables', 'deal_contacts']) {
    await refused(
      editor(`update ${table} set team_id = null, user_id = auth.uid()`),
      notAllowed,
      `an editor takes ${table} home`,
    );
  }

  // The app in a team: the same service with the team named.
  const studio = app.dealsOf(team);
  assert.equal(app.dealsOf(team), studio, 'Always the same object');
  await become('admin@example.com', ids.admin);
  await studio.fees.add({ id: teamDeal, amount: 9000, currency: 'INR' });
  const payment = makePayment(teamDeal, { amount: 9000 });
  await studio.payments.add(payment);
  await studio.payments.add(payment);
  assert.equal((await studio.payments.list()).length, 1, 'Once, however often');
  assert.deepEqual(await own.payments.list(), [], "Not among the admin's own");

  await become('editor@example.com', ids.editor);
  assert.deepEqual(
    (await studio.deals.list()).map(({ brand }) => brand),
    ['Team deal'],
  );
  assert.deepEqual(
    (await own.deals.list()).map(({ brand }) => brand),
    ['Mine'],
    'Own deals and those of the other team stay out of each other',
  );
  const [reel] = await studio.deliverables.list();
  const { data: scripts } = await app
    .getSupabase()
    .then((cloud) => cloud.from('scripts').select('*').eq('team_id', team));
  assert.equal(reel.scriptId, scripts[0].id);
  assert.equal(scripts[0].status, 'approved');
  await studio.deliverables.change(
    reel.id,
    app.withDeliverableStatus(reel, 'delivered', today),
  );
  assert.deepEqual(await studio.payments.list(), [], 'No amounts for editors');
  assert.deepEqual(await studio.fees.list(), []);
  // Refused is said, never shown as done.
  await failsAs(studio.payments.change(payment.id, { amount: 1 }), 'missing');
  await failsAs(studio.payments.remove(payment.id), 'missing');
  await failsAs(studio.payments.add(makePayment(teamDeal)), 'refused');
  await failsAs(studio.deals.remove(teamDeal), 'missing');

  // One kit per creator of the team, and the editor's own besides.
  const kitOf = (text) => app.parseMediaKit({ bio: { text, approved: true } });
  const secondCreator = await insert(owner, 'creator_profiles', {
    ...{ team_id: team, is_primary: false, creator_name: 'Second' },
  });
  const kits = [
    [ownKit, 'Mine'],
    [{ team, creatorId: studioCreator }, 'First'],
    [{ team, creatorId: secondCreator }, 'Second'],
  ];
  for (const [kitOwner, text] of kits) {
    assert.equal(await app.loadMediaKit(kitOwner), null);
    await app.saveMediaKit(kitOwner, 0, kitOf(text));
    await assert.rejects(app.saveMediaKit(kitOwner, 0, kitOf('Too late')), {
      name: 'NewerVersion',
    });
    await app.saveMediaKit(kitOwner, 1, kitOf(`${text} again`));
  }
  for (const [kitOwner, text] of kits) {
    const { content, revision } = await app.loadMediaKit(kitOwner);
    assert.deepEqual([content.bio.text, revision], [`${text} again`, 2]);
  }

  // An export holds one's own and says nothing about a team's deals.
  const exported = await app.buildAccountExport(
    ...[ids.editor, 'editor@example.com'],
  );
  const { brandDeals } = JSON.parse(exported);
  assert.deepEqual(
    brandDeals.deals.map(({ brand }) => brand),
    ['Mine'],
  );
  assert.equal(brandDeals.mediaKit.bio.text, 'Mine again');
  assert.doesNotMatch(exported, /Team deal|Team Reel|First again/);

  // Others get nothing through the app either, even with the team's id.
  for (const [email, id] of [
    ['rival@example.com', ids.rival],
    ['ravi@example.com', ravi],
  ]) {
    await become(email, id);
    for (const [kind, storage] of Object.entries(studio)) {
      assert.deepEqual(await storage.list(), [], `${email}: ${kind}`);
    }
    assert.equal(
      await app.loadMediaKit({ team, creatorId: studioCreator }),
      null,
    );
    await failsAs(studio.deals.add(makeDeal({ brand: 'Stolen' })), 'refused');
    await failsAs(studio.deals.remove(teamDeal), 'missing');
  }

  // A smaller role counts at once, and so does being removed.
  const setRole = (role) =>
    owner('select set_member_role($1, $2, $3)', [team, ids.editor, role]);
  const editorSees = async (table) =>
    (await editor(`select 1 from ${table} where team_id = $1`, [team])).rows
      .length;
  await setRole('admin');
  assert.equal(await editorSees('deal_payments'), 1);
  await setRole('viewer');
  assert.equal(await editorSees('deal_payments'), 0);
  assert.equal(await editorSees('deals'), 1);
  await refused(
    insert(editor, 'deals', { team_id: team, brand: 'x' }),
    notAllowed,
    'a viewer who was an admin',
  );
  await owner('select remove_member($1, $2)', [team, ids.editor]);
  for (const table of tables) {
    assert.equal(await editorSees(table), 0, `${table} after being removed`);
  }
  assert.equal((await admin('select 1 from deals')).rows.length, 1, 'It stays');

  // The limit counts the team's rows, whoever adds them.
  await refused(
    admin(
      `insert into deals (team_id, brand)
       select $1, 'x' from generate_series(1, 1000)`,
      [team],
    ),
    'P0001',
    'deals of one team',
  );
  await refused(
    admin(
      `insert into deal_payments (team_id, deal_id, amount, currency)
       select $1, $2, 1, 'INR' from generate_series(1, 100)`,
      [team, teamDeal],
    ),
    'P0001',
    "payments of one of a team's deals",
  );

  // What a deliverable points at can go; the deliverable stays.
  await owner('delete from scripts where id = $1', [video.script_id]);
  await owner('delete from projects where id = $1', [video.project_id]);
  assert.deepEqual(
    (await viewer('select project_id, script_id, title from deal_deliverables'))
      .rows,
    [{ project_id: null, script_id: null, title: 'Team Reel' }],
  );
  await owner('delete from creator_profiles where id = $1', [secondCreator]);
  assert.equal((await viewer('select 1 from media_kits')).rows.length, 1);
  await admin('delete from deals where id = $1', [teamDeal]);
  for (const table of ['deal_deliverables', 'deal_fees', 'deal_payments']) {
    assert.equal((await owner(`select 1 from ${table}`)).rows.length, 0, table);
  }

  // Someone who leaves takes nothing along; a deleted team leaves nothing.
  await insert(admin, 'deals', { team_id: team, brand: 'Last' });
  await db.query('delete from auth.users where id = $1', [ids.admin]);
  assert.equal((await owner('select 1 from deals')).rows.length, 1);
  await owner('delete from teams where id = $1', [team]);
  for (const table of tables) {
    const left = await db.query(`select 1 from ${table} where team_id = $1`, [
      team,
    ]);
    assert.equal(left.rows.length, 0, `${table} of a deleted team`);
  }
  assert.equal((await rival('select 1 from deals')).rows.length, 1);
  await become('asha@example.com', asha);
}

// --- Deleting ------------------------------------------------------------------------------------
{
  await own.deals.remove(deal.id);
  for (const kind of ['deliverables', 'fees', 'payments']) {
    assert.deepEqual(await own[kind].list(), [], `${kind} go with their deal`);
  }
  assert.equal((await app.cloudCalendar.list()).length, 1, 'The plan stays');
  await own.deals.add(makeDeal());
  await db.query('delete from auth.users where id = $1', [asha]);
  for (const table of tables) {
    const { rows } = await db.query(
      `select 1 from ${table} where user_id = $1`,
      [asha],
    );
    assert.equal(rows.length, 0, `${table} go with the account`);
  }
}

await supabase.close();
await rm(folder, { recursive: true });
console.log(
  'Deals: amounts are exact, totals stay apart, and a kit holds what was approved.',
);
