-- Accounts: who someone is, what they make and how they like the app set up.
--
-- Every table here belongs to one account. Row level security decides that, not
-- the app: the app never sends a user id, it comes from the signed-in session.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create function private.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Stops one account from filling the database. The limit is the trigger's
-- argument and is far above what a creator needs.
create function private.limit_rows() returns trigger
language plpgsql set search_path = '' as $$
declare
  existing bigint;
begin
  execute format('select count(*) from %I.%I where user_id = $1',
                 tg_table_schema, tg_table_name)
    into existing using new.user_id;
  if existing >= tg_argv[0]::bigint then
    raise exception 'row_limit: % holds at most % rows per account',
      tg_table_name, tg_argv[0] using errcode = 'P0001';
  end if;
  return new;
end;
$$;

-- Account ---------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (length(full_name) <= 80),
  -- Not shown yet; kept unique from the start so public names stay possible.
  username text check (username ~ '^[a-z0-9_]{3,30}$'),
  -- A file in the private "avatars" bucket, always inside the owner's folder.
  avatar_path text check (
    avatar_path is null
    or (length(avatar_path) <= 200 and starts_with(avatar_path, id::text || '/'))
  ),
  onboarding_completed boolean not null default false,
  onboarding_step smallint not null default 1 check (onboarding_step between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index profiles_username_key on public.profiles (username);

-- Creator DNA -----------------------------------------------------------------

create table public.creator_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- One primary profile per account today; more can be added without a change
  -- to this table.
  is_primary boolean not null default true,

  creator_name text not null default '' check (length(creator_name) <= 80),
  bio text not null default '' check (length(bio) <= 300),
  creator_type text check (creator_type in (
    'travel', 'food', 'fitness', 'education', 'finance', 'tech', 'beauty',
    'gaming', 'comedy', 'family', 'business', 'lifestyle', 'other'
  )),
  niche text not null default '' check (length(niche) <= 60),
  sub_niches text[] not null default '{}' check (
    cardinality(sub_niches) <= 8
    and array_position(sub_niches, null) is null
    and length(array_to_string(sub_niches, '')) <= 480
  ),

  target_audience text not null default '' check (length(target_audience) <= 200),
  audience_level text check (audience_level in ('beginner', 'intermediate', 'advanced', 'mixed')),
  audience_interests text[] not null default '{}' check (
    cardinality(audience_interests) <= 8
    and array_position(audience_interests, null) is null
    and length(array_to_string(audience_interests, '')) <= 480
  ),
  audience_problems text not null default '' check (length(audience_problems) <= 400),

  preferred_platforms text[] not null default '{}' check (
    preferred_platforms <@ array['YouTube Shorts', 'Instagram Reels', 'TikTok']
    and cardinality(preferred_platforms) <= 3
  ),
  preferred_languages text[] not null default '{}' check (
    preferred_languages <@ array['English', 'Hinglish', 'Hindi']
    and cardinality(preferred_languages) <= 3
  ),
  preferred_hook_duration smallint check (preferred_hook_duration in (5, 8)),
  content_pillars text[] not null default '{}' check (
    cardinality(content_pillars) <= 6
    and array_position(content_pillars, null) is null
    and length(array_to_string(content_pillars, '')) <= 360
  ),
  content_format text check (content_format in (
    'talking_head', 'voiceover', 'tutorial', 'vlog', 'skit', 'demo', 'text_on_screen'
  )),

  preferred_tone text check (preferred_tone in ('Punchy', 'Clean', 'Controversial', 'Story')),
  personality text[] not null default '{}' check (
    personality <@ array[
      'educational', 'funny', 'professional', 'conversational', 'bold',
      'emotional', 'sarcastic', 'motivational', 'storytelling', 'direct'
    ]
    and cardinality(personality) <= 10
  ),
  writing_style text not null default '' check (length(writing_style) <= 400),
  content_goals text[] not null default '{}' check (
    content_goals <@ array[
      'reach', 'authority', 'community', 'leads', 'products', 'educate', 'brand'
    ]
    and cardinality(content_goals) <= 7
  ),

  common_phrases text[] not null default '{}' check (
    cardinality(common_phrases) <= 8
    and array_position(common_phrases, null) is null
    and length(array_to_string(common_phrases, '')) <= 480
  ),
  words_to_avoid text[] not null default '{}' check (
    cardinality(words_to_avoid) <= 15
    and array_position(words_to_avoid, null) is null
    and length(array_to_string(words_to_avoid, '')) <= 600
  ),
  -- {"hooks": ["..."], "scripts": ["..."]}
  example_content jsonb not null default '{"hooks": [], "scripts": []}' check (
    jsonb_typeof(example_content) = 'object'
    and length(example_content::text) <= 12000
  ),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Lets a project point at a profile and its owner together.
  unique (id, user_id)
);
create unique index creator_profiles_one_primary
  on public.creator_profiles (user_id) where is_primary;
create index creator_profiles_user on public.creator_profiles (user_id);

-- Preferences -----------------------------------------------------------------

create table public.user_preferences (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  theme text not null default 'default' check (theme in ('default', 'night')),
  -- Null means "use what Creator DNA says".
  default_platform text check (default_platform in ('YouTube Shorts', 'Instagram Reels', 'TikTok')),
  default_language text check (default_language in ('English', 'Hinglish', 'Hindi')),
  default_hook_window smallint check (default_hook_window in (5, 8)),
  save_history boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();
create trigger creator_profiles_updated_at before update on public.creator_profiles
  for each row execute function private.set_updated_at();
create trigger creator_profiles_limit before insert on public.creator_profiles
  for each row execute function private.limit_rows('10');
create trigger user_preferences_updated_at before update on public.user_preferences
  for each row execute function private.set_updated_at();

-- Access ----------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.creator_profiles enable row level security;
alter table public.user_preferences enable row level security;

revoke all on public.profiles, public.creator_profiles, public.user_preferences
  from anon, authenticated;
-- An account's own row goes away with the account, so it cannot be deleted here.
grant select, insert, update on public.profiles, public.user_preferences to authenticated;
grant select, insert, update, delete on public.creator_profiles to authenticated;

create policy "Read own profile" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "Create own profile" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
create policy "Change own profile" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create policy "Read own creator profiles" on public.creator_profiles
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Create own creator profiles" on public.creator_profiles
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Change own creator profiles" on public.creator_profiles
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Delete own creator profiles" on public.creator_profiles
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Read own preferences" on public.user_preferences
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Create own preferences" on public.user_preferences
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Change own preferences" on public.user_preferences
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- New accounts ----------------------------------------------------------------

-- Runs as the owner because the new person has no session yet. It lives in a
-- schema the API cannot reach, and nobody may call it directly.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  given_name text := left(btrim(coalesce(
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name',
    ''
  )), 80);
begin
  insert into public.profiles (id, full_name)
    values (new.id, given_name) on conflict do nothing;
  insert into public.creator_profiles (user_id, creator_name)
    values (new.id, given_name) on conflict do nothing;
  insert into public.user_preferences (user_id)
    values (new.id) on conflict do nothing;
  return new;
end;
$$;
revoke all on function private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- People who signed up before this migration.
insert into public.profiles (id, full_name)
  select id, left(btrim(coalesce(raw_user_meta_data ->> 'full_name', raw_user_meta_data ->> 'name', '')), 80)
  from auth.users
  on conflict do nothing;
insert into public.creator_profiles (user_id, creator_name)
  select id, full_name from public.profiles
  on conflict do nothing;
insert into public.user_preferences (user_id)
  select id from public.profiles
  on conflict do nothing;
