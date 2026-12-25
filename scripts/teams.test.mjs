// Teams, on real Postgres with the real migrations: two teams that have nothing
// to do with each other, and someone who works alone. Every table, every role,
// and every way in or out. The permission matrix the screens use
// (src/config/teamPermissions.ts) is tried action by action against the database.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { build } from 'esbuild';

import {
  actAs,
  openDatabase,
  openEmptyDatabase,
  runMigrations,
} from './supabase-local.mjs';

const bundle = await build({
  stdin: {
    contents: `export * from './src/config/teamPermissions.ts';
      export { teamRoles, activityKinds } from './src/types/teams.ts';`,
    resolveDir: process.cwd(),
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  write: false,
  logLevel: 'error',
});
const { can, canManage, teamActions, teamRoles, activityKinds } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);

const notAllowed = '42501';
const noSuchRow = '23503';
const brokenRule = '23514';
const raised = 'P0001';
const refused = (promise, code, label) =>
  assert.rejects(promise, (error) => {
    assert.equal(error.code, code, `${label}: ${error.message}`);
    return true;
  });

/** This database's clock counts in milliseconds; two at once have no order. */
const nextMoment = () => new Promise((resolve) => setTimeout(resolve, 5));

// --- The rules for personal work are the same ones --------------------------------
{
  const policies = `select tablename, policyname, permissive, roles::text, cmd, qual, with_check
    from pg_policies where schemaname in ('public', 'storage') order by 1, 2`;
  const old = await openEmptyDatabase();
  // Later files use what the teams file makes, so they aren't part of "before".
  await runMigrations(old, (file) => file < '20261228090000_teams.sql');
  const before = (await old.query(policies)).rows;
  const early = (
    await old.query(
      `insert into auth.users (email) values ('early@example.com') returning id`,
    )
  ).rows[0].id;
  const byEarly = (sql, values) =>
    actAs(old, early, async (tx) => (await tx.query(sql, values)).rows);
  const [{ id: project }] = await byEarly(
    `insert into projects (title, platform, notes) values ('Before', 'TikTok', 'Mine') returning id`,
  );
  await byEarly(
    `insert into scripts (title, platform, language, project_id, scenes)
     values ('Before', 'TikTok', 'Hindi', $1, '[{"spoken": "नमस्ते"}]')`,
    [project],
  );
  const work = async () => ({
    projects: await byEarly('select * from projects'),
    scripts: await byEarly('select * from scripts'),
  });
  const mine = await work();

  await runMigrations(old, (file) => file.includes('_teams.'));
  const after = (await old.query(policies)).rows;
  for (const rule of before) {
    assert.ok(
      after.some((other) => JSON.stringify(other) === JSON.stringify(rule)),
      `"${rule.policyname}" on ${rule.tablename} is unchanged`,
    );
  }
  const now = await work();
  assert.equal(now.projects[0].team_id, null);
  assert.equal(now.scripts[0].text_hash.length, 32);
  for (const [table, rows] of Object.entries(mine)) {
    assert.deepEqual({ ...now[table][0], ...rows[0] }, now[table][0]);
  }
  await old.close();
}

// --- People -----------------------------------------------------------------------
const db = await openDatabase();
const addUser = async (name) =>
  (
    await db.query(
      `insert into auth.users (email, raw_user_meta_data, email_confirmed_at)
       values ($1, $2, now()) returning id`,
      [`${name.toLowerCase()}@example.com`, { full_name: name }],
    )
  ).rows[0].id;
const as = (user) => async (sql, values) =>
  (await actAs(db, user, (tx) => tx.query(sql, values))).rows;
const byNobody = as(null);
/** Calls a function of the API and returns what it answers. */
const call = async (by, name, args = {}) =>
  (
    await by(
      `select public.${name}(${Object.keys(args)
        .map((key, index) => `${key} => $${index + 1}`)
        .join(', ')}) as value`,
      Object.values(args),
    )
  )[0].value;

/** A team with one person in every role, who all joined by invitation. */
const makeTeam = async (name, people) => {
  const ids = {};
  for (const [role, person] of Object.entries(people)) {
    ids[role] = await addUser(person);
  }
  const byOwner = as(ids.owner);
  const team = await call(byOwner, 'create_team', { team_name: `  ${name} ` });
  const join = async (role, user) => {
    const [{ email }] = (
      await db.query('select email from auth.users where id = $1', [user])
    ).rows;
    const { token } = await call(byOwner, 'invite_member', {
      ...{ team, address: email.toUpperCase(), new_role: role },
    });
    assert.deepEqual(await call(as(user), 'accept_invitation', { token }), {
      status: 'joined',
      team,
    });
  };
  for (const role of ['admin', 'editor', 'viewer']) await join(role, ids[role]);
  return { id: team, ids, join };
};
const north = await makeTeam('Studio North', {
  owner: 'Asha',
  admin: 'Dev',
  editor: 'Ravi',
  viewer: 'Meera',
});
const south = await makeTeam('Studio South', {
  owner: 'Bela',
  admin: 'Bodhi',
  editor: 'Bo',
  viewer: 'Bina',
});
const priya = await addUser('Priya');
const by = Object.fromEntries(
  teamRoles.map((role) => [role, as(north.ids[role])]),
);
const bySouth = as(south.ids.owner);
const byPriya = as(priya);

{
  const [{ name }] = await by.viewer('select name from teams');
  assert.equal(name, 'Studio North', 'Spaces around a name are cut');
  assert.deepEqual(await call(by.editor, 'list_teams'), [
    { id: north.id, name: 'Studio North', role: 'editor' },
  ]);
  assert.deepEqual(await call(byPriya, 'list_teams'), []);
}

// --- The contract other tables build on ----------------------------------------------
{
  const answers = async (user, team, minimum) =>
    (
      await db.transaction(async (tx) => {
        await tx.query(`select set_config('request.jwt.claims', $1, true)`, [
          JSON.stringify(user ? { sub: user } : {}),
        ]);
        return tx.query('select private.has_team_role($1, $2) as yes', [
          team,
          minimum,
        ]);
      })
    ).rows[0].yes;
  for (const [index, role] of teamRoles.entries()) {
    for (const [least, minimum] of teamRoles.entries()) {
      assert.equal(
        await answers(north.ids[role], north.id, minimum),
        index >= least,
        `${role} counts as ${minimum}`,
      );
      assert.equal(await answers(north.ids[role], south.id, minimum), false);
    }
    assert.equal(await answers(north.ids[role], north.id, 'boss'), false);
    assert.equal(await answers(north.ids[role], null, 'viewer'), false);
  }
  assert.equal(await answers(priya, north.id, 'viewer'), false);
  assert.equal(await answers(null, north.id, 'viewer'), false);
  await refused(
    by.owner('select private.has_team_role($1, $2)', [north.id, 'viewer']),
    notAllowed,
    'the private schema stays closed to the API',
  );
}

// --- Work in both teams and at home --------------------------------------------------
const scenes = (text = 'Jaipur starts at five.') =>
  JSON.stringify([
    { id: 's1', part: 'opening', spoken: text, onScreen: '5 AM', visual: '' },
    { id: 's2', part: 'body', spoken: 'Then tea.', onScreen: '', visual: '' },
  ]);
