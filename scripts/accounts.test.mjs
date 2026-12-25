// What accounts do outside the screen: whose data is whose, which setting wins,
// what is asked of the database and what happens when it doesn't answer. The
// real client code talks to the stand-in for Supabase; nothing leaves this
// computer. The database rules have their own test, and so do the screens.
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

const folder = await mkdtemp(join(tmpdir(), 'hooklab-test-'));
let bundles = 0;
const load = async (env) => {
  const { outputFiles } = await build({
    stdin: {
      contents: [
        'config/routes',
        'config/supabase',
        'hooks/useListChange',
        'lib/accountScope',
        'lib/queryClient',
        'services/accountExport',
        'services/authService',
        'services/calendarService',
        'services/cloud',
        'services/cloudHooksService',
        'services/ideaService',
        'services/postService',
        'services/scriptService',
        'services/productionService',
        'services/profileService',
        'services/projectService',
        'types/account',
        'utils/analytics',
        'utils/backup',
        'utils/creatorDna',
        'utils/dnaForm',
        'utils/draft',
        'utils/guestCalendar',
        'utils/guestImport',
        'utils/guestPosts',
        'utils/guestScripts',
        'utils/guestProductions',
        'utils/production',
        'utils/ideas',
        'utils/scripts',
        'utils/openingDraft',
        'utils/planEntries',
        'utils/projectForm',
        'utils/projects',
        'utils/returnPath',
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
      'import.meta.env': JSON.stringify({ DEV: false, ...env }),
    },
    logLevel: 'error',
  });
  // A file and not a data: address, which would fill every error message.
  const file = join(folder, `app-${(bundles += 1)}.mjs`);
  await writeFile(file, outputFiles[0].text);
  return import(pathToFileURL(file).href);
};
const app = await load({
  VITE_SUPABASE_URL: supabase.url,
  VITE_SUPABASE_PUBLISHABLE_KEY: supabase.key,
});
const warnings = [];
console.warn = (...parts) => warnings.push(parts.join(' '));

const failsAs = (promise, problem) =>
  assert.rejects(promise, (error) => {
    assert.equal(error.name, 'CloudError');
    assert.equal(error.problem, problem);
    return true;
  });

// --- Settings: missing, wrong or dangerous ----------------------------------
{
  const { readSupabaseConfig: read } = app;
  const url = 'https://abc.supabase.co';
  const jwt = (role) =>
    `x.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.y`;
  assert.match(read(undefined, undefined).problem, /not both set/);
  assert.match(read(url, '  ').problem, /not both set/);
  assert.match(read('abc.supabase.co', 'k').problem, /project address/);
  assert.match(read('http://abc.supabase.co', 'k').problem, /project address/);
  for (const secret of ['sb_secret_abc', jwt('service_role')]) {
    const config = read(url, secret);
    assert.match(config.problem, /secret key/);
    assert.equal(config.key, '', 'A secret key is never used');
    assert.ok(!config.problem.includes(secret), 'nor repeated');
  }
  assert.deepEqual(read(`${url}/`, ' sb_publishable_x '), {
    url,
    key: 'sb_publishable_x',
    problem: null,
  });
  assert.equal(read(url, jwt('anon')).problem, null, 'Older keys still work');

  // Without settings: guests as before, and account calls fail politely.
  const off = await load({});
  assert.equal(off.accountsAvailable, false);
  assert.equal(off.readStoredAccountId(), null);
  await failsAs(off.listProjects(), 'offline');
  await assert.rejects(off.signIn('a@example.com', 'password123'), {
    name: 'AuthProblem',
  });
}

// --- Where someone goes after signing in --------------------------------------
{
  const { safeReturnPath, signInPath, readId } = app;
  const id = '7f1c2a34-0000-4000-8000-000000000001';
  for (const path of [
    '/projects',
    `/projects/${id}`,
    '/studio/hooks?mode=roast',
    '/app/create?h=Hello&p=TikTok',
    '/settings#data',
    `/studio/scripts?script=${id}`,
    '/app/scripts?new=1',
    '/team',
    '/join',
    '/deals',
    `/deals/${id}`,
    '/deals/media-kit',
  ]) {
    assert.equal(safeReturnPath(path), path);
  }
  for (const path of [
    'https://example.org/',
    '//example.org',
    '/\\example.org',
    '/%5Cexample.org/..//example.org',
    'javascript:alert(1)',
    '/login',
    // Clients have no account, so there is nothing to come back to.
    '/review',
    '/projects/../../evil',
    '/deals/../../evil',
    '/deals/x',
    `/app/${'x'.repeat(600)}`,
    null,
  ]) {
    assert.equal(safeReturnPath(path), '/dashboard', String(path));
  }
  assert.equal(signInPath('/projects'), '/login?next=%2Fprojects');
  assert.equal(signInPath('//example.org'), '/login');
  assert.equal(readId(id), id);
  assert.equal(readId(`${id}' or 1=1`), null);

  // Page counts never carry codes, shared text or project ids.
  for (const address of [
    'https://hooklab.test/auth/callback?code=secret',
    `https://hooklab.test/projects/${id}`,
    `https://hooklab.test/deals/${id}`,
    `https://hooklab.test/studio/hooks?project=${id}`,
    `https://hooklab.test/studio/scripts?script=${id}`,
    'https://hooklab.test/app/create?h=My%20private%20hook',
    'https://hooklab.test/join#secret',
    'https://hooklab.test/review#secret',
  ]) {
    assert.doesNotMatch(
      app.publicAddress(address),
      /secret|7f1c2a34|private/,
      address,
    );
  }
}

// --- What the forms accept ------------------------------------------------------
{
  const { checkDna, checkProject, emptyDna, dnaMax } = app;
  const good = checkDna({
    ...emptyDna,
    creator_name: '  Asha ',
    words_to_avoid: ['hack', ' '],
  });
  assert.ok(good.ok);
  assert.equal(good.dna.creator_name, 'Asha');
  assert.deepEqual(good.dna.words_to_avoid, ['hack']);
  const bad = checkDna({
    ...emptyDna,
    niche: 'x'.repeat(dnaMax.niche + 1),
    creator_type: 'astronaut',
    sub_niches: Array(dnaMax.sub_niches + 1).fill('topic'),
  });
  assert.ok(!bad.ok);
  assert.deepEqual(Object.keys(bad.errors).sort(), [
    'creator_type',
    'niche',
    'sub_niches',
  ]);

  const fields = {
    title: ' Night bus ',
    description: '',
    platform: 'TikTok',
    contentType: 'vlog',
    originalIdea: '',
    notes: '',
  };
  const project = checkProject(fields);
  assert.ok(project.ok);
  assert.equal(project.fields.title, 'Night bus');
  assert.match(checkProject({ ...fields, title: ' ' }).errors.title, /name/);
  assert.ok(!checkProject({ ...fields, platform: 'MySpace' }).ok);
  assert.ok(!checkProject({ ...fields, originalIdea: 'x'.repeat(3001) }).ok);
}

// --- Which setting wins -----------------------------------------------------------
const dna = {
  ...app.emptyDna,
  creator_name: 'Asha goes',
  bio: 'Private bio',
  creator_type: 'travel',
  niche: 'budget trips',
  target_audience: 'Students',
  preferred_platforms: ['TikTok', 'YouTube Shorts'],
  preferred_languages: ['Hindi'],
  preferred_hook_duration: 8,
  preferred_tone: 'Story',
  personality: ['funny'],
  words_to_avoid: ['insane'],
  example_content: { hooks: ['I spent 900.'], scripts: ['x'.repeat(2000)] },
};
const noPreferences = { platform: null, language: null, hookWindow: null };
{
  const { studioDefaults, toDnaContext, toCreatorProfile } = app;
  assert.deepEqual(studioDefaults(app.emptyDna, noPreferences), {});
  assert.deepEqual(studioDefaults(dna, noPreferences), {
    platform: 'TikTok',
    language: 'Hindi',
    hookWindow: 8,
    tone: 'Story',
  });
  assert.deepEqual(
    studioDefaults(dna, {
      platform: 'Instagram Reels',
      language: null,
      hookWindow: 5,
    }),
    {
      platform: 'Instagram Reels',
      language: 'Hindi',
      hookWindow: 5,
      tone: 'Story',
    },
    'Settings beat Creator DNA, one by one',
  );

  const context = toDnaContext(dna);
  assert.deepEqual(context.avoid, ['insane']);
  assert.ok(context.examples.every((example) => example.length <= 280));
  assert.doesNotMatch(JSON.stringify(context), /Asha|Private bio/);
  assert.equal(toDnaContext(app.emptyDna), null);
  assert.equal(toCreatorProfile(app.emptyDna, noPreferences), null);
  assert.equal(toCreatorProfile(dna, noPreferences).goal, 'grow');
}

// --- A guest and two accounts in one browser ----------------------------------------
const asha = await supabase.addUser('asha@example.com', 'password123', 'Asha');
const ravi = await supabase.addUser('ravi@example.com', 'password123', 'Ravi');
{
  const { defaultsStore, dnaStore, openingDraft, queryClient } = app;
  localStorage.setItem('hooklab_license_key', 'HL1-guest-key');
  app.writeDraft({ ...app.defaultDraft, script: 'guest idea' });
  assert.equal(app.buildCreatorContext(), undefined);

  app.setAccountId(asha);
  assert.equal(openingDraft(true, null).script, '', 'Not the guest’s draft');
  defaultsStore.set(app.studioDefaults(dna, noPreferences));
  dnaStore.set(app.toDnaContext(dna));
  app.profileStore.set(app.toCreatorProfile(dna, noPreferences));
  assert.equal(openingDraft(true, null).platform, 'TikTok');
  const context = app.buildCreatorContext();
  assert.deepEqual(context.dna.avoid, ['insane']);
  assert.equal(context.voice, undefined, 'My Voice needs Pro');

  // Unfinished text keeps its own settings and project; finished text doesn't.
  const project = '7f1c2a34-0000-4000-8000-000000000001';
  const unfinished = {
    ...app.defaultDraft,
    script: 'Asha’s idea',
    platform: 'YouTube Shorts',
    projectId: project,
  };
  app.writeDraft(unfinished);
  assert.deepEqual(openingDraft(true, null), unfinished);
  app.writeDraft({ ...unfinished, script: ' ' });
  assert.equal(openingDraft(true, null).platform, 'TikTok');
  assert.equal(openingDraft(true, null).projectId, null);
  app.writeDraft(unfinished);
  queryClient.setQueryData(app.cloudKeys.projects(asha), [{ title: 'Hers' }]);

  app.setAccountId(ravi);
  assert.equal(queryClient.getQueryCache().getAll().length, 0, 'Cache emptied');
  assert.equal(dnaStore.get(), null);
  assert.equal(defaultsStore.get(), null);
  assert.equal(app.profileStore.get(), null);
  assert.equal(openingDraft(true, null).script, '');
  assert.notDeepEqual(
    app.cloudKeys.projects(asha),
    app.cloudKeys.projects(ravi),
  );
  assert.ok(!app.buildBackup().includes('Asha’s'));
  app.deleteLocalData();

  app.setAccountId(null);
  assert.equal(openingDraft(false, null).script, 'guest idea');
  assert.equal(localStorage.getItem('hooklab_license_key'), 'HL1-guest-key');
  app.setAccountId(asha);
  assert.equal(openingDraft(true, null).script, 'Asha’s idea');
  app.setAccountId(null);
}

// --- Signing in and saving --------------------------------------------------------
const become = async (id, email) => {
  await app.signIn(email, 'password123');
  app.setAccountId(id);
};
await assert.rejects(app.signIn('asha@example.com', 'wrong-one'), {
  name: 'AuthProblem',
  message: /don't match/,
});
await become(asha, 'asha@example.com');
await app.saveDna(asha, dna);
assert.deepEqual(await app.loadDna(asha), dna, 'Every answer comes back');
await app.savePreferences(asha, { platform: 'TikTok' });
assert.equal((await app.loadPreferences(asha)).platform, 'TikTok');
assert.equal((await app.loadPreferences(asha)).saveHistory, true);

const hook = (number) => ({
  text: `Line ${number}`,
  framework: 'BOLD CLAIM',
  platform: 'TikTok',
});
let projectId;
{
  const project = await app.createProject({
    title: 'Night bus',
    description: '',
    platform: 'TikTok',
    contentType: 'vlog',
    originalIdea: 'What it costs',
    notes: '',
  });
  projectId = project.id;
  assert.equal(project.status, 'idea');
  const changed = await app.updateProject(projectId, {
    status: 'recorded',
    archivedAt: new Date().toISOString(),
    isFavorite: true,
  });
  assert.equal(changed.status, 'recorded', 'Archived, and still "recorded"');
  assert.ok(changed.archivedAt && changed.isFavorite);
  await app.updateProject(projectId, { archivedAt: null });

  const first = await app.addProjectHook(projectId, hook(1));
  const second = await app.addProjectHook(projectId, hook(2));
  assert.equal(await app.addProjectHook(projectId, hook(1)), null, 'Once');
  await app.selectProjectHook(projectId, first);
  await app.selectProjectHook(projectId, second);
  const chosen = async (id) =>
    (await app.listProjectHooks(id))
      .filter(({ isSelected }) => isSelected)
      .map(({ text }) => text);
  assert.deepEqual(await chosen(projectId), ['Line 2'], 'One final hook');
  assert.deepEqual(await app.listFinalHooks(), { [projectId]: 'Line 2' });

  const copy = await app.duplicateProject(projectId);
  assert.equal((await app.listProjectHooks(copy)).length, 2);
  await app.deleteProject(copy);
  await failsAs(app.loadProject(copy), 'missing');
  assert.deepEqual(await chosen(projectId), ['Line 2'], 'Original untouched');
  const handoff = app.projectHandoff(await app.loadProject(projectId));
  assert.deepEqual(handoff.project, { id: projectId, title: 'Night bus' });
  assert.equal(handoff.script, 'What it costs');
}

// --- Ideas, and projects and scripts made from them ----------------------------------
const content = (title, spoken = 'Ye bus mat lena.') => ({
  ...app.contentOf(
    app.parseScript({
      id: 'x',
      clientId: 'x',
      title,
      platform: 'Instagram Reels',
      language: 'Hinglish',
      seconds: 30,
      brief: { idea: 'Jaipur in a weekend', hook: 'Ye bus mat lena.' },
      scenes: [{ id: 'scene-1', part: 'opening', spoken }],
    }),
  ),
});
let scriptId;
{
  const idea = {
    ...app.parseIdea({
      id: 'idea-1',
      title: 'Jaipur in a weekend',
      shots: ['Bus stand'],
      effort: 'quick',
      platform: 'Instagram Reels',
      language: 'Hinglish',
      facts: 'The bus was 120 rupees',
    }),
    createdAt: 1_700_000_000_000,
  };
  // Pressed twice, or sent again because the answer got lost: one project.
  const fields = app.projectFromIdea(idea, 'TikTok');
  const [one, again] = await Promise.all([
    app.createProjectFrom(fields, idea.id),
    app.createProjectFrom(fields, idea.id),
  ]);
  assert.equal(one.id, again.id);
  await app.updateProject(one.id, { title: 'Renamed since' });
  const third = await app.createProjectFrom(fields, idea.id);
  assert.deepEqual([third.id, third.title], [one.id, 'Renamed since']);
  assert.equal((await app.listProjects()).length, 2);

  assert.equal(await app.addIdeas([{ ...idea, projectId: one.id }]), 1);
  assert.equal(await app.addIdeas([{ ...idea, title: 'Again' }]), 0);
  // A change of words, from a page that doesn't know the project.
  await app.changeIdea({ ...idea, title: 'Jaipur, 2 days' });
  const [stored] = await app.listIdeas();
  assert.deepEqual(
    [stored.id, stored.title, stored.projectId, stored.facts],
    ['idea-1', 'Jaipur, 2 days', one.id, 'The bus was 120 rupees'],
  );

  const draft = { ...content('Jaipur'), clientId: 'new-1', projectId: one.id };
  const [first, twice] = await Promise.all([
    app.cloudScripts.create(draft),
    app.cloudScripts.create(draft),
  ]);
  assert.equal(first.id, twice.id, 'One script, however often it is asked for');
  scriptId = first.id;
  const newer = await app.cloudScripts.save(
    first.id,
    first.revision,
    content('Jaipur', 'Newer words'),
  );
  await assert.rejects(
    app.cloudScripts.save(first.id, first.revision, content('Late', 'Late')),
    (error) => {
      assert.equal(error.name, 'ScriptConflict');
      assert.equal(error.newest.scenes[0].spoken, 'Newer words');
      return true;
    },
  );
  await app.cloudScripts.addVersion(first.id, 'ai_scene', newer);

  // The project goes; what was written in it stays.
  await app.deleteProject(one.id);
  assert.equal((await app.cloudScripts.load(first.id)).projectId, null);
  assert.equal((await app.listIdeas())[0].projectId, null);
}

// --- Bringing in the guest's work ----------------------------------------------------
{
  const saved = [1, 2, 3].map((number) => ({
    ...hook(number),
    id: `guest-${number}`,
    labels: 'trip',
    createdAt: 1_700_000_000_000 + number,
  }));
  const run = (number) => ({
    id: `7f1c2a34-0000-4000-8000-00000000000${number}`,
    timestamp: 1_700_000_000_000 + number,
    mode: 'generate',
    script: `Script ${number}`,
    platform: 'TikTok',
    tone: 'Punchy',
    audience: 'Everyone',
    intensity: 'Sharp',
    language: 'English',
    hookWindow: 5,
    hooks: [
      {
        framework: 'BOLD CLAIM',
        text: 'A line',
        why: 'Because',
        timecode: '00:00–00:05',
        best_pick: true,
        scores: { curiosity: 1, clarity: 2, scroll_stop: 3, platform_fit: 4 },
      },
    ],
  });
  localStorage.setItem('hooklab_saved_hooks_v1', JSON.stringify(saved));
  localStorage.setItem('hooklab_ai_history', JSON.stringify([run(1), run(2)]));
  const before = [...storage].filter(([key]) => !key.includes('copied'));

  const work = app.findGuestWork();
  assert.equal(app.countGuestWork(work), 5);
  const steps = [];
  const options = {
    saveHistory: true,
    isStillWanted: () => true,
    onProgress: ({ done, total }) => steps.push(`${done}/${total}`),
  };
  // One of them was saved to the account by hand already.
  await app.addSavedHooks([hook(2)]);
  assert.deepEqual(await app.importGuestWork(work, options), {
    added: 4,
    known: 1,
    failed: 0,
    skippedHistory: 0,
  });
  assert.deepEqual([steps[0], steps.at(-1)], ['0/5', '5/5']);
  assert.equal(app.countGuestWork(app.findGuestWork()), 0, 'Not offered again');
  // Even if it is offered again, nothing doubles.
  assert.deepEqual(await app.importGuestWork(work, options), {
    added: 0,
    known: 5,
    failed: 0,
    skippedHistory: 0,
  });
  assert.equal((await app.listSavedHooks()).length, 3);
  assert.equal(await app.countHistory(), 2);
  const [newest] = await app.listHistory(0);
  assert.equal((await app.loadHistoryEntry(newest.id)).hooks[0].text, 'A line');
  assert.deepEqual(
    [...storage].filter(([key]) => !key.includes('copied')),
    before,
    'The guest’s copy is never touched',
  );
  const { rows } = await supabase.db.query(
    `select (select json_agg(s) from public.saved_hooks s)::text
         || (select json_agg(h) from public.generation_history h)::text as all`,
  );
  assert.doesNotMatch(rows[0].all, /HL1-/, 'No Pro key in the database');

  // Service down: reported, kept for later, and it works on the next try.
  storage.delete('hooklab_guest_copied');
  await app.clearHistory(asha);
  supabase.failing.add('generation_history');
  const partial = await app.importGuestWork(app.findGuestWork(), options);
  assert.deepEqual([partial.known, partial.failed], [3, 2]);
  supabase.failing.clear();
  const left = app.findGuestWork();
  assert.deepEqual([left.hooks.length, left.history.length], [0, 2]);
  assert.equal((await app.importGuestWork(left, options)).added, 2);

  // History switched off, and someone else signing in halfway.
  storage.delete('hooklab_guest_copied');
  await app.clearHistory(asha);
  const off = await app.importGuestWork(app.findGuestWork(), {
    ...options,
    saveHistory: false,
  });
  assert.equal(off.skippedHistory, 2);
  assert.equal(await app.countHistory(), 0);
  storage.delete('hooklab_guest_copied');
  const asked = supabase.requests.length;
  await app.importGuestWork(app.findGuestWork(), {
    ...options,
    isStillWanted: () => false,
  });
  assert.equal(supabase.requests.length, asked, 'Nothing for the next person');
}

// --- The guest's ideas and scripts --------------------------------------------------
{
  storage.delete('hooklab_guest_copied');
  storage.delete('hooklab_saved_hooks_v1');
  storage.delete('hooklab_ai_history');
  app.setAccountId(null);
  const write = (id, title) =>
    app.guestScripts.create({
      ...content(title),
      clientId: id,
      projectId: null,
    });
  const mine = await write('7f1c2a34-0000-4000-8000-0000000000a1', 'Guest one');
  await write('7f1c2a34-0000-4000-8000-0000000000a2', 'Guest two');
  for (const words of ['First try', 'Second try']) {
    await app.guestScripts.addVersion(
      mine.id,
      'manual',
      content('Guest one', words),
    );
    await new Promise((resolve) => setTimeout(resolve, 3));
  }
  const notes = (note) =>
    app.changeShot(app.newProduction(), 'scene-1', () => ({ note }));
  await app.guestProductions.save(mine.id, 0, notes('Side window'));
  // Ideas saved before they had an id.
  localStorage.setItem(
    'hooklab_saved_ideas',
    JSON.stringify([{ title: 'Old idea', effort: 'quick', createdAt: 5 }]),
  );
  app.setAccountId(asha);
  // Kept in this browser for the account, from before it could hold ideas.
  localStorage.setItem(
    app.scopedKey('hooklab_saved_ideas'),
    JSON.stringify([{ title: 'Her own idea', effort: 'big', createdAt: 6 }]),
  );
  const guestKeys = () =>
    [...storage].filter(([key]) =>
      /^hooklab_(scripts|script_v|productions|saved)/.test(key),
    );
  const before = guestKeys();
  const options = {
    saveHistory: true,
    isStillWanted: () => true,
    onProgress: () => {},
  };
  const own = (await app.cloudScripts.list()).length;
  const work = app.findGuestWork();
  assert.equal(app.describeGuestWork(work), '2 scripts and 2 saved ideas');

  // The versions fail: the script is there, and trying again completes it.
  supabase.failing.add('script_versions');
  const broken = await app.importGuestWork(work, options);
  assert.deepEqual([broken.failed, broken.added], [2, 2]);
  supabase.failing.clear();
  const rest = app.findGuestWork();
  assert.equal(app.describeGuestWork(rest), '2 scripts');
  assert.equal((await app.importGuestWork(rest, options)).failed, 0);
  assert.equal(app.countGuestWork(app.findGuestWork()), 0);
  // And once more, as a second tab would.
  assert.equal((await app.importGuestWork(work, options)).added, 0);
  const copied = await app.cloudScripts.list();
  assert.equal(copied.length, own + 2);
  const one = copied.find(({ title }) => title === 'Guest one');
  assert.equal(one.scenes[0].id, 'scene-1', 'Scenes keep their ids');
  assert.deepEqual(
    (await app.cloudScripts.listVersions(one.id)).map(
      ({ content: { scenes } }) => scenes[0].spoken,
    ),
    ['Second try', 'First try'],
  );
  const noteOf = async (id) =>
    (await app.cloudProductions.load(id)).content.plan.shots['scene-1']?.note;
  assert.equal(await noteOf(one.id), 'Side window', 'With its filming notes');
  assert.deepEqual((await app.listIdeas()).map(({ title }) => title).sort(), [
    'Her own idea',
    'Jaipur, 2 days',
    'Old idea',
  ]);
  assert.deepEqual(guestKeys(), before, 'The guest’s copy is never touched');

  // Notes made after the text was copied: they go to that same copy, but never
  // over notes the account made itself.
  app.setAccountId(null);
  const guestTwo = (await app.guestScripts.list()).find(
    ({ title }) => title === 'Guest two',
  );
  await app.guestProductions.save(guestTwo.id, 0, notes('Later note'));
  await app.guestProductions.save(mine.id, 1, notes('Changed as guest'));
  app.setAccountId(asha);
  const lateNotes = app.findGuestWork();
  assert.equal(app.describeGuestWork(lateNotes), '2 scripts');
  assert.equal((await app.importGuestWork(lateNotes, options)).added, 0);
  assert.equal((await app.cloudScripts.list()).length, own + 2);
  const two = copied.find(({ title }) => title === 'Guest two');
  assert.equal(await noteOf(two.id), 'Later note');
  assert.equal(await noteOf(one.id), 'Side window');
  assert.equal(app.countGuestWork(app.findGuestWork()), 0);

  // Edited in both places since: both texts survive, as two scripts.
  await app.cloudScripts.save(one.id, one.revision, content('Edited here'));
  app.setAccountId(null);
  await app.guestScripts.save(
    mine.id,
    mine.revision,
    content('Edited as guest'),
  );
  app.setAccountId(asha);
  const newer = app.findGuestWork();
  assert.equal(app.describeGuestWork(newer), '1 script');
  assert.equal((await app.importGuestWork(newer, options)).added, 1);
  const names = (await app.cloudScripts.list()).map(({ title }) => title);
  assert.ok(names.includes('Edited here') && names.includes('Edited as guest'));
}

// --- The calendar --------------------------------------------------------------------
const planned = (id, fields = {}) =>
  app.newEntry({
    id,
    title: `Video ${id}`,
    createdAt: 1_700_000_000_000,
    ...fields,
  });
const listed = async () =>
  (await app.cloudCalendar.list()).map(({ id }) => id).sort();
{
  const { cloudCalendar } = app;
  const idea = app.parseIdea({ id: 'i1', title: 'Bus', effort: 'quick' });
  const first = planned('one', {
    status: 'draft',
    platform: 'TikTok',
    purpose: 'trust',
    day: '2026-12-31',
    time: '23:30',
    zone: 'Asia/Kolkata',
    filmDay: '2026-12-30',
    filmMinutes: 45,
    notes: 'Side window',
    idea,
    projectId,
    scriptId,
  });
  assert.equal(await cloudCalendar.add([]), 0);
  assert.equal(await cloudCalendar.add([first]), 1);
  assert.deepEqual(await cloudCalendar.list(), [first], 'Nothing gets lost');
  // The answer got lost and it is asked again, or two tabs do it at once.
  assert.deepEqual(
    await Promise.all([
      cloudCalendar.add([{ ...first, title: 'Other' }, planned('two')]),
      cloudCalendar.add([planned('two')]),
    ]).then((added) => added.reduce((a, b) => a + b)),
    1,
  );
  assert.deepEqual(await listed(), ['one', 'two']);

  // Two devices change different things; a field can be emptied.
  await cloudCalendar.change('one', { title: ' Renamed ' });
  await cloudCalendar.change('one', { day: null, time: null, zone: null });
  await cloudCalendar.change('one', { status: 'filmed', projectId: null });
  const changed = (await cloudCalendar.list()).find(({ id }) => id === 'one');
  assert.deepEqual(changed, {
    ...first,
    title: 'Renamed',
    status: 'filmed',
    day: null,
    time: null,
    zone: null,
    projectId: null,
  });
  await failsAs(cloudCalendar.change('gone', { title: 'x' }), 'missing');
  await failsAs(cloudCalendar.change('one', { status: 'viral' }), 'other');

  // Its script or project was deleted while the page was open.
  const gone = '7f1c2a34-0000-4000-8000-00000000dead';
  assert.equal(
    await cloudCalendar.add([
      planned('three', { projectId: gone, scriptId }),
      planned('four', { projectId, scriptId: gone }),
    ]),
    2,
  );
  const links = (await cloudCalendar.list())
    .filter(({ id }) => id === 'three' || id === 'four')
    .map((entry) => [entry.id, entry.projectId, entry.scriptId]);
  assert.deepEqual(links.sort(), [
    ['four', projectId, null],
    ['three', null, scriptId],
  ]);
  // The same while changing one: the rest of the change still counts.
  await cloudCalendar.change('four', {
    title: 'New name',
    projectId: gone,
    scriptId,
  });
  const relinked = (await cloudCalendar.list()).find(({ id }) => id === 'four');
  assert.deepEqual(
    [relinked.title, relinked.projectId, relinked.scriptId],
    ['New name', null, scriptId],
  );
  await failsAs(cloudCalendar.change('gone', { projectId: gone }), 'missing');

  // More than the database hands out at once.
  await supabase.db.query(
    `insert into public.calendar_entries (user_id, client_id, title, created_at)
     select $1, 'many-' || n, 'Video ' || n, '2026-01-01' from generate_series(1, 1200) n`,
    [asha],
  );
  const all = await listed();
  assert.deepEqual([all.length, new Set(all).size], [1204, 1204]);
  await supabase.db.query(
    `delete from public.calendar_entries where client_id like 'many-%'`,
  );
  await cloudCalendar.remove('four');
  await cloudCalendar.remove('four');
  assert.deepEqual(await listed(), ['one', 'three', 'two']);
}

// --- A change on the screen before it is stored ----------------------------------------
{
  const { queryClient } = app;
  const key = app.cloudKeys.calendar(asha);
  const shown = () => queryClient.getQueryData(key)?.map(({ title }) => title);
  const change = app.listChanger(queryClient, key, asha);
  const rename = (id, title) => (entries) =>
    entries.map((entry) => (entry.id === id ? { ...entry, title } : entry));
  const store = (id, title) => () => app.cloudCalendar.change(id, { title });
  queryClient.setQueryData(key, [planned('two'), planned('three')]);

  supabase.delay = 100;
  const saving = change(
    rename('two', 'New'),
    rename('two', 'Video two'),
    store('two', 'New'),
  );
  let isStored = false;
  void saving.then(() => (isStored = true));
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual([isStored, ...shown()], [false, 'New', 'Video three']);
  await saving;
  supabase.delay = 0;

  // Without a connection only this change is taken back, not the other one.
  supabase.failing.add('calendar_entries');
  const failing = change(
    rename('two', 'Lost'),
    rename('two', 'New'),
    store('two', 'Lost'),
  );
  const alsoFailing = change(
    rename('three', 'Kept'),
    (entries) => entries,
    () => Promise.resolve(),
  );
  await failsAs(failing, 'offline');
  await alsoFailing;
  assert.deepEqual(shown(), ['New', 'Kept']);
  supabase.failing.clear();

  // "Undo" in a message that is still there after someone else signed in.
  app.setAccountId(ravi);
  queryClient.setQueryData(key, [planned('two')]);
  let asked = false;
  await failsAs(
    change(rename('two', 'Mine'), rename('two', 'x'), async () => {
      asked = true;
    }),
    'session',
  );
  assert.deepEqual([asked, shown()], [false, ['Video two']]);
  app.setAccountId(asha);
}

// --- Bringing in the guest's plan and post texts ----------------------------------------
{
  storage.delete('hooklab_guest_copied');
  for (const key of [
    'scripts',
    'script_versions',
    'productions',
    'saved_ideas',
  ])
    storage.delete(`hooklab_${key}`);
  storage.delete(app.scopedKey('hooklab_saved_ideas', asha));
  const video = (id, title) => ({
    ...app.parseIdea({ id, title, effort: 'quick' }),
    purpose: 'reach',
    day: '2026-12-23',
    status: 'todo',
  });
  const week = (...videos) => ({
    theme: 'Week',
    startDay: '2026-12-21',
    videos,
  });

  app.setAccountId(null);
  const script = await app.guestScripts.create({
    ...content('Guest film'),
    clientId: '7f1c2a34-0000-4000-8000-0000000000b1',
    projectId: null,
  });
  const words = { language: 'Hinglish', versions: [] };
  await app.guestPosts.save({ kind: 'script', id: script.id }, 0, {
    ...words,
    title: 'For the script',
    transcript: '',
  });
  await app.guestPosts.start('old-video', {
    ...words,
    title: 'An old video',
    transcript: 'What was said in it',
  });
  await app.guestCalendar.add([
    planned('guest-1', {
      scriptId: script.id,
      day: '2026-12-24',
      time: '18:30',
      zone: 'Asia/Kolkata',
    }),
    planned('guest-2'),
  ]);
  app.weekStore.set(week(video('v1', 'From the old week')));
  const guestKeys = () =>
    [...storage].filter(([key]) =>
      /^hooklab_(calendar|posts|week|scripts)/.test(key),
    );
  const before = guestKeys();

  app.setAccountId(asha);
  // Her own week plan from before the calendar is hers, and isn't guest work.
  app.weekStore.set(week(video('v2', 'Asha planned this')));
  const work = app.findGuestWork();
  assert.equal(
    app.describeGuestWork(work),
    '1 script, 2 sets of post texts and 3 planned videos',
  );
  const options = {
    saveHistory: true,
    isStillWanted: () => true,
    onProgress: () => {},
  };

  // The script doesn't arrive: what belongs to it waits for the next try.
  supabase.failing.add('/scripts');
  const partial = await app.importGuestWork(work, options);
  supabase.failing.clear();
  assert.deepEqual([partial.added, partial.failed], [3, 3]);
  const rest = app.findGuestWork();
  assert.equal(
    app.describeGuestWork(rest),
    '1 script, 1 set of post texts and 1 planned video',
  );
  assert.deepEqual(await app.importGuestWork(rest, options), {
    added: 3,
    known: 0,
    failed: 0,
    skippedHistory: 0,
  });
  assert.equal(app.countGuestWork(app.findGuestWork()), 0);
  assert.equal((await app.importGuestWork(work, options)).added, 0, 'Once');
  assert.deepEqual(guestKeys(), before, 'The guest’s copy is never touched');

  const copied = (await app.cloudScripts.list()).find(
    ({ title }) => title === 'Guest film',
  );
  const entries = await app.cloudCalendar.list();
  const one = entries.find(({ id }) => id === 'guest-1');
  assert.deepEqual(
    [one.scriptId, one.day, one.time, one.zone],
    [copied.id, '2026-12-24', '18:30', 'Asia/Kolkata'],
  );
  assert.ok(entries.some(({ title }) => title === 'From the old week'));
  assert.ok(!entries.some(({ title }) => title === 'Asha planned this'));
  const posts = await app.listPosts();
  assert.deepEqual(posts.map(({ title, scriptId: id }) => [title, id]).sort(), [
    ['An old video', null],
    ['For the script', copied.id],
  ]);

  // Her own old week, once she says yes. Deleting a video later is final.
  const own = app.findOldWeek();
  assert.deepEqual(
    own.map(({ title }) => title),
    ['Asha planned this'],
  );
  assert.equal(await app.cloudCalendar.add(own), 1);
  assert.equal(await app.cloudCalendar.add(own), 0, 'After a lost answer');
  app.settleOldWeek(own);
  assert.deepEqual(app.findOldWeek(), []);
  await app.savePreferences(asha, { timeZone: 'Asia/Kolkata' });
  assert.equal((await app.loadPreferences(asha)).timeZone, 'Asia/Kolkata');

  // Another person on this computer sees neither the week nor the calendar.
  app.setAccountId(ravi);
  assert.deepEqual(app.findOldWeek(), []);
  assert.deepEqual(app.guestCalendarStore.get(), []);
  assert.equal(app.guestZoneStore.get(), null);
  app.setAccountId(asha);
}

// --- The export holds the work and no secrets ------------------------------------------
{
  const file = await app.buildAccountExport(asha, 'asha@example.com');
  assert.match(file, /Night bus/);
  assert.match(file, /Asha goes/);
  const { scripts, savedIdeas, calendar, postTexts, preferences } =
    JSON.parse(file);
  assert.ok(calendar.some(({ notes }) => notes === 'Side window'));
  assert.ok(postTexts.some(({ transcript }) => /was said/.test(transcript)));
  assert.equal(preferences.timeZone, 'Asia/Kolkata');
  assert.equal(savedIdeas.length, 3);
  assert.equal(
    scripts.find(({ title }) => title === 'Edited here').versions.length,
    2,
  );
  assert.equal(
    scripts.find(({ title }) => title === 'Edited here').filming.plan.shots[
      'scene-1'
    ].note,
    'Side window',
  );
  assert.doesNotMatch(file, /HL1-|password123|access_token|refresh_token/);
}

// --- Filming notes: two devices, and a deleted script ----------------------------------
{
  const { load, save } = app.cloudProductions;
  const script = await app.cloudScripts.create({
    ...content('To film'),
    clientId: 'film-1',
    projectId: null,
  });
  const empty = await load(script.id);
  assert.equal(empty.revision, 0);
  assert.equal(empty.content.plan.checklist.length, 4);
  const first = await save(script.id, 0, empty.content);
  assert.equal(first.revision, 1);
  const isNewer = (revision) => (error) => {
    assert.equal(error.name, 'NewerVersion');
    assert.equal(error.newest.revision, revision);
    return true;
  };
  await assert.rejects(save(script.id, 0, empty.content), isNewer(1));
  await save(script.id, 1, app.addTake(empty.content, 'scene-1'));
  await assert.rejects(save(script.id, 1, empty.content), isNewer(2));
  assert.equal((await load(script.id)).content.progress.takes.length, 1);
  await app.cloudScripts.remove(script.id);
  await failsAs(save(script.id, 2, empty.content), 'missing');
  await failsAs(save(script.id, 0, empty.content), 'missing');
}

// --- When the service doesn't answer --------------------------------------------------
{
  warnings.length = 0;
  supabase.failing.add('/rest/');
  await failsAs(app.listProjects(), 'offline');
  await failsAs(
    app.updateProject(projectId, { notes: 'my secret' }),
    'offline',
  );
  supabase.failing.clear();
  await failsAs(
    app.updateProject(projectId, { title: 'x'.repeat(500) }),
    'other',
  );
  assert.equal((await app.loadProject(projectId)).title, 'Night bus');
  // The migrations haven't run: say that instead of "try again".
  await supabase.db.exec('alter table projects rename to projects_away');
  await failsAs(app.listProjects(), 'setup');
  await supabase.db.exec('alter table projects_away rename to projects');
  assert.ok(warnings.length > 0);
  assert.doesNotMatch(warnings.join(), /secret|xxx|Night/, 'Codes only');
  const { retry } = app.queryClient.getDefaultOptions().queries;
  const offline = new app.CloudError('offline');
  assert.deepEqual(
    [
      retry(0, offline),
      retry(2, offline),
      retry(0, new app.CloudError('missing')),
    ],
    [true, false, false],
  );
}

// --- The next person ----------------------------------------------------------------
await app.signOut();
app.setAccountId(null);
// Without a session the tables can't be asked at all.
await failsAs(app.loadProject(projectId), 'refused');
await failsAs(app.listProjects(), 'refused');
await become(ravi, 'ravi@example.com');
assert.deepEqual(await app.listProjects(), []);
assert.deepEqual(await app.listSavedHooks(), []);
assert.deepEqual(await app.listProjectHooks(projectId), []);
await failsAs(app.loadProject(projectId), 'missing');
await failsAs(app.updateProject(projectId, { title: 'Mine' }), 'missing');
await failsAs(app.deleteProject(projectId), 'missing');
await failsAs(app.duplicateProject(projectId), 'missing');
await assert.rejects(app.addProjectHook(projectId, hook(9)));
await assert.rejects(app.saveDna(asha, { bio: 'changed' }));
assert.deepEqual(await app.cloudScripts.list(), []);
assert.deepEqual(await app.listIdeas(), []);
assert.deepEqual(await app.cloudScripts.listVersions(scriptId), []);
await failsAs(app.cloudScripts.load(scriptId), 'missing');
await failsAs(
  app.cloudScripts.save(scriptId, 1, content('Mine now')),
  'missing',
);
await assert.rejects(
  app.cloudScripts.addVersion(scriptId, 'manual', content('Mine now')),
);
await assert.rejects(app.cloudScripts.setProject(scriptId, projectId));
assert.deepEqual(await app.listProductions(), []);
await failsAs(
  app.cloudProductions.save(scriptId, 0, app.newProduction()),
  'missing',
);
assert.deepEqual(await app.cloudCalendar.list(), []);
assert.deepEqual(await app.listPosts(), []);
await failsAs(app.cloudCalendar.change('one', { title: 'Mine' }), 'missing');
await app.cloudCalendar.remove('one');
// The same id is another video here, and her project can't be pointed at.
await app.cloudCalendar.add([planned('one', { projectId, scriptId })]);
const [his] = await app.cloudCalendar.list();
assert.deepEqual([his.projectId, his.scriptId], [null, null]);
await app.cloudScripts.remove(scriptId);
await become(asha, 'asha@example.com');
assert.equal((await app.loadProject(projectId)).title, 'Night bus');
assert.equal((await app.loadDna(asha)).bio, 'Private bio');
assert.equal((await app.cloudScripts.load(scriptId)).title, 'Jaipur');
assert.ok(
  (await app.cloudCalendar.list()).some(({ title }) => title === 'Renamed'),
);

await supabase.close();
await rm(folder, { recursive: true });
console.log(
  'Settings, return addresses, forms, precedence, separate accounts, projects, ideas, scripts, the calendar, import, export and failures passed.',
);
process.exit(0);
