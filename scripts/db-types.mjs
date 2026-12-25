/**
 * Writes src/types/database.ts from the migrations: npm run db:types
 * The result has the same shape as "supabase gen types typescript", without
 * needing Docker or a live project. "--check" only says whether it is current.
 */
import { readFile, writeFile } from 'node:fs/promises';

import { openDatabase } from './supabase-local.mjs';

const file = 'src/types/database.ts';
const types = {
  uuid: 'string',
  text: 'string',
  timestamptz: 'string',
  date: 'string',
  time: 'string',
  bool: 'boolean',
  int2: 'number',
  int4: 'number',
  int8: 'number',
  float4: 'number',
  jsonb: 'Json',
  _text: 'string[]',
  void: 'undefined',
};
const typeOf = (name) => {
  if (!types[name]) throw new Error(`Add the Postgres type ${name}`);
  return types[name];
};

export const describeDatabase = async (db) => {
  const { rows: columns } = await db.query(`
    select table_name, column_name, udt_name,
           is_nullable = 'YES' as nullable,
           column_default is not null as has_default,
           is_generated = 'ALWAYS' as generated
    from information_schema.columns where table_schema = 'public'
    order by table_name, column_name`);
  const { rows: functions } = await db.query(`
    select p.proname as name, t.typname as returns,
           p.proargnames as names, p.pronargdefaults as defaults,
           array(select a.typname::text from unnest(p.proargtypes) with ordinality as x(oid, n)
                 join pg_type a on a.oid = x.oid order by x.n) as args
    from pg_proc p join pg_type t on t.oid = p.prorettype
    where p.pronamespace = 'public'::regnamespace order by p.proname`);

  const tables = Map.groupBy(columns, ({ table_name: name }) => name);
  const block = (rows, line) =>
    rows.length > 0 ? `{\n${rows.map(line).join('\n')}\n        }` : '{}';
  const tableText = [...tables].map(([name, rows]) => {
    const row = ({ column_name: column, udt_name: type, nullable }) =>
      `${column}: ${typeOf(type)}${nullable ? ' | null' : ''}`;
    const change = (optional) => (column) =>
      column.generated
        ? `          ${column.column_name}?: never;`
        : `          ${row(column).replace(
            ':',
            optional || column.nullable || column.has_default ? '?:' : ':',
          )};`;
    return `      ${name}: {
        Row: ${block(rows, (column) => `          ${row(column)};`)};
        Insert: ${block(rows, change(false))};
        Update: ${block(rows, change(true))};
        Relationships: [];
      };`;
  });
  const functionText = functions.map(
    ({ name, returns, names, args, defaults }) => {
      const list = args.map(
        (type, index) =>
          `${names[index]}${index >= args.length - defaults ? '?' : ''}: ${typeOf(type)}`,
      );
      return `      ${name}: {
        Args: ${list.length > 0 ? `{ ${list.join('; ')} }` : 'Record<string, never>'};
        Returns: ${typeOf(returns)};
      };`;
    },
  );

  return `/**
 * Generated from supabase/migrations by "npm run db:types". Don't edit by hand.
 */
export type Json =
  string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

// A type, not an interface: supabase-js needs it to match its own records.
export type Database = {
  public: {
    Tables: {
${tableText.join('\n')}
    };
    Views: Record<never, never>;
    Functions: {
${functionText.join('\n')}
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};

type Tables = Database['public']['Tables'];
export type Row<T extends keyof Tables> = Tables[T]['Row'];
export type Insert<T extends keyof Tables> = Tables[T]['Insert'];
export type Update<T extends keyof Tables> = Tables[T]['Update'];
`;
};

if (process.argv[1]?.endsWith('db-types.mjs')) {
  const { format, resolveConfig } = await import('prettier');
  const db = await openDatabase();
  const text = await format(await describeDatabase(db), {
    ...(await resolveConfig(file)),
    parser: 'typescript',
  });
  await db.close();
  if (process.argv.includes('--check')) {
    if ((await readFile(file, 'utf8').catch(() => '')) !== text) {
      console.error(`${file} is out of date. Run "npm run db:types".`);
      process.exit(1);
    }
    console.log(`${file} matches the migrations.`);
  } else {
    await writeFile(file, text);
    console.log(`Wrote ${file}.`);
  }
}
