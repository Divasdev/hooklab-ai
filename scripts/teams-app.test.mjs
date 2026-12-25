// Teams outside the screen: which workspace a request is about, what stays out
// of an export, links with a secret, and the mail service being off, on, broken
// and asked by the wrong person. The real client and server code talk to the
// stand-ins for Supabase and mail; nothing leaves this computer. The database
// rules have their own test (teams.test.mjs), and so do the screens.
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { build } from 'esbuild';

import { mailKey, startLocalMail } from './local-mail.mjs';
import { startSupabase } from './supabase-local.mjs';

// First, because its database looks for a browser when it starts.
const supabase = await startSupabase();

const storage = new Map();
const store = (map) => ({
  getItem: (key) => map.get(key) ?? null,
  setItem(key, value) {
    map.set(key, String(value));
    this[key] = true;
  },
  removeItem(key) {
    map.delete(key);
    delete this[key];
  },
});
globalThis.localStorage = store(storage);
globalThis.sessionStorage = store(new Map());
globalThis.window = Object.assign(new EventTarget(), {
  localStorage,
  sessionStorage,
  location: { origin: 'https://hooklab.test' },
});

const folder = await mkdtemp(join(tmpdir(), 'hooklab-teams-'));
const load = async (name, files, env) => {
  const { outputFiles } = await build({
    stdin: {
      contents: files
        .map((file) => `export * from './src/${file}';`)
        .join('\n'),
      resolveDir: process.cwd(),
      loader: 'ts',
    },
    bundle: true,
    platform: env ? 'browser' : 'node',
    format: 'esm',
    write: false,
    define: env
      ? {
          'process.env.NODE_ENV': '"production"',
          'import.meta.env': JSON.stringify({ DEV: false, ...env }),
        }
      : {},
    logLevel: 'error',
  });
  const file = join(folder, `${name}.mjs`);
  await writeFile(file, outputFiles[0].text);
  return import(pathToFileURL(file).href);
};
const app = await load(
  'app',
  [
    ...['data/teams.ts', 'lib/accountScope.ts', 'lib/supabase.ts'],
    ...['services/accountExport.ts', 'services/authService.ts'],
    ...['services/calendarService.ts', 'services/dealService.ts'],
    'services/ideaService.ts',
    ...['services/postService.ts', 'services/productionService.ts'],
    ...['services/profileService.ts', 'services/projectService.ts'],
    ...['services/researchService.ts', 'services/resultsService.ts'],
    ...['services/reviewService.ts', 'services/scriptService.ts'],
    ...['services/teamService.ts', 'types/teams.ts', 'utils/analytics.ts'],
    ...[
      'utils/backup.ts',
      'utils/browserResults.ts',
      'utils/chat.ts',
      'utils/draft.ts',
      'utils/returnPath.ts',
      'utils/results.ts',
      'utils/scripts.ts',
    ],
    ...['utils/scriptSetup.ts', 'utils/secretLinks.ts', 'utils/workspace.ts'],
  ],
  {
    VITE_SUPABASE_URL: supabase.url,
    VITE_SUPABASE_PUBLISHABLE_KEY: supabase.key,
  },
);
const server = await load('server', ['server/team.ts', 'server/mail.ts']);
const warnings = [];
console.warn = (...parts) => warnings.push(parts.join(' '));

const failsAs = (promise, problem) =>
  assert.rejects(promise, (error) => {
    assert.equal(error.problem, problem, error.message);
    return true;
  });
const people = {};
for (const name of ['Asha', 'Ravi', 'Meera']) {
  people[name] = await supabase.addUser(
    `${name.toLowerCase()}@example.com`,
    'password123',
    name,
  );
}
/** Signs in and tells the app, as the provider does. */
const become = async (name) => {
  await app.signOut().catch(() => {});
  app.setAccountId(null);
  await app.signIn(`${name.toLowerCase()}@example.com`, 'password123');
  app.setAccountId(people[name]);
};
const tokenOf = async () =>
  (await (await app.getSupabase()).auth.getSession()).data.session.access_token;

