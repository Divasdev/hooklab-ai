// The database rules, on real Postgres with the real migrations: one account
// can never read, change or point at another account's rows.
import assert from 'node:assert/strict';

import { actAs, openDatabase } from './supabase-local.mjs';

const db = await openDatabase();
const addUser = async (email, name) =>
  (
    await db.query(
      'insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id',
      [email, { full_name: name }],
    )
  ).rows[0].id;
const asha = await addUser('asha@example.com', 'Asha');
const ravi = await addUser('ravi@example.com', `  ${'R'.repeat(200)}`);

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

// --- New accounts -----------------------------------------------------------
{
  const { rows } = await byAsha(
    `select p.full_name, p.onboarding_completed, c.creator_name, c.is_primary, u.save_history
     from profiles p join creator_profiles c on c.user_id = p.id
     join user_preferences u on u.user_id = p.id`,
  );
  assert.deepEqual(rows, [
    {
      full_name: 'Asha',
      onboarding_completed: false,
      creator_name: 'Asha',
      is_primary: true,
      save_history: true,
    },
  ]);
  const long = await byRavi('select full_name from profiles');
  assert.equal(
    long.rows[0].full_name.length,
    80,
    'A long name is cut, not refused',
  );
}

// --- One row per table for Asha ---------------------------------------------
const project = (
  await byAsha(
    `insert into projects (title, platform, creator_profile_id)
     select 'Jaipur by bus', 'Instagram Reels', id from creator_profiles returning id`,
  )
).rows[0].id;
const addHook = (by, projectId, text, extra = '') =>
  by(
    `insert into project_hooks (project_id, hook_text, platform${extra ? ', user_id' : ''})
     values ($1, $2, 'TikTok'${extra ? `, '${extra}'` : ''}) returning id`,
    [projectId, text],
  );
const hook = (await addHook(byAsha, project, 'My actual bill')).rows[0].id;
await byAsha(
  `insert into saved_hooks (hook_text, platform) values ('Keep me', 'TikTok')`,
);
const run = `insert into generation_history (mode, input_data, result_data`;
await byAsha(`${run}, project_id) values ('generate', '{}', '{}', $1)`, [
  project,
]);

// --- Nobody else gets in ----------------------------------------------------
const tables = {
  profiles: { owner: 'id', change: "full_name = 'x'" },
  creator_profiles: { owner: 'user_id', change: "niche = 'x'" },
  user_preferences: { owner: 'user_id', change: "theme = 'night'" },
  projects: { owner: 'user_id', change: "title = 'x'" },
  project_hooks: { owner: 'user_id', change: "hook_text = 'x'" },
  saved_hooks: { owner: 'user_id', change: "labels = 'x'" },
  generation_history: { owner: 'user_id' },
};
{
  const { rows } = await db.query(
    `select c.relname as name, c.relrowsecurity as protected,
            has_table_privilege('anon', c.oid, 'select, insert, update, delete') as open
     from pg_class c where relnamespace = 'public'::regnamespace and relkind = 'r'`,
  );
  assert.deepEqual(
    rows.map(({ name }) => name).sort(),
    Object.keys(tables).sort(),
    'Every table is covered by this test',
  );
  for (const { name, protected: isProtected, open } of rows) {
    assert.ok(isProtected, `${name} has row level security`);
    assert.equal(
      open,
      false,
      `${name} is closed to visitors without an account`,
    );
  }
}
for (const [table, { owner, change }] of Object.entries(tables)) {
  await refused(
    byNobody(`select * from ${table}`),
    notAllowed,
    `visitor reads ${table}`,
  );
  assert.ok(
    (await byAsha(`select 1 from ${table}`)).rows.length > 0,
    `Asha sees her own ${table}`,
  );
  const seen = await byRavi(`select 1 from ${table} where ${owner} = $1`, [
    asha,
  ]);
  assert.equal(seen.rows.length, 0, `Ravi cannot read ${table}`);
  if (change) {
    const changed = await byRavi(
      `update ${table} set ${change} where ${owner} = $1 returning 1`,
      [asha],
    );
    assert.equal(changed.rows.length, 0, `Ravi cannot change ${table}`);
  } else {
    await refused(
      byAsha(`update ${table} set mode = 'roast'`),
      notAllowed,
      'history is fixed',
    );
  }
  if (['profiles', 'user_preferences'].includes(table)) {
    await refused(byAsha(`delete from ${table}`), notAllowed, `${table} stays`);
  } else {
    const deleted = await byRavi(
      `delete from ${table} where ${owner} = $1 returning 1`,
      [asha],
    );
    assert.equal(deleted.rows.length, 0, `Ravi cannot delete ${table}`);
  }
}

