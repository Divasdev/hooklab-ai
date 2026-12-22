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
        'lib/accountScope',
        'lib/queryClient',
        'services/accountExport',
        'services/authService',
        'services/cloud',
        'services/cloudHooksService',
        'services/profileService',
        'services/projectService',
        'types/account',
        'utils/analytics',
        'utils/backup',
        'utils/creatorDna',
        'utils/dnaForm',
        'utils/draft',
        'utils/guestImport',
        'utils/openingDraft',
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
    '/projects/../../evil',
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
    `https://hooklab.test/studio/hooks?project=${id}`,
    'https://hooklab.test/app/create?h=My%20private%20hook',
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

// --- The export holds the work and no secrets ------------------------------------------
{
  const file = await app.buildAccountExport(asha, 'asha@example.com');
  assert.match(file, /Night bus/);
  assert.match(file, /Asha goes/);
  assert.doesNotMatch(file, /HL1-|password123|access_token|refresh_token/);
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
await become(asha, 'asha@example.com');
assert.equal((await app.loadProject(projectId)).title, 'Night bus');
assert.equal((await app.loadDna(asha)).bio, 'Private bio');

await supabase.close();
await rm(folder, { recursive: true });
console.log(
  'Settings, return addresses, forms, precedence, separate accounts, projects, import, export and failures passed.',
);
process.exit(0);
