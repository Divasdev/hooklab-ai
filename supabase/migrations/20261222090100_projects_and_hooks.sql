-- What a creator makes: projects, the hooks in them, saved hooks and history.
--
-- A row that points at another row names the owner as well (project_id and
-- user_id together). A made-up or stolen id therefore fails the foreign key,
-- exactly as an id that does not exist would.

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  creator_profile_id uuid,
  title text not null check (length(btrim(title)) between 1 and 120),
  description text not null default '' check (length(description) <= 500),
  platform text not null check (platform in ('YouTube Shorts', 'Instagram Reels', 'TikTok')),
  content_type text not null default 'talking_head' check (content_type in (
    'talking_head', 'voiceover', 'tutorial', 'vlog', 'skit', 'demo', 'text_on_screen'
  )),
  status text not null default 'idea' check (status in (
    'idea', 'in_progress', 'ready_to_record', 'recorded', 'published'
  )),
  original_idea text not null default '' check (length(original_idea) <= 3000),
  notes text not null default '' check (length(notes) <= 5000),
  is_favorite boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (creator_profile_id, user_id)
    references public.creator_profiles (id, user_id)
    on delete set null (creator_profile_id)
);
create index projects_recent on public.projects (user_id, updated_at desc);
create index projects_creator_profile on public.projects (creator_profile_id, user_id);

create table public.project_hooks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null,
  hook_text text not null check (length(btrim(hook_text)) between 1 and 3000),
  -- Saving the same line twice keeps one copy.
  text_hash text generated always as (md5(hook_text)) stored,
  framework text not null default '' check (length(framework) <= 80),
  platform text not null check (platform in ('YouTube Shorts', 'Instagram Reels', 'TikTok')),
  language text check (language in ('English', 'Hinglish', 'Hindi')),
  scores jsonb check (scores is null or (jsonb_typeof(scores) = 'object' and length(scores::text) <= 1000)),
  reasoning text not null default '' check (length(reasoning) <= 1000),
  on_screen_text text not null default '' check (length(on_screen_text) <= 300),
  visual_direction text not null default '' check (length(visual_direction) <= 600),
  hook_window smallint check (hook_window in (5, 8)),
  is_selected boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (project_id, user_id)
    references public.projects (id, user_id) on delete cascade,
  unique (project_id, text_hash)
);
-- A project has at most one final hook.
create unique index project_hooks_one_selected
  on public.project_hooks (project_id) where is_selected;
create index project_hooks_owner on public.project_hooks (user_id, project_id);

create table public.saved_hooks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  hook_text text not null check (length(btrim(hook_text)) between 1 and 3000),
  text_hash text generated always as (md5(hook_text)) stored,
  framework text not null default '' check (length(framework) <= 80),
  platform text not null check (platform in ('YouTube Shorts', 'Instagram Reels', 'TikTok')),
  labels text not null default '' check (length(labels) <= 120),
  metadata jsonb not null default '{}' check (
    jsonb_typeof(metadata) = 'object' and length(metadata::text) <= 4000
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Makes importing the same hooks again a no-op.
  unique (user_id, platform, text_hash)
);
create index saved_hooks_recent on public.saved_hooks (user_id, created_at desc);

create table public.generation_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The id the browser gave this run, so importing it again is a no-op.
  client_id text not null default gen_random_uuid()::text check (length(client_id) between 1 and 80),
  project_id uuid,
  mode text not null check (mode in ('generate', 'roast', 'compare')),
  input_data jsonb not null check (
    jsonb_typeof(input_data) = 'object' and length(input_data::text) <= 20000
  ),
  result_data jsonb not null check (
    jsonb_typeof(result_data) = 'object' and length(result_data::text) <= 100000
  ),
  created_at timestamptz not null default now(),
  unique (user_id, client_id),
  foreign key (project_id, user_id)
    references public.projects (id, user_id) on delete set null (project_id)
);
create index generation_history_recent
  on public.generation_history (user_id, created_at desc);
