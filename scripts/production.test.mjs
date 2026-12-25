// Filming a script without a browser: notes that follow their scene, takes, the
// shot list, and saving while two tabs change the same plan.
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
      export * from './src/utils/production.ts';
      export * from './src/utils/shotKit.ts';
      export * from './src/utils/mergeChanges.ts';
      export * from './src/utils/documentSession.ts';
      export * from './src/utils/guestProductions.ts';
      export * from './src/utils/prompter.ts';
      export { guestScripts } from './src/utils/guestScripts.ts';
      export { newScene, moveScene, parseBrief, sceneSeconds } from './src/utils/scripts.ts';
      export { createLocalStore } from './src/utils/localStore.ts';
      export { CloudError } from './src/services/cloud.ts';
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
const app = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const until = async (check, what) => {
  for (let tries = 0; tries < 200; tries += 1) {
    if (check()) return;
    await wait(5);
  }
  assert.fail(`Never happened: ${what}`);
};

const scenes = ['opening', 'body', 'payoff'].map((part, index) =>
  app.newScene(part, {
    spoken: `These are the words of scene number ${index + 1}`,
  }),
);
const [first, second, third] = scenes;
const note = (content, scene, change) =>
  app.changeShot(content, scene.id, () => change);
let plan = app.newProduction();
plan = note(plan, first, { note: 'Sun behind me', place: 'Bus stand' });
plan = note(plan, second, { note: 'Hold the ticket', place: 'Fort' });
plan = note(plan, third, { place: ' bus  STAND ', props: 'Ticket' });

// --- Notes belong to the scene, whatever happens to the script ---------------
{
  const noteAt = (list, at) => app.shotOf(plan.plan, list[at].id).note;
  const moved = app.moveScene(scenes, second.id, -1);
  assert.equal(noteAt(moved, 0), 'Hold the ticket', 'Moving keeps the notes');
  const revised = scenes.map((scene) => ({ ...scene, spoken: 'New words' }));
  assert.equal(noteAt(revised, 0), 'Sun behind me', 'So does rewriting');

  const without = scenes.filter(({ id }) => id !== second.id);
  const filmed = app.addTake(plan, second.id, { note: 'Too loud' });
  const [left, ...more] = app.leftovers(filmed, without);
  assert.equal(more.length, 0);
  assert.equal(left.shot.note, 'Hold the ticket');
  assert.equal(left.takes.length, 1, 'Takes of a deleted scene are kept too');
  assert.deepEqual(app.leftovers(filmed, scenes), [], 'And it can come back');
  assert.deepEqual(
    app.leftovers(app.newProduction(), []),
    [],
    'A scene without notes leaves nothing behind',
  );

  const given = app.moveNotes(filmed, second.id, first.id);
  const target = app.shotOf(given.plan, first.id);
  assert.equal(target.note, 'Sun behind me\nHold the ticket');
  assert.equal(target.place, 'Bus stand', 'What was decided stays');
  assert.equal(app.takesOf(given.progress, first.id).length, 1);
  assert.deepEqual(app.leftovers(given, without), []);
  const later = app.addTake(given, third.id);
  const undone = app.restoreNotes(later, filmed, [second.id, first.id]);
  assert.deepEqual(undone.plan.shots, filmed.plan.shots);
  assert.equal(app.takesOf(undone.progress, second.id).length, 1);
  assert.equal(
    app.takesOf(undone.progress, third.id).length,
    1,
    'Undo leaves what was done since',
  );
  const dropped = app.dropNotes(filmed, second.id);
  assert.deepEqual(app.leftovers(dropped, without), []);
}

// --- The shot list -----------------------------------------------------------
{
  const groups = app.groupByPlace(scenes, plan.plan);
  assert.deepEqual(
    groups.map(({ place, scenes: list }) => [
      place,
      list.map(({ number }) => number),
    ]),
    [
      ['Bus stand', [1, 3]],
      ['Fort', [2]],
    ],
    'One place, however it was typed; numbers stay those of the script',
  );
  const unplanned = app.newScene('body');
  assert.equal(
    app.groupByPlace([unplanned, ...scenes], plan.plan).at(-1).place,
    '',
    'Scenes without a place come last',
  );

  let content = app.setFilmed(plan, first.id, true);
  assert.equal(app.countFilmed(content.progress, scenes), 1);
  content = app.setFilmed(content, first.id, false);
  assert.equal(
    content.progress.takes.length,
    0,
    'An empty tick leaves nothing',
  );
  content = app.addTake(content, first.id, { note: 'Good ending', seconds: 8 });
  content = app.setFilmed(content, first.id, true);
  assert.equal(content.progress.takes.length, 1, 'The last take is the one');
  content = app.setFilmed(content, first.id, false);
  assert.equal(content.progress.takes[0].note, 'Good ending');

  content = app.setDone(content, 'start-lens', true);
  const text = app.toShootingNotes(
    { title: 'Jaipur', platform: 'TikTok', seconds: 30, scenes },
    content,
  );
  assert.match(text, /\[x\] Lens wiped/);
  assert.match(
    text,
    /PLACE: Bus stand[\s\S]*SCENE 1[\s\S]*SCENE 3[\s\S]*PLACE: Fort/,
  );
  assert.match(text, /Props: Ticket/);
  assert.match(text, /Take 1, 8 s: Good ending/);
}