// --- Each rule on its own ---------------------------------------------------
// A filter or "returning" makes Postgres apply the read rule as well, which
// would hide a loose write rule. These statements read nothing.
{
  const his = (
    await byRavi(
      `insert into projects (title, platform) values ('His', 'TikTok') returning id`,
    )
  ).rows[0].id;
  await addHook(byRavi, his, 'His line');
  await byRavi(
    `insert into saved_hooks (hook_text, platform) values ('His', 'TikTok')`,
  );
  const hers = async (tx, table, owner) =>
    (
      await tx.query(
        `select to_jsonb(t) as row from ${table} t where ${owner} = $1`,
        [asha],
      )
    ).rows;
  /** What Ravi's statement does to Asha's rows, then undone. */
  const effectOn = async (table, owner, sql) => {
    const before = await hers(db, table, owner);
    let after;
    await actAs(db, ravi, async (tx) => {
      await tx.query(sql);
      await tx.exec('reset role');
      after = await hers(tx, table, owner);
      await tx.rollback();
    });
    assert.ok(before.length > 0, `Asha has something in ${table}`);
    assert.deepEqual(after, before, `${sql} leaves Asha's rows alone`);
  };
  for (const [table, { owner, change }] of Object.entries(tables)) {
    if (change) {
      await effectOn(table, owner, `update ${table} set ${change}`);
      await refused(
        byRavi(`update ${table} set ${owner} = '${asha}'`),
        notAllowed,
        `Ravi gives away ${table}`,
      );
    }
    if (!['profiles', 'user_preferences'].includes(table)) {
      await effectOn(table, owner, `delete from ${table}`);
    }
  }
  for (const [sql, label] of [
    [`insert into profiles (id) values ('${asha}')`, 'profile'],
    [`insert into user_preferences (user_id) values ('${asha}')`, 'settings'],
    [
      `insert into project_hooks (project_id, hook_text, platform, user_id)
       values ('${project}', 'x', 'TikTok', '${asha}')`,
      'project hook',
    ],
  ]) {
    await refused(byRavi(sql), notAllowed, `Ravi writes Asha's ${label}`);
  }
  await byRavi('delete from saved_hooks');

  const { rows: open } = await db.query(
    `select proname from pg_proc
     where pronamespace = 'public'::regnamespace
       and has_function_privilege('anon', oid, 'execute')`,
  );
  assert.deepEqual(open, [], 'Visitors cannot call our functions');
}

// --- Made-up owners and stolen ids ------------------------------------------
for (const [table, columns, values] of [
  ['projects', 'title, platform', "'x', 'TikTok'"],
  ['saved_hooks', 'hook_text, platform', "'x', 'TikTok'"],
  ['creator_profiles', 'is_primary', 'false'],
  [
    'generation_history',
    'mode, input_data, result_data',
    "'roast', '{}', '{}'",
  ],
]) {
  await refused(
    byRavi(
      `insert into ${table} (user_id, ${columns}) values ($1, ${values})`,
      [asha],
    ),
    notAllowed,
    `Ravi writes into Asha's ${table}`,
  );
}
await refused(
  addHook(byRavi, project, 'x', asha),
  notAllowed,
  "hook in Asha's name",
);
await refused(
  addHook(byRavi, project, 'x'),
  noSuchRow,
  "hook in Asha's project",
);
await refused(
  addHook(byRavi, '00000000-0000-4000-8000-000000000000', 'x'),
  noSuchRow,
  'a stolen id looks the same as one that does not exist',
);
await refused(
  byRavi(`${run}, project_id) values ('roast', '{}', '{}', $1)`, [project]),
  noSuchRow,
  "history in Asha's project",
);
const ashaDna = (await byAsha('select id from creator_profiles')).rows[0].id;
await refused(
  byRavi(
    `insert into projects (title, platform, creator_profile_id) values ('x', 'TikTok', $1)`,
    [ashaDna],
  ),
  noSuchRow,
  "Asha's creator profile on Ravi's project",
);
await refused(
  byRavi('update projects set creator_profile_id = $1', [ashaDna]),
  noSuchRow,
  "Asha's creator profile added later",
);
await refused(
  byRavi('select select_project_hook($1, $2)', [project, hook]),
  'P0001',
  "choosing in Asha's project",
);
await refused(
  byRavi('select duplicate_project($1)', [project]),
  'P0001',
  "copying Asha's project",
);
await refused(
  byNobody('select duplicate_project($1)', [project]),
  notAllowed,
  'visitor copies',
);
await refused(
  byAsha('select private.handle_new_user()'),
  notAllowed,
  'private functions',
);
await refused(
  byAsha('select * from auth.users'),
  notAllowed,
  'the list of accounts',
);

