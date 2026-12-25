// Research notes, My Voice in the account and the chat outside the screen: whose
// rows are whose, what a source may claim, what Ask is sent and which suggestion
// is believed. The real client code talks to the stand-in for Supabase, on real
// Postgres with the real migrations.
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { build } from 'esbuild';

import { actAs, startSupabase } from './supabase-local.mjs';

const supabase = await startSupabase();
const storage = new Map();
const localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem(key, value) {
    storage.set(key, String(value));
    this[key] = true;
  },
  removeItem(key) {
    storage.delete(key);
    delete this[key];
  },
};
globalThis.localStorage = localStorage;
globalThis.window = Object.assign(new EventTarget(), {
  localStorage,
  location: { origin: 'https://hooklab.test' },
});

const { outputFiles } = await build({
  stdin: {
    contents: [
      'lib/accountScope',
      'services/accountExport',
      'services/authService',
      'services/projectService',
      'services/researchService',
      'services/scriptService',
      'services/voiceService',
      'types/research',
      'utils/askContext',
      'utils/chat',
      'utils/guestImport',
      'utils/guestResearch',
      'utils/guestScripts',
      'utils/planEntries',
      'utils/research',
      'utils/scripts',
      'utils/voiceSync',
      'utils/workspace',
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
const folder = await mkdtemp(join(tmpdir(), 'hooklab-research-'));
await writeFile(join(folder, 'app.mjs'), outputFiles[0].text);
const app = await import(pathToFileURL(join(folder, 'app.mjs')).href);
console.warn = () => {};

const failsAs = (promise, problem) =>
  assert.rejects(promise, (error) => {
    assert.equal(error.name, 'CloudError');
    assert.equal(error.problem, problem);
    return true;
  });
const refused = (promise, code, label) =>
  assert.rejects(promise, (error) => {
    assert.equal(error.code, code, `${label}: ${error.message}`);
    return true;
  });
const [asha, ravi] = [
  await supabase.addUser('asha@example.com', 'password123', 'Asha'),
  await supabase.addUser('ravi@example.com', 'password123', 'Ravi'),
];
const as = (user) => (sql, values) =>
  actAs(supabase.db, user, (tx) => tx.query(sql, values));
const [byAsha, byRavi] = [as(asha), as(ravi)];
const become = async (id, email) => {
  await app.signIn(email, 'password123');
  app.setAccountId(id);
};

const scriptContent = (title) =>
  app.contentOf(
    app.parseScript({
      ...{ id: 'x', clientId: 'x', title },
      ...{ platform: 'TikTok', language: 'English', seconds: 30 },
      brief: { idea: 'A day at the fort', facts: 'Lunch was 120 rupees' },
      scenes: [
        { id: 'scene-1', part: 'opening', spoken: 'The fort opens at nine.' },
        { id: 'scene-2', part: 'body', spoken: 'Entry is 200 rupees.' },
      ],
    }),
  );
const newProject = (title) =>
  app.createProject({
    ...{ title, description: '', platform: 'TikTok', contentType: 'vlog' },
    ...{ originalIdea: 'What the fort costs', notes: 'Ask the guide' },
  });
const note = (place, text, more = {}) => ({
  ...app.newSource(place, {
    ...{ kind: 'note', title: '', url: '', text },
    ...{ sourceDay: null, readDay: null },
  }),
  ...more,
});
const proof = 'a-signature-made-by-the-server-0123456789';
const readPage = (place, text) =>
  app.sourceFromPage(place, {
    ...{ url: 'https://fort.example/prices', title: 'Fort office', text },
    ...{ sourceDay: '2026-11-02', isCut: false, proof },
    readAt: '2026-12-26T09:00:00.000Z',
  });

// --- What a form accepts ----------------------------------------------------------
{
  const { checkSource, cleanLink } = app;
  assert.equal(
    cleanLink(' fort.example/prices '),
    'https://fort.example/prices',
  );
  for (const bad of [
    ...['javascript:alert(1)', 'http://fort.example', 'data:text/html,x'],
    ...['https://user:pass@fort.example', 'fort', '', null],
    `https://fort.example/${'x'.repeat(2000)}`,
  ]) {
    assert.equal(cleanLink(bad), '', String(bad).slice(0, 40));
  }
  const form = {
    ...{ kind: 'excerpt', title: '', link: '', text: 'Entry is 200 rupees.' },
    ...{ sourceDay: null, readDay: null },
  };
  assert.ok(checkSource(form).errors.title, 'Words need to be from somewhere');
  assert.ok(checkSource({ ...form, title: 'Guide book' }).ok);
  assert.ok(checkSource({ ...form, kind: 'note' }).ok);
  assert.ok(checkSource({ ...form, kind: 'note', text: ' ' }).errors.text);
  assert.ok(checkSource({ ...form, kind: 'link' }).errors.url);
  assert.ok(checkSource({ ...form, link: 'http://x.example' }).errors.url);
  assert.equal(
    checkSource({ ...form, kind: 'link', link: 'x.example' }).fields.text,
    '',
    'A link nobody read has no text',
  );
}

// --- A source changed by hand is no longer what was read --------------------------------
{
  const page = readPage({ type: 'topic', id: 'Forts' }, 'Entry is 200 rupees.');
  assert.ok(page.read);
  const { kind, title, url, text, sourceDay, readDay } = page;
  const fields = { kind, title, url, text, sourceDay, readDay };
  assert.ok(app.changeSource(page, { ...fields, title: 'Renamed' }).read);
  assert.equal(
    app.changeSource(page, { ...fields, text: 'Entry is free.' }).read,
    null,
  );
  assert.equal(
    app.changeSource(page, { ...fields, url: 'https://other.example/' }).read,
    null,
  );
  // Nothing half made comes out of storage.
  assert.equal(app.parseSource({ ...page, url: '' })?.read, null);
  assert.equal(app.parseSource({ ...page, kind: 'note' })?.read, null);
  assert.equal(app.parseSource({ ...page, text: ' ' }), null);
  assert.equal(
    app.parseSource({ ...page, place: { type: 'x', id: 'y' } }),
    null,
  );
}

// --- What fits in one question ----------------------------------------------------------
{
  const place = { type: 'topic', id: 'x' };
  const long = (n) =>
    note(place, `${n} ${'y'.repeat(9000)}`, { id: `s${n}`, createdAt: n });
  const { sent, links, leftOut } = app.pickSources([
    ...[1, 2, 3, 4].map(long),
    note(place, 'short', { id: 'old', createdAt: 0 }),
    { ...note(place, ''), kind: 'link', url: 'https://x.example/' },
  ]);
  assert.deepEqual(
    sent.map(({ id }) => id),
    ['s4', 's3', 'old'],
    'Newest first, whole or not at all, and a short one still fits',
  );
  assert.deepEqual([links, leftOut], [1, 2]);

  const named = app.nameSources(
    [
      { text: 'a', source: 's4', quote: 'yyy' },
      { text: 'b', source: 'someone-else', quote: 'yyy' },
      { text: 'c', source: 'own', quote: 'yyy' },
    ],
    sent,
  );
  assert.equal(named[0].from, 'your own note');
  assert.equal(
    named[1].source,
    null,
    'A source that was not sent backs nothing',
  );
  assert.equal(named[2].source, 'own');
}

// --- A guest --------------------------------------------------------------------------------
const topic = { type: 'topic', id: 'Forts of Rajasthan' };
let guestScript;
{
  const { guestResearch, guestScripts } = app;
  guestScript = await guestScripts.create({
    ...scriptContent('Guest script'),
    clientId: '7f1c2a34-0000-4000-8000-0000000000a1',
    projectId: null,
  });
  const place = { type: 'script', id: guestScript.id };
  await guestResearch.add([
    note(place, 'The guide was called Mohan', { id: 'g1' }),
  ]);
  assert.equal(await guestResearch.add([note(place, 'x', { id: 'g1' })]), 0);
  await guestResearch.add([
    note(topic, 'Amber, Jaigarh, Nahargarh', { id: 'g2' }),
  ]);
  assert.deepEqual(await guestResearch.topics(), [topic.id]);
  assert.equal((await guestResearch.list(place)).length, 1);
  assert.equal(
    (await guestResearch.list({ type: 'topic', id: 'forts of rajasthan' }))
      .length,
    1,
  );
  await failsAs(
    guestResearch.change(
      note(place, 'x', { id: 'gone' }),
      note(place, 'y', { id: 'gone' }),
    ),
    'missing',
  );
  await failsAs(
    guestResearch.add(
      Array.from({ length: 39 }, (_, n) => note(topic, 'x', { id: `n${n}` })),
    ),
    'full',
  );
  // Deleting a script takes its notes along and nothing else.
  const other = await guestScripts.create({
    ...scriptContent('Short life'),
    clientId: '7f1c2a34-0000-4000-8000-0000000000a2',
    projectId: null,
  });
  await guestResearch.add([
    note({ type: 'script', id: other.id }, 'x', { id: 'g3' }),
  ]);
  await guestScripts.remove(other.id);
  assert.deepEqual(
    app.guestResearchStore
      .get()
      .map(({ id }) => id)
      .sort(),
    ['g1', 'g2'],
  );
}

// --- An account ----------------------------------------------------------------------------
await become(asha, 'asha@example.com');
assert.deepEqual(app.guestResearchStore.get(), [], 'Not the guest’s notes');
const project = await newProject('Fort');
const script = await app.cloudScripts.create({
  ...scriptContent('Fort script'),
  clientId: '7f1c2a34-0000-4000-8000-0000000000b1',
  projectId: project.id,
});
const inProject = { type: 'project', id: project.id };
const inScript = { type: 'script', id: script.id };
const { cloudResearch } = app;
const page = readPage(inProject, 'Entry is 200 rupees for visitors.');
{
  const mine = note(inScript, 'Lunch was 120 rupees');
  assert.equal(await cloudResearch.add([page, mine]), 2);
  assert.equal(await cloudResearch.add([page]), 0, 'Twice is once');
  await cloudResearch.add([note(topic, 'Three forts')]);
  assert.deepEqual(await cloudResearch.topics(), [topic.id]);

  const [stored] = await cloudResearch.list(inProject);
  assert.equal(stored.id, page.id);
  assert.equal(stored.sourceDay, '2026-11-02');
  assert.equal(stored.read.proof, proof);
  assert.equal(
    new Date(stored.read.readAt).toISOString(),
    page.read.readAt,
    'The same moment comes back',
  );
  assert.equal((await cloudResearch.list(inScript)).length, 1);

  // Another title is fine; other words make it the creator's own paste.
  await cloudResearch.change(
    { ...stored, title: 'Fort office, prices' },
    stored,
  );
  assert.ok((await cloudResearch.list(inProject))[0].read);
  await cloudResearch.change({ ...stored, text: 'Entry is free.' }, stored);
  assert.equal(
    (await cloudResearch.list(inProject))[0].read,
    null,
    'Also when the browser still claims it was read',
  );
  await cloudResearch.change(stored, { ...stored, text: 'Entry is free.' });
  assert.equal(
    (await cloudResearch.list(inProject))[0].read,
    null,
    'And that cannot be taken back',
  );
  await cloudResearch.remove(mine.id);
  assert.equal((await cloudResearch.list(inScript)).length, 0);
  await failsAs(cloudResearch.change(mine, mine), 'missing');
}

// --- The rules of the table itself -------------------------------------------------------------
{
  const add = (by, columns) =>
    by(
      `insert into research_sources (${Object.keys(columns).join(', ')})
       values (${Object.keys(columns).map((_, index) => `$${index + 1}`)})`,
      Object.values(columns),
    );
  const good = { topic: 'x', kind: 'note', body: 'words' };
  await add(byAsha, good);
  const read = {
    ...{ topic: 'x', kind: 'excerpt', body: 'words' },
    ...{ url: 'https://fort.example/', origin: 'retrieved' },
    ...{ read_at: '2026-12-26T09:00:00Z', read_proof: proof },
  };
  await add(byAsha, read);
  for (const [columns, why] of [
    [{ ...good, topic: null }, 'about nothing'],
    [{ ...good, project_id: project.id }, 'about two things'],
    [{ ...good, body: ' ' }, 'an empty note'],
    [{ ...good, body: 'x'.repeat(12001) }, 'a whole book'],
    [{ ...good, kind: 'rumour' }, 'an unknown kind'],
    [{ ...good, kind: 'excerpt' }, 'words from nowhere'],
    [{ ...good, kind: 'link' }, 'a link without an address'],
    [
      { ...good, kind: 'link', url: 'https://x.example/' },
      'a link nobody read, with words',
    ],
    [{ ...good, url: 'http://x.example/' }, 'an address that is not https'],
    [{ ...good, url: 'javascript:alert(1)' }, 'an address that runs'],
    [{ ...read, read_proof: null }, 'read without proof'],
    [{ ...read, read_at: null }, 'read at no time'],
    [{ ...read, url: null, title: 'x' }, 'read from nowhere'],
    [{ ...read, kind: 'note' }, 'a note that HookLab read'],
    [{ ...read, origin: 'pasted' }, 'proof on something that was pasted'],
  ]) {
    await refused(add(byAsha, columns), '23514', why);
  }

  // Someone else's project, script or name.
  await refused(
    add(byRavi, { ...good, topic: null, project_id: project.id }),
    '23503',
    'Ravi writes in Asha’s project',
  );
  await refused(
    add(byRavi, { ...good, topic: null, script_id: script.id }),
    '23503',
    'Ravi writes in Asha’s script',
  );
  await refused(
    add(byRavi, { ...good, user_id: asha }),
    '42501',
    'Ravi writes as Asha',
  );
  await add(byRavi, good);
  await refused(
    byRavi(`update research_sources set topic = null, project_id = $1`, [
      project.id,
    ]),
    '23503',
    'Ravi moves his note into her project',
  );
  await refused(
    byRavi(`update research_sources set user_id = $1`, [asha]),
    '42501',
    'Ravi gives his note away',
  );

  // Pasted words can't be turned into something HookLab read.
  const { rows } = await byRavi(
    `update research_sources
     set kind = 'excerpt', url = 'https://x.example/', origin = 'retrieved',
         read_at = now(), read_proof = $1
     returning origin, read_at, read_proof`,
    [proof],
  );
  assert.deepEqual(rows, [
    { origin: 'pasted', read_at: null, read_proof: null },
  ]);
  await byRavi('delete from research_sources');
  await byAsha(`delete from research_sources where topic = 'x'`);
}

// --- What a guest had, copied into the account ----------------------------------------------------
{
  const work = app.findGuestWork();
  assert.equal(app.describeGuestWork(work), '1 script and 2 research notes');
  const before = storage.get('hooklab_research');
  const options = {
    saveHistory: true,
    isStillWanted: () => true,
    onProgress: () => {},
  };
  const result = await app.importGuestWork(work, options);
  assert.deepEqual([result.added, result.failed], [3, 0]);
  const copy = (await app.cloudScripts.list()).find(
    ({ title }) => title === 'Guest script',
  );
  const [moved] = await cloudResearch.list({ type: 'script', id: copy.id });
  assert.equal(moved.text, 'The guide was called Mohan', 'With its script');
  assert.equal((await cloudResearch.list(topic)).length, 2);
  assert.equal(app.countGuestWork(app.findGuestWork()), 0);
  assert.equal((await app.importGuestWork(work, options)).added, 0);
  assert.equal(storage.get('hooklab_research'), before, 'The original stays');
}

// --- My Voice in the account ------------------------------------------------------------------------
const voice = {
  summary: 'Dry and quick.',
  traits: ['Short lines'],
  avoid: ['Big promises'],
  phrases: ['scene yeh hai'],
  sample: 'Scene yeh hai.',
};
{
  const { loadVoiceCopy, startVoiceCopy, saveVoiceCopy, nextVoiceStep } = app;
  assert.equal(await loadVoiceCopy(asha), null, 'Nothing without being asked');
  const secret = 'The whole script I pasted, word for word';
  const first = await startVoiceCopy(asha, { ...voice, samples: [secret] });
  assert.equal(first.revision, 1);
  assert.ok(app.sameVoice(first.voice, voice));
  const { rows } = await byAsha(
    'select voice::text as text from voice_profiles',
  );
  assert.doesNotMatch(rows[0].text, /samples|whole script/);
  for (const [bad, why] of [
    [{ ...voice, samples: [secret] }, 'the scripts it came from'],
    [{ traits: [] }, 'no summary'],
    [[], 'a list'],
    [{ ...voice, summary: 'x'.repeat(9000) }, 'far too long'],
  ]) {
    await refused(
      byAsha('update voice_profiles set voice = $1', [JSON.stringify(bad)]),
      '23514',
      why,
    );
  }

  // Two devices: the second save from an old copy changes nothing.
  const newer = { ...voice, summary: 'Warm and slow.' };
  const second = await saveVoiceCopy(asha, 1, newer);
  assert.equal(second.revision, 2);
  const late = await saveVoiceCopy(asha, 1, { ...voice, summary: 'Late.' });
  assert.deepEqual([late.revision, late.voice.summary], [2, 'Warm and slow.']);
  assert.equal(
    (await startVoiceCopy(asha, voice)).voice.summary,
    'Warm and slow.',
    'Switching on twice keeps what is there',
  );

  const mark = { revision: 1, voice };
  const copy = { revision: 1, voice, agreedAt: '' };
  for (const [local, there, seen, step] of [
    [voice, null, null, 'off'],
    [null, null, null, 'off'],
    [voice, null, mark, 'forget'],
    [null, copy, null, 'take'],
    [voice, copy, null, 'same'],
    [newer, copy, null, 'ask'],
    [newer, copy, mark, 'push'],
    [voice, second, mark, 'take'],
    [{ ...voice, summary: 'Third.' }, second, mark, 'ask'],
  ]) {
    assert.equal(nextVoiceStep(local, there, seen), step, step);
  }

  // The download has it all, and still nothing that was only pasted.
  const file = await app.buildAccountExport(asha, 'asha@example.com');
  const { research, voice: kept } = JSON.parse(file);
  assert.equal(research.length, 4);
  assert.equal(kept.voice.summary, 'Warm and slow.');
}

// --- Nothing of hers for the next person -------------------------------------------------------------
await become(ravi, 'ravi@example.com');
{
  for (const place of [inProject, inScript, topic]) {
    assert.deepEqual(await cloudResearch.list(place), []);
  }
  assert.deepEqual(await cloudResearch.topics(), []);
  assert.deepEqual(await cloudResearch.listAll(), []);
  await failsAs(cloudResearch.add([note(inProject, 'x')]), 'missing');
  await failsAs(cloudResearch.add([note(inScript, 'x')]), 'missing');
  await failsAs(cloudResearch.change(page, page), 'missing');
  await cloudResearch.remove(page.id);
  assert.equal(await app.loadVoiceCopy(ravi), null);
  assert.equal(await app.loadVoiceCopy(asha), null, 'Not with her id either');
  await app.removeVoiceCopy(asha);
  assert.equal(await app.saveVoiceCopy(asha, 2, voice), null);
}
await become(asha, 'asha@example.com');
assert.equal((await cloudResearch.list(inProject)).length, 1);
assert.equal((await app.loadVoiceCopy(asha)).voice.summary, 'Warm and slow.');
await app.removeVoiceCopy(asha);
assert.equal(await app.loadVoiceCopy(asha), null, 'Stopping deletes it');

// --- What Ask is sent, and which suggestion is believed ------------------------------------------------
{
  const zone = 'Asia/Kolkata';
  const today = '2026-12-26';
  const entry = (id, title, day, more = {}) => ({
    ...app.newEntry({ id, title, ...app.placeAt(day, null, zone) }),
    ...more,
  });
  const work = {
    subject: { type: 'project', id: project.id, title: 'Fort' },
    project,
    finalHook: 'The fort opens at nine.',
    script,
    sources: [page],
    entries: [
      entry('own', 'Fort', '2026-12-28', { projectId: project.id }),
      entry('other', 'Secret launch with a brand', '2026-12-29'),
      entry('later', 'Far away', '2027-03-01'),
      entry('done', 'Posted', '2026-12-27', { status: 'posted' }),
    ],
  };
  const context = app.buildAskContext(work, { zone, today });
  assert.deepEqual(
    context.calendar.entries.map(({ id }) => id),
    ['own'],
  );
  assert.deepEqual(context.calendar.busy, ['2026-12-29']);
  assert.doesNotMatch(
    JSON.stringify(context),
    /Secret launch|Far away|Posted|asha@example/,
    'Other work is only a day that is taken',
  );
  const lines = app.describeContext(context, work.sources).join('\n');
  assert.match(lines, /the project's notes/);
  assert.match(lines, /2 scenes and the real details/);
  assert.match(lines, /1 note or source/);
  assert.match(lines, /1 planned video/);

  const draft = {
    ...{ part: 'body', spoken: 'x', on_screen_text: '', visual: '' },
  };
  for (const [proposal, isFine, why] of [
    [
      { kind: 'scene', scriptId: script.id, sceneId: 'scene-2', draft },
      true,
      'a scene that was sent',
    ],
    [
      { kind: 'scene', scriptId: script.id, sceneId: 'scene-9', draft },
      false,
      'no such scene',
    ],
    [
      { kind: 'scene', scriptId: 'other', sceneId: 'scene-2', draft },
      false,
      'another script',
    ],
    [{ kind: 'move', entryId: 'own', day: today, time: null }, true, 'own'],
    [
      { kind: 'move', entryId: 'other', day: today, time: null },
      false,
      'a video of other work',
    ],
    [{ kind: 'plan', title: 'x', day: today, time: null }, true, 'plan'],
  ]) {
    assert.equal(app.isAbout({ why: '', ...proposal }, context), isFine, why);
  }
  const alone = app.buildAskContext(
    {
      ...work,
      subject: { type: 'topic', id: 'x', title: 'x' },
      ...{ project: null, script: null },
    },
    { zone, today },
  );
  assert.equal(alone.calendar, null);
  assert.equal(
    app.isAbout(
      { why: '', kind: 'plan', title: 'x', day: today, time: null },
      alone,
    ),
    false,
  );
}

// --- The chat ---------------------------------------------------------------------------------------------
{
  const { addTurn, chatStore, messagesAbout, changeProposal } = app;
  const fort = { type: 'project', id: project.id, title: 'Fort' };
  addTurn({ role: 'user', text: 'About the fort', about: fort });
  addTurn({ role: 'user', text: 'About nothing' });
  assert.deepEqual(
    messagesAbout(chatStore.get(), fort).map(({ text }) => text),
    ['About the fort'],
    'What was said about other work is not sent',
  );
  assert.deepEqual(
    messagesAbout(chatStore.get(), null).map(({ text }) => text),
    ['About nothing'],
  );

  // A change that was made can still be undone after the page was closed.
  addTurn({
    role: 'assistant',
    text: 'Move it.',
    about: fort,
    facts: [
      { text: 'Entry is 200 rupees.', source: 'a', quote: 'Entry is 200' },
      { text: 'It is old.', source: 'a' },
    ],
    proposal: {
      ...{ kind: 'move', why: '', entryId: 'own', state: 'open' },
      ...{ day: '2026-12-30', time: '18:00' },
    },
  });
  const turn = chatStore.get().at(-1);
  changeProposal(turn.id, {
    state: 'done',
    undo: { kind: 'move', before: { day: null, time: null, zone: null } },
  });
  const stored = chatStore
    .parse(JSON.parse(storage.get(app.scopedKey('hooklab_chat'))))
    .at(-1);
  assert.equal(stored.proposal.state, 'done');
  assert.equal(stored.proposal.undo.before.day, null);
  assert.deepEqual(stored.facts[1], { text: 'It is old.', source: null });
  // Nonsense in storage never becomes a change.
  const broken = chatStore.parse([
    { ...stored, proposal: { ...stored.proposal, day: 'tomorrow' } },
    { ...stored, proposal: { kind: 'delete', state: 'open' } },
  ]);
  assert.ok(broken.every(({ proposal }) => proposal === undefined));

  app.setAccountId(ravi);
  assert.deepEqual(chatStore.get(), [], 'Nobody else reads the chat');
  assert.equal(app.askSubjectStore.get(), null);
  app.setAccountId(asha);
  assert.equal(chatStore.get().length, 3);
  const { rows } = await supabase.db.query(
    `select table_name from information_schema.tables
     where table_schema = 'public' and table_name like '%chat%'`,
  );
  assert.equal(rows.length, 0, 'And there is no place for it in the account');
}

// --- Deleting the work deletes its research ------------------------------------------------------------------
await cloudResearch.add([note(inScript, 'For the script')]);
await app.cloudScripts.remove(script.id);
assert.deepEqual(await cloudResearch.list(inScript), []);
await app.deleteProject(project.id);
assert.deepEqual(await cloudResearch.list(inProject), []);
assert.equal((await cloudResearch.list(topic)).length, 2);

await supabase.close();
await rm(folder, { recursive: true });
console.log(
  'Research, separate accounts, claims about reading, import, My Voice, context and suggestions passed.',
);
process.exit(0);