// --- Suggestions only fill what is open --------------------------------------
{
  const idea = {
    size: 'close',
    angle: 'eye',
    move: 'still',
    props: 'Cup',
    broll: ['Hands on the wheel', 'hands  on the WHEEL', 'The road'],
  };
  const shot = {
    ...app.emptyShot,
    size: 'wide',
    props: 'Ticket',
    broll: [{ id: 'a', text: 'The road' }],
  };
  const result = app.withIdea(shot, idea);
  assert.equal(result.size, 'wide');
  assert.equal(result.angle, 'eye');
  assert.equal(result.props, 'Ticket');
  assert.equal(result.broll[0].id, 'a');
  assert.ok(!result.broll.slice(1).some(({ text }) => text === 'The road'));

  const top = { size: 'detail', angle: 'top', move: 'follow' };
  assert.equal(app.missingKit(top, []).length, 2);
  assert.equal(app.missingKit(top, ['tripod']).length, 1);
  assert.deepEqual(app.missingKit(top, ['helper']), []);
  assert.deepEqual(app.fitToKit(top, ['tripod']), { ...top, move: 'still' });
  assert.deepEqual(app.missingKit(app.fitToKit(top, []), []), []);
}

// --- Anything found in storage becomes usable --------------------------------
{
  assert.equal(app.parseProduction({ plan: {} }), null);
  const odd = app.parseProduction({
    scriptId: 's',
    plan: {
      kit: ['tripod', 'rocket'],
      shots: {
        a: { text: { x: 900, y: 'up' }, broll: [{ text: 'no id' }] },
        b: 7,
      },
      checklist: [],
    },
    progress: {
      takes: [
        { id: 't', sceneId: 'a' },
        { id: 't', sceneId: 'a' },
        { id: 'u' },
      ],
      done: { a: true, b: 'yes' },
    },
  });
  assert.deepEqual(odd.plan.kit, ['tripod']);
  assert.equal(odd.plan.shots.a.text.x, 100);
  assert.deepEqual(odd.plan.shots.a.broll, []);
  assert.deepEqual(odd.plan.checklist, [], 'An emptied checklist stays empty');
  assert.equal(odd.progress.takes.length, 1);
  assert.deepEqual(odd.progress.done, { a: true });
  assert.deepEqual(
    app.parsePlan(odd.plan),
    odd.plan,
    'Reading twice is stable',
  );
}

// --- Two changes at once -----------------------------------------------------
{
  const base = plan;
  const mine = app.setDone(
    note(base, first, { note: 'Mine', props: 'Cup' }),
    'start-lens',
    true,
  );
  const theirs = app.addTake(
    note(note(base, first, { note: 'Theirs', size: 'close' }), second, {
      note: 'Changed there',
    }),
    third.id,
  );
  const merged = app.mergeChanges(base, mine, theirs);
  const shot = app.shotOf(merged.plan, first.id);
  assert.equal(shot.note, 'Mine', 'For the same field, the one being typed');
  assert.equal(shot.props, 'Cup');
  assert.equal(shot.size, 'close');
  assert.equal(app.shotOf(merged.plan, second.id).note, 'Changed there');
  assert.equal(merged.progress.takes.length, 1);
  assert.equal(merged.progress.done['start-lens'], true);

  const list = (...ids) => ids.map((id) => ({ id, text: id }));
  assert.deepEqual(
    app.mergeChanges(list('a', 'b'), list('b', 'c'), list('a', 'b', 'd')),
    list('b', 'c', 'd'),
    'Removed here, added in both places',
  );
  assert.deepEqual(
    app.mergeChanges(list('a'), [], [{ id: 'a', text: 'rewritten' }]),
    [{ id: 'a', text: 'rewritten' }],
    'Something just rewritten is not deleted',
  );
  assert.deepEqual(
    app.mergeChanges(
      { x: { a: true } },
      { x: {} },
      { x: { a: true, b: true } },
    ),
    { x: { b: true } },
  );
  assert.ok(app.isSame({ a: 1, b: [2] }, { b: [2], a: 1 }));
  assert.ok(!app.isSame({ a: 1 }, { a: 1, b: null }));
}