// --- Final hook, copies, order ----------------------------------------------
{
  const second = (await addHook(byAsha, project, 'Second line')).rows[0].id;
  await refused(
    addHook(byAsha, project, 'Second line'),
    '23505',
    'same line twice',
  );
  const selected = async () =>
    (
      await byAsha(
        'select id from project_hooks where project_id = $1 and is_selected',
        [project],
      )
    ).rows.map(({ id }) => id);
  await byAsha('select select_project_hook($1, $2)', [project, hook]);
  assert.deepEqual(await selected(), [hook]);
  await byAsha('select select_project_hook($1, $2)', [project, second]);
  assert.deepEqual(await selected(), [second], 'Only one final hook');
  await refused(
    byAsha('update project_hooks set is_selected = true'),
    '23505',
    'two final hooks',
  );
  await refused(
    byAsha('select select_project_hook($1, $2)', [project, asha]),
    'P0001',
    'unknown hook',
  );
  assert.deepEqual(
    await selected(),
    [second],
    'A failed choice changes nothing',
  );
  const copy = (await byAsha('select duplicate_project($1) as id', [project]))
    .rows[0].id;
  const { rows } = await byAsha(
    `select p.title, p.status, count(h.id)::int as hooks,
            count(h.id) filter (where h.is_selected)::int as selected
     from projects p join project_hooks h on h.project_id = p.id
     where p.id = $1 group by p.id`,
    [copy],
  );
  assert.deepEqual(rows, [
    { title: 'Jaipur by bus (copy)', status: 'idea', hooks: 2, selected: 1 },
  ]);
  await byAsha('select select_project_hook($1)', [project]);
  assert.deepEqual(await selected(), []);

  await byAsha(`update projects set updated_at = '2020-01-01' where id = $1`, [
    project,
  ]);
  await addHook(byAsha, project, 'Third line');
  const { rows: order } = await byAsha(
    'select id from projects order by updated_at desc',
  );
  assert.equal(order[0].id, project, 'A new hook moves its project to the top');

  // Deleting a project takes its hooks along and keeps the history.
  await byAsha('delete from projects where id = $1', [project]);
  assert.equal(
    (
      await byAsha('select 1 from project_hooks where project_id = $1', [
        project,
      ])
    ).rows.length,
    0,
  );
  assert.deepEqual(
    (await byAsha('select project_id from generation_history')).rows,
    [{ project_id: null }],
  );
}

// --- History ----------------------------------------------------------------
{
  const add = `${run}, client_id) values ('generate', '{}', '{}', $1)`;
  await byRavi(add, ['run-1']);
  await refused(byRavi(add, ['run-1']), '23505', 'the same run twice');
  await byAsha(add, ['run-1']);
  await byRavi('update user_preferences set save_history = false');
  await refused(byRavi(add, ['run-2']), notAllowed, 'history is switched off');
  await byAsha(add, ['run-2']);
  await byRavi('update user_preferences set save_history = true');
  await byRavi(
    `${run}, client_id, created_at) select 'generate', '{}', '{}', 'bulk-' || n, now() - n * interval '1 day'
     from generate_series(1, 510) n`,
  );
  const { rows } = await byRavi(
    `select count(*)::int as kept, bool_or(client_id = 'run-1') as newest from generation_history`,
  );
  assert.deepEqual(rows, [{ kept: 500, newest: true }]);
  assert.equal(
    (await byAsha('select count(*)::int as kept from generation_history'))
      .rows[0].kept,
    3,
    "Trimming one account leaves the other's history alone",
  );
}

