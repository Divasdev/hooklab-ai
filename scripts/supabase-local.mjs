/**
 * A small stand-in for a Supabase project, for tests only. The database is real
 * Postgres (PGlite) running the real migrations, so tables, checks, triggers and
 * row level security behave as they will in production. Sign-in, the REST API and
 * file storage in front of it are simplified copies of what the app uses.
 *
 * It never leaves this computer and keeps everything in memory.
 */
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

import { PGlite, types } from '@electric-sql/pglite';

const migrations = fileURLToPath(
  new URL('../supabase/migrations/', import.meta.url),
);

/** What a new Supabase project already contains, reduced to what we use. */
const supabaseBasics = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  -- Supabase grants everything on new tables, so migrations have to revoke it.
  alter default privileges in schema public
    grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public
    grant execute on functions to anon, authenticated, service_role;

  create schema auth;
  grant usage on schema auth to anon, authenticated, service_role;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text unique,
    password_hash text,
    email_confirmed_at timestamptz,
    raw_user_meta_data jsonb not null default '{}',
    created_at timestamptz not null default now()
  );
  create function auth.uid() returns uuid language sql stable as $$
    select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid
  $$;

  create schema storage;
  grant usage on schema storage to anon, authenticated, service_role;
  create table storage.buckets (
    id text primary key, name text not null, public boolean default false,
    file_size_limit bigint, allowed_mime_types text[]
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets (id),
    name text, owner uuid, created_at timestamptz default now(),
    unique (bucket_id, name)
  );
  alter table storage.objects enable row level security;
  grant all on storage.objects to anon, authenticated, service_role;
  create function storage.foldername(name text) returns text[]
    language sql immutable as $$
      select (string_to_array(name, '/'))[1:cardinality(string_to_array(name, '/')) - 1]
    $$;
`;

/** Runs the files whose names `wanted` accepts, in the order of their names. */
export const runMigrations = async (db, wanted = () => true) => {
  const files = (await readdir(migrations))
    .filter((file) => file.endsWith('.sql') && wanted(file))
    .sort();
  for (const file of files) {
    await db.exec(await readFile(`${migrations}${file}`, 'utf8'));
  }
  return files;
};

export const openEmptyDatabase = async () => {
  // Days come back as "2026-12-22", the way PostgREST sends them.
  const db = await PGlite.create({ parsers: { [types.DATE]: String } });
  await db.exec(supabaseBasics);
  return db;
};

export const openDatabase = async () => {
  const db = await openEmptyDatabase();
  await runMigrations(db);
  return db;
};

/** Runs as the API does: a role, the id of whoever is signed in, the headers. */
export const actAs = (db, userId, work, headers) =>
  db.transaction(async (tx) => {
    if (headers) {
      await tx.query(`select set_config('request.headers', $1, true)`, [
        JSON.stringify(headers),
      ]);
    }
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [
      JSON.stringify(
        userId ? { sub: userId, role: 'authenticated' } : { role: 'anon' },
      ),
    ]);
    await tx.exec(`set local role ${userId ? 'authenticated' : 'anon'}`);
    return work(tx);
  });

/** Runs as the server does with its secret key: no row level security. */
export const actAsServer = (db, work) =>
  db.transaction(async (tx) => {
    await tx.exec('set local role service_role');
    return work(tx);
  });

/** The server's key for the local database. Works nowhere else. */
export const localSecretKey = 'sb_secret_local_test_key';
const secret = 'local-test-secret-not-used-anywhere-else';
const encode = (value) =>
  Buffer.from(JSON.stringify(value)).toString('base64url');
const signature = (text) =>
  createHmac('sha256', secret).update(text).digest('base64url');
const createToken = (claims) => {
  const text = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(claims)}`;
  return `${text}.${signature(text)}`;
};
const readToken = (token) => {
  const [head, body, sign] = (token ?? '').split('.');
  if (!sign || signature(`${head}.${body}`) !== sign) return null;
  const claims = JSON.parse(Buffer.from(body, 'base64url').toString());
  return claims.exp > Date.now() / 1000 ? claims : null;
};
const hash = (text) => createHash('sha256').update(text).digest('hex');
const quote = (name) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`Bad name: ${name}`);
  return `"${name}"`;
};

const statusOf = ({ code = '' }) => {
  if (code === '42501') return 403;
  if (code === '23505' || code === '23503') return 409;
  if (code === '42P01' || code === '42883') return 404;
  if (code === 'P0001' || /^2[23]/.test(code)) return 400;
  return 500;
};

