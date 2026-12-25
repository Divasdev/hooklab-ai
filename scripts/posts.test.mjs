// Post texts without a browser: what each app accepts, new text that never
// replaces someone's own, replies that come late, and saving as a guest, in an
// account and on two devices at once. The account part talks to the stand-in
// for Supabase; the AI is a function in this file.
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { build } from 'esbuild';

import { startSupabase } from './supabase-local.mjs';

// First, because its database looks for a browser when it starts.
const supabase = await startSupabase();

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
globalThis.window = Object.assign(new EventTarget(), {
  localStorage,
  location: { origin: 'https://hooklab.test' },
});
console.warn = () => {};

const { outputFiles } = await build({
  stdin: {
    contents: [
      'data/publishing',
      'lib/accountScope',
      'services/authService',
      'services/cloud',
      'services/postService',
      'services/scriptService',
      'types/publishing',
      'utils/documentSession',
      'utils/guestPosts',
      'utils/localStore',
      'utils/postDrafts',
      'utils/publishing',
      'utils/scripts',
      'utils/transcriptSetup',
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
const folder = await mkdtemp(join(tmpdir(), 'hooklab-posts-'));
const file = join(folder, 'app.mjs');
await writeFile(file, outputFiles[0].text);
const app = await import(pathToFileURL(file).href);

const failsAs = (promise, problem) =>
  assert.rejects(promise, (error) => {
    assert.equal(error.problem, problem, error.stack);
    return true;
  });
const until = async (check, what) => {
  for (let tries = 0; tries < 400; tries += 1) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  assert.fail(`Never happened: ${what}`);
};

const reels = 'Instagram Reels';
const shorts = 'YouTube Shorts';
const words = 'I spent ₹3,480 in Jaipur.\n\nThe bus was the best part.';
const mark = app.markOf(words);
const post = {
  platform: reels,
  titles: ['Jaipur, ₹3,480', 'The bus was better', 'Two days'],
  caption: 'The bill, line by line. Hotel: ₹900.',
  tags: ['Jaipur', 'BusTrip'],
  script: 'Two days in Jaipur.\n\nThis is the bill.\n\nThe bus wins.',
  slides: [
    { heading: 'The bill', text: 'Two days' },
    { heading: 'The bus', text: 'Cheap and slow' },
  ],
  check_numbers: ['₹900'],
};
const empty = app.publishContentOf({
  title: 'Jaipur',
  language: 'English',
  transcript: '',
  versions: [],
});
const draftsOf = (source, from = post) =>
  app.piecesOf(from).map((part) => ({
    source,
    platform: from.platform,
    madeFrom: mark,
    ...part,
  }));
const place = (content, drafts) =>
  drafts.reduce(
    (result, draft, index) =>
      app.changeVersion(result, draft.platform, (version) =>
        app.placeDraft(version, { id: `d${index}`, ...draft }),
      ),
    content,
  );

// --- What each app accepts -----------------------------------------------------
{
  assert.equal(app.lengthFor(reels, 'title', 'x'.repeat(500)), null);
  assert.deepEqual(app.lengthFor(shorts, 'title', 'x'.repeat(101)), {
    length: 101,
    max: 100,
    inBytes: false,
  });
  assert.equal(app.lengthFor(reels, 'caption', 'नमस्ते').length, 6);
  assert.equal(
    app.lengthFor(shorts, 'caption', 'नमस्ते').length,
    18,
    'YouTube counts bytes, so Hindi fills it three times as fast',
  );

  assert.deepEqual(app.readTags(['#Jaipur', 'bus trip', '#a #b', '#', 'a!']), [
    'Jaipur',
    'bustrip',
    'a',
    'b',
  ]);
  assert.deepEqual(app.readTags(['#जयपुर_यात्रा']), ['जयपुर_यात्रा']);

  assert.equal(app.toLink(''), '');
  assert.equal(
    app.toLink('instagram.com/reel/x'),
    'https://instagram.com/reel/x',
  );
  for (const wrong of ['javascript:alert(1)', 'http://a.b', 'hello', 'a b.c']) {
    assert.equal(app.toLink(wrong), null, wrong);
  }
  assert.equal(
    app.parsePostVersion({
      id: reels,
      posted: { day: '2026-12-20', url: 'javascript:alert(1)' },
    }).posted.url,
    '',
    'A stored address is checked too: the page makes a link of it',
  );
}

// --- New text and the creator's own --------------------------------------------
{
  const written = place(empty, draftsOf('script:a'));
  const version = app.versionOf(written, reels);
  assert.equal(version.title, 'Jaipur, ₹3,480');
  assert.deepEqual(version.titles, ['The bus was better', 'Two days']);
  assert.equal(version.checklist.length, app.checklists[reels].length);
  assert.deepEqual(app.openPostNumbers(version, 'caption'), ['₹900']);
  assert.deepEqual(app.openPostNumbers(version, 'titles'), []);
  assert.deepEqual(
    app.openPostNumbers({ ...version, caption: 'The bill.' }),
    [],
    'A figure that was taken out needs no check',
  );
  assert.deepEqual(app.outdatedPieces(version, words), []);
  assert.deepEqual(
    app.outdatedPieces(version, ` ${words.replace('\n\n', '\n')} `),
    [],
    'Only the words count',
  );
  assert.deepEqual(app.outdatedPieces(version, `${words} And the food.`), [
    'titles',
    'caption',
    'script',
    'slides',
  ]);
  const kept = app.keepPieces(version, ['titles', 'caption'], 'New words');
  assert.deepEqual(app.outdatedPieces(kept, 'New words'), ['script', 'slides']);
  assert.deepEqual(
    app.outdatedPieces({ ...kept, script: '', slides: [] }, 'New words'),
    [],
  );
  const byHand = { ...app.newPostVersion(reels), caption: 'My own words' };
  assert.deepEqual(app.outdatedPieces(byHand, 'Anything'), []);

  // One piece changes, the others stay, and it can be taken back.
  const draft = {
    id: 'new',
    source: 'script:a',
    platform: reels,
    piece: 'caption',
    madeFrom: 'later',
    draft: { caption: 'Another one, 40% less.', check_numbers: ['40%'] },
  };
  const changed = app.placeDraft(version, draft);
  assert.equal(changed.title, version.title);
  assert.equal(changed.madeFrom.caption, 'later');
  assert.equal(changed.madeFrom.titles, mark);
  assert.deepEqual(changed.checkNumbers, ['40%']);
  assert.deepEqual(app.restorePiece(changed, version, 'caption'), {
    ...version,
    checkNumbers: ['40%', '₹900'],
  });
  assert.deepEqual(
    app.openPostNumbers(app.restorePiece(changed, version, 'caption')),
    ['₹900'],
  );

  // Placed twice, in two tabs, it is still one carousel.
  assert.deepEqual(app.placeDraft(version, draft), changed);
  const slides = draftsOf('script:a')[3];
  assert.deepEqual(
    app.placeDraft(byHand, { id: 'one', ...slides }).slides,
    app.placeDraft(byHand, { id: 'one', ...slides }).slides,
  );
  assert.deepEqual(
    app.piecesOf({ ...post, slides: [] }).map(({ piece }) => piece),
    ['titles', 'caption', 'script'],
  );
}

// --- Taking it along ------------------------------------------------------------
{
  const content = place(empty, draftsOf('script:a'));
  const version = app.versionOf(content, reels);
  assert.equal(
    app.captionToPaste(version),
    'The bill, line by line. Hotel: ₹900.\n\n#Jaipur #BusTrip',
  );
  const text = app.postsToMarkdown('Jaipur', [
    {
      ...version,
      checklist: [
        { id: 'a', text: 'Cover chosen', done: true },
        { id: 'b', text: 'Tagged', done: false },
      ],
      posted: { day: '2026-12-20', url: 'https://example.com/p' },
    },
  ]);
  for (const part of [
    '# Jaipur\n',
    '## Instagram Reels',
    'Posted on 2026-12-20: https://example.com/p',
    'The bus was better',
    '#Jaipur #BusTrip',
    '1. The bill\nTwo days',
    '- [x] Cover chosen',
    '- [ ] Tagged',
  ]) {
    assert.ok(text.includes(part), part);
  }

  // The short version as a script: a scene for each paragraph, made once.
  const source = { kind: 'script', id: 'a' };
  const script = app.scriptFromPost(source, content, {
    ...version,
    script: `${version.script} Only ₹900.`,
  });
  assert.deepEqual(
    script.scenes.map(({ part, spoken }) => [part, spoken]),
    [
      ['opening', 'Two days in Jaipur.'],
      ['body', 'This is the bill.'],
      ['payoff', 'The bus wins. Only ₹900.'],
    ],
  );
  assert.deepEqual(script.scenes[2].checkNumbers, ['₹900'], 'Still to check');
  assert.equal(script.platform, reels);
  assert.equal(script.seconds, 15);
  assert.ok(script.clientId.length <= 80);
  const again = (id, change = {}) =>
    app.scriptFromPost(
      { ...source, id },
      { ...content, title: 'Renamed' },
      {
        ...version,
        script: `${version.script} Only ₹900.`,
        ...change,
      },
    ).clientId;
  assert.equal(again('a'), script.clientId);
  assert.notEqual(again('b'), script.clientId);
  assert.notEqual(again('a', { script: 'Something else' }), script.clientId);
  assert.ok(app.parseScript({ ...script, id: 'x' }), 'A usable script');
}

// --- A pasted transcript ----------------------------------------------------------
{
  const spoken = 'So we took the bus.\nIt was 12 hours.';
  const subtitles = `1\n00:00:01,000 --> 00:00:03,000\nSo we took the bus.\n\n2\n00:00:03,000 --> 00:00:05,000\nIt was 12 hours.`;
  assert.equal(
    app.cleanTranscript(subtitles).replace(/\n+/g, '\n'),
    spoken,
    'A figure that is said stays, a subtitle number goes',
  );
  assert.equal(
    app.cleanTranscript('0:00\nSo we took the bus.\n0:03\nIt was 12 hours.'),
    spoken,
  );
  assert.equal(
    app.cleanTranscript('[0:00] So we took the bus.\n[0:03] It was 12 hours.'),
    spoken,
  );
  const plain = 'We left at 5:30 and\n5:30 is early.';
  assert.equal(app.cleanTranscript(` ${plain}\n`), plain, 'One is a real time');
  assert.equal(
    app.titleForTranscript(` ${spoken} `),
    spoken.replace('\n', ' '),
  );
  assert.ok(app.titleForTranscript('word '.repeat(50)).length <= 61);
}

// --- Whatever is found in storage becomes usable -----------------------------------
{
  assert.equal(app.parsePublishSet({ id: 'x' }), null, 'Belongs to nothing');
  assert.equal(
    app.parsePublishSet({ id: 'x', scriptId: 's', transcript: 'both' }),
    null,
  );
  const odd = app.parsePublishContent({
    language: 'French',
    versions: [
      { id: 'TikTok', titles: 'no', slides: [{ id: 'a' }, { id: 'a' }, 3] },
      { id: 'MySpace' },
      { id: shorts, caption: 'x'.repeat(9000), posted: { day: 'soon' } },
      { id: 'TikTok', title: 'second' },
    ],
  });
  assert.equal(odd.language, 'English');
  assert.deepEqual(
    odd.versions.map(({ id }) => id),
    [shorts, reels, 'TikTok'],
    'One of each, always',
  );
  assert.equal(odd.versions[0].caption.length, app.postLimits.caption);
  assert.equal(odd.versions[0].posted, null);
  assert.equal(odd.versions[2].slides.length, 1);
  assert.equal(odd.versions[2].title, '');
  assert.deepEqual(odd.versions[1], app.newPostVersion(reels));
}

// --- A guest's browser --------------------------------------------------------------
const script = { kind: 'script', id: 'script-1' };
{
  const { guestPosts } = app;
  assert.equal(await guestPosts.load(script), null);
  const first = await guestPosts.save(script, 0, empty);
  assert.equal(first.revision, 1);
  await assert.rejects(
    guestPosts.save(script, 0, { ...empty, title: 'Other tab' }),
    (error) =>
      error.name === 'NewerVersion' && error.newest.content.title === 'Jaipur',
  );
  const transcript = { ...empty, transcript: 'What was said that evening' };
  const [one, two] = await Promise.all([
    guestPosts.start('t-1', transcript),
    guestPosts.start('t-1', { ...transcript, title: 'Pressed twice' }),
  ]);
  assert.deepEqual(one, two, 'Asked twice, made once');
  assert.deepEqual(
    (await guestPosts.listTranscripts()).map(({ id }) => id),
    ['t-1'],
    'The one of a script is found by its script',
  );
  await failsAs(guestPosts.load({ kind: 'transcript', id: 'gone' }), 'missing');

  storageFull = true;
  await failsAs(guestPosts.save(script, 1, { ...empty, title: 'X' }), 'full');
  storageFull = false;
  assert.equal((await guestPosts.load(script)).title, 'Jaipur');

  app.guestPostsStore.set((sets) => [
    ...sets,
    ...Array.from({ length: app.guestPostLimit - sets.length }, (_, n) => ({
      ...one,
      id: `more-${n}`,
    })),
  ]);
  await failsAs(guestPosts.start('t-2', transcript), 'full');
  await guestPosts.save(script, 1, empty);
  app.removeGuestPosts(script.id);
  assert.equal(await guestPosts.load(script), null, 'Goes with its script');
  await guestPosts.start('t-2', transcript);
  await guestPosts.remove('t-2');
  app.guestPostsStore.set([]);
}

// --- Replies on their way --------------------------------------------------------------
{
  const waiting = () => app.postDraftsStore.get();
  let answer;
  const slow = () => new Promise((resolve) => (answer = resolve));

  // Another script is open when it arrives: it waits for its own.
  const job = app.runPostJob('script:a', slow);
  assert.equal(app.postJobs.get().get('script:a').state, 'asking');
  assert.equal(
    await app.runPostJob('script:a', () => assert.fail('Asked twice')),
    'dropped',
  );
  answer(draftsOf('script:a'));
  assert.equal(await job, 'written');
  assert.equal(app.postJobs.get().size, 0);
  assert.equal(waiting().length, 4);
  assert.ok(waiting().every(({ source }) => source === 'script:a'));

  // It may fill what is empty, and nothing else.
  const own = app.changeVersion(empty, reels, (version) => ({
    ...version,
    caption: 'Typed while waiting',
  }));
  assert.deepEqual(
    waiting()
      .filter((draft) => app.isWelcome(own, draft))
      .map(({ piece }) => piece),
    ['titles', 'script', 'slides'],
  );
  // A newer text takes the place of one nobody looked at.
  await app.runPostJob('script:a|x', async () => [
    { ...draftsOf('script:a')[1], draft: { caption: 'Newest', tags: [] } },
  ]);
  assert.equal(waiting().length, 4);
  assert.equal(
    waiting().find(({ piece }) => piece === 'caption').draft.caption,
    'Newest',
  );
  app.dropDrafts(waiting().map(({ id }) => id));
  assert.deepEqual(waiting(), []);

  // Someone signs in while it is being written.
  const userId = '11111111-1111-4111-8111-111111111111';
  const late = app.runPostJob('script:a', slow);
  app.setAccountId(userId);
  assert.equal(app.postJobs.get().size, 0, 'Not theirs to see');
  answer(draftsOf('script:a'));
  assert.equal(await late, 'dropped');
  assert.deepEqual(waiting(), []);
  app.setAccountId(null);
  assert.deepEqual(waiting(), []);

  assert.equal(
    await app.runPostJob('script:a', async () => {
      throw new Error('secret detail');
    }),
    'failed',
  );
  assert.doesNotMatch(
    app.postJobs.get().get('script:a').message,
    /secret detail/,
  );
  app.postJobs.dismiss('script:a');
}

// --- An account, and two devices -------------------------------------------------------
const session = (stored, save) =>
  app.openDocumentSession('script:x', stored, {
    save,
    unsaved: app.createLocalStore('hooklab_test_unsaved', (value) =>
      Array.isArray(value) ? value : [],
    ),
    isOwner: () => true,
    delay: 1,
    retryDelay: 5,
  });
{
  const { cloudPosts } = app;
  const ids = {
    asha: await supabase.addUser('asha@example.com', 'password123', 'Asha'),
    ravi: await supabase.addUser('ravi@example.com', 'password123', 'Ravi'),
  };
  const signIn = async (name) => {
    await app.signIn(`${name}@example.com`, 'password123');
    app.setAccountId(ids[name]);
  };
  await signIn('asha');
  const made = await app.cloudScripts.create({
    ...app.scriptFromPost(
      { kind: 'script', id: 'a' },
      empty,
      app.versionOf(place(empty, draftsOf('script:a')), reels),
    ),
    clientId: 'guest-script',
  });
  const source = { kind: 'script', id: made.id };
  assert.equal(await cloudPosts.load(source), null);

  // Both devices start from nothing; both changes stay, in one row.
  const save = (_, revision, content) =>
    cloudPosts.save(source, revision, content).then(app.toStoredPosts);
  const nothing = { revision: 0, content: empty };
  const laptop = session(nothing, save);
  const phone = session(nothing, save);
  laptop.change((now) =>
    app.changeVersion(now, reels, (item) => ({ ...item, caption: 'Laptop' })),
  );
  assert.ok(await laptop.flush());
  const [tick] = app.checklists[reels];
  phone.change((now) =>
    app.changeVersion(now, reels, (item) => ({
      ...item,
      checklist: item.checklist.map((check) => ({
        ...check,
        done: check.id === tick.id,
      })),
    })),
  );
  phone.change((now) =>
    app.changeVersion(now, shorts, (item) => ({ ...item, title: 'Phone' })),
  );
  assert.ok(await phone.flush());
  const both = await cloudPosts.load(source);
  assert.equal(app.versionOf(both, reels).caption, 'Laptop');
  assert.equal(app.versionOf(both, reels).checklist[0].done, true);
  assert.equal(app.versionOf(both, shorts).title, 'Phone');
  laptop.close();
  phone.close();

  // The connection goes while saving: the text stays and is sent once.
  const device = session(app.toStoredPosts(both), save);
  supabase.failing.add('publish_sets');
  device.change((now) =>
    app.changeVersion(now, reels, (item) => ({ ...item, caption: 'Offline' })),
  );
  assert.equal(await device.flush(), false);
  assert.equal(device.getState().status, 'failed');
  supabase.failing.clear();
  await until(() => device.getState().status === 'saved', 'saved again');
  device.close();
  const after = await cloudPosts.load(source);
  assert.equal(app.versionOf(after, reels).caption, 'Offline');
  assert.equal(after.revision, both.revision + 1);

  // The reply to "save" got lost. Trying again makes no second one.
  const transcript = { ...empty, transcript: 'What was said that evening' };
  await cloudPosts.start('t-1', transcript);
  await cloudPosts.start('t-1', transcript);
  assert.equal((await cloudPosts.listTranscripts()).length, 1);
  assert.equal((await app.listPosts()).length, 2);

  // A guest's sets come along with their scripts, once, and replace nothing.
  const set = (id, scriptId, title) => ({
    ...empty,
    id,
    title,
    scriptId,
    transcript: scriptId ? '' : 'Something said',
    versions: [],
    revision: 3,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-02T10:00:00.000Z',
  });
  const copies = [
    { set: set('g-1', 'local', 'Mine'), scriptClientId: 'guest-script' },
    { set: set('g-2', null, 'Talk'), scriptClientId: null },
    { set: set('g-3', 'lost', 'No script'), scriptClientId: 'unknown' },
  ];
  assert.equal(await app.addPostCopies(copies), 1);
  assert.equal(await app.addPostCopies(copies), 0);
  assert.equal((await cloudPosts.load(source)).title, 'Jaipur');
  const other = await app.cloudScripts.create({
    ...app.contentOf(made),
    clientId: 'unknown',
    projectId: null,
  });
  assert.equal(await app.addPostCopies(copies), 1, 'Its script came later');
  assert.equal(
    (await cloudPosts.load({ kind: 'script', id: other.id })).title,
    'No script',
  );

  // Someone else finds none of it, by list or by id, and can't write to it.
  await app.signOut();
  await signIn('ravi');
  assert.deepEqual(await app.listPosts(), []);
  assert.equal(await cloudPosts.load(source), null);
  await failsAs(cloudPosts.load({ kind: 'transcript', id: 't-1' }), 'missing');
  await assert.rejects(cloudPosts.save(source, 0, empty));
  await failsAs(
    cloudPosts.save({ kind: 'transcript', id: 't-1' }, 1, transcript),
    'missing',
  );
  await cloudPosts.remove('t-1');
  await app.signOut();

  await signIn('asha');
  assert.equal((await app.listPosts()).length, 4, 'Nothing of it was touched');
  await app.cloudScripts.remove(made.id);
  assert.equal(await cloudPosts.load(source), null, 'Goes with its script');
  await failsAs(cloudPosts.save(source, 2, empty), 'missing');
  await cloudPosts.remove('t-1');
  assert.equal((await app.listPosts()).length, 2);
}

await supabase.close();
await rm(folder, { recursive: true, force: true });
console.log('Post texts: limits, own words, late replies and saving are fine.');
process.exit(0);