// --- Values the forms would never send --------------------------------------
for (const [sql, label] of [
  [
    `insert into projects (title, platform) values ('   ', 'TikTok')`,
    'empty title',
  ],
  [
    `insert into projects (title, platform) values ('x', 'Vimeo')`,
    'unknown platform',
  ],
  [`update projects set status = 'viral'`, 'unknown status'],
  [`update creator_profiles set personality = '{rude}'`, 'unknown trait'],
  [
    `update creator_profiles set words_to_avoid = array_fill('x'::text, array[16])`,
    'too many words',
  ],
  [
    `update creator_profiles set sub_niches = array[repeat('x', 500)]`,
    'too much text',
  ],
  [
    `update profiles set avatar_path = '${ravi}/face.webp'`,
    "someone else's picture",
  ],
  [`update profiles set username = 'Not Allowed'`, 'bad username'],
]) {
  await refused(byAsha(sql), '23514', label);
}
await refused(
  byAsha("insert into creator_profiles (niche) values ('second')"),
  '23505',
  'a second primary profile',
);
await refused(
  byAsha(
    `insert into creator_profiles (is_primary) select false from generate_series(1, 10)`,
  ),
  'P0001',
  'more profiles than an account may have',
);

// --- How much one account may keep ------------------------------------------
{
  const { rows } = await db.query(
    `select tgrelid::regclass::text as name,
            substring(pg_get_triggerdef(oid) from 'limit_rows\\(''(\\d+)''\\)') as most
     from pg_trigger where pg_get_triggerdef(oid) like '%limit_rows%'`,
  );
  assert.deepEqual(
    Object.fromEntries(rows.map(({ name, most }) => [name, most])),
    {
      creator_profiles: '10',
      projects: '1000',
      project_hooks: '10000',
      saved_hooks: '1000',
    },
  );
  const add = `insert into saved_hooks (hook_text, platform)
     select 'Line ' || n, 'TikTok' from generate_series(1, $1::int) n`;
  await refused(byRavi(add, [1001]), 'P0001', 'more hooks than may be kept');
  await byRavi(add, [1000]);
  await byAsha(add, [1]);
}

// --- Pictures ---------------------------------------------------------------
{
  const upload = `insert into storage.objects (bucket_id, name) values ('avatars', $1)`;
  await byAsha(upload, [`${asha}/face.webp`]);
  await refused(
    byRavi(upload, [`${asha}/other.webp`]),
    notAllowed,
    "Asha's folder",
  );
  await refused(byRavi(upload, ['loose.webp']), notAllowed, 'no folder');
  await refused(
    byNobody(upload, [`${asha}/x.webp`]),
    notAllowed,
    'visitor uploads',
  );
  for (const sql of [
    'select 1 from storage.objects',
    `update storage.objects set name = '${ravi}/taken.webp' returning 1`,
    'delete from storage.objects returning 1',
  ]) {
    assert.equal((await byRavi(sql)).rows.length, 0, sql);
  }
  await byRavi(upload, [`${ravi}/face.webp`]);
  await refused(
    byRavi(`update storage.objects set name = '${asha}/swapped.webp'`),
    notAllowed,
    "Ravi's picture into Asha's folder",
  );
  const { rows } = await db.query(
    'select public, file_size_limit from storage.buckets',
  );
  assert.deepEqual(rows, [{ public: false, file_size_limit: 1048576 }]);
}

// --- Leaving ----------------------------------------------------------------
await db.query('delete from auth.users where id = $1', [asha]);
for (const [table, { owner }] of Object.entries(tables)) {
  const { rows } = await db.query(
    `select 1 from ${table} where ${owner} = $1`,
    [asha],
  );
  assert.equal(rows.length, 0, `${table} goes with the account`);
}

await db.close();
console.log('Accounts are separated, relations are safe, and limits hold.');