/** The part of PostgREST's filter language the app uses. */
const readFilters = (params) => {
  const where = [];
  const values = [];
  const bind = (value) => `$${values.push(value)}`;
  for (const [name, raw] of params) {
    if (/^(select|order|limit|offset|on_conflict|columns)$/.test(name)) {
      continue;
    }
    const column = quote(name);
    const [, not, operator, value] = raw.match(/^(not\.)?([a-z]+)\.(.*)$/s);
    const test =
      operator === 'eq'
        ? `${column} = ${bind(value)}`
        : operator === 'neq'
          ? `${column} <> ${bind(value)}`
          : operator === 'lt' || operator === 'gt'
            ? `${column} ${operator === 'lt' ? '<' : '>'} ${bind(value)}`
            : operator === 'is' && /^(null|true|false)$/.test(value)
              ? `${column} is ${value}`
              : operator === 'in'
                ? `${column}::text = any(${bind(
                    [...value.slice(1, -1).matchAll(/"([^"]*)"|([^,]+)/g)].map(
                      ([, quoted, plain]) => quoted ?? plain,
                    ),
                  )})`
                : null;
    if (!test) throw new Error(`Filter not supported here: ${name}=${raw}`);
    where.push(not ? `not (${test})` : test);
  }
  return {
    where: where.length > 0 ? ` where ${where.join(' and ')}` : '',
    values,
  };
};
const readColumns = (select) =>
  !select || select === '*' ? '*' : select.split(',').map(quote).join(', ');