/** One row in every shared table. "team" null makes personal work. */
const fill = async (write, team, label) => {
  const insert = async (table, fields) => {
    const names = Object.keys({ team_id: team, ...fields });
    const [row] = await write(
      `insert into ${table} (${names.join(', ')})
       values (${names.map((_, index) => `$${index + 1}`).join(', ')}) returning *`,
      [team, ...Object.values(fields)],
    );
    return row;
  };
  const profile = await insert('creator_profiles', {
    creator_name: `${label} creator`,
    is_primary: false,
  });
  const project = await insert('projects', {
    title: `${label} project`,
    platform: 'TikTok',
    notes: `${label} notes`,
    creator_profile_id: profile.id,
  });
  const hook = await insert('project_hooks', {
    project_id: project.id,
    hook_text: `${label} hook`,
    platform: 'TikTok',
    is_selected: true,
  });
  const idea = await insert('saved_ideas', {
    title: `${label} idea`,
    project_id: project.id,
  });
  const script = await insert('scripts', {
    title: `${label} script`,
    platform: 'TikTok',
    language: 'English',
    project_id: project.id,
    scenes: scenes(),
    brief: '{"facts": "secret fact"}',
  });
  const version = await insert('script_versions', {
    script_id: script.id,
    reason: 'manual',
    content: '{}',
  });
  await insert('script_productions', {
    script_id: script.id,
    plan: '{"limits": "Small room"}',
    progress: '{"done": true}',
  });
  const entry = await insert('calendar_entries', {
    title: `${label} entry`,
    project_id: project.id,
    script_id: script.id,
    post_day: '2026-12-31',
  });
  const post = await insert('publish_sets', { script_id: script.id });
  await insert('research_sources', {
    project_id: project.id,
    kind: 'excerpt',
    title: `${label} source`,
    url: 'https://example.com/chai',
    body: 'A cup costs 20.',
    origin: 'retrieved',
    read_at: '2026-12-20T08:00:00Z',
    read_proof: 'p'.repeat(40),
  });
  await insert('research_sources', {
    script_id: script.id,
    kind: 'note',
    body: `${label} note`,
  });
  return { profile, project, hook, idea, script, version, entry, post };
};
const shared = {
  creator_profiles: "niche = 'x'",
  projects: "title = 'x'",
  project_hooks: "reasoning = 'x'",
  saved_ideas: "facts = 'x'",
  scripts: "title = 'x'",
  script_versions: null,
  script_productions: "progress = '{}'",
  calendar_entries: "title = 'x'",
  publish_sets: "title = 'x'",
  research_sources: "title = 'x'",
};
const northWork = await fill(by.admin, north.id, 'North');
const southWork = await fill(as(south.ids.admin), south.id, 'South');
const home = await fill(byPriya, null, 'Home');
for (const work of [northWork, southWork]) {
  assert.equal(work.project.user_id, null, 'Team work belongs to no person');
}
assert.equal(home.project.user_id, priya);

// What only teams have.
const add = {
  assignment: async (write, work = northWork, team = north.id) =>
    (
      await write(
        `insert into assignments (team_id, project_id, title, assignee_id, due_day)
         values ($1, $2, 'Film the market', $3, '2026-12-30') returning id`,
        [team, work.project.id, team === north.id ? north.ids.editor : null],
      )
    )[0].id,
  comment: async (write, fields = {}) =>
    (
      await write(
        `insert into comments (team_id, project_id, script_id, scene_id, body, link_id)
         values ($1, $2, $3, $4, 'Shorter?', $5) returning id`,
        [
          fields.team ?? north.id,
          fields.project ?? null,
          fields.project ? null : (fields.script ?? northWork.script.id),
          fields.scene ?? null,
          fields.link ?? null,
        ],
      )
    )[0].id,
  link: (write, fields = {}) =>
    call(write, 'create_review_link', {
      team: north.id,
      client: 'Kiran from Chai Co',
      days: 14,
      project: northWork.project.id,
      ...fields,
    }),
};
const hashOf = async (id) =>
  (await db.query('select text_hash from scripts where id = $1', [id])).rows[0]
    .text_hash;
await add.assignment(by.editor);
await add.assignment(bySouth, southWork, south.id);
await add.comment(by.viewer);
const northLink = await add.link(by.admin);
await call(by.editor, 'ask_review', { script: northWork.script.id });
await call(by.admin, 'invite_member', {
  ...{ team: north.id, address: 'waiting@example.com', new_role: 'viewer' },
});