const fields = (title) => ({
  title,
  description: '',
  platform: 'TikTok',
  contentType: 'vlog',
  originalIdea: `The idea of ${title}`,
  notes: `Notes of ${title}`,
});
const script = (title, projectId = null) => ({
  ...app.scriptFromSetup(app.setupFromSeed({ idea: `Words of ${title}` })),
  title,
  projectId,
  scenes: [{ ...app.newScene('opening'), spoken: `Spoken in ${title}` }],
});

// --- One's own work and a team's never mix ------------------------------------
await become('Asha');
assert.deepEqual(await app.listTeams(), []);
const team = await app.createTeam('Kiln Studio');
const other = await app.createTeam('Second Studio');
assert.deepEqual(
  (await app.listTeams()).map(({ name, role }) => [name, role]),
  [
    ['Kiln Studio', 'owner'],
    ['Second Studio', 'owner'],
  ],
);
const mine = await app.createProject(fields('Private trip'), null);
const ours = await app.createProject(fields('Team trip'), team);
assert.equal(mine.teamId, null);
assert.equal(ours.teamId, team);
const titles = async (owner) =>
  (await app.listProjects(owner)).map(({ title }) => title);
assert.deepEqual(await titles(null), ['Private trip']);
assert.deepEqual(await titles(team), ['Team trip']);
assert.deepEqual(await titles(other), []);

const ownScript = await app.cloudScripts.create(script('Private words'));
const teamScript = await app
  .scriptsOf(team)
  .create(script('Team words', ours.id));
assert.equal(ownScript.teamId, undefined);
assert.equal(ownScript.textHash, undefined, 'Approvals are for teams');
assert.match(teamScript.textHash, /^\S{16,}$/);
assert.equal((await app.cloudScripts.list()).length, 1);
assert.equal((await app.scriptsOf(team).list()).length, 1);
assert.equal(
  app.scriptsOf(team),
  app.scriptsOf(team),
  'Always the same object',
);
await app.addProjectHook(
  ours.id,
  { text: 'Team hook', framework: 'QUESTION HOOK', platform: 'TikTok' },
  team,
);

// Two people who write in the same text at once both keep their words.
{
  const { id, notes } = await app.createProject(fields('Both'), team);
  const write = (text, seen = notes) =>
    app.updateProject(id, { notes: text }, { notes: seen });
  await write(`${notes}\nRope`);
  // This one was typed before the rope arrived.
  assert.equal((await write(`Lamp\n${notes}`)).notes, `Lamp\n${notes}\nRope`);
  // At the very same moment, and with something else in the same change.
  await Promise.all([
    ...['A', 'B', 'C'].map((line) => write(`${notes}\n${line}`)),
    app.updateProject(id, { status: 'recorded' }),
  ]);
  const now = await app.loadProject(id);
  assert.deepEqual(
    now.notes.split('\n').sort(),
    ['Lamp', notes, 'Rope', 'A', 'B', 'C'].sort(),
  );
  assert.equal(now.status, 'recorded');
  // Deleting on purpose is no conflict.
  assert.equal((await write('', now.notes)).notes, '');

  const { deals } = app.dealsOf(team);
  const at = new Date().toISOString();
  const deal = {
    ...{ id: crypto.randomUUID(), brand: 'Kiln & Co', title: '' },
    ...{ stage: 'lead', contactId: null, brief: '', notes: '', nextStep: '' },
    ...{ nextDay: null, startDay: null, endDay: null },
    ...{ createdAt: at, updatedAt: at },
  };
  await deals.add(deal);
  await Promise.all(
    ['Ship by May', 'Two rounds'].map((line) =>
      deals.write(deal.id, { notes: line }, { notes: '' }),
    ),
  );
  const [stored] = await deals.list();
  assert.deepEqual(stored.notes.split('\n').sort(), [
    'Ship by May',
    'Two rounds',
  ]);
  await deals.remove(deal.id);
  await app.deleteProject(id);
}

