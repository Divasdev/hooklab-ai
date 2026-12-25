-- What a creator knows about a video and where it comes from, and the copy of
-- "My Voice" an account may keep. Ownership works as in the earlier files: a row
-- that points at a project or a script names the owner too, so a stolen id fails
-- the foreign key.

create table public.research_sources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The id the browser gave it, so adding it again is a no-op.
  client_id text not null default gen_random_uuid()::text check (length(client_id) between 1 and 80),
  -- What it is about: a project, a script without one, or a subject by name.
  project_id uuid,
  script_id uuid,
  topic text check (length(btrim(topic)) between 1 and 120),
  -- "note" is the creator's own text, "link" an address nobody has read yet, and
  -- "excerpt" words that stand in a source.
  kind text not null check (kind in ('note', 'link', 'excerpt')),
  title text not null default '' check (length(title) <= 160),
  url text check (length(url) <= 2000 and url ~ '^https://[^[:space:]/]+'),
  body text not null default '' check (length(body) <= 12000),
  -- The date the source carries, and the day someone read it.
  source_day date,
  read_day date,
  -- How the text came here. "retrieved" is a claim until the server has checked
  -- read_proof, which only the server can make (src/server/research.ts).
  origin text not null default 'pasted' check (origin in ('pasted', 'retrieved')),
  read_at timestamptz,
  read_proof text check (length(read_proof) between 20 and 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(project_id, script_id, topic) = 1),
  check (
    case kind
      when 'link' then url is not null and body = ''
      when 'note' then btrim(body) <> ''
      else btrim(body) <> '' and (url is not null or btrim(title) <> '')
    end
  ),
  check (
    case origin
      when 'retrieved' then
        kind = 'excerpt' and url is not null and read_at is not null and read_proof is not null
      else read_at is null and read_proof is null
    end
  ),
  unique (user_id, client_id),
  foreign key (project_id, user_id)
    references public.projects (id, user_id) on delete cascade,
  foreign key (script_id, user_id)
    references public.scripts (id, user_id) on delete cascade
);
create index research_sources_recent on public.research_sources (user_id, created_at desc);
create index research_sources_project on public.research_sources (project_id, user_id);
create index research_sources_script on public.research_sources (script_id, user_id);

-- Text that was changed by hand is no longer what HookLab read, and nothing that
-- was typed in can be turned into something HookLab read.
create function private.keep_research_origin() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.origin = 'pasted'
    or new.origin = 'pasted'
    or new.kind is distinct from old.kind
    or new.body is distinct from old.body
    or new.url is distinct from old.url
    or new.read_at is distinct from old.read_at
    or new.read_proof is distinct from old.read_proof
  then
    new.origin := 'pasted';
    new.read_at := null;
    new.read_proof := null;
  end if;
  return new;
end;
$$;
create trigger research_sources_origin before update on public.research_sources
  for each row execute function private.keep_research_origin();
create trigger research_sources_updated_at before update on public.research_sources
  for each row execute function private.set_updated_at();
create trigger research_sources_limit before insert on public.research_sources
  for each row execute function private.limit_rows('1000');

-- My Voice, only for people who switched on keeping it in their account: the row
-- is the permission, and stopping deletes it. The check names every field, so the
-- scripts it was learned from can't end up here.
create table public.voice_profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  voice jsonb not null check (
    case when jsonb_typeof(voice) = 'object'
      then voice - array['summary', 'traits', 'avoid', 'phrases', 'sample'] = '{}'::jsonb
        and voice ? 'summary'
        and length(voice::text) <= 8000
      else false end
  ),
  agreed_at timestamptz not null default now(),
  -- Works as on scripts: a save names the revision it started from.
  revision integer not null default 1,
  updated_at timestamptz not null default now()
);
create trigger voice_profiles_updated_at before update on public.voice_profiles
  for each row execute function private.set_updated_at();
create trigger voice_profiles_revision before insert or update on public.voice_profiles
  for each row execute function private.count_revision();

-- Access ----------------------------------------------------------------------

alter table public.research_sources enable row level security;
alter table public.voice_profiles enable row level security;
revoke all on public.research_sources, public.voice_profiles from anon, authenticated;
grant select, insert, update, delete
  on public.research_sources, public.voice_profiles to authenticated;

create policy "Read own research" on public.research_sources
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Create own research" on public.research_sources
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Change own research" on public.research_sources
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Delete own research" on public.research_sources
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Read own voice" on public.voice_profiles
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Create own voice" on public.voice_profiles
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Change own voice" on public.voice_profiles
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Delete own voice" on public.voice_profiles
  for delete to authenticated using ((select auth.uid()) = user_id);