// --- The permission matrix, role by role and action by action ---------------------------
{
  const freshProject = async () =>
    (
      await by.owner(
        `insert into projects (team_id, title, platform) values ($1, 'Fresh', 'TikTok') returning id`,
        [north.id],
      )
    )[0].id;
  const freshDeal = async () =>
    (
      await by.owner(
        `insert into deals (team_id, brand) values ($1, 'Chai Co') returning id`,
        [north.id],
      )
    )[0].id;
  const some = (rows) => rows.length > 0;
  /** Each says whether the database let it happen. A refusal counts as "no". */
  const attempts = {
    'work.read': async (write) => some(await write('select 1 from projects')),
    'comment.write': async (write) => Boolean(await add.comment(write)),
    'project.copyOut': async (write) => {
      const id = await call(write, 'copy_project', {
        source_project: northWork.project.id,
      });
      const [{ team_id: team }] = await write(
        'select team_id from projects where id = $1',
        [id],
      );
      return team === null;
    },
    'work.write': async (write) => {
      const added = await write(
        `insert into scripts (team_id, title, platform, language) values ($1, 'New', 'TikTok', 'Hindi') returning id`,
        [north.id],
      );
      const changed = await write(
        `update scripts set title = 'Newer' where id = $1 returning 1`,
        [added[0].id],
      );
      const removed = await write(
        'delete from scripts where id = $1 returning 1',
        [added[0].id],
      );
      return some(changed) && some(removed);
    },
    'project.copyIn': async (write) => {
      const [{ id }] = await write(
        `insert into projects (title, platform) values ('Mine', 'TikTok') returning id`,
      );
      return Boolean(
        await call(write, 'copy_project', {
          source_project: id,
          target_team: north.id,
        }),
      );
    },
    'assignment.write': async (write) => {
      const id = await add.assignment(write);
      return some(
        await write(
          'update assignments set done_at = now() where id = $1 returning 1',
          [id],
        ),
      );
    },
    'comment.resolve': async (write) => {
      const id = await add.comment(by.owner);
      return some(
        await write(
          'update comments set resolved_at = now() where id = $1 returning 1',
          [id],
        ),
      );
    },
    'comment.reply': async (write) =>
      Boolean(await add.comment(write, { link: northLink.id })),
    'review.ask': async (write) => {
      await call(write, 'ask_review', { script: northWork.script.id });
      return true;
    },
    'review.decide': async (write) =>
      (
        await call(write, 'decide_review', {
          script: northWork.script.id,
          decision: 'approved',
          message: '',
          seen_text: await hashOf(northWork.script.id),
        })
      ).status === 'saved',
    'project.remove': async (write) => {
      const deleted = some(
        await write('delete from projects where id = $1 returning 1', [
          await freshProject(),
        ]),
      );
      // Moving out is the same right by another door.
      const moved = await call(write, 'copy_project', {
        source_project: await freshProject(),
        remove_source: true,
      }).then(Boolean, () => false);
      assert.equal(moved, deleted, 'Moving out is like deleting');
      return deleted;
    },
    'comment.removeAny': async (write) =>
      some(
        await write('delete from comments where id = $1 returning 1', [
          await add.comment(by.owner),
        ]),
      ),
    'deal.write': async (write) => {
      const [{ id }] = await write(
        `insert into deals (team_id, brand) values ($1, 'Chai Co') returning id`,
        [north.id],
      );
      return some(
        await write(`update deals set notes = 'x' where id = $1 returning 1`, [
          id,
        ]),
      );
    },
    'deal.money': async (write) => {
      const deal = await freshDeal();
      await write(
        `insert into deal_payments (team_id, deal_id, amount, currency) values ($1, $2, 100, 'INR')`,
        [north.id, deal],
      );
      return some(
        await write('select 1 from deal_payments where deal_id = $1', [deal]),
      );
    },
    'deal.remove': async (write) =>
      some(
        await write('delete from deals where id = $1 returning 1', [
          await freshDeal(),
        ]),
      ),
    'link.manage': async (write) => {
      const { id } = await add.link(write);
      await call(write, 'revoke_review_link', { link: id });
      return some(
        await write('select id from review_links where id = $1', [id]),
      );
    },
    'profile.manage': async (write) => {
      const [{ id }] = await write(
        `insert into creator_profiles (team_id, is_primary, creator_name) values ($1, false, 'Kid') returning id`,
        [north.id],
      );
      const changed = await write(
        `update creator_profiles set niche = 'Tea' where id = $1 returning 1`,
        [id],
      );
      const deleted = await write(
        'delete from creator_profiles where id = $1 returning 1',
        [id],
      );
      return some(changed) && some(deleted);
    },
    'team.rename': async (write) =>
      some(
        await write(
          `update teams set name = 'Studio North' where id = $1 returning 1`,
          [north.id],
        ),
      ),
    'member.manage': async (write) => {
      const extra = await addUser(`Extra${randomUUID().slice(0, 8)}`);
      await north.join('viewer', extra);
      const invited = await call(write, 'invite_member', {
        team: north.id,
        address: `new-${randomUUID()}@example.com`,
        new_role: 'editor',
      });
      await call(write, 'revoke_invitation', { invitation: invited.id });
      await call(write, 'set_member_role', {
        ...{ team: north.id, member: extra, new_role: 'editor' },
      });
      await call(write, 'remove_member', { team: north.id, member: extra });
      return some(
        await write('select id from team_invitations where id = $1', [
          invited.id,
        ]),
      );
    },
    'admin.manage': async (write) => {
      const extra = await addUser(`Extra${randomUUID().slice(0, 8)}`);
      await north.join('editor', extra);
      await call(write, 'set_member_role', {
        ...{ team: north.id, member: extra, new_role: 'admin' },
      });
      await call(write, 'remove_member', { team: north.id, member: extra });
      const { status } = await call(write, 'invite_member', {
        team: north.id,
        address: `new-${randomUUID()}@example.com`,
        new_role: 'admin',
      });
      return status === 'invited';
    },
    'team.transfer': async (write, role) => {
      await call(write, 'transfer_team', {
        team: north.id,
        new_owner: north.ids[role === 'admin' ? 'editor' : 'admin'],
      });
      return true;
    },
    'team.delete': async (write) =>
      some(
        await write('delete from teams where id = $1 returning 1', [north.id]),
      ),
  };
  assert.deepEqual(
    Object.keys(attempts).sort(),
    Object.keys(teamActions).sort(),
    'Every action of the matrix is tried',
  );

  /** Tries something for real and puts the database back afterwards. */
  const tryOut = async (work) => {
    await db.exec('begin');
    let savepoints = 0;
    const real = db.transaction;
    // Every step inside becomes part of this one transaction.
    db.transaction = async (steps) => {
      const name = `step_${(savepoints += 1)}`;
      await db.exec(`savepoint ${name}`);
      try {
        const result = await steps(db);
        await db.exec(`reset role; release savepoint ${name}`);
        return result;
      } catch (error) {
        await db.exec(`rollback to savepoint ${name}; reset role`);
        throw error;
      }
    };
    try {
      return await work();
    } finally {
      db.transaction = real;
      await db.exec('rollback; reset role');
    }
  };
  const outcome = (attempt, write, role) =>
    tryOut(async () => {
      // The day's invitations of other attempts don't count here.
      await db.exec(
        'delete from public.team_invitations where accepted_at is null',
      );
      try {
        return await attempt(write, role);
      } catch (error) {
        assert.equal(error.code, notAllowed, `${role}: ${error.message}`);
        return false;
      }
    });
  const strangers = {
    'the owner of another team': bySouth,
    'someone without a team': byPriya,
  };
  for (const [action, attempt] of Object.entries(attempts)) {
    for (const role of teamRoles) {
      assert.equal(
        await outcome(attempt, by[role], role),
        can(role, action),
        `${role}, ${action}: the screens and the database agree`,
      );
    }
    for (const [who, write] of Object.entries(strangers)) {
      if (action === 'work.read') continue; // Their own work is tried below.
      const allowed = await tryOut(() =>
        attempt(write, 'stranger').catch(() => false),
      );
      assert.equal(allowed, false, `${who}, ${action}`);
    }
  }
  for (const mine of teamRoles) {
    for (const theirs of teamRoles) {
      const member = north.ids[theirs];
      if (mine === theirs) continue;
      const removed = await tryOut(() =>
        call(by[mine], 'remove_member', { team: north.id, member }).then(
          () => true,
          () => false,
        ),
      );
      assert.equal(
        removed,
        canManage(mine, theirs),
        `${mine} removes ${theirs}`,
      );
    }
  }
}

// --- Guessed ids get nobody anywhere ---------------------------------------------------
const teamOnly = {
  teams: "name = 'x'",
  team_members: null,
  team_invitations: null,
  review_links: null,
  assignments: "title = 'x'",
  comments: 'resolved_at = now()',
  reviews: null,
  team_activity: null,
};
const readable = {
  team_invitations: 'id, email',
  review_links: 'id, client_name',
};
const key = (table) => (table === 'teams' ? 'id' : 'team_id');
{
  for (const [table, change] of Object.entries({ ...shared, ...teamOnly })) {
    const columns = readable[table] ?? '*';
    assert.ok(
      (await by.admin(`select ${columns} from ${table}`)).length > 0,
      `An admin of the team reads ${table}`,
    );
    for (const [who, write] of [
      ['another team', bySouth],
      ['a private account', byPriya],
    ]) {
      const label = `${who} and ${table}`;
      const found = await write(
        `select ${key(table)} from ${table} where ${key(table)} = $1`,
        [north.id],
      );
      assert.equal(found.length, 0, `${label}: nothing to read`);
      if (change) {
        const changed = await write(
          `update ${table} set ${change} where ${key(table)} = $1 returning 1`,
          [north.id],
        );
        assert.equal(changed.length, 0, `${label}: nothing to change`);
      }
      const deleted = await write(
        `delete from ${table} where ${key(table)} = $1 returning 1`,
        [north.id],
      ).catch((error) => {
        assert.equal(error.code, notAllowed);
        return [];
      });
      assert.equal(deleted.length, 0, `${label}: nothing to delete`);
    }
    await refused(
      byNobody(`select ${columns} from ${table}`),
      notAllowed,
      `a visitor and ${table}`,
    );
  }
  // The other way round: a team sees nothing of a private account.
  for (const table of Object.keys(shared)) {
    const [{ others }] = await by.owner(
      `select count(*) filter (where user_id is distinct from auth.uid() and team_id is distinct from $1)::int as others from ${table}`,
      [north.id],
    );
    assert.equal(others, 0, `${table}: only the team's and one's own rows`);
  }
  await refused(
    fill(byPriya, north.id, 'Planted'),
    notAllowed,
    'work planted in a team',
  );
  await refused(
    by.owner('select token_hash from review_links'),
    notAllowed,
    'the hash of a link',
  );
  await refused(
    by.owner('select token_hash from team_invitations'),
    notAllowed,
    'the hash of an invitation',
  );
  for (const sql of [
    `insert into team_members (team_id, user_id, role) values ('${north.id}', '${priya}', 'owner')`,
    `update team_members set role = 'owner' where user_id = '${priya}'`,
    `insert into teams (name) values ('Mine')`,
    `insert into team_activity (team_id, kind) values ('${north.id}', 'approved')`,
    `insert into reviews (team_id, script_id, status, text_hash, content) values ('${north.id}', '${northWork.script.id}', 'approved', '', '{}')`,
    `insert into comments (team_id, script_id, body, author_id) values ('${north.id}', '${northWork.script.id}', 'x', '${north.ids.owner}')`,
    `insert into comments (team_id, script_id, body, guest_name) values ('${north.id}', '${northWork.script.id}', 'x', 'Client')`,
  ]) {
    await refused(by.editor(sql), notAllowed, sql);
  }
}

