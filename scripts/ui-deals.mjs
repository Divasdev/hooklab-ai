/**
 * From a brand's brief to an approved script and a recorded payment, in a real
 * browser on a computer and a phone at the same time: npm run test:ui:deals
 *
 * The site answers its own requests with its real code; only the AI and the
 * database are stand-ins on this computer. Nothing is sent to anyone.
 */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';

import { startSite } from './site-with-accounts.mjs';
import { actAs } from './supabase-local.mjs';
import {
  eventually,
  launchBrowser,
  makeOutput,
  openWindow,
  runJourneys,
} from './ui-tools.mjs';

const output = await makeOutput('deals');
const site = await startSite({ sampleAi: true });
const { supabase, ai } = site;
const browser = await launchBrowser();
const open = (width) =>
  openWindow(browser, { baseURL: site.url, width, output });

/** A day from today, in the zone of this computer and its browser. */
const dayFromNow = (count) => {
  const date = new Date();
  date.setDate(date.getDate() + count);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
};
const rowsOf = async (table, email) =>
  (
    await supabase.db.query(
      `select t.* from public.${table} t join auth.users u on u.id = t.user_id
       where u.email = $1 order by t.created_at`,
      [email],
    )
  ).rows;

/** Shortcuts for the deal screens. */
const onDeals = (visitor) => {
  const { page } = visitor;
  const dialog = (name) => page.getByRole('dialog', { name });
  return {
    dialog,
    line: (name, scope = page) => scope.getByLabel(name, { exact: true }),
    section: (name) => page.getByRole('region', { name, exact: true }),
    text: (words, scope = page) => scope.getByText(words).first().waitFor(),
    /** Gone from the page: for a dialog that closes after saving. */
    closed: () =>
      eventually(async () =>
        assert.equal(await page.getByRole('dialog').count(), 0),
      ),
  };
};

