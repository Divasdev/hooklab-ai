// Script Studio without a browser: timing, scenes, exports, a guest's storage,
// and the editing session that must never lose what someone wrote.
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const storage = new Map();
let storageFull = false;
const localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => {
    if (storageFull) throw new Error('QuotaExceededError');
    storage.set(key, String(value));
  },
  removeItem: (key) => storage.delete(key),
};
globalThis.localStorage = localStorage;
globalThis.window = Object.assign(new EventTarget(), { localStorage });

const bundle = await build({
  stdin: {
    contents: `
      export * from './src/utils/scripts.ts';
      export * from './src/utils/guestScripts.ts';
      export * from './src/utils/scriptSession.ts';
      export { ScriptConflict } from './src/services/scriptService.ts';
      export { CloudError } from './src/services/cloud.ts';
      export { setAccountId } from './src/lib/accountScope.ts';
    `,
    resolveDir: process.cwd(),
    loader: 'ts',
  },
  bundle: true,
  platform: 'browser',
  format: 'esm',
  write: false,
  define: {
    'process.env.NODE_ENV': '"production"',
    'import.meta.env': '{"DEV":false}',
  },
  logLevel: 'error',
});
let tabs = 0;
const openTab = () =>
  import(
    `data:text/javascript;base64,${Buffer.from(
      `${bundle.outputFiles[0].text}\n// tab ${(tabs += 1)}`,
    ).toString('base64')}`
  );
const app = await openTab();
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const until = async (check, what) => {
  for (let tries = 0; tries < 200; tries += 1) {
    if (check()) return;
    await wait(5);
  }
  assert.fail(`Never happened: ${what}`);
};

const brief = app.parseBrief({
  idea: 'Jaipur in a weekend',
  facts: 'I spent ₹3,480 in two days.',
  hook: 'Jaipur mein do din, sirf ₹3,480.',
  tone: 'Funny',
  goal: 'saves',
});
const scene = (id, spoken, more = {}) =>
  app.parseScene({ id, spoken, ...more });
const content = (more = {}) => ({
  title: 'Jaipur weekend',
  platform: 'Instagram Reels',
  language: 'Hinglish',
  seconds: 30,
  status: 'draft',
  brief,
  scenes: [
    scene('one', brief.hook, { part: 'opening' }),
    scene('two', 'Hostel ka bill dekho.'),
    scene('three', 'Yeh list save kar lo.', { part: 'payoff' }),
  ],
  ...more,
});

// --- Reading stored scripts -------------------------------------------------
{
  assert.equal(app.parseScript(null), null);
  assert.equal(app.parseScript({ id: 'x', title: 'No platform' }), null);
  const script = app.parseScript({
    ...content({ seconds: 31, scenes: [scene('a', 'One'), scene('a', 'Two')] }),
    id: 'x',
  });
  assert.equal(script.seconds, 30, 'an unknown length becomes the usual one');
  assert.notEqual(script.scenes[0].id, script.scenes[1].id);
  assert.equal(
    app.parseScene({ spoken: 'a', hold: 900 }).hold,
    30,
    'a silly pause is cut',
  );
  assert.equal(app.parseScene({ hold: 'x' }).hold, 0);
  assert.equal(
    app.parseScript({ ...content({ title: ' ' }), id: 'x' }).title,
    'Untitled script',
    'clearing the name does not lose the script',
  );
  // The same fields in another order are the same text.
  const { brief: b, ...rest } = content();
  assert.ok(app.sameContent({ brief: b, ...rest }, content()));
  assert.ok(!app.sameContent(content({ title: 'Other' }), content()));
}

// --- Timing -----------------------------------------------------------------
{
  const words = (count) =>
    Array.from({ length: count }, () => 'word').join(' ');
  assert.equal(app.wordCount('  one   two\nthree '), 3);
  assert.equal(app.wordCount(''), 0);
  const quiet = scene('q', '', { hold: 3 });
  assert.equal(app.sceneSeconds(quiet), 3, 'a silent shot still takes time');
  const long = app.scriptTiming([scene('a', words(120))], 30);
  assert.equal(long.words, 120);
  assert.equal(long.fit, 'over');
  assert.ok(long.difference > 0);
  assert.equal(app.scriptTiming([scene('a', words(5))], 60).fit, 'short');
  const exact = app.scriptTiming([scene('a', '', { hold: 30 })], 30);
  assert.equal(exact.fit, 'fits');
}

// --- Scenes -----------------------------------------------------------------
{
  const { scenes } = content();
  const ids = (list) => list.map(({ id }) => id).join(' ');
  assert.equal(ids(app.moveScene(scenes, 'two', -1)), 'two one three');
  assert.equal(app.moveScene(scenes, 'one', -1), scenes, 'already first');
  assert.equal(app.moveScene(scenes, 'three', 1), scenes, 'already last');
  assert.equal(
    ids(app.insertAfter(scenes, 'one', scene('new', ''))),
    'one new two three',
  );
  assert.equal(
    ids(app.insertAfter(scenes, null, scene('new', ''))),
    'new one two three',
  );

  const open = scene('x', 'It cost ₹2,999 and took ___ hours.', {
    fillIn: 'How long it took you.',
    checkNumbers: ['₹2,999', '40%'],
  });
  assert.deepEqual(app.openNumbers(open), ['₹2,999'], '40% is not in the text');
  assert.equal(app.openFillIn(open), 'How long it took you.');
  assert.equal(app.openFillIn({ ...open, spoken: 'Took six hours.' }), null);
  assert.equal(app.countOpen([open, ...scenes]), 1);

  const blank = app.blankScenes({ hook: 'Hi.', cta: 'Follow.' });
  assert.deepEqual(
    blank.map(({ part }) => part),
    ['opening', 'body', 'payoff', 'cta'],
  );
  assert.equal(blank[0].spoken, 'Hi.');
}

// --- Another hook -----------------------------------------------------------
{
  const swapped = app.replaceHook(content(), 'Do din, ek budget.');
  assert.equal(swapped.scenes[0].spoken, 'Do din, ek budget.');
  assert.equal(swapped.brief.hook, 'Do din, ek budget.');
  assert.equal(swapped.scenes[0].id, 'one');
  const extended = content();
  extended.scenes[0] = scene('one', `${brief.hook} Sach mein.`);
  assert.equal(
    app.replaceHook(extended, 'New.').scenes[0].spoken,
    'New. Sach mein.',
    "the creator's own words after the hook stay",
  );
  const rewritten = content();
  rewritten.scenes[0] = scene('one', 'My own opening.');
  assert.equal(
    app.replaceHook(rewritten, 'New.').scenes[0].spoken,
    'New.\nMy own opening.',
  );
}

// --- Taking it elsewhere ----------------------------------------------------
{
  const script = content();
  script.scenes[1] = scene('two', 'It cost *a lot*: ₹2,999.\n# Not a heading', {
    onScreen: '₹2,999?',
    visual: 'The bill',
    checkNumbers: ['₹2,999'],
  });
  assert.equal(app.spokenText(script.scenes).split('\n\n').length, 3);
  const markdown = app.toMarkdown(script);
  assert.match(markdown, /^# Jaipur weekend\n/);
  assert.match(markdown, /## 2\. Body \(about [\d.]+ s\)/);
  assert.match(
    markdown,
    /> It cost \\\*a lot\\\*: ₹2,999\.\n> \\# Not a heading/,
  );
  assert.match(markdown, /\*\*Check:\*\* ₹2,999/);
  const plain = app.toPlainText(script);
  assert.match(plain, /1\. OPENING/);
  assert.match(plain, /Shot: The bill/);
  assert.equal(
    app.fileNameFor('Jaipur: 2 din / ₹3,480!', 'md'),
    'jaipur-2-din-3-480.md',
  );
  assert.equal(app.fileNameFor('दो दिन जयपुर', 'txt'), 'दो-दिन-जयपुर.txt');
  assert.equal(app.fileNameFor('???', 'txt'), 'script.txt');
}

// --- A guest's scripts ------------------------------------------------------
const newScript = (clientId, more) => ({
  ...content(more),
  clientId,
  projectId: null,
});
{
  const { guestScripts } = app;
  const first = await guestScripts.create(newScript('guest-1'));
  const again = await guestScripts.create(
    newScript('guest-1', { title: 'Twice' }),
  );
  assert.equal(again.title, first.title, 'asking twice makes one script');
  assert.equal((await guestScripts.list()).length, 1);

  const saved = await guestScripts.save(
    first.id,
    1,
    content({ title: 'Changed' }),
  );
  assert.equal(saved.revision, 2);
  await assert.rejects(
    guestScripts.save(first.id, 1, content({ title: 'Late' })),
    (error) =>
      error instanceof app.ScriptConflict && error.newest.title === 'Changed',
  );
  const otherTab = await openTab();
  assert.equal((await otherTab.guestScripts.load(first.id)).title, 'Changed');

  for (let number = 0; number < 14; number += 1) {
    await guestScripts.addVersion(
      first.id,
      'manual',
      content({ title: `v${number}` }),
    );
  }
  const versions = await guestScripts.listVersions(first.id);
  assert.equal(versions.length, 10);
  assert.equal(versions[0].content.title, 'v13', 'newest first');

  storageFull = true;
  await assert.rejects(
    guestScripts.save(first.id, 2, content({ title: 'No room' })),
    (error) => error.problem === 'full' && /isn't saved/.test(error.message),
  );
  storageFull = false;

  await guestScripts.remove(first.id);
  assert.equal((await guestScripts.listVersions(first.id)).length, 0);
  await assert.rejects(guestScripts.load(first.id), { problem: 'missing' });
}

// --- Editing ----------------------------------------------------------------
/** Storage under the test's control: slow, offline or changed by someone else. */
const createStorage = (script) => {
  const state = { script, versions: [], saves: 0, gate: null, fail: null };
  return {
    state,
    load: async () => state.script,
    save: async (id, revision, next) => {
      state.saves += 1;
      if (state.gate) await state.gate;
      if (state.fail) throw state.fail;
      if (revision !== state.script.revision) {
        throw new app.ScriptConflict(state.script);
      }
      state.script = { ...state.script, ...next, revision: revision + 1 };
      return state.script;
    },
    addVersion: async (id, reason, kept) => {
      if (state.fail) throw state.fail;
      state.versions.push({
        id: `v${state.versions.length}`,
        reason,
        content: kept,
      });
    },
  };
};
const stored = (id, more) => app.parseScript({ ...content(more), id });
const titled = (title) => (script) => ({ ...script, title });
const options = (more) => ({
  isOwner: () => true,
  delay: 10,
  retryDelay: 20,
  ...more,
});
const unsaved = () => app.unsavedScriptsStore.get();

// Typing is saved once, a moment after it stops.
{
  const at = createStorage(stored('s1'));
  const session = app.openScriptSession(at.state.script, at, options());
  for (const title of ['J', 'Ja', 'Jaipur']) session.change(titled(title));
  assert.equal(session.getState().status, 'unsaved');
  assert.equal(unsaved().length, 1, 'kept in this browser at once');
  await until(() => session.getState().status === 'saved', 'autosave');
  assert.equal(at.state.saves, 1);
  assert.equal(at.state.script.title, 'Jaipur');
  assert.equal(unsaved().length, 0);
  session.change((script) => script);
  assert.equal(session.getState().status, 'saved');
  session.close();
}

// What is typed during a slow save is saved after it, not lost by its answer.
{
  const at = createStorage(stored('s2'));
  let release;
  at.state.gate = new Promise((resolve) => (release = resolve));
  const session = app.openScriptSession(at.state.script, at, options());
  session.change(titled('First'));
  await until(() => at.state.saves === 1, 'the first save starts');
  session.change(titled('Second'));
  release();
  await until(() => session.getState().status === 'saved', 'both saved');
  assert.equal(session.getState().script.title, 'Second');
  assert.equal(at.state.script.title, 'Second');
  session.close();
}

// Offline: it says so, keeps the text through a reload and tries again.
{
  const at = createStorage(stored('s3'));
  at.state.fail = new app.CloudError('offline');
  const session = app.openScriptSession(at.state.script, at, options());
  session.change(titled('Written offline'));
  assert.equal(await session.flush(), false);
  assert.equal(session.getState().status, 'failed');
  assert.match(session.getState().problem, /connection/);
  session.close();

  const reopened = app.openScriptSession(at.state.script, at, options());
  assert.equal(reopened.getState().script.title, 'Written offline');
  assert.equal(reopened.getState().recovered, true);
  at.state.fail = null;
  await until(() => reopened.getState().status === 'saved', 'saved after all');
  assert.equal(at.state.script.title, 'Written offline');
  reopened.close();
}

// Two tabs changed the text: nobody is overwritten and the other text is kept.
for (const keep of ['mine', 'theirs']) {
  const at = createStorage(stored(`s4-${keep}`));
  const session = app.openScriptSession(at.state.script, at, options());
  at.state.script = { ...at.state.script, title: 'Theirs', revision: 2 };
  session.change(titled('Mine'));
  await until(() => session.getState().status === 'conflict', 'the conflict');
  assert.equal(at.state.script.title, 'Theirs', 'not overwritten');
  assert.equal(session.getState().script.title, 'Mine', 'still on screen');
  session.change(titled('Mine, more'));
  assert.equal(session.getState().status, 'conflict', 'typing decides nothing');
  assert.equal(await session.resolve(keep), true);
  const [winner, loser] =
    keep === 'mine' ? ['Mine, more', 'Theirs'] : ['Theirs', 'Mine, more'];
  assert.equal(at.state.script.title, winner);
  assert.equal(session.getState().script.title, winner);
  assert.equal(session.getState().status, 'saved');
  assert.equal(at.state.versions[0].reason, 'conflict');
  assert.equal(at.state.versions[0].content.title, loser);
  assert.equal(unsaved().length, 0);
  session.close();
}

// Only the project changed elsewhere: there is nothing to decide.
{
  const at = createStorage(stored('s5'));
  const session = app.openScriptSession(at.state.script, at, options());
  at.state.script = { ...at.state.script, projectId: 'p1', revision: 2 };
  session.change(titled('Mine'));
  await until(() => session.getState().status === 'saved', 'saved');
  assert.equal(at.state.script.title, 'Mine');
  assert.equal(session.getState().script.projectId, 'p1');
  session.close();
}

// Unsaved work from before someone else's save also has to be decided.
{
  const at = createStorage(stored('s6'));
  at.state.fail = new app.CloudError('offline');
  const session = app.openScriptSession(at.state.script, at, options());
  session.change(titled('Mine'));
  await session.flush();
  session.close();
  await wait(5);
  at.state.fail = null;
  at.state.script = { ...at.state.script, title: 'Theirs', revision: 2 };
  const reopened = app.openScriptSession(at.state.script, at, options());
  assert.equal(reopened.getState().status, 'conflict');
  assert.equal(reopened.getState().script.title, 'Mine');
  await reopened.resolve('theirs');
  assert.equal(reopened.getState().script.title, 'Theirs');
  reopened.close();
}

// Replacing text keeps the old one first, and doesn't happen without it.
{
  const at = createStorage(stored('s7'));
  const session = app.openScriptSession(at.state.script, at, options());
  const shorter = (script) => ({
    ...script,
    scenes: script.scenes.map((item) =>
      item.id === 'two' ? { ...item, spoken: 'Bill dekho.' } : item,
    ),
  });
  assert.equal(await session.replace('ai_scene', shorter), true);
  await session.flush();
  assert.equal(at.state.script.scenes[1].spoken, 'Bill dekho.');
  assert.equal(at.state.script.scenes[0].spoken, brief.hook, 'only that scene');
  const [version] = at.state.versions;
  assert.equal(version.content.scenes[1].spoken, 'Hostel ka bill dekho.');

  assert.equal(await session.restore(version), true);
  await session.flush();
  assert.equal(at.state.script.scenes[1].spoken, 'Hostel ka bill dekho.');
  assert.equal(at.state.versions[1].reason, 'restore');
  assert.equal(at.state.versions[1].content.scenes[1].spoken, 'Bill dekho.');

  at.state.fail = new app.CloudError('offline');
  assert.equal(await session.replace('ai_scene', shorter), false);
  assert.equal(
    session.getState().script.scenes[1].spoken,
    'Hostel ka bill dekho.',
  );
  assert.match(session.getState().problem, /nothing was replaced/);
  session.close();
}

// Someone else signed in: a late save must not reach their account.
{
  const at = createStorage(stored('s8'));
  let isOwner = true;
  const session = app.openScriptSession(
    at.state.script,
    at,
    options({ isOwner: () => isOwner }),
  );
  session.change(titled('Private'));
  isOwner = false;
  app.setAccountId('00000000-0000-4000-8000-000000000002');
  assert.equal(await session.flush(), false);
  session.change(titled('Private, more'));
  session.close();
  await wait(30);
  assert.equal(at.state.saves, 0);
  assert.equal(
    unsaved().length,
    0,
    "nothing of it in the other's browser copy",
  );
}

// Deleted in another tab: the text stays on screen and it says why.
{
  const at = createStorage(stored('s9'));
  at.state.fail = new app.CloudError('missing');
  const session = app.openScriptSession(at.state.script, at, options());
  session.change(titled('Mine'));
  await session.flush();
  assert.equal(session.getState().gone, true);
  assert.equal(session.getState().script.title, 'Mine');
  session.close();
}

// Neither the account nor this browser could keep it: closing would lose it.
{
  const at = createStorage(stored('s10'));
  at.state.fail = new app.CloudError('offline');
  const session = app.openScriptSession(at.state.script, at, options());
  storageFull = true;
  session.change(titled('Mine'));
  assert.equal(session.getState().atRisk, true);
  storageFull = false;
  session.change(titled('Mine, more'));
  assert.equal(session.getState().atRisk, false);
  session.close();
}

console.log('Script Studio tests passed.');
process.exit(0);