// --- A row and what it points at have the same owner --------------------------------------
{
  const point = (write, team, project) =>
    write(
      `insert into scripts (team_id, title, platform, language, project_id)
       values ($1, 'Pointing', 'TikTok', 'Hindi', $2)`,
      [team, project],
    );
  await refused(
    point(by.editor, north.id, southWork.project.id),
    noSuchRow,
    '',
  );
  await refused(point(by.editor, north.id, home.project.id), noSuchRow, '');
  await refused(point(byPriya, null, northWork.project.id), noSuchRow, '');
  await refused(point(by.editor, null, northWork.project.id), noSuchRow, '');
  await refused(
    by.editor(
      `insert into script_versions (team_id, script_id, reason, content) values ($1, $2, 'manual', '{}')`,
      [north.id, southWork.script.id],
    ),
    noSuchRow,
    "a version of another team's script",
  );
  await refused(
    by.editor(
      `insert into calendar_entries (team_id, title, script_id) values ($1, 'x', $2)`,
      [north.id, home.script.id],
    ),
    noSuchRow,
    'a private script in the plan of a team',
  );
  await refused(
    add.comment(by.viewer, { script: southWork.script.id }),
    noSuchRow,
    "a comment on another team's script",
  );
  await refused(
    add.assignment(by.editor, southWork),
    noSuchRow,
    "an assignment in another team's project",
  );
  await refused(
    add.link(by.admin, { project: null, script: southWork.script.id }),
    noSuchRow,
    "a client link to another team's script",
  );
  await refused(
    by.admin('update projects set creator_profile_id = $1 where id = $2', [
      southWork.profile.id,
      northWork.project.id,
    ]),
    noSuchRow,
    "another team's creator",
  );
  for (const [write, team, fields] of [
    [by.editor, north.id, { project_id: southWork.project.id }],
    [by.editor, north.id, { script_id: home.script.id }],
    [byPriya, null, { project_id: northWork.project.id }],
    [by.editor, null, { script_id: northWork.script.id }],
  ]) {
    const [[column, id]] = Object.entries(fields);
    await refused(
      write(
        `insert into research_sources (team_id, ${column}, kind, body) values ($1, $2, 'note', 'x')`,
        [team, id],
      ),
      noSuchRow,
      'research about work of someone else',
    );
  }
  // Results are a person's own, so they can't hang on a team's work either.
  await refused(
    by.editor(
      `insert into posted_videos (title, platform, posted_on, project_id) values ('x', 'TikTok', '2026-12-20', $1)`,
      [northWork.project.id],
    ),
    noSuchRow,
    "a result of a team's project",
  );

  // Nothing changes hands by editing a field, in no direction.
  const [mine] = await by.owner(
    `insert into projects (title, platform) values ('Private plan', 'TikTok') returning id`,
  );
  for (const [write, id, change] of [
    [by.owner, mine.id, `team_id = '${north.id}'`],
    [by.owner, mine.id, `team_id = '${north.id}', user_id = null`],
    [by.owner, northWork.project.id, `team_id = null, user_id = auth.uid()`],
    [by.owner, northWork.project.id, `team_id = '${south.id}'`],
  ]) {
    await refused(
      write(`update projects set ${change} where id = $1`, [id]),
      notAllowed,
      change,
    );
  }
  // Someone in the team can still have work of their own that it never sees.
  const seen = await by.admin('select 1 from projects where id = $1', [
    mine.id,
  ]);
  assert.equal(seen.length, 0);
  await refused(
    db.query(
      `insert into projects (title, platform, user_id, team_id) values ('Nobody', 'TikTok', null, null)`,
    ),
    brokenRule,
    'a record without an owner',
  );
}

// --- Bringing work in, and taking it out ----------------------------------------------------
{
  const count = async (table, team) =>
    (
      await db.query(
        `select count(*)::int as n from ${table} where ${team ? 'team_id = $1' : 'user_id = $1'}`,
        [team ?? north.ids.editor],
      )
    ).rows[0].n;
  const mine = await fill(by.editor, null, 'Ravi');
  // Posted already, with numbers. These are his whatever happens to the project.
  await by.editor(
    `insert into posted_videos (client_id, title, platform, posted_on, project_id, script_id, calendar_entry_id)
     values ('v1', 'Ravi video', 'TikTok', '2026-12-20', $1, $2, $3)`,
    [mine.project.id, mine.script.id, mine.entry.client_id],
  );
  await by.editor(
    `insert into metric_snapshots (video_id, measured_on, views) values ('v1', '2026-12-21', 900)`,
  );
  const result = async (write = by.editor) =>
    write(
      `select v.title, v.project_id, v.script_id, v.calendar_entry_id, m.views::int
       from posted_videos v join metric_snapshots m on m.video_id = v.client_id`,
    );
  await refused(
    call(by.editor, 'copy_project', {
      source_project: mine.project.id,
      target_team: south.id,
    }),
    notAllowed,
    'into a team they are not in',
  );
  await refused(
    call(by.viewer, 'copy_project', { source_project: mine.project.id }),
    raised,
    "someone else's private project",
  );
  await refused(
    call(by.editor, 'copy_project', { source_project: mine.project.id }),
    raised,
    'to where it already is',
  );

  const before = await count('scripts', north.id);
  const copy = await call(by.editor, 'copy_project', {
    source_project: mine.project.id,
    target_team: north.id,
  });
  assert.equal(await count('scripts', north.id), before + 1);
  assert.equal(await count('projects'), 1, 'A copy leaves the original');
  const read = async (table, where, id) =>
    (await by.viewer(`select * from ${table} where ${where} = $1`, [id]))[0];
  const project = await read('projects', 'id', copy);
  assert.equal(project.notes, 'Ravi notes');
  assert.equal(project.creator_profile_id, null, 'Not the private profile');
  assert.equal(
    (await read('project_hooks', 'project_id', copy)).is_selected,
    true,
  );
  const script = await read('scripts', 'project_id', copy);
  assert.equal(script.scenes[0].id, 's1', 'Scenes keep their ids');
  assert.notEqual(script.client_id, mine.script.client_id);
  assert.ok(await read('script_versions', 'script_id', script.id));
  assert.deepEqual(
    (await read('script_productions', 'script_id', script.id)).progress,
    { done: true },
  );
  assert.ok(await read('publish_sets', 'script_id', script.id));
  const entry = await read('calendar_entries', 'project_id', copy);
  assert.equal(entry.script_id, script.id, 'The plan points at the new script');
  assert.equal(entry.post_day, '2026-12-31');

  /** The research of a project and its scripts, without what a copy changes. */
  const research = async (write, id) =>
    (
      await write(
        `select r.kind, r.title, r.url, r.body, r.origin, r.read_at, r.read_proof, r.created_at,
                r.script_id is not null as of_script
         from research_sources r left join scripts s on s.id = r.script_id
         where r.project_id = $1 or s.project_id = $1 order by r.kind`,
        [id],
      )
    ).map((row) => ({ ...row }));
  const known = await research(by.editor, mine.project.id);
  assert.deepEqual(
    known.map(({ kind, origin, of_script: ofScript }) => [
      kind,
      origin,
      ofScript,
    ]),
    [
      ['excerpt', 'retrieved', false],
      ['note', 'pasted', true],
    ],
  );
  assert.deepEqual(
    await research(by.viewer, copy),
    known,
    'All of it, as read',
  );
  assert.equal((await result())[0].project_id, mine.project.id);

  // Moving takes the original away, with everything that belonged to it.
  const moved = await call(by.editor, 'copy_project', {
    source_project: mine.project.id,
    target_team: north.id,
    remove_source: true,
  });
  for (const table of [
    ...['projects', 'project_hooks', 'scripts', 'script_versions'],
    ...['script_productions', 'calendar_entries', 'publish_sets'],
    'research_sources',
  ]) {
    assert.equal(await count(table), 0, `${table} moved`);
  }
  assert.deepEqual(await research(by.viewer, moved), known, 'Nothing is lost');
  // The result stays with him, and no longer points at the project.
  assert.deepEqual(await result(), [
    {
      title: 'Ravi video',
      project_id: null,
      script_id: null,
      calendar_entry_id: null,
      views: 900,
    },
  ]);
  for (const write of [by.owner, by.admin, by.viewer]) {
    assert.deepEqual(await result(write), [], 'Nobody in the team sees it');
  }
  assert.equal(await count('saved_ideas'), 1, 'Ideas stay with the person');

  // Back out: an editor may copy, only an admin takes it away.
  await refused(
    call(by.editor, 'copy_project', {
      source_project: moved,
      remove_source: true,
    }),
    notAllowed,
    'an editor takes a project out',
  );
  assert.equal(await count('projects'), 0, 'A refused move leaves no copy');
  assert.ok(await read('projects', 'id', moved));
  const out = await call(by.admin, 'copy_project', {
    source_project: moved,
    remove_source: true,
  });
  const [mineAgain] = await by.admin(
    'select user_id, team_id, title from projects where id = $1',
    [out],
  );
  assert.deepEqual(mineAgain, {
    user_id: north.ids.admin,
    team_id: null,
    title: 'Ravi project',
  });
  assert.equal(await read('projects', 'id', out), undefined);
  assert.deepEqual(await research(by.admin, out), known, 'And back out');

  // A plain copy stays where the original is.
  const twin = (
    await by.editor('select duplicate_project($1) as id', [
      northWork.project.id,
    ])
  )[0].id;
  const twinRow = await read('projects', 'id', twin);
  assert.equal(twinRow.title, 'North project (copy)');
  assert.equal(twinRow.team_id, north.id);
  assert.equal(twinRow.creator_profile_id, northWork.profile.id);
  assert.equal((await read('scripts', 'project_id', twin)).team_id, north.id);
  await by.admin('delete from projects where id = any ($1)', [[copy, twin]]);
  await by.editor(
    'delete from scripts where project_id is null and team_id = $1',
    [north.id],
  );
}

