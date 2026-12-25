-- Ideas worth keeping, the scripts written from them, and earlier versions of
-- those scripts. Ownership works as in the earlier files: a row that points at a
-- project or script names the owner too, so a stolen id fails the foreign key.

-- The idea a project was started from. One idea starts one project, however
-- often the button is pressed or the request is repeated.
alter table public.projects add column origin_id text
  check (length(origin_id) between 1 and 80);
create unique index projects_origin on public.projects (user_id, origin_id);

create table public.saved_ideas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The id the browser gave this idea, so saving it again is a no-op.
  client_id text not null default gen_random_uuid()::text check (length(client_id) between 1 and 80),
  project_id uuid,
  title text not null check (length(btrim(title)) between 1 and 120),
  angle text not null default '' check (length(angle) <= 400),
  hook text not null default '' check (length(hook) <= 300),
  format text not null default '' check (length(format) <= 40),
  effort text not null default 'medium' check (effort in ('quick', 'medium', 'big')),
  goal text check (goal in ('reach', 'trust', 'connect', 'convert')),
  shots text[] not null default '{}' check (
    cardinality(shots) <= 8
    and array_position(shots, null) is null
    and length(array_to_string(shots, '')) <= 1600
  ),
  fill_in text not null default '' check (length(fill_in) <= 200),
  check_numbers text[] not null default '{}' check (
    cardinality(check_numbers) <= 5
    and array_position(check_numbers, null) is null
    and length(array_to_string(check_numbers, '')) <= 200
  ),
  -- Real details the creator typed in, which a script may rely on.
  facts text not null default '' check (length(facts) <= 1000),
  -- Ideas of one series share this name.
  series text not null default '' check (length(series) <= 120),
  platform text check (platform in ('YouTube Shorts', 'Instagram Reels', 'TikTok')),
  language text check (language in ('English', 'Hinglish', 'Hindi')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, client_id),
  foreign key (project_id, user_id)
    references public.projects (id, user_id) on delete set null (project_id)
);
create index saved_ideas_recent on public.saved_ideas (user_id, created_at desc);
create index saved_ideas_project on public.saved_ideas (project_id, user_id);

create table public.scripts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  client_id text not null default gen_random_uuid()::text check (length(client_id) between 1 and 80),
  -- A script outlives its project: it is work, and the Library still shows it.
  project_id uuid,
  title text not null check (length(btrim(title)) between 1 and 120),
  platform text not null check (platform in ('YouTube Shorts', 'Instagram Reels', 'TikTok')),
  language text not null check (language in ('English', 'Hinglish', 'Hindi')),
  target_seconds smallint not null default 30 check (target_seconds in (15, 30, 45, 60, 90)),
  status text not null default 'draft' check (status in ('draft', 'approved')),
  -- What it is written from: idea, facts, hook, tone, format, audience, goal, CTA.
  brief jsonb not null default '{}' check (
    jsonb_typeof(brief) = 'object' and length(brief::text) <= 16000
  ),
  scenes jsonb not null default '[]' check (
    case when jsonb_typeof(scenes) = 'array'
      then jsonb_array_length(scenes) <= 40 and length(scenes::text) <= 80000
      else false end
  ),
  -- Goes up with every change. A save names the revision it started from, so a
  -- forgotten tab can't put an old text over a newer one.
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, client_id),
  foreign key (project_id, user_id)
    references public.projects (id, user_id) on delete set null (project_id)
);
create index scripts_recent on public.scripts (user_id, updated_at desc);
create index scripts_project on public.scripts (project_id, user_id);

create table public.script_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  script_id uuid not null,
  -- Why this copy was made: what was about to replace it.
  reason text not null check (reason in (
    'manual', 'ai_script', 'ai_scene', 'hook', 'restore', 'conflict'
  )),
  content jsonb not null check (
    jsonb_typeof(content) = 'object' and length(content::text) <= 100000
  ),
  created_at timestamptz not null default now(),
  foreign key (script_id, user_id)
    references public.scripts (id, user_id) on delete cascade
);
create index script_versions_recent
  on public.script_versions (script_id, created_at desc);
create index script_versions_owner on public.script_versions (user_id, script_id);

create trigger saved_ideas_updated_at before update on public.saved_ideas
  for each row execute function private.set_updated_at();
create trigger saved_ideas_limit before insert on public.saved_ideas
  for each row execute function private.limit_rows('1000');
create trigger scripts_updated_at before update on public.scripts
  for each row execute function private.set_updated_at();
create trigger scripts_limit before insert on public.scripts
  for each row execute function private.limit_rows('1000');
create trigger script_versions_limit before insert on public.script_versions
  for each row execute function private.limit_rows('20000');

-- Counted here and not in the browser, so nobody can claim a revision.
create function private.count_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.revision := case when tg_op = 'INSERT' then 1 else old.revision + 1 end;
  return new;
end;
$$;
create trigger scripts_revision before insert or update on public.scripts
  for each row execute function private.count_revision();

create trigger scripts_touch_project
  after insert or update or delete on public.scripts
  for each row execute function private.touch_project();

-- Keeps the newest 50 versions of the script that just got one.
create function private.trim_script_versions() returns trigger
language plpgsql set search_path = '' as $$
begin
  delete from public.script_versions
    where script_id = new.script_id
      and id in (
        select id from public.script_versions
        where script_id = new.script_id
        order by created_at desc, id
        offset 50
      );
  return null;
end;
$$;
create trigger script_versions_trim after insert on public.script_versions
  for each row execute function private.trim_script_versions();

-- Access ----------------------------------------------------------------------

alter table public.saved_ideas enable row level security;
alter table public.scripts enable row level security;
alter table public.script_versions enable row level security;

revoke all on public.saved_ideas, public.scripts, public.script_versions
  from anon, authenticated;
grant select, insert, update, delete
  on public.saved_ideas, public.scripts to authenticated;
-- A version is a record of what was there, so it can't be edited.
grant select, insert, delete on public.script_versions to authenticated;

create policy "Read own ideas" on public.saved_ideas
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Create own ideas" on public.saved_ideas
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Change own ideas" on public.saved_ideas
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Delete own ideas" on public.saved_ideas
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Read own scripts" on public.scripts
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Create own scripts" on public.scripts
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Change own scripts" on public.scripts
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Delete own scripts" on public.scripts
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Read own script versions" on public.script_versions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Create own script versions" on public.script_versions
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Delete own script versions" on public.script_versions
  for delete to authenticated using ((select auth.uid()) = user_id);

-- A copied project now brings its scripts along, as new drafts.
create or replace function public.duplicate_project(source_project uuid)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  copy_id uuid;
begin
  insert into public.projects
      (creator_profile_id, title, description, platform, content_type, original_idea, notes)
    select creator_profile_id, left(title, 113) || ' (copy)', description,
           platform, content_type, original_idea, notes
    from public.projects where id = source_project
    returning id into copy_id;
  if copy_id is null then
    raise exception 'project_not_found' using errcode = 'P0001';
  end if;
  insert into public.project_hooks
      (project_id, hook_text, framework, platform, language, scores, reasoning,
       on_screen_text, visual_direction, hook_window, is_selected, created_at)
    select copy_id, hook_text, framework, platform, language, scores, reasoning,
           on_screen_text, visual_direction, hook_window, is_selected, created_at
    from public.project_hooks where project_id = source_project;
  insert into public.scripts
      (project_id, title, platform, language, target_seconds, brief, scenes, created_at)
    select copy_id, title, platform, language, target_seconds, brief, scenes, created_at
    from public.scripts where project_id = source_project;
  return copy_id;
end;
$$;