// Notes and sources follow the same rule, also where they have the same id.
const note = (id, place, text) => ({
  ...{ id, place, kind: 'note', title: '', url: '', text },
  ...{ sourceDay: null, readDay: null, read: null, createdAt: Date.now() },
});
{
  const about = { type: 'topic', id: 'Kilns' };
  const inTeam = app.researchOf(team);
  assert.equal(await app.cloudResearch.add([note('n1', about, 'Own note')]), 1);
  assert.equal(await inTeam.add([note('n1', about, 'Team note')]), 1);
  const texts = async (storage, place = about) =>
    (await storage.list(place)).map(({ text }) => text);
  assert.deepEqual(await texts(app.cloudResearch), ['Own note']);
  assert.deepEqual(await texts(inTeam), ['Team note']);
  const first = note('n1', about, 'Team note');
  await inTeam.change(note('n1', about, 'Team note, changed'), first);
  // Someone else began with the first text, too.
  const both = await inTeam.change(
    { ...note('n1', about, 'Team note\nFrom the potter'), title: 'Kiln' },
    first,
  );
  assert.equal(both.text, 'Team note, changed\nFrom the potter');
  assert.deepEqual(await texts(inTeam), [both.text]);
  assert.deepEqual(await texts(app.cloudResearch), ['Own note']);
  assert.deepEqual(await inTeam.topics(), ['Kilns']);
  assert.deepEqual(await app.researchOf(other).topics(), []);
  await inTeam.remove('n1');
  assert.deepEqual(await texts(inTeam), []);
  assert.deepEqual(await texts(app.cloudResearch), ['Own note']);
  await failsAs(inTeam.remove('n1'), 'missing');
  await inTeam.add([
    note('n2', { type: 'project', id: ours.id }, 'Team price list'),
    note('n3', { type: 'script', id: teamScript.id }, 'Team kiln times'),
  ]);
}

// What is only in this browser has one copy per workspace: chats, drafts. The
// results of posted videos are the person's in every one of them.
{
  const say = (text) => app.addTurn({ role: 'user', text });
  const video = app.newVideo({
    ...{ title: 'Own video', hook: 'Own', framework: '', platform: 'TikTok' },
  });
  app.addToBrowser([video]);
  say('Private question');
  app.setTeamId(team);
  assert.deepEqual(app.chatStore.get(), [], 'A chat of its own in a team');
  say('Question about the team');
  assert.equal(app.browserResultsStore.get().length, 1);
  assert.doesNotMatch(app.buildBackup(), /Question about the team/);
  assert.match(app.buildBackup(), /Private question/);
  const backup = app.readBackup(app.buildBackup());
  assert.ok(app.restoreBackup(backup), 'A backup goes back to its owner');
  assert.match(
    localStorage.getItem(app.scopedKey('hooklab_chat')),
    /Question about the team/,
  );
  app.setTeamId(null);
  assert.deepEqual(
    app.chatStore.get().map(({ text }) => text),
    ['Private question'],
  );
}

// Everything the account can download is its own, also with a team open.
app.setTeamId(team);
app.writeDraft({ ...app.defaultDraft, script: 'Draft for the team' });
const file = await app.buildAccountExport(people.Asha, 'asha@example.com');
assert.match(file, /Private trip/);
assert.match(file, /Private words/);
assert.doesNotMatch(
  file,
  /Team trip|Team words|Team hook|Team price|Team kiln|Draft for the team/,
);
assert.match(file, /Own note/);
assert.doesNotMatch(app.buildBackup(), /Draft for the team/);
app.setTeamId(null);
assert.notEqual(app.readDraft().script, 'Draft for the team', 'Its own draft');
app.setTeamId(team);
assert.equal(app.readDraft().script, 'Draft for the team');
app.setTeamId(null);

// --- Copying is a copy, moving is a move ----------------------------------------
{
  const copy = await app.copyProject(mine.id, team, false);
  assert.deepEqual((await titles(team)).sort(), ['Private trip', 'Team trip']);
  assert.deepEqual(await titles(null), ['Private trip'], 'The original stays');
  const moved = await app.copyProject(copy, other, true);
  assert.deepEqual(await titles(team), ['Team trip']);
  assert.deepEqual(await titles(other), ['Private trip']);
  await app.copyProject(moved, null, true);
  assert.deepEqual(await titles(other), []);
  assert.deepEqual(await titles(null), ['Private trip', 'Private trip']);
}