// --- Invitations -------------------------------------------------------------------------------
{
  const invite = (write, address, role = 'viewer', team = north.id) =>
    call(write, 'invite_member', { team, address, new_role: role });
  const accept = (write, token) => call(write, 'accept_invitation', { token });
  const status = async (promise) => (await promise).status;

  assert.equal(await status(invite(by.admin, 'nonsense')), 'bad_address');
  assert.equal(await status(invite(by.admin, 'Ravi@Example.com')), 'member');
  await refused(
    invite(by.admin, 'x@example.com', 'owner'),
    notAllowed,
    'owner',
  );
  await refused(invite(by.owner, 'x@example.com', 'boss'), notAllowed, 'boss');

  const first = await invite(by.admin, ' Priya@Example.com ', 'editor');
  assert.match(first.token, /^[0-9a-f]{64}$/);
  const { rows } = await db.query(
    'select * from team_invitations where id = $1',
    [first.id],
  );
  assert.equal(
    rows[0].token_hash,
    createHash('sha256').update(first.token).digest('hex'),
  );
  assert.ok(
    !JSON.stringify(rows).includes(first.token),
    'Only the hash is kept',
  );

  // Before signing in the link says who, where and which address.
  assert.deepEqual(
    await call(byNobody, 'read_invitation', { token: first.token }),
    {
      status: 'open',
      role: 'editor',
      expiresAt: first.expiresAt,
      email: 'p…@example.com',
      team: 'Studio North',
      inviter: 'Dev',
    },
  );
  assert.deepEqual(
    await call(byNobody, 'read_invitation', { token: 'guess' }),
    { status: 'unknown' },
  );
  await refused(
    accept(byNobody, first.token),
    notAllowed,
    'without an account',
  );
  // Tied to the address, so a forwarded link is worth nothing.
  assert.equal(await status(accept(bySouth, first.token)), 'other_address');
  await db.query(
    'update auth.users set email_confirmed_at = null where id = $1',
    [priya],
  );
  assert.equal(
    await status(accept(byPriya, first.token)),
    'other_address',
    'An address nobody confirmed proves nothing',
  );
  await db.query(
    'update auth.users set email_confirmed_at = now() where id = $1',
    [priya],
  );

  // Inviting again makes a new link and ends the old one.
  const second = await invite(by.admin, 'priya@example.com');
  assert.equal(await status(accept(byPriya, first.token)), 'revoked');
  await db.query(
    `update team_invitations set expires_at = now() - interval '1 second' where id = $1`,
    [second.id],
  );
  assert.equal(await status(accept(byPriya, second.token)), 'expired');
  assert.equal(
    await status(call(byNobody, 'read_invitation', { token: second.token })),
    'expired',
  );
  const third = await invite(by.admin, 'priya@example.com');
  await call(by.admin, 'revoke_invitation', { invitation: third.id });
  assert.equal(await status(accept(byPriya, third.token)), 'revoked');
  await refused(
    call(by.admin, 'revoke_invitation', { invitation: third.id }),
    raised,
    'revoked twice',
  );
  // Admins are the owner's to invite, so also the owner's to take back.
  const asAdmin = await invite(by.owner, 'priya@example.com', 'admin');
  await refused(
    call(by.admin, 'revoke_invitation', { invitation: asAdmin.id }),
    raised,
    'an invitation for an admin',
  );
  await call(by.owner, 'revoke_invitation', { invitation: asAdmin.id });
  await refused(
    call(bySouth, 'revoke_invitation', { invitation: second.id }),
    raised,
    "another team's invitation",
  );
  assert.equal(
    (await byPriya('select 1 from projects where team_id is not null')).length,
    0,
  );

  const last = await invite(by.owner, 'priya@example.com', 'editor');
  // The mail goes to the invited address, three times at most.
  const mail = (write) => call(write, 'invitation_mail', { token: last.token });
  assert.deepEqual(await mail(by.admin), {
    status: 'send',
    email: 'priya@example.com',
    role: 'editor',
    expiresAt: last.expiresAt,
    team: 'Studio North',
    inviter: 'Dev',
  });
  assert.equal(await status(mail(by.editor)), 'gone', 'Not for an editor');
  assert.equal(await status(mail(byPriya)), 'gone');
  await mail(by.owner);
  await mail(by.owner);
  assert.equal(await status(mail(by.owner)), 'too_many');

  assert.equal(await status(accept(byPriya, last.token)), 'joined');
  assert.equal(await status(accept(byPriya, last.token)), 'joined', 'Twice');
  assert.equal(await status(accept(bySouth, last.token)), 'used', 'One use');
  assert.ok(
    (await byPriya('select 1 from projects where team_id = $1', [north.id]))
      .length > 0,
  );

  // Someone who can make invitations can't flood inboxes with them.
  const bySouthAdmin = as(south.ids.admin);
  const many = [];
  for (let n = 0; n < 20; n += 1) {
    many.push(
      await status(
        invite(bySouthAdmin, `n${n}@example.com`, 'viewer', south.id),
      ),
    );
  }
  assert.ok(many.includes('invited') && many.at(-1) === 'too_many');
}