export const startSupabase = async ({
  port = 0,
  confirmEmail = false,
  google = true,
  /** Called with each message that would have been emailed. */
  onEmail = () => {},
} = {}) => {
  const db = await openDatabase();
  const refreshTokens = new Map();
  const codes = new Map();
  const files = new Map();
  const state = {
    db,
    confirmEmail,
    google,
    /** Messages Supabase would have emailed: { to, type, link, tokenHash }. */
    emails: [],
    /** Every request as "METHOD /path", for checks on what was asked. */
    requests: [],
    /** Paths that contain one of these fail as if the service were down. */
    failing: new Set(),
    delay: 0,
  };

  const findUser = async (column, value) =>
    (
      await db.query(`select * from auth.users where ${quote(column)} = $1`, [
        value,
      ])
    ).rows[0];
  const publicUser = (user) => ({
    id: user.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: user.email,
    email_confirmed_at: user.email_confirmed_at,
    user_metadata: user.raw_user_meta_data,
    app_metadata: { provider: user.password_hash ? 'email' : 'google' },
    identities: [{ provider: user.password_hash ? 'email' : 'google' }],
    created_at: user.created_at,
  });
  const createSession = (user) => {
    const refresh = randomUUID();
    refreshTokens.set(refresh, user.id);
    const expires = Math.floor(Date.now() / 1000) + 3600;
    return {
      access_token: createToken({
        sub: user.id,
        role: 'authenticated',
        email: user.email,
        session_id: randomUUID(),
        exp: expires,
      }),
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: expires,
      refresh_token: refresh,
      user: publicUser(user),
    };
  };
  const sendEmail = (user, type, redirectTo, challenge) => {
    const tokenHash = hash(randomUUID());
    codes.set(tokenHash, { userId: user.id, type, redirectTo, challenge });
    const message = {
      to: user.email,
      type,
      tokenHash,
      link: `${url}/auth/v1/verify?token=${tokenHash}&type=${type}`,
    };
    state.emails.push(message);
    onEmail(message);
  };
  const createCode = (userId, challenge) => {
    const code = randomUUID();
    codes.set(code, { userId, challenge });
    return code;
  };
  const authError = (status, code, msg) => ({
    status,
    json: { code: status, error_code: code, msg },
  });

  const auth = async (request, path, params, body, claims) => {
    const challenge = body?.code_challenge;
    const redirectTo = params.get('redirect_to');
    if (path === '/settings') {
      return {
        json: {
          external: { email: true, google: state.google },
          disable_signup: false,
          mailer_autoconfirm: !state.confirmEmail,
        },
      };
    }
    if (path === '/signup') {
      const existing = await findUser('email', body.email);
      if (existing) {
        return state.confirmEmail
          ? {
              json: {
                ...publicUser(existing),
                id: randomUUID(),
                identities: [],
              },
            }
          : authError(422, 'user_already_exists', 'User already registered');
      }
      if (body.password.length < 8) {
        return authError(422, 'weak_password', 'Password is too short');
      }
      const { rows } = await db.query(
        `insert into auth.users (email, password_hash, raw_user_meta_data, email_confirmed_at)
         values ($1, $2, $3, $4) returning *`,
        [
          body.email,
          hash(body.password),
          body.data ?? {},
          state.confirmEmail ? null : new Date(),
        ],
      );
      if (!state.confirmEmail) return { json: createSession(rows[0]) };
      sendEmail(rows[0], 'signup', redirectTo, challenge);
      return { json: publicUser(rows[0]) };
    }
    if (path === '/token') {
      const grant = params.get('grant_type');
      if (grant === 'password') {
        const user = await findUser('email', body.email);
        if (!user || user.password_hash !== hash(body.password)) {
          return authError(
            400,
            'invalid_credentials',
            'Invalid login credentials',
          );
        }
        return user.email_confirmed_at
          ? { json: createSession(user) }
          : authError(400, 'email_not_confirmed', 'Email not confirmed');
      }
      if (grant === 'refresh_token') {
        const userId = refreshTokens.get(body.refresh_token);
        refreshTokens.delete(body.refresh_token);
        return userId
          ? { json: createSession(await findUser('id', userId)) }
          : authError(400, 'refresh_token_not_found', 'Invalid Refresh Token');
      }
      const code = codes.get(body.auth_code);
      codes.delete(body.auth_code);
      const matches =
        code?.challenge ===
        createHash('sha256').update(body.code_verifier).digest('base64url');
      return code && matches
        ? { json: createSession(await findUser('id', code.userId)) }
        : authError(404, 'flow_state_not_found', 'invalid flow state');
    }
    if (path === '/recover' || path === '/resend') {
      const user = await findUser('email', body.email);
      if (user) {
        sendEmail(
          user,
          path === '/recover' ? 'recovery' : 'signup',
          redirectTo,
          challenge,
        );
      }
      return { json: {} };
    }
    if (path === '/verify') {
      const tokenHash = body?.token_hash ?? params.get('token');
      const pending = codes.get(tokenHash);
      codes.delete(tokenHash);
      if (!pending?.type) {
        return authError(
          403,
          'otp_expired',
          'Email link is invalid or has expired',
        );
      }
      await db.query(
        'update auth.users set email_confirmed_at = now() where id = $1',
        [pending.userId],
      );
      if (request.method === 'POST') {
        return { json: createSession(await findUser('id', pending.userId)) };
      }
      const code = createCode(pending.userId, pending.challenge);
      return { redirect: `${pending.redirectTo}?code=${code}` };
    }
    if (path === '/authorize') {
      let user = await findUser('email', 'google.creator@example.com');
      user ??= (
        await db.query(
          `insert into auth.users (email, raw_user_meta_data, email_confirmed_at)
           values ('google.creator@example.com', '{"full_name": "Gita Google"}', now())
           returning *`,
        )
      ).rows[0];
      const code = createCode(user.id, params.get('code_challenge'));
      return { redirect: `${redirectTo}?code=${code}` };
    }
    if (!claims) return authError(401, 'no_authorization', 'Not signed in');
    if (path === '/logout') return { status: 204 };
    if (path === '/user') {
      if (request.method === 'PUT' && body.password) {
        await db.query(
          'update auth.users set password_hash = $1 where id = $2',
          [hash(body.password), claims.sub],
        );
      }
      return { json: publicUser(await findUser('id', claims.sub)) };
    }
    return { status: 404, json: {} };
  };

  const rest = async (request, path, params, body, claims) => {
    const prefer = request.headers.prefer ?? '';
    const single = /pgrst\.object/.test(request.headers.accept ?? '');
    const returning = /return=representation/.test(prefer);
    const run =
      request.headers.apikey === localSecretKey
        ? (work) => actAsServer(db, work)
        : (work) => actAs(db, claims?.sub, work, request.headers);
    const result = await run(async (tx) => {
      if (path.startsWith('/rpc/')) {
        const names = Object.keys(body ?? {});
        const { rows } = await tx.query(
          `select public.${quote(path.slice(5))}(${names
            .map((name, index) => `${quote(name)} => $${index + 1}`)
            .join(', ')}) as value`,
          Object.values(body ?? {}),
        );
        return { value: rows[0].value === '' ? null : rows[0].value };
      }

      const table = `public.${quote(path.slice(1))}`;
      const columns = readColumns(params.get('select'));
      const { where, values } = readFilters(params);
      if (request.method === 'GET' || request.method === 'HEAD') {
        const order = (params.get('order') ?? '')
          .split(',')
          .filter(Boolean)
          .map((part) => {
            const [column, direction] = part.split('.');
            return `${quote(column)} ${direction === 'desc' ? 'desc' : 'asc'}`;
          });
        const limit = Math.min(1000, Number(params.get('limit') ?? 1000));
        const total = /count=exact/.test(prefer)
          ? Number(
              (await tx.query(`select count(*) from ${table}${where}`, values))
                .rows[0].count,
            )
          : null;
        const { rows } = await tx.query(
          `select ${columns} from ${table}${where}${
            order.length > 0 ? ` order by ${order.join(', ')}` : ''
          } limit ${limit} offset ${Number(params.get('offset') ?? 0)}`,
          values,
        );
        return { rows, total };
      }

      // For a list the client names the columns, and one without a value in the
      // body becomes null, not its default. PostgREST does the same.
      const named = params.get('columns')?.replaceAll('"', '').split(',');
      const names =
        named ?? Object.keys((Array.isArray(body) ? body[0] : body) ?? {});
      const list = names.map(quote).join(', ');
      const tail = returning ? ` returning ${columns}` : '';
      if (request.method === 'POST') {
        const target = params.get('on_conflict')?.split(',').map(quote);
        const conflict = /ignore-duplicates/.test(prefer)
          ? ` on conflict${target ? ` (${target.join(', ')})` : ''} do nothing`
          : /merge-duplicates/.test(prefer)
            ? ` on conflict (${target.join(', ')}) do update set ${names
                .map((name) => `${quote(name)} = excluded.${quote(name)}`)
                .join(', ')}`
            : '';
        return tx.query(
          `insert into ${table} (${list}) select ${list}
           from json_populate_recordset(null::${table}, $1::json)${conflict}${tail}`,
          [JSON.stringify(Array.isArray(body) ? body : [body])],
        );
      }
      if (request.method === 'PATCH') {
        const last = `$${values.length + 1}`;
        return tx.query(
          `update ${table} set (${list}) = row(${names
            .map(
              (name) =>
                `(json_populate_record(null::${table}, ${last}::json)).${quote(name)}`,
            )
            .join(', ')})${where}${tail}`,
          [...values, JSON.stringify(body)],
        );
      }
      return tx.query(`delete from ${table}${where}${tail}`, values);
    });

    if ('value' in result) return { json: result.value };
    const headers =
      typeof result.total === 'number'
        ? { 'Content-Range': `0-0/${result.total}` }
        : {};
    if (request.method !== 'GET' && request.method !== 'HEAD' && !returning) {
      return { status: request.method === 'POST' ? 201 : 204 };
    }
    if (single) {
      return result.rows.length === 1
        ? { json: result.rows[0], headers }
        : {
            status: 406,
            json: {
              code: 'PGRST116',
              message: 'Cannot coerce the result to a single JSON object',
              details: `The result contains ${result.rows.length} rows`,
              hint: null,
            },
          };
    }
    return { json: result.rows, headers };
  };

  const storage = async (request, path, params, raw, claims) => {
    const failure = (status, message) => ({
      status,
      json: { statusCode: String(status), error: message, message },
    });
    const signed = path.match(/^\/object\/sign\/avatars\/(.+)$/);
    if (signed && request.method === 'GET') {
      const file = files.get(decodeURIComponent(signed[1]));
      return file && params.get('token') === hash(`${secret}${signed[1]}`)
        ? { file }
        : failure(400, 'InvalidJWT');
    }
    if (signed) {
      const name = decodeURIComponent(signed[1]);
      const { rows } = await actAs(db, claims?.sub, (tx) =>
        tx.query('select id from storage.objects where name = $1', [name]),
      );
      return rows.length === 1
        ? {
            json: {
              signedURL: `/object/sign/avatars/${signed[1]}?token=${hash(`${secret}${signed[1]}`)}`,
            },
          }
        : failure(400, 'Object not found');
    }
    if (request.method === 'DELETE') {
      const { prefixes } = JSON.parse(raw.toString());
      const { rows } = await actAs(db, claims?.sub, (tx) =>
        tx.query(
          `delete from storage.objects where bucket_id = 'avatars' and name = any($1) returning name`,
          [prefixes],
        ),
      );
      rows.forEach(({ name }) => files.delete(name));
      return { json: rows };
    }
    const name = decodeURIComponent(path.replace('/object/avatars/', ''));
    const form = await new Response(raw, {
      headers: { 'Content-Type': request.headers['content-type'] },
    }).formData();
    const file = [...form.values()].find((value) => typeof value !== 'string');
    const bucket = (await db.query('select * from storage.buckets')).rows[0];
    if (!bucket.allowed_mime_types.includes(file.type)) {
      return failure(415, 'mime type is not supported');
    }
    if (file.size > Number(bucket.file_size_limit)) {
      return failure(413, 'The object exceeded the maximum allowed size');
    }
    await actAs(db, claims?.sub, (tx) =>
      tx.query(
        `insert into storage.objects (bucket_id, name, owner) values ('avatars', $1, $2)`,
        [name, claims?.sub],
      ),
    );
    files.set(name, {
      type: file.type,
      bytes: Buffer.from(await file.arrayBuffer()),
    });
    return { json: { Id: randomUUID(), Key: `avatars/${name}` } };
  };

  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Methods': '*',
    'Access-Control-Expose-Headers': '*',
  };
  const server = createServer(async (request, response) => {
    const send = (status, body, headers = {}) => {
      response.writeHead(status, { ...cors, ...headers });
      response.end(body);
    };
    try {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const raw = Buffer.concat(chunks);
      if (request.method === 'OPTIONS') {
        send(200, '', {
          'Access-Control-Allow-Headers':
            request.headers['access-control-request-headers'] ?? '*',
        });
        return;
      }
      const { pathname, searchParams } = new URL(request.url, 'http://local');
      const [, service, , rest1] =
        pathname.match(/^\/(\w+)\/(v1)(\/.*)$/) ?? [];
      state.requests.push(`${request.method} ${pathname}`);
      if (state.delay) {
        await new Promise((resolve) => setTimeout(resolve, state.delay));
      }
      if ([...state.failing].some((part) => pathname.includes(part))) {
        send(503, JSON.stringify({ message: 'Service unavailable' }), {
          'Content-Type': 'application/json',
        });
        return;
      }
      const claims = readToken(
        request.headers.authorization?.replace('Bearer ', ''),
      );
      const isJson = /json/.test(request.headers['content-type'] ?? '');
      const body = isJson && raw.length > 0 ? JSON.parse(raw) : undefined;
      const handler = { auth, rest, storage }[service];
      const reply = await handler(
        request,
        rest1,
        searchParams,
        service === 'storage' ? raw : body,
        claims,
      ).catch((error) => {
        if (!error.code) throw error;
        return {
          status: statusOf(error),
          json: {
            // Supabase looks tables up before it asks Postgres.
            code: error.code === '42P01' ? 'PGRST205' : error.code,
            message: error.message,
            details: error.detail ?? null,
            hint: null,
          },
        };
      });
      if (reply.redirect) send(302, '', { Location: reply.redirect });
      else if (reply.file) {
        send(200, reply.file.bytes, { 'Content-Type': reply.file.type });
      } else {
        send(
          reply.status ?? 200,
          reply.json === undefined || request.method === 'HEAD'
            ? ''
            : JSON.stringify(reply.json),
          { 'Content-Type': 'application/json', ...reply.headers },
        );
      }
    } catch (error) {
      console.error('Stand-in error:', request.method, request.url, error);
      send(500, JSON.stringify({ message: 'Stand-in error' }));
    }
  });
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;

  return Object.assign(state, {
    url,
    key: 'sb_publishable_local_test_key',
    secretKey: localSecretKey,
    /** Creates a confirmed person directly, without going through sign-up. */
    addUser: async (email, password, name = '') =>
      (
        await db.query(
          `insert into auth.users (email, password_hash, raw_user_meta_data, email_confirmed_at)
           values ($1, $2, $3, now()) returning id`,
          [email, hash(password), { full_name: name }],
        )
      ).rows[0].id,
    close: async () => {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      await db.close();
    },
  });
};

// "node scripts/supabase-local.mjs" runs it for trying the app by hand.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const local = await startSupabase({
    port: Number(process.env.PORT ?? 54399),
  });
  await local.addUser('creator@example.com', 'password123', 'Asha');
  console.log(`Local stand-in for Supabase (data is lost when it stops):

  VITE_SUPABASE_URL=${local.url}
  VITE_SUPABASE_PUBLISHABLE_KEY=${local.key}

Sign in with creator@example.com / password123, or create an account.`);
}