// --- Creators of a team, next to one's own Creator DNA ---------------------------
{
  await app.saveDna(people.Asha, { niche: 'My own niche' });
  const [first] = await app.listCreators(team);
  assert.equal(first.dna.creator_name, 'Kiln Studio');
  const second = await app.addCreator(team, 'Leela');
  await app.saveCreator(second.id, { niche: 'Glazes' });
  assert.deepEqual(
    (await app.listCreators(team)).map(({ dna }) => dna.niche),
    ['', 'Glazes'],
  );
  assert.equal((await app.loadDna(people.Asha)).niche, 'My own niche');
  await app.removeCreator(second.id);
  assert.equal((await app.listCreators(team)).length, 1);
}

// --- Links with a secret -----------------------------------------------------------
const invited = await app.invite(team, ' Ravi@Example.com ', 'viewer');
assert.equal(invited.status, 'invited');
{
  const { token } = invited;
  assert.equal(
    app.joinLink(token),
    `https://hooklab.test/join#${token}`,
    'Behind the "#", which no server sees',
  );
  assert.equal(app.readSecret(`#${token}`), token);
  for (const wrong of ['', '#', '#abc', `#${token}x`, '#<script>']) {
    assert.equal(app.readSecret(wrong), null);
  }
  for (const link of [app.joinLink(token), app.reviewLink(token)]) {
    assert.ok(!app.publicAddress(link).includes(token), 'Not in page counts');
  }
  app.keepInvitation(token);
  assert.equal(app.waitingInvitation(), token);
  assert.ok(!app.buildBackup().includes(token), 'Not in a backup');
  assert.ok(
    !(await app.buildAccountExport(people.Asha, 'asha@example.com')).includes(
      token,
    ),
    'Not in an export',
  );
  localStorage.setItem(
    'hooklab-invitation',
    JSON.stringify({ token, at: Date.now() - 8 * 86_400_000 }),
  );
  assert.equal(app.waitingInvitation(), null, 'Forgotten after a week');
  app.keepInvitation(token);
  app.forgetInvitation();
  assert.equal(app.waitingInvitation(), null);

  // Signing in leads back to the page, never with the secret in the address.
  assert.equal(app.safeReturnPath('/join'), '/join');
  assert.equal(app.safeReturnPath('/team'), '/team');
  assert.equal(app.safeReturnPath('/review'), '/dashboard');
  assert.equal(app.signInPath('/join'), '/login?next=%2Fjoin');
}