// --- Removal, new roles and handing over -----------------------------------------------------------
const visible = async (write) => {
  const found = [];
  for (const table of Object.keys({ ...shared, ...teamOnly })) {
    const rows = await write(
      `select ${key(table)} from ${table} where ${key(table)} = $1`,
      [north.id],
    );
    if (rows.length > 0) found.push(table);
  }
  return found;
};
{
  // Priya writes something for the team, invites nobody, and is removed.
  const [{ id: hers }] = await byPriya(
    `insert into scripts (team_id, title, platform, language) values ($1, 'By Priya', 'TikTok', 'Hindi') returning id`,
    [north.id],
  );
  await byPriya(
    `insert into assignments (team_id, project_id, title, assignee_id) values ($1, $2, 'For Priya', $3)`,
    [north.id, northWork.project.id, priya],
  );
  await add.comment(byPriya);
  assert.ok((await visible(byPriya)).length > 8);
  // A new role counts for the very next request.
  await call(by.admin, 'set_member_role', {
    ...{ team: north.id, member: priya, new_role: 'viewer' },
  });
  const change = (write) =>
    write(`update scripts set title = 'Changed' where id = $1 returning 1`, [
      hers,
    ]);
  assert.equal((await change(byPriya)).length, 0, 'A viewer only reads');
  await refused(
    by.editor(
      `insert into assignments (team_id, project_id, title, assignee_id) values ($1, $2, 'x', $3)`,
      [north.id, northWork.project.id, priya],
    ),
    raised,
    'work for a viewer',
  );
  await call(by.admin, 'remove_member', { team: north.id, member: priya });
  assert.deepEqual(await visible(byPriya), [], 'Nothing is left to see');
  assert.equal((await change(byPriya)).length, 0);
  assert.equal(
    (await by.viewer('select 1 from scripts where id = $1', [hers])).length,
    1,
    'What she wrote stays with the team',
  );
  const [task] = await by.editor(
    `select assignee_id from assignments where title = 'For Priya'`,
  );
  assert.equal(task.assignee_id, null, 'Her work is free for someone else');
  assert.equal(
    (await byPriya('select 1 from projects')).length,
    1,
    'Her own project is still there, and only that',
  );

  // Asking for a second membership by an old link leads nowhere.
  const again = await call(by.admin, 'invite_member', {
    ...{ team: north.id, address: 'priya@example.com', new_role: 'viewer' },
  });
  await call(byPriya, 'accept_invitation', { token: again.token });
  await call(byPriya, 'remove_member', { team: north.id, member: priya });
  assert.deepEqual(await visible(byPriya), [], 'Leaving works the same way');
  assert.deepEqual(
    await call(byPriya, 'accept_invitation', { token: again.token }),
    { status: 'used' },
  );
}
{
  // An admin who goes takes their open links along: they still know them.
  const dev = await addUser('Devika');
  await north.join('admin', dev);
  const byDev = as(dev);
  // Admins don't manage each other; that is up to the owner.
  for (const attempt of [
    ['remove_member', { team: north.id, member: dev }],
    ['set_member_role', { team: north.id, member: dev, new_role: 'viewer' }],
  ]) {
    await refused(call(by.admin, ...attempt), notAllowed, attempt[0]);
  }
  const backdoor = await call(byDev, 'invite_member', {
    ...{ team: north.id, address: 'friend@example.com', new_role: 'editor' },
  });
  const link = await add.link(byDev);
  const others = await add.link(by.owner);
  const open = (token) => call(byNobody, 'open_review', { token });
  assert.equal((await open(link.token)).status, 'open');
  await call(by.owner, 'set_member_role', {
    ...{ team: north.id, member: dev, new_role: 'editor' },
  });
  assert.equal((await open(link.token)).status, 'closed');
  assert.equal((await open(others.token)).status, 'open');
  assert.equal(
    (await call(byNobody, 'read_invitation', { token: backdoor.token })).status,
    'revoked',
  );
  assert.equal((await byDev('select id from review_links')).length, 0);
  await call(by.admin, 'remove_member', { team: north.id, member: dev });
}
{
  // The owner can't leave or be removed. There is always exactly one.
  const owners = async (team) =>
    (
      await db.query(
        `select user_id from team_members where team_id = $1 and role = 'owner'`,
        [team],
      )
    ).rows.map((row) => row.user_id);
  const { owner, admin, editor } = north.ids;
  await refused(
    call(by.owner, 'remove_member', { team: north.id, member: owner }),
    notAllowed,
    'the owner leaves',
  );
  await refused(
    call(by.owner, 'set_member_role', {
      ...{ team: north.id, member: owner, new_role: 'viewer' },
    }),
    notAllowed,
    'the owner steps down without an heir',
  );
  await refused(
    call(by.owner, 'transfer_team', { team: north.id, new_owner: priya }),
    notAllowed,
    'handed to someone outside',
  );
  await call(by.owner, 'transfer_team', { team: north.id, new_owner: editor });
  assert.deepEqual(await owners(north.id), [editor]);
  assert.deepEqual(await call(by.owner, 'list_teams'), [
    { id: north.id, name: 'Studio North', role: 'admin' },
  ]);
  await refused(
    call(by.owner, 'transfer_team', { team: north.id, new_owner: owner }),
    notAllowed,
    'the old owner takes it back',
  );
  await call(by.editor, 'transfer_team', { team: north.id, new_owner: owner });
  await call(by.owner, 'set_member_role', {
    ...{ team: north.id, member: editor, new_role: 'editor' },
  });
  assert.deepEqual(await owners(north.id), [owner]);

  // Deleting accounts: work stays, and the team is never without an owner. The
  // owner has to hand it over first; nobody inherits a team by accident.
  const lost = await makeTeam('Three People', {
    owner: 'Omar',
    admin: 'Aditi',
    editor: 'Esha',
    viewer: 'Vik',
  });
  const work = await fill(as(lost.ids.editor), lost.id, 'Lost').catch(
    (error) => error,
  );
  assert.equal(work.code, notAllowed, 'An editor makes no creator profiles');
  await fill(as(lost.ids.owner), lost.id, 'Lost');
  const remove = (user) =>
    db.query('delete from auth.users where id = $1', [user]);
  await remove(lost.ids.editor);
  await refused(
    remove(lost.ids.owner),
    'P0001',
    'the owner deletes the account',
  );
  assert.deepEqual(await owners(lost.id), [lost.ids.owner], 'Nothing changed');
  await call(as(lost.ids.owner), 'transfer_team', {
    ...{ team: lost.id, new_owner: lost.ids.admin },
  });
  await remove(lost.ids.owner);
  assert.deepEqual(await owners(lost.id), [lost.ids.admin], 'Handed over');
  const left = async (table) =>
    (await db.query(`select 1 from ${table} where team_id = $1`, [lost.id]))
      .rows.length;
  for (const table of Object.keys(shared)) {
    assert.ok((await left(table)) > 0, `${table} outlives who made it`);
  }
  await remove(lost.ids.viewer);
  await remove(lost.ids.admin);
  for (const table of [...Object.keys(shared), 'team_members']) {
    assert.equal(await left(table), 0, `${table} goes with the last person`);
  }
  assert.equal(
    (await db.query('select 1 from teams where id = $1', [lost.id])).rows
      .length,
    0,
  );
  // Names are for the team, addresses for those who manage it.
  const people = await call(by.viewer, 'team_people', { team: north.id });
  assert.deepEqual(
    people.map(({ name, role, email }) => [name, role, email]),
    [
      ['Asha', 'owner', null],
      ['Dev', 'admin', null],
      ['Ravi', 'editor', null],
      ['Meera', 'viewer', 'meera@example.com'],
    ],
  );
  const known = await call(by.admin, 'team_people', { team: north.id });
  assert.ok(known.every(({ email }) => email));
  await refused(
    call(bySouth, 'team_people', { team: north.id }),
    notAllowed,
    'the people of another team',
  );
  assert.equal(admin, north.ids.admin);
}

