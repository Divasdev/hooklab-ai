-- What is planned for which day, and the texts a finished video is posted with.
-- Ownership works as in the earlier files: a row that points at a project or a
-- script names the owner too, so a stolen id fails the foreign key.

create table public.calendar_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The id the browser gave this entry, so adding it again is a no-op.
  client_id text not null default gen_random_uuid()::text check (length(client_id) between 1 and 80),
  project_id uuid,
  script_id uuid,
  title text not null check (length(btrim(title)) between 1 and 120),
  status text not null default 'todo' check (status in ('draft', 'todo', 'filmed', 'posted')),
  platform text check (platform in ('YouTube Shorts', 'Instagram Reels', 'TikTok')),
  purpose text check (purpose in ('reach', 'trust', 'connect', 'convert')),
  -- A day without a time is that day wherever the creator is. With a time it is
  -- one moment, so the zone it was meant in is kept next to it.
  post_day date,
  post_time time(0),
  time_zone text check (time_zone ~ '^[A-Za-z][A-Za-z0-9_+/-]{0,63}$'),
  film_day date,
  film_minutes smallint check (film_minutes between 5 and 600),
  notes text not null default '' check (length(notes) <= 2000),
  -- First line, shots and what is missing, when it came from an idea.
  idea jsonb check (jsonb_typeof(idea) = 'object' and length(idea::text) <= 12000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (post_time is null or post_day is not null),
  check ((post_time is null) = (time_zone is null)),
  unique (user_id, client_id),
  foreign key (project_id, user_id)
    references public.projects (id, user_id) on delete set null (project_id),
  foreign key (script_id, user_id)
    references public.scripts (id, user_id) on delete set null (script_id)
);
create index calendar_entries_days on public.calendar_entries (user_id, post_day);
create index calendar_entries_project on public.calendar_entries (project_id, user_id);
create index calendar_entries_script on public.calendar_entries (script_id, user_id);

-- Titles, captions, slides and short scripts for each platform. One row per
-- source: a script of the account, or a transcript that was pasted in.
create table public.publish_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  client_id text not null default gen_random_uuid()::text check (length(client_id) between 1 and 80),
  script_id uuid unique,
  title text not null default '' check (length(title) <= 120),
  language text not null default 'English' check (language in ('English', 'Hinglish', 'Hindi')),
  transcript text not null default '' check (length(transcript) <= 12000),
  -- A list with one version per platform.
  versions jsonb not null default '[]' check (
    case when jsonb_typeof(versions) = 'array'
      then jsonb_array_length(versions) <= 3 and length(versions::text) <= 120000
      else false end
  ),
  -- Works as on scripts: a save names the revision it started from.
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Always made from something: either a script or a transcript.
  check ((script_id is null) = (btrim(transcript) <> '')),
  unique (user_id, client_id),
  foreign key (script_id, user_id)
    references public.scripts (id, user_id) on delete cascade
);
create index publish_sets_recent on public.publish_sets (user_id, updated_at desc);

-- The time zone of the calendar. Null follows the device.
alter table public.user_preferences add column time_zone text
  check (time_zone ~ '^[A-Za-z][A-Za-z0-9_+/-]{0,63}$');

create trigger calendar_entries_updated_at before update on public.calendar_entries
  for each row execute function private.set_updated_at();
create trigger calendar_entries_limit before insert on public.calendar_entries
  for each row execute function private.limit_rows('3000');
create trigger publish_sets_updated_at before update on public.publish_sets
  for each row execute function private.set_updated_at();
create trigger publish_sets_limit before insert on public.publish_sets
  for each row execute function private.limit_rows('1000');
create trigger publish_sets_revision before insert or update on public.publish_sets
  for each row execute function private.count_revision();

-- Access ----------------------------------------------------------------------

alter table public.calendar_entries enable row level security;
alter table public.publish_sets enable row level security;
revoke all on public.calendar_entries, public.publish_sets from anon, authenticated;
grant select, insert, update, delete
  on public.calendar_entries, public.publish_sets to authenticated;

create policy "Read own calendar" on public.calendar_entries
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Create own calendar" on public.calendar_entries
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Change own calendar" on public.calendar_entries
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Delete own calendar" on public.calendar_entries
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Read own posts" on public.publish_sets
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Create own posts" on public.publish_sets
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Change own posts" on public.publish_sets
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Delete own posts" on public.publish_sets
  for delete to authenticated using ((select auth.uid()) = user_id);