// --- Mail: off, on, broken, repeated, and asked by someone else ---------------------
{
  const mail = startLocalMail();
  let env = {};
  const site = createServer((request, response) => {
    let text = '';
    request.on('data', (part) => (text += part));
    request.on('end', () => {
      void server.handleTeamRequest(
        request,
        response,
        text ? JSON.parse(text) : {},
        env,
      );
    });
  });
  await new Promise((resolve) => site.listen(0, '127.0.0.1', resolve));
  const address = `http://127.0.0.1:${site.address().port}`;
  const ask = async (body, session) => {
    const response = await fetch(address, {
      method: body ? 'POST' : 'GET',
      headers: session ? { Authorization: `Bearer ${session}` } : {},
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, body: await response.json() };
  };
  const request = { action: 'invite', token: invited.token };
  const session = await tokenOf();
  const on = {
    VITE_SUPABASE_URL: supabase.url,
    VITE_SUPABASE_PUBLISHABLE_KEY: supabase.key,
    ...mail.settings('https://hooklab.test'),
  };

  // Every setting has to be there; one missing means off, and it says so.
  for (const name of server.mailSettings) {
    env = { ...on, [name]: '' };
    assert.deepEqual((await ask()).body, { canMail: false }, name);
    assert.deepEqual((await ask(request, session)).body, { mail: 'off' });
  }
  env = { ...on, MAIL_SITE_URL: 'http://hooklab.test' };
  assert.deepEqual((await ask()).body, { canMail: false }, 'Only https');
  assert.equal(mail.mails.length, 0);

  env = on;
  assert.deepEqual((await ask()).body, { canMail: true });
  assert.equal((await ask({ action: 'invite', token: 'x' })).status, 400);
  assert.equal((await ask({ action: 'other', ...invited })).status, 400);
  // Nobody signed in, or someone who doesn't manage this team.
  assert.deepEqual((await ask(request)).body, { mail: 'failed' });
  await become('Meera');
  assert.deepEqual((await ask(request, await tokenOf())).body, {
    mail: 'gone',
  });
  assert.equal(mail.mails.length, 0, 'No address of anyone’s choice');

  await become('Asha');
  const again = await tokenOf();
  mail.failWith = 500;
  assert.deepEqual((await ask(request, again)).body, { mail: 'failed' });
  mail.failWith = 0;
  assert.deepEqual((await ask(request, again)).body, { mail: 'sent' });
  const [sent] = mail.mails;
  assert.equal(sent.to, 'ravi@example.com', 'The invited address, no other');
  assert.match(sent.subject, /^Asha invites you to "Kiln Studio"/);
  assert.ok(sent.text.includes(`https://hooklab.test/join#${invited.token}`));
  assert.ok(sent.html.includes(`https://hooklab.test/join#${invited.token}`));
  // Failed ones count too, so three requests are the end of it.
  assert.deepEqual((await ask(request, again)).body, { mail: 'sent' });
  assert.deepEqual((await ask(request, again)).body, { mail: 'too_many' });
  assert.equal(mail.mails.length, 1, 'Asked twice in a minute, sent once');

  // A name can't become a link in someone's inbox.
  const nasty = server.invitationMail({
    ...{ to: 'a@example.com', link: 'https://hooklab.test/join#1', key: 'k' },
    ...{ team: 'Win at https://evil.example <b>now</b>', role: 'editor' },
    ...{ inviter: 'evil.example/pay', expiresAt: new Date().toISOString() },
  });
  assert.doesNotMatch(
    `${nasty.subject}${nasty.text}${nasty.html.replace(/<\/?(p|a)\b[^>]*>/g, '')}`,
    /evil\.example|https:\/\/evil|<b>/,
  );
  // Neither the address nor the secret is written to the server's log.
  assert.doesNotMatch(
    warnings.join('\n'),
    new RegExp(`ravi@|${invited.token}|${mailKey}`),
  );
  mail.stop();
  await new Promise((resolve) => site.close(resolve));
}

// --- Joining, working by role, and leaving -------------------------------------------
{
  await become('Meera');
  assert.equal(
    (await app.acceptInvitation(invited.token)).status,
    'other_address',
  );
  await become('Ravi');
  const preview = await app.readInvitation(invited.token);
  assert.equal(preview.status, 'open');
  assert.equal(preview.email, 'r…@example.com');
  assert.deepEqual(await app.acceptInvitation(invited.token), {
    status: 'joined',
    team,
  });
  assert.equal((await app.readInvitation(invited.token)).status, 'used');
  assert.deepEqual(await titles(null), [], 'His own list stays his own');
  assert.deepEqual(await titles(team), ['Team trip']);
  await failsAs(app.loadProject(mine.id), 'missing');

  // A viewer comments; anything else is refused in words, not lost in silence.
  await app.addComment(
    team,
    { scriptId: teamScript.id },
    { body: 'Lovely start', sceneId: teamScript.scenes[0].id },
  );
  await failsAs(app.createProject(fields('His'), team), 'refused');
  await failsAs(app.updateProject(ours.id, { title: 'Taken' }), 'missing');
  await failsAs(
    app.updateProject(ours.id, { notes: 'Taken' }, { notes: '' }),
    'missing',
  );
  await failsAs(app.deleteProject(ours.id), 'missing');
  await failsAs(
    app
      .scriptsOf(team)
      .save(teamScript.id, teamScript.revision, script('Taken')),
    'refused',
  );
  await failsAs(app.scriptsOf(team).remove(teamScript.id), 'missing');
  await failsAs(app.invite(team, 'meera@example.com', 'viewer'), 'refused');
  assert.equal(
    app.teamProblem(await app.askReview(teamScript.id, '').catch((e) => e)),
    "Your role in this team doesn't allow that. It may have changed just now.",
  );
  // The way out with a copy works for everyone who can read.
  await app.copyProject(ours.id, null, false);
  assert.deepEqual(await titles(null), ['Team trip']);
  await failsAs(app.copyProject(ours.id, null, true), 'refused');
  assert.deepEqual(await titles(null), ['Team trip'], 'Half a move is no move');
}

// --- An approval is about one text -----------------------------------------------------
{
  await become('Asha');
  const { id } = teamScript;
  await app.setRole(team, people.Ravi, 'editor');
  await become('Ravi');
  await app.askReview(id, 'Please look');
  assert.equal((await app.listWaitingReviews(team)).length, 1);
  await become('Asha');
  const seen = await app.scriptsOf(team).load(id);
  const saved = await app.scriptsOf(team).save(id, seen.revision, {
    ...seen,
    scenes: [{ ...seen.scenes[0], spoken: 'Other words' }],
  });
  assert.notEqual(saved.textHash, seen.textHash);
  assert.equal(
    await app.decideReview(id, 'approved', '', seen.textHash),
    'changed',
  );
  assert.equal(
    await app.decideReview(id, 'approved', '', saved.textHash),
    'saved',
  );
  const [review] = await app.listReviews(id);
  assert.equal(review.status, 'approved');
  assert.equal(review.textHash, saved.textHash);
  assert.equal(review.text.scenes[0].spoken, 'Other words');
  assert.equal((await app.listWaitingReviews(team)).length, 0);
  const brief = await app.scriptsOf(team).save(id, saved.revision, {
    ...saved,
    status: 'approved',
    brief: { ...saved.brief, facts: 'A new fact' },
  });
  assert.equal(brief.textHash, saved.textHash, 'Only the words count');

  // A client reads it without an account, and only that.
  const link = await app.createLink(
    team,
    { scriptId: id },
    { clientName: 'Pottery Co', days: 7, canComment: true, canApprove: true },
  );
  await app.signOut();
  app.setAccountId(null);
  const shown = await app.openReview(link.token);
  assert.equal(shown.client, 'Pottery Co');
  assert.deepEqual(
    shown.scripts.map(({ title }) => title),
    ['Team words'],
  );
  assert.doesNotMatch(
    JSON.stringify(shown),
    /A new fact|Lovely start|Team trip|Notes of|Asha|Ravi|@example/,
  );
  assert.equal(
    await app.commentOnReview(link.token, {
      ...{ author: 'Pia', body: 'Shorter, please', scriptId: id },
    }),
    'saved',
  );
  assert.equal(
    await app.decideOnReview(link.token, {
      ...{ author: 'Pia', scriptId: id, decision: 'approved', message: '' },
      seenText: 'an older text',
    }),
    'changed',
  );
  assert.equal(await app.openReview('0'.repeat(64)), null);
  await become('Asha');
  await app.revokeLink(link.id);
  assert.equal(await app.openReview(link.token), null);
  assert.equal((await app.listLinks(team)).length, 0);
}

// --- The activity can be read, whatever happened -----------------------------------------
{
  const names = new Map([
    [people.Asha, 'You'],
    [people.Ravi, 'Ravi'],
  ]);
  const who = (id) => names.get(id) ?? 'Someone who left';
  const lines = (await app.listActivity(team)).map((entry) =>
    app.describeActivity(entry, who),
  );
  assert.ok(lines.includes('Ravi joined as a viewer'));
  assert.ok(lines.includes('You made Ravi an editor'));
  assert.ok(lines.includes('Pia (client) commented'));
  assert.ok(lines.includes('You made a client link for Pottery Co'));
  for (const kind of app.activityKinds) {
    const line = app.describeActivity(
      { kind, actorId: null, details: {} },
      who,
    );
    assert.ok(line && !/undefined|null/.test(line), `${kind}: ${line}`);
  }
}

// --- Out means out ---------------------------------------------------------------------------
{
  await app.removeMember(team, people.Ravi);
  await become('Ravi');
  assert.deepEqual(await app.listTeams(), []);
  assert.deepEqual(await titles(team), []);
  await failsAs(app.loadProject(ours.id), 'missing');
  await failsAs(app.listPeople(team), 'refused');
  assert.deepEqual(await titles(null), ['Team trip'], 'His copy is his');
}

assert.ok(
  warnings.every((line) => !/Team|Private|Kiln/.test(line)),
  'No names or texts in the log',
);
await rm(folder, { recursive: true, force: true });
await supabase.close();
console.log('Teams keep apart what is private, shared and shown to clients.');