// --- An approval belongs to the text it was given for ---------------------------------------
{
  const script = northWork.script.id;
  const latest = async () =>
    (
      await by.viewer(
        `select r.*, r.text_hash = s.text_hash as current from reviews r
         join scripts s on s.id = r.script_id
         where r.script_id = $1 order by r.created_at desc, r.decided_at desc limit 1`,
        [script],
      )
    )[0];
  const decide = async (decision, message = '', seen) =>
    call(by.admin, 'decide_review', {
      ...{ script, decision, message },
      seen_text: seen ?? (await hashOf(script)),
    });
  await db.query('delete from reviews where script_id = $1', [script]);
  await call(by.editor, 'ask_review', { script, message: ' Is it short? ' });
  await call(by.editor, 'ask_review', { script, message: 'Look again' });
  let review = await latest();
  assert.equal(review.asked_note, 'Look again');
  assert.equal(review.asked_by, north.ids.editor);
  assert.equal(
    (await by.viewer('select 1 from reviews where script_id = $1', [script]))
      .length,
    1,
    'Asking twice is one request',
  );
  assert.deepEqual(await decide('changes', 'Shorter opening'), {
    status: 'saved',
  });
  review = await latest();
  assert.deepEqual(
    [review.status, review.note, review.decided_by, review.current],
    ['changes', 'Shorter opening', north.ids.admin, true],
  );

  // Changed while the reader was still reading: nothing is decided.
  const before = await hashOf(script);
  await by.editor('update scripts set scenes = $1 where id = $2', [
    scenes('Jaipur at five.'),
    script,
  ]);
  assert.deepEqual(await decide('approved', '', before), { status: 'changed' });
  assert.equal((await latest()).status, 'changes');
  await decide('approved');
  review = await latest();
  assert.deepEqual([review.status, review.current], ['approved', true]);
  assert.equal(review.content.scenes[0].spoken, 'Jaipur at five.');
  assert.ok(!('brief' in review.content));

  // Settings and the project don't touch an approval; a new word does.
  await by.editor(
    `update scripts set status = 'approved', target_seconds = 45 where id = $1`,
    [script],
  );
  assert.equal((await latest()).current, true);
  await by.editor('update scripts set scenes = $1 where id = $2', [
    scenes('Jaipur at six.'),
    script,
  ]);
  assert.equal((await latest()).current, false, 'Out of date');
  await by.editor('update scripts set scenes = $1 where id = $2', [
    scenes('Jaipur at five.'),
    script,
  ]);
  assert.equal((await latest()).current, true, 'The approved words are back');
  await refused(decide('maybe'), '22023', 'some other decision');
  await refused(
    call(by.editor, 'ask_review', { script: home.script.id }),
    notAllowed,
    'a review of a private script',
  );
}

// --- Client links -----------------------------------------------------------------------------
{
  const script = northWork.script.id;
  const open = (token) => call(byNobody, 'open_review', { token });
  const say = (token, fields = {}) =>
    call(byNobody, 'comment_on_review', {
      ...{ token, author: ' Kiran ', body: 'Love it' },
      ...fields,
    });
  const judge = async (token, fields = {}) =>
    call(byNobody, 'decide_on_review', {
      ...{ token, author: 'Kiran', script, decision: 'approved', message: '' },
      ...{ seen_text: await hashOf(script), ...fields },
    });
  const closed = { status: 'closed' };
  await add.comment(by.owner); // Said inside the team.
  const link = await add.link(by.admin);

  const seen = await open(link.token);
  assert.deepEqual(Object.keys(seen).sort(), [
    ...['canApprove', 'canComment', 'client', 'comments', 'expiresAt'],
    ...['project', 'scripts', 'status', 'team'],
  ]);
  assert.deepEqual(seen.project, {
    title: 'North project',
    platform: 'TikTok',
    hook: 'North hook',
  });
  assert.deepEqual(
    seen.scripts.map(({ id }) => id),
    [script],
  );
  assert.deepEqual(seen.comments, [], 'What the team says stays inside');
  // Nothing a client shouldn't know is anywhere in the answer.
  for (const inside of [
    ...['secret fact', 'North notes', 'Shorter?', 'North idea', 'Studio South'],
    ...['Asha', 'Ravi', '@example.com', north.id, 'Small room', 'token'],
  ]) {
    assert.ok(!JSON.stringify(seen).includes(inside), `"${inside}" leaked`);
  }

  assert.deepEqual(await say(link.token, { script, scene: 's1' }), {
    status: 'saved',
  });
  await nextMoment();
  await say(link.token);
  const [first] = (await open(link.token)).comments;
  assert.deepEqual(
    [first.name, first.body, first.sceneId],
    ['Kiran', 'Love it', 's1'],
  );
  // The team answers there, and still hears nobody else's name used for it.
  await nextMoment();
  await add.comment(by.editor, { link: link.id });
  assert.equal((await open(link.token)).comments.at(-1).name, null);
  const inTeam = await by.viewer(
    'select guest_name, author_id from comments where link_id = $1 order by created_at',
    [link.id],
  );
  assert.deepEqual(inTeam[0], { guest_name: 'Kiran', author_id: null });

  assert.deepEqual(await judge(link.token, { seen_text: 'old' }), {
    status: 'changed',
  });
  assert.deepEqual(await judge(link.token), { status: 'saved' });
  const { decision } = (await open(link.token)).scripts[0];
  assert.deepEqual(
    [decision.status, decision.name, decision.isCurrent],
    ['approved', 'Kiran', true],
  );

  // Another client of the same project hears nothing of this one.
  const second = await add.link(by.admin, { client: 'Lena' });
  const theirs = await open(second.token);
  assert.deepEqual([theirs.comments, theirs.scripts[0].decision], [[], null]);

  // One script means one script, whatever id is asked for.
  const [{ id: other }] = await by.editor(
    `insert into scripts (team_id, project_id, title, platform, language) values ($1, $2, 'Hidden', 'TikTok', 'Hindi') returning id`,
    [north.id, northWork.project.id],
  );
  const narrow = await add.link(by.admin, { project: null, script });
  const one = await open(narrow.token);
  assert.equal(one.project, null);
  assert.deepEqual(
    one.scripts.map(({ id }) => id),
    [script],
  );
  for (const wanted of [other, southWork.script.id, home.script.id]) {
    assert.deepEqual(await say(narrow.token, { script: wanted }), closed);
    assert.deepEqual(await judge(narrow.token, { script: wanted }), closed);
  }
  // A script that joins the project later is part of what the link shows.
  assert.equal((await open(link.token)).scripts.length, 2);

  // Looking only.
  const quiet = await add.link(by.admin, {
    ...{ allow_comments: false, allow_approval: false },
  });
  assert.equal((await open(quiet.token)).status, 'open');
  assert.deepEqual(await say(quiet.token), closed);
  assert.deepEqual(await judge(quiet.token), closed);

  // Wrong, expired, revoked: the same answer, and no way to write either.
  await db.query(
    `update review_links set expires_at = now() - interval '1 second' where id = $1`,
    [second.id],
  );
  await call(by.admin, 'revoke_review_link', { link: link.id });
  for (const token of ['', 'guess', second.token, link.token]) {
    assert.deepEqual(await open(token), closed);
    assert.deepEqual(await say(token), closed);
    assert.deepEqual(await judge(token), closed);
  }
  await refused(
    call(bySouth, 'revoke_review_link', { link: narrow.id }),
    raised,
    "another team's link",
  );
  for (const wrong of [
    { days: 0 },
    { days: 365 },
    { project: null },
    { client: ' ' },
    { script },
  ]) {
    await assert.rejects(add.link(by.admin, wrong), JSON.stringify(wrong));
  }

  // A client can't fill the database through a link.
  const busy = await add.link(by.admin, { project: null, script });
  await db.query(
    `insert into comments (team_id, script_id, body, link_id, guest_name)
     select $1, $2, 'again', $3, 'Bot' from generate_series(1, 60)`,
    [north.id, script, busy.id],
  );
  assert.deepEqual(await say(busy.token), { status: 'too_many' });
  await refused(
    say(narrow.token, { body: 'x'.repeat(2001) }),
    brokenRule,
    'a comment that is too long',
  );
  await refused(say(narrow.token, { author: ' ' }), brokenRule, 'no name');

  // Taken out of the team, the script is out of reach of its links as well.
  await call(by.admin, 'copy_project', {
    source_project: northWork.project.id,
    remove_source: true,
  });
  assert.deepEqual(await open(narrow.token), closed);
}