// --- Saving --------------------------------------------------------------------
const unsaved = app.createLocalStore('test_unsaved', (value) =>
  Array.isArray(value) ? value : [],
);
const openSession = (stored, save, options = {}) =>
  app.openDocumentSession('script', stored, {
    save,
    unsaved,
    isOwner: () => true,
    delay: 5,
    retryDelay: 20,
    ...options,
  });
{
  // A guest's own storage, used by two tabs that opened the same script.
  const save = app.guestProductions.save;
  const stored = await app.guestProductions.load('script');
  assert.equal(stored.revision, 0);
  const one = openSession(stored, save);
  const two = openSession(stored, save);
  one.change((now) => note(now, first, { note: 'From one' }));
  assert.equal(one.getState().status, 'unsaved');
  assert.equal(unsaved.get().length, 1, 'Kept in the browser at once');
  assert.ok(await one.flush());
  assert.equal(one.getState().status, 'saved');
  assert.equal(unsaved.get().length, 0);
  two.change((now) => note(now, second, { note: 'From two' }));
  assert.ok(await two.flush(), 'The other tab saves on top');
  const both = await app.guestProductions.load('script');
  assert.equal(app.shotOf(both.content.plan, first.id).note, 'From one');
  assert.equal(app.shotOf(both.content.plan, second.id).note, 'From two');
  assert.equal(both.revision, 2);
  one.refresh(both);
  assert.equal(
    app.shotOf(one.getState().content.plan, second.id).note,
    'From two',
  );
  one.close();
  two.close();
}
{
  let offline = true;
  let revision = 3;
  const saves = [];
  const save = async (id, from, content) => {
    await wait(5);
    if (offline) throw new app.CloudError('offline');
    if (from !== revision) {
      throw new app.NewerVersion({ revision, content: saves.at(-1) });
    }
    revision += 1;
    saves.push(content);
    return { revision, content };
  };
  const session = openSession({ revision, content: plan }, save);
  session.change((now) => note(now, first, { note: 'Offline' }));
  await until(() => session.getState().status === 'failed', 'a failed save');
  assert.match(session.getState().problem, /connection/);
  session.close();

  // The page was closed; what it couldn't save is there on the next visit.
  const again = openSession({ revision, content: plan }, save);
  assert.equal(
    app.shotOf(again.getState().content.plan, first.id).note,
    'Offline',
  );
  offline = false;
  await until(() => again.getState().status === 'saved', 'saved by itself');
  assert.equal(app.shotOf(saves.at(-1).plan, first.id).note, 'Offline');

  // Typing goes on while a save is under way.
  again.change((now) => note(now, first, { note: 'A' }));
  const saving = again.flush();
  again.change((now) => note(now, first, { note: 'AB' }));
  assert.ok(await saving);
  assert.equal(app.shotOf(saves.at(-1).plan, first.id).note, 'AB');

  // Another person signed in: nothing of this may be saved for them.
  const count = saves.length;
  let mineStill = true;
  const theirs = openSession({ revision, content: plan }, save, {
    isOwner: () => mineStill,
  });
  mineStill = false;
  theirs.change((now) => note(now, first, { note: 'Private' }));
  assert.equal(await theirs.flush(), false);
  assert.equal(saves.length, count);
  assert.equal(unsaved.get().length, 0);

  storageFull = true;
  again.change((now) => note(now, first, { note: 'No room' }));
  assert.ok(again.getState().atRisk, 'Says so when nothing holds the change');
  storageFull = false;
  assert.ok(await again.flush());
  assert.ok(!again.getState().atRisk);
  again.close();
}
{
  const script = await app.guestScripts.create({
    title: 'Jaipur',
    platform: 'TikTok',
    language: 'English',
    seconds: 30,
    status: 'approved',
    brief: app.parseBrief({}),
    scenes,
    clientId: 'client',
    projectId: null,
  });
  await app.guestProductions.save(script.id, 0, plan);
  await app.guestScripts.remove(script.id);
  assert.equal((await app.guestProductions.load(script.id)).revision, 0);
  await assert.rejects(
    app.guestProductions.save(script.id, 1, plan),
    (error) => error.problem === 'missing',
    'Notes of a deleted script are not brought back',
  );
}

// --- The teleprompter ----------------------------------------------------------
{
  const scene = app.newScene('body', {
    spoken: 'One two three four five six seven eight nine ten.',
    hold: 2,
  });
  assert.equal(
    Math.round(app.promptSeconds(scene, app.normalPace) * 10) / 10,
    app.sceneSeconds(scene),
    'At normal pace the prompter takes as long as the script says',
  );
  assert.ok(app.promptSeconds(scene, 100) > app.promptSeconds(scene, 200));
  assert.equal(app.promptSeconds(app.newScene('body'), 170), 1);
  assert.equal(app.clock(65.9), '1:05');
  assert.deepEqual(app.prompterStore.parse({ pace: 9000, size: -4 }), {
    pace: 260,
    size: 0,
    mirror: false,
  });
}

console.log('Filming notes: all checks passed.');
process.exit(0);