/** Brief, contact, deliverable, project, script, delivery, money, totals. */
const briefToPayment = async (width) => {
  const visitor = await open(width);
  const { page, button, box, fits, menuItem, isPhone, heading } = visitor;
  const { dialog, line, section, text, closed } = onDeals(visitor);
  const email = `asha-${width}@example.com`;
  await supabase.addUser(email, 'password123', 'Asha');
  await visitor.signIn(email);
  await visitor.go('Brand deals');
  await heading('Note your first deal').waitFor();
  await fits('empty');

  // A deal needs a brand; the rest can come later.
  await button('New deal').click();
  await button('Create deal').click();
  await text('Which brand is it?');
  await box('Brand', dialog('New deal')).fill('Masala Co');
  await box(/^What it is about/).fill('Diwali launch');
  await line('Stage').selectOption('talking');
  await button('Create deal').click();
  await page.waitForURL(/\/deals\/[0-9a-f-]{36}$/);
  const dealUrl = page.url();
  await heading('Masala Co').waitFor();
  assert.equal(await page.title(), 'Masala Co – HookLab.AI');

  await box('Brief').fill('Say it is ground fresh. SECRET-BUDGET 2 lakh.');
  await text('Saved');
  await box('Next step').fill('Send three ideas');
  await line('Next step by').fill(dayFromNow(3));
  await eventually(async () => {
    const [deal] = await rowsOf('deals', email);
    assert.deepEqual(
      [deal.next_step, deal.next_day],
      ['Send three ideas', dayFromNow(3)],
    );
  });

  await button('New contact').click();
  await line('Name').fill('Meera');
  await page.getByLabel(/^Email/).fill('not an address');
  await button('Add contact').click();
  await text('That is not an email address.');
  await page.getByLabel(/^Email/).fill('meera@example.com');
  await button('Add contact').click();
  await page.getByRole('link', { name: 'meera@example.com' }).waitFor();

  // What has to be delivered, and when: also in the calendar, once.
  await button('Add a deliverable').click();
  const form = dialog('New deliverable');
  await box('What you deliver', form).fill('Masala box Reel');
  await line('Platform', form).selectOption('Instagram Reels');
  await form.getByLabel(/^Due/).fill(dayFromNow(5));
  await box(/^What the brand asked for/, form).fill('30 seconds, one change');
  await fits('deliverable-form');
  await button('Add deliverable').click();
  await closed();
  await text(/\(in 5 days\)/, section('Deliverables'));
  await button('Put in calendar: Masala box Reel').click();
  await page.getByRole('link', { name: /^In your calendar/ }).waitFor();
  const [entry] = await rowsOf('calendar_entries', email);
  assert.deepEqual(
    [entry.title, entry.post_day],
    ['Masala Co: Masala box Reel', dayFromNow(5)],
  );
  // The brand moves the day: the calendar follows only when asked.
  await button('Actions for Masala box Reel').click();
  await menuItem('Edit').click();
  await dialog('Edit the deliverable').getByLabel(/^Due/).fill(dayFromNow(6));
  await button('Save changes').click();
  await button(/^Move it to /).click();
  await eventually(async () =>
    assert.equal(
      (await rowsOf('calendar_entries', email))[0].post_day,
      dayFromNow(6),
    ),
  );

  // The brief becomes a project's idea only as the creator leaves it.
  await button('Start a project for Masala box Reel').click();
  const idea = box('Video idea');
  assert.match(await idea.inputValue(), /30 seconds.*SECRET-BUDGET/s);
  await idea.fill('A Reel about a masala box, ground fresh');
  await fits('start-project');
  await button('Create project').click();
  await closed();
  await text('Not written yet.', section('Deliverables'));
  await page.getByRole('link', { name: 'Masala Co: Masala box Reel' }).click();
  await page.waitForURL(/\/projects\//);
  await text(/^For the deal with/);
  await fits('project-of-deal');

  // Written, approved, and seen on the deal.
  await button('Write script').click();
  await button('Write the script').click();
  await page.waitForURL(/\?script=/);
  await page.getByRole('link', { name: 'Film it' }).click();
  await button("It's ready to film").click();
  await eventually(async () =>
    assert.equal((await rowsOf('scripts', email))[0].status, 'approved'),
  );
  await page.goto(dealUrl);
  await text('Ready to film', section('Deliverables'));
  assert.ok(ai.requests.length > 0, 'The sample AI wrote the script');
  assert.ok(
    ai.requests.every(
      (request) => !/SECRET-BUDGET|meera@/.test(JSON.stringify(request)),
    ),
    'What was taken out of the brief never reached the AI',
  );
  await line('Status of Masala box Reel').selectOption('with_brand');
  await line('Status of Masala box Reel').selectOption('delivered');
  await text(/^Delivered /, section('Deliverables'));

  // Money: what was understood is shown, and nothing is guessed.
  await button('Add the fee').click();
  const amount = line('Amount');
  await amount.fill('12,50');
  await text(/^Write the amount in INR/);
  await amount.fill('1,00,000');
  await text('₹1,00,000', dialog('Fee for the whole deal'));
  await button('Save the fee').click();
  await closed();
  await button('Add a payment').click();
  assert.equal(await amount.inputValue(), '100000', 'The whole fee is open');
  await amount.fill('60000.50');
  await box(/^What it is for/).fill('First half');
  await page.getByLabel(/^Due/).fill(dayFromNow(-1));
  await fits('payment-form');
  await button('Add payment').click();
  await closed();
  const money = section('Payments');
  await text('Late', money);
  await text('₹39,999.50 of the fee has no payment yet.', money);
  await button('Add a payment').click();
  await line('Currency').selectOption('JPY');
  await amount.fill('5000.5');
  await text(/^JPY has no decimals/);
  await amount.fill('5000');
  await button('Add payment').click();
  await closed();
  await fits('deal');

  await visitor.go('Brand deals');
  await text('Late, was due', section('Due soon'));
  const totals = section('Money');
  const inTotals = async (name) =>
    (await totals.getByRole('listitem').filter({ hasText: name }).innerText())
      .split('\n')
      .filter(Boolean);
  assert.deepEqual(await inTotals('INR'), [
    'INR',
    ...['Still to come', '₹60,000.50', 'Invoiced', '₹0'],
    ...['Late', '₹60,000.50', 'Paid', '₹0'],
  ]);
  assert.deepEqual((await inTotals('JPY')).slice(0, 3), [
    ...['JPY', 'Still to come', '¥5,000'],
  ]);
  await fits('deals');

  await page.goBack();
  await heading('Masala Co').waitFor();
  await button('Invoice sent for ₹60,000.50').click();
  await text(/^Invoice sent /, money);
  await button('It was paid: ₹60,000.50').click();
  await text(/^Paid /, money);
  const [payment] = await rowsOf('deal_payments', email);
  assert.deepEqual(
    [payment.amount, payment.currency, payment.status, payment.paid_day],
    [6_000_050, 'INR', 'paid', dayFromNow(0)],
  );

  // Removed by mistake, and back; then a refresh shows the same.
  await button('Actions for the payment of ¥5,000').click();
  await menuItem('Remove').click();
  await visitor.toast('The payment was removed.');
  await button('Undo').click();
  await eventually(async () =>
    assert.equal((await rowsOf('deal_payments', email)).length, 2),
  );
  await line('Stage').selectOption('delivered');
  await page.reload();
  await heading('Masala Co').waitFor();
  assert.equal(await line('Stage').inputValue(), 'delivered');
  await text('₹60,000.50', money);

  // Lost after all: open money is pointed out, and stops only when asked.
  await line('Stage').selectOption('lost');
  await text(/one payment still counts/);
  await button('Mark as cancelled').click();
  await text('Cancelled', money);

  await button('More actions').click();
  await menuItem('Delete the deal').click();
  await button('Delete deal').click();
  await heading('Note your first deal').waitFor();
  await eventually(async () => {
    assert.equal((await rowsOf('deal_payments', email)).length, 0);
    assert.equal((await rowsOf('projects', email)).length, 1);
  });
  await page.goto(dealUrl);
  await heading('Deal not found').waitFor();
  if (!isPhone) assert.equal(await button('Open menu').count(), 0);
  assert.deepEqual(visitor.errors, []);
  await visitor.context.close();
};

const addDeals = async (email, deals) => {
  const id = await supabase.addUser(email, 'password123', 'Asha');
  for (const [brand, stage, amount, currency, next] of deals) {
    const { rows } = await supabase.db.query(
      `insert into deals (user_id, brand, title, stage, next_step, next_day)
       values ($1, $2, 'Two Reels and a set of stories', $3, 'Write back', $4) returning id`,
      [id, brand, stage, next === null ? null : dayFromNow(next)],
    );
    if (!amount) continue;
    await supabase.db.query(
      `insert into deal_fees (user_id, deal_id, amount, currency) values ($1, $2, $3, $4)`,
      [id, rows[0].id, amount, currency],
    );
    await supabase.db.query(
      `insert into deal_payments (user_id, deal_id, amount, currency, due_day) values ($1, $2, $3, $4, $5)`,
      [id, rows[0].id, amount, currency, dayFromNow(9)],
    );
  }
  return id;
};
const manyDeals = [
  ['Masala Co', 'talking', 15_000_000, 'INR', 2],
  ['Himalayan Bus Lines and Travel', 'agreed', 4_500_050, 'INR', -2],
  ['Kyoto Tea', 'in_progress', 300_000, 'JPY', null],
  ['Gulf Phones', 'delivered', 1_250_500, 'KWD', null],
  ['Notebook House', 'lead', null, null, 20],
  ['Old Camera Shop', 'closed', null, null, null],
];

/** Moving deals: with the list, the keyboard and, where it fits, a mouse. */
const pipeline = async (width) => {
  const visitor = await open(width);
  const { page, button, box, fits, heading } = visitor;
  const { line, text } = onDeals(visitor);
  const email = `pipeline-${width}@example.com`;
  await addDeals(email, manyDeals);
  await visitor.signIn(email);
  await page.goto('/deals');
  await heading('Brand deals').waitFor();
  await line('Stage of Masala Co').waitFor();
  await fits('pipeline');
  const stageOf = async (brand) =>
    (await rowsOf('deals', email)).find((deal) => deal.brand === brand).stage;

  await box('Search deals').or(page.getByRole('searchbox')).first().fill('kyo');
  await eventually(async () =>
    assert.equal(await page.getByLabel(/^Stage of /).count(), 1),
  );
  await page.getByRole('searchbox').fill('zzz');
  await text('No deal has those words.');
  await page.getByRole('searchbox').fill('');

  const hasBoard = width >= 1180;
  assert.equal(await button('Board').count(), hasBoard ? 1 : 0);
  if (hasBoard) {
    await button('Board').click();
    const column = (name) =>
      page.getByRole('listitem', { name: new RegExp(`^${name}, `) });
    await column('Talking').waitFor();
    await fits('board');
    await column('Talking')
      .getByRole('link', { name: 'Masala Co' })
      .locator('..')
      .dragTo(column('In progress'));
    await column('In progress')
      .getByRole('link', { name: 'Masala Co' })
      .waitFor();
    await eventually(async () =>
      assert.equal(await stageOf('Masala Co'), 'in_progress'),
    );
  }
  // The same without a mouse: choose from the list on the deal itself.
  const stage = line('Stage of Kyoto Tea');
  await stage.focus();
  assert.ok(await stage.evaluate((item) => item === document.activeElement));
  await stage.selectOption('closed');
  await eventually(async () =>
    assert.equal(await stageOf('Kyoto Tea'), 'closed'),
  );

  // Saving fails: the deal goes back to where it was, and it is said.
  await page.route('**/rest/v1/deals?id=eq.*', (route) => route.abort());
  await line('Stage of Notebook House').selectOption('lost');
  await visitor.toast(/Couldn't reach your account/);
  await eventually(async () =>
    assert.equal(await line('Stage of Notebook House').inputValue(), 'lead'),
  );
  await page.unroute('**/rest/v1/deals?id=eq.*');
  await button('Try again').click();
  await eventually(async () =>
    assert.equal(await stageOf('Notebook House'), 'lost'),
  );
  assert.deepEqual(visitor.errors, []);
  await visitor.context.close();
};

/** Tick by tick: only that is in the preview, on paper and in both files. */
const mediaKit = async (width) => {
  const visitor = await open(width);
  const { page, button, box, fits, heading } = visitor;
  const { line, text } = onDeals(visitor);
  const email = `kit-${width}@example.com`;
  await addDeals(email, manyDeals.slice(0, 1));
  await supabase.db.query(
    `update creator_profiles set creator_name = 'Asha Rao', bio = 'Buses and budgets',
       niche = 'Budget travel', target_audience = 'HIDDEN students'
     where user_id = (select id from auth.users where email = $1)`,
    [email],
  );
  await visitor.signIn(email);
  await page.goto('/deals');
  await page.getByRole('link', { name: 'Media kit' }).click();
  await heading('What the brand gets').waitFor();
  assert.equal(await box('Name').inputValue(), 'Asha Rao');
  await text(/^Nothing yet\. Tick/);
  assert.equal(await button('Web page').count(), 0);
  const tick = (name) =>
    page.getByRole('checkbox', { name: `Show this to brands (${name})` });
  await tick('Name').check();
  await tick('About you').check();
  await box('Contact address').fill('work@example.com');
  await tick('Contact address').check();

  // A number needs what it counts and its day before it can be ticked.
  await button('Add a number').click();
  await box('What it counts').fill('Instagram followers');
  await box('Number').fill('12,400');
  assert.ok(
    await page
      .getByRole('checkbox', {
        name: 'Fill in all three to show it. (number 1)',
      })
      .isDisabled(),
  );
  await line('On which day').fill('2026-12-03');
  await tick('number 1').check();
  await button('Add a number').click();
  const second = page.getByRole('listitem', { name: 'Number 2' });
  await box('What it counts', second).fill('HIDDEN views');
  await box('Number', second).fill('999');
  await line('On which day', second).fill('2026-12-03');
  await button('Add a post').click();
  await box('Title').fill('Jaipur for ₹1,500');
  await box('Link').fill('https://example.com/jaipur');
  await tick('post 1').check();
  await fits('media-kit');

  const preview = page.getByRole('article', { name: 'What the brand gets' });
  const shown = await preview.innerText();
  const html = await readFile(
    await visitor.download(() => button('Web page').click(), 'kit.html'),
    'utf8',
  );
  const plain = await readFile(
    await visitor.download(() => button('Text file').click(), 'kit.txt'),
    'utf8',
  );
  await page.evaluate(() => {
    window.print = () => {
      window.printed = document.querySelector('.print-sheet').textContent;
      window.dispatchEvent(new Event('afterprint'));
    };
  });
  await button('Print or save as PDF').click();
  const paper = await eventually(async () => {
    const printed = await page.evaluate(() => window.printed);
    assert.ok(printed);
    return printed;
  });
  for (const copy of [shown, html, plain, paper]) {
    for (const part of [
      ...['Asha Rao', 'Buses and budgets', 'work@example.com'],
      ...['Instagram followers: 12,400 (3 December 2026)', 'Jaipur for ₹1,500'],
    ]) {
      assert.ok(copy.includes(part), `${part} is in it`);
    }
    // Not ticked, or not even part of a kit.
    assert.doesNotMatch(copy, /HIDDEN|Masala|Two Reels|kit-\d+@|1,50,000/);
  }
  assert.doesNotMatch(html, /<script|<link|src=/);

  // The file as a brand opens it, and the same ticks after a refresh.
  await eventually(async () => {
    const [kit] = await rowsOf('media_kits', email);
    assert.equal(kit.content.posts[0].approved, true);
  });
  await page.reload();
  await tick('post 1').waitFor();
  assert.equal(await tick('Audience').isChecked(), false);
  await tick('About you').uncheck();
  await eventually(async () =>
    assert.doesNotMatch(await preview.innerText(), /Buses and budgets/),
  );
  await page.setContent(html);
  await fits('kit-file');
  assert.deepEqual(visitor.errors, []);
  await visitor.context.close();
};

/** Guests, two accounts, a wrong address, and a service that is down. */
const whoSeesWhat = async () => {
  const visitor = await open(768);
  const { page, button, box, fits, heading } = visitor;
  const { line, text } = onDeals(visitor);
  const email = 'first@example.com';
  await addDeals(email, manyDeals);
  await addDeals('second@example.com', [
    ['Only theirs', 'lead', null, null, 1],
  ]);
  const [{ id }] = await rowsOf('deals', email);

  // A guest is asked to sign in, and lands where they wanted to go.
  await page.goto(`/deals/${id}`);
  await page.waitForURL(/\/login\?next=/);
  await box('Email').fill('second@example.com');
  await page.getByLabel('Password', { exact: true }).fill('password123');
  await button('Sign in').click();
  await heading('Deal not found').waitFor();
  await page.getByRole('link', { name: 'See your deals' }).click();
  await line('Stage of Only theirs').waitFor();
  await fits('tablet');
  await visitor.signOut();
  await page.goto('/app/plan');
  await heading('Plan').waitFor();
  assert.equal(
    await page.getByRole('link', { name: 'Brand deals' }).count(),
    0,
  );

  await visitor.signIn(email);
  await page.goto('/deals');
  await line('Stage of Masala Co').waitFor();
  assert.equal(await line('Stage of Only theirs').count(), 0);
  await page.goto('/deals/nonsense');
  await page.waitForURL(/\/deals$/);

  // A deal written on without a connection keeps the text and says so.
  await page.goto(`/deals/${id}`);
  await heading('Masala Co').waitFor();
  await visitor.context.setOffline(true);
  await box('Brief').fill('Typed on a train');
  await box('Notes').focus();
  await text('Not saved. Your text is still here.');
  await visitor.context.setOffline(false);
  await button('Save again').click();
  await text('Saved');
  assert.equal((await rowsOf('deals', email))[0].brief, 'Typed on a train');

  // Down from the start: a message and a way to try again, no empty list. Only
  // in this window: the other journeys use the same database.
  const payments = '**/rest/v1/deal_payments?*';
  await page.route(payments, (route) =>
    route.fulfill({
      status: 503,
      headers: { 'access-control-allow-origin': '*' },
      json: { message: 'Service unavailable' },
    }),
  );
  await page.goto('/deals');
  await text(/Couldn't reach your account/);
  assert.equal(await page.getByText('Note your first deal').count(), 0);
  await page.unroute(payments);
  await button('Try again').click();
  await line('Stage of Masala Co').waitFor();

  // Everything is in the file someone takes along.
  await page.goto('/settings#data');
  const file = await visitor.download(
    () => button('Download everything').click(),
    'account.json',
  );
  const { brandDeals } = JSON.parse(await readFile(file, 'utf8'));
  assert.equal(brandDeals.deals.length, manyDeals.length);
  assert.equal(brandDeals.deals[0].brief, 'Typed on a train');
  assert.deepEqual(visitor.errors, []);
  await visitor.context.close();
};

/**
 * The same path when a team walks it: the owner notes the brief and gives out
 * the work, an editor writes on a phone, the owner approves and notes the
 * payment. A viewer reads; another team and a private account get nothing.
 */
const teamwork = async () => {
  const { db } = supabase;
  const ids = {};
  for (const name of ['Asha', 'Ravi', 'Meera', 'Bela', 'Priya']) {
    ids[name] = await supabase.addUser(
      ...[`${name.toLowerCase()}@studio.example.com`, 'password123', name],
    );
  }
  const makeTeam = (name, owner) =>
    actAs(
      db,
      owner,
      async (tx) =>
        (await tx.query('select create_team($1) as id', [name])).rows[0].id,
    );
  const studio = await makeTeam('Studio North', ids.Asha);
  await makeTeam('Studio South', ids.Bela);
  for (const [name, role] of [
    ['Ravi', 'editor'],
    ['Meera', 'viewer'],
  ]) {
    await db.query('insert into team_members values ($1, $2, $3)', [
      ...[studio, ids[name], role],
    ]);
  }
  const enter = async (name, width) => {
    const visitor = await open(width);
    await visitor.signIn(`${name.toLowerCase()}@studio.example.com`);
    return { ...visitor, ...onDeals(visitor) };
  };
  const openTeam = async (visitor, team) => {
    if (visitor.isPhone) await visitor.button('Open menu').click();
    await visitor
      .button(/^Workspace: /)
      .filter({ visible: true })
      .click();
    await visitor.menuItem(team).click();
    await eventually(async () =>
      assert.ok(
        await visitor.page.evaluate(
          () => !document.querySelector('[role=menu]'),
        ),
      ),
    );
  };
  const amounts = /50,000|INVOICE-7/;

  // The owner: the brief, what has to be delivered, who does it, the money.
  const asha = await enter('Asha', 1440);
  await openTeam(asha, 'Studio North');
  await asha.go('Brand deals');
  await asha.heading('Note your first deal').waitFor();
  await asha.button('New deal').click();
  await asha.box('Brand', asha.dialog('New deal')).fill('Masala Co');
  await asha.button('Create deal').click();
  await asha.page.waitForURL(/\/deals\/[0-9a-f-]{36}$/);
  const dealUrl = asha.page.url();
  await asha.box('Brief').fill('Say it is ground fresh.');
  await asha.text(/^Everyone in the team sees this\./);
  await asha.text('Saved');
  await asha.button('Add a deliverable').click();
  const form = asha.dialog('New deliverable');
  await asha.box('What you deliver', form).fill('Masala box Reel');
  await form.getByLabel(/^Due/).fill(dayFromNow(5));
  await asha.button('Add deliverable').click();
  await asha.closed();
  await asha.button('Add the fee').click();
  await asha.line('Amount').fill('50000');
  await asha.button('Save the fee').click();
  await asha.closed();
  await asha.button('Add a payment').click();
  await asha.box(/^What it is for/).fill('INVOICE-7');
  await asha.button('Add payment').click();
  await asha.closed();
  await asha.button('Start a project for Masala box Reel').click();
  await asha.button('Create project').click();
  await asha.closed();
  await asha.page
    .getByRole('link', { name: 'Masala Co: Masala box Reel' })
    .click();
  await asha.page.waitForURL(/\/projects\//);
  await asha.button('Add a task').click();
  await asha.box('What has to be done?').fill('Write the script');
  await asha.line('Who does it?').selectOption({ label: 'Ravi' });
  await asha.button('Add the task').click();
  await asha.text('Ravi');

  // The editor finds the task, writes and asks; amounts are kept from them.
  const ravi = await enter('Ravi', 375);
  await openTeam(ravi, 'Studio North');
  await ravi.text('Write the script');
  await ravi.page
    .getByRole('link', { name: 'Masala Co: Masala box Reel' })
    .first()
    .click();
  await ravi.text(/^For the deal with/);
  await ravi.button('Write script').click();
  await ravi.button('Write the script').click();
  await ravi.page.waitForURL(/\?script=/);
  const review = (visitor) => visitor.section('Review');
  await ravi.button('Ask for a review', review(ravi)).click();
  await ravi.button('Ask for a review', review(ravi)).click();
  await ravi.text(/^You asked for a review/, review(ravi));
  await ravi.page.goto(dealUrl);
  await ravi.text('Waiting for a review', ravi.section('Deliverables'));
  await ravi.text(/^Only admins and the owner of this team see/);
  await ravi.fits('team-deal-editor');
  assert.doesNotMatch(await ravi.page.innerText('body'), amounts);
  await ravi.button('More actions').click();
  await ravi.menuItem('Edit the deal').waitFor();
  assert.equal(await ravi.menuItem('Delete the deal').count(), 0);
  await ravi.page.keyboard.press('Escape');

  // Approved as it is worded now, delivered, and the payment noted.
  await asha.page.goto(dealUrl);
  const work = asha.section('Deliverables');
  await asha.text('Waiting for a review', work);
  await work.getByRole('link').nth(1).click();
  await asha.button('Approve', review(asha)).click();
  await asha.text(/^You approved this/, review(asha));
  await ravi.page.reload();
  await ravi.text('Approved by the team', ravi.section('Deliverables'));
  await ravi.line('Status of Masala box Reel').selectOption('delivered');
  await ravi.text(/^Delivered /, ravi.section('Deliverables'));
  await asha.page.goto(dealUrl);
  await asha.text(/^Delivered /, work);
  await asha.text('Approved by the team', work);
  await asha.button('It was paid: ₹50,000').click();
  await asha.text(/^Paid /, asha.section('Payments'));
  await asha.fits('team-deal-owner');
  const { rows } = await db.query(
    `select p.status, p.amount, p.paid_day, p.user_id, d.status as piece, s.team_id
     from deal_payments p join deal_deliverables d using (deal_id)
     join scripts s on s.project_id = d.project_id where p.team_id = $1`,
    [studio],
  );
  assert.deepEqual(rows, [
    {
      ...{ status: 'paid', amount: 5_000_000, paid_day: dayFromNow(0) },
      ...{ user_id: null, piece: 'delivered', team_id: studio },
    },
  ]);

  // The kit is the team's, for the creator it works for.
  await asha.page.goto('/deals/media-kit');
  await asha.text(/^A page about Studio North for brands\./);
  assert.equal(
    await asha.box('Contact address').inputValue(),
    '',
    "Nobody's sign-in address is suggested",
  );
  await asha.page
    .getByRole('checkbox', { name: 'Show this to brands (Name)' })
    .check();
  await eventually(async () =>
    assert.equal(
      (await db.query('select 1 from media_kits where team_id = $1', [studio]))
        .rows.length,
      1,
    ),
  );

  // A viewer reads all of it, without the money and without a single control.
  const meera = await enter('Meera', 1024);
  await openTeam(meera, 'Studio North');
  await meera.go('Brand deals');
  const dealLink = meera.page.getByRole('link', {
    ...{ name: 'Masala Co', exact: true },
  });
  await dealLink.waitFor();
  assert.equal(await meera.button('New deal').count(), 0);
  assert.equal(await meera.page.getByLabel(/^Stage of /).count(), 0);
  await meera.fits('team-deals-viewer');
  await dealLink.click();
  await meera.text('Say it is ground fresh.');
  await meera.text('Approved by the team');
  await meera.text(/^Only admins and the owner of this team see/);
  await meera.fits('team-deal-viewer');
  const page = meera.page.locator('#page');
  assert.equal(await page.locator('input, select, textarea').count(), 0);
  assert.equal(await page.getByRole('button').count(), 0);
  assert.doesNotMatch(await page.innerText(), amounts);
  await meera.page.goto('/deals/media-kit');
  await meera.page
    .getByRole('article', { name: 'What the brand gets' })
    .getByText('Studio North')
    .waitFor();
  assert.equal(await page.getByRole('checkbox').count(), 0);

  // Another team and a private account: nothing, also with the address.
  for (const [name, team] of [
    ['Bela', 'Studio South'],
    ['Priya', null],
  ]) {
    const stranger = await enter(name, 768);
    if (team) await openTeam(stranger, team);
    await stranger.page.goto('/deals');
    await stranger.heading('Note your first deal').waitFor();
    await stranger.page.goto(dealUrl);
    await stranger.heading('Deal not found').waitFor();
    assert.doesNotMatch(await stranger.page.innerText('body'), /Masala/);
    assert.deepEqual(stranger.errors, []);
    await stranger.context.close();
  }

  // The owner's own deals are a separate list; a link opens the right one.
  await openTeam(asha, 'Your own workspace');
  await asha.go('Brand deals');
  await asha.heading('Note your first deal').waitFor();
  await asha.page.goto(dealUrl);
  await asha.heading('Masala Co').waitFor();
  await asha.button(/^Workspace: Studio North/).waitFor();

  // Removed from the team: the page has nothing for them any more.
  await actAs(db, ids.Asha, (tx) =>
    tx.query('select remove_member($1, $2)', [studio, ids.Ravi]),
  );
  await ravi.page.goto(dealUrl);
  await ravi.toast(/^You're no longer in that team/);
  await ravi.page.goto(dealUrl);
  await ravi.heading('Deal not found').waitFor();
  assert.doesNotMatch(await ravi.page.innerText('body'), /Masala/);
  for (const visitor of [asha, ravi, meera]) {
    assert.deepEqual(visitor.errors, []);
    await visitor.context.close();
  }
};
const hasTeams = existsSync('src/providers/WorkspaceProvider.tsx');
if (!hasTeams) {
  console.log('No team workspaces in this tree: "a team" is not walked.');
}

const passed = await runJourneys(
  {
    'computer: brief to payment': () => briefToPayment(1440),
    'phone: brief to payment': () => briefToPayment(375),
    'computer: pipeline': () => pipeline(1440),
    'small computer: pipeline': () => pipeline(1024),
    'phone: pipeline': () => pipeline(375),
    'computer: media kit': () => mediaKit(1440),
    'phone: media kit': () => mediaKit(375),
    'who sees what': whoSeesWhat,
    ...(hasTeams ? { 'a team': teamwork } : {}),
  },
  { browser, output, only: process.argv[2] },
);
assert.deepEqual(ai.blocked, [], 'Nothing on the internet was asked');
await browser.close();
await site.close();
process.exit(passed ? 0 : 1);