// --- What happened -----------------------------------------------------------------------------
{
  const rows = await by.viewer(
    'select kind, details, actor_id, project_id from team_activity order by created_at',
  );
  const kinds = new Set(rows.map(({ kind }) => kind));
  for (const kind of kinds) assert.ok(activityKinds.includes(kind), kind);
  for (const kind of [
    ...['project_removed', 'member_joined', 'member_left', 'member_removed'],
    ...['role_changed', 'owner_changed'],
  ]) {
    assert.ok(kinds.has(kind), `${kind} is on record`);
  }
  assert.ok(
    !/Love it|Shorter|Jaipur at/.test(JSON.stringify(rows)),
    'It says what happened, not what was written',
  );

  // A minute of typing is one line, someone else's change is another.
  const [{ id: project }] = await by.editor(
    `insert into projects (team_id, title, platform) values ($1, 'Log', 'TikTok') returning id`,
    [north.id],
  );
  await nextMoment();
  const [{ id: script }] = await by.editor(
    `insert into scripts (team_id, project_id, title, platform, language) values ($1, $2, 'Log', 'TikTok', 'Hindi') returning id`,
    [north.id, project],
  );
  for (const write of [by.editor, by.editor, by.admin, by.admin, by.editor]) {
    await nextMoment();
    await write('update scripts set scenes = $1 where id = $2', [
      scenes(randomUUID()),
      script,
    ]);
  }
  await nextMoment();
  await by.editor(`update projects set status = 'recorded' where id = $1`, [
    project,
  ]);
  const log = await by.viewer(
    `select kind, actor_id from team_activity where project_id = $1 order by created_at, id`,
    [project],
  );
  assert.deepEqual(
    log.map(({ kind, actor_id: who }) => [
      kind,
      teamRoles.find((role) => north.ids[role] === who),
    ]),
    [
      ['project_added', 'editor'],
      ['script_added', 'editor'],
      ['script_edited', 'admin'],
      ['script_edited', 'editor'],
      ['project_status', 'editor'],
    ],
  );
}

// --- An older version of the site finds a person's own work and nothing else --------
{
  const version = 'supabase-js/2.121.0; platform=web';
  const { editor } = north.ids;
  const seen = async (user, headers) => {
    const found = {};
    for (const table of ['projects', 'project_hooks', 'creator_profiles']) {
      const { rows } = await actAs(
        db,
        user,
        (tx) => tx.query(`select distinct user_id, team_id from ${table}`),
        headers,
      );
      found[table] = rows
        .map((row) => (row.user_id === user ? 'own' : row.team_id))
        .sort();
    }
    return found;
  };
  const [{ id: own }] = await by.editor(
    `insert into projects (title, platform) values ('At home', 'TikTok') returning id`,
  );
  await by.editor(
    `insert into project_hooks (project_id, hook_text, framework, platform)
     values ($1, 'Only mine.', 'STORY OPEN', 'TikTok')`,
    [own],
  );
  const [{ id: shown }] = await by.editor(
    `insert into projects (team_id, title, platform) values ($1, 'In the team', 'TikTok') returning id`,
    [north.id],
  );
  await by.editor(
    `insert into project_hooks (team_id, project_id, hook_text, framework, platform)
     values ($1, $2, 'For everyone here.', 'STORY OPEN', 'TikTok')`,
    [north.id, shown],
  );
  const everything = await seen(editor, {
    'x-client-info': `${version}; teams=1`,
  });
  for (const [table, owners] of Object.entries(everything)) {
    assert.ok(owners.includes(north.id), `${table}: the team is there`);
  }
  // What the version before teams sends, and something that only looks right.
  for (const info of [version, `${version}; teams=10`, 'teams=1', '']) {
    assert.deepEqual(
      await seen(editor, { 'x-client-info': info }),
      { projects: ['own'], project_hooks: ['own'], creator_profiles: ['own'] },
      `Nothing of the team for "${info}"`,
    );
  }
  // Without the header nothing is known about the version: the usual rules.
  assert.deepEqual(await seen(editor, {}), everything);
  assert.deepEqual(await seen(editor), everything);
  // The word opens nothing for someone who isn't in the team.
  const outside = await seen(priya, { 'x-client-info': `${version}; teams=1` });
  assert.ok(
    Object.values(outside).every((owners) => !owners.includes(north.id)),
  );
  await by.editor('delete from projects where id = $1', [own]);
}

// --- Limits, and the end of a team ----------------------------------------------------------------
{
  const names = await by.admin(
    'select id from creator_profiles where team_id = $1',
    [north.id],
  );
  await refused(
    by.admin('delete from creator_profiles where id = any ($1)', [
      names.map(({ id }) => id),
    ]),
    raised,
    'the last creator of a team',
  );
  await db.query(
    `insert into creator_profiles (team_id, is_primary) select $1, false from generate_series(1, $2)`,
    [north.id, 30 - names.length],
  );
  await assert.rejects(
    by.admin(
      'insert into creator_profiles (team_id, is_primary) values ($1, false)',
      [north.id],
    ),
    /row_limit/,
  );
  // Outsiders hear the same as for a team with room: not how much it has.
  await refused(
    bySouth(
      'insert into creator_profiles (team_id, is_primary) values ($1, false)',
      [north.id],
    ),
    notAllowed,
    'a full team, tried from outside',
  );
  // A full personal workspace doesn't stop someone from working for the team.
  await db.query(
    `insert into projects (user_id, title, platform) select $1, 'Many', 'TikTok' from generate_series(1, 1000 -
      (select count(*)::int from projects where user_id = $1))`,
    [north.ids.editor],
  );
  await assert.rejects(
    by.editor(`insert into projects (title, platform) values ('x', 'TikTok')`),
    /row_limit/,
  );
  await by.editor(
    `insert into projects (team_id, title, platform) values ($1, 'x', 'TikTok')`,
    [north.id],
  );

  for (let n = 1; n < 10; n += 1) {
    await call(by.owner, 'create_team', { team_name: `Team ${n}` });
  }
  await assert.rejects(
    call(by.owner, 'create_team', { team_name: 'One more' }),
    /row_limit/,
  );
  await refused(
    call(byNobody, 'create_team', { team_name: 'Visitors' }),
    notAllowed,
    'a team without an account',
  );
  await refused(
    call(by.viewer, 'create_team', { team_name: '  ' }),
    brokenRule,
    'a team without a name',
  );

  await by.owner('delete from teams where id = $1', [north.id]);
  for (const table of [...Object.keys(shared), ...Object.keys(teamOnly)]) {
    const { rows } = await db.query(
      `select 1 from ${table} where ${key(table)} = $1`,
      [north.id],
    );
    assert.equal(rows.length, 0, `${table} goes with the team`);
  }
  assert.ok(
    (await by.editor('select 1 from projects')).length > 0,
    'What people have at home stays',
  );
  assert.ok((await bySouth('select 1 from projects')).length > 0);
}

await db.close();
console.log(
  'Two teams and a private account stay apart; roles, links and leaving hold.',
);