create index generation_history_project
  on public.generation_history (project_id, user_id);

create trigger projects_updated_at before update on public.projects
  for each row execute function private.set_updated_at();
create trigger projects_limit before insert on public.projects
  for each row execute function private.limit_rows('1000');
create trigger project_hooks_updated_at before update on public.project_hooks
  for each row execute function private.set_updated_at();
create trigger project_hooks_limit before insert on public.project_hooks
  for each row execute function private.limit_rows('10000');
create trigger saved_hooks_updated_at before update on public.saved_hooks
  for each row execute function private.set_updated_at();
create trigger saved_hooks_limit before insert on public.saved_hooks
  for each row execute function private.limit_rows('1000');

-- Adding, choosing or removing a hook is work on the project.
create function private.touch_project() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.projects set updated_at = now()
    where id = coalesce(new.project_id, old.project_id);
  return null;
end;
$$;
create trigger project_hooks_touch_project
  after insert or update or delete on public.project_hooks
  for each row execute function private.touch_project();

-- Keeps the newest 500 runs of the account that just added one.
create function private.trim_history() returns trigger
language plpgsql set search_path = '' as $$
begin
  delete from public.generation_history
    where user_id = (select auth.uid())
      and id in (
        select id from public.generation_history
        where user_id = (select auth.uid())
        order by created_at desc, id
        offset 500
      );
  return null;
end;
$$;
create trigger generation_history_trim after insert on public.generation_history
  for each statement execute function private.trim_history();

-- Access ----------------------------------------------------------------------

alter table public.projects enable row level security;
alter table public.project_hooks enable row level security;
alter table public.saved_hooks enable row level security;
alter table public.generation_history enable row level security;

revoke all on public.projects, public.project_hooks, public.saved_hooks,
  public.generation_history from anon, authenticated;
grant select, insert, update, delete
  on public.projects, public.project_hooks, public.saved_hooks to authenticated;
-- History records what happened, so it can be added and deleted, not edited.
grant select, insert, delete on public.generation_history to authenticated;

create policy "Read own projects" on public.projects
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Create own projects" on public.projects
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Change own projects" on public.projects
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Delete own projects" on public.projects
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Read own project hooks" on public.project_hooks
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Create own project hooks" on public.project_hooks
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Change own project hooks" on public.project_hooks
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Delete own project hooks" on public.project_hooks
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Read own saved hooks" on public.saved_hooks
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Create own saved hooks" on public.saved_hooks
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Change own saved hooks" on public.saved_hooks
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Delete own saved hooks" on public.saved_hooks
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Read own history" on public.generation_history
  for select to authenticated using ((select auth.uid()) = user_id);
-- Turning history off is enforced here, so a forgotten tab cannot keep saving.
create policy "Add own history unless switched off" on public.generation_history
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and coalesce(
      (select p.save_history from public.user_preferences p
        where p.user_id = (select auth.uid())),
      true
    )
  );
create policy "Delete own history" on public.generation_history
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Steps that must happen together ---------------------------------------------

-- Both run with the caller's own rights, so row level security still applies.

-- Makes one hook the final one, or none when target_hook is null.
create function public.select_project_hook(target_project uuid, target_hook uuid default null)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  update public.project_hooks set is_selected = false
    where project_id = target_project and is_selected
      and id is distinct from target_hook;
  if target_hook is not null then
    update public.project_hooks set is_selected = true
      where project_id = target_project and id = target_hook;
    if not found then
      raise exception 'hook_not_found' using errcode = 'P0001';
    end if;
  end if;
end;
$$;

-- Copies a project with its hooks. The copy starts again at "idea".
create function public.duplicate_project(source_project uuid)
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
  return copy_id;
end;
$$;

revoke all on function public.select_project_hook(uuid, uuid) from public, anon;
revoke all on function public.duplicate_project(uuid) from public, anon;
grant execute on function public.select_project_hook(uuid, uuid) to authenticated;
grant execute on function public.duplicate_project(uuid) to authenticated;
