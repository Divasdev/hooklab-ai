-- How a script is filmed: the plan (shots, kit, checklist) and what has happened
-- so far (takes, finished items). One row per script. Everything about a scene is
-- stored under the scene's id, so moving or rewriting scenes keeps it in place.

create table public.script_productions (
  script_id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plan jsonb not null default '{}' check (
    jsonb_typeof(plan) = 'object' and length(plan::text) <= 240000
  ),
  progress jsonb not null default '{}' check (
    jsonb_typeof(progress) = 'object' and length(progress::text) <= 160000
  ),
  -- Works as on scripts: a save names the revision it started from.
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (script_id, user_id)
    references public.scripts (id, user_id) on delete cascade
);
create index script_productions_owner on public.script_productions (user_id, updated_at desc);

create trigger script_productions_updated_at before update on public.script_productions
  for each row execute function private.set_updated_at();
create trigger script_productions_revision before insert or update on public.script_productions
  for each row execute function private.count_revision();

-- Filming is work on the project, but it must not look like a new script text.
create function private.touch_script_project() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.projects set updated_at = now()
    where id = (select project_id from public.scripts where id = new.script_id);
  return null;
end;
$$;
create trigger script_productions_touch_project
  after insert or update on public.script_productions
  for each row execute function private.touch_script_project();

-- Access ----------------------------------------------------------------------

alter table public.script_productions enable row level security;
revoke all on public.script_productions from anon, authenticated;
-- It goes when its script goes, so nobody deletes it by itself.
grant select, insert, update on public.script_productions to authenticated;

create policy "Read own productions" on public.script_productions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Create own productions" on public.script_productions
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Change own productions" on public.script_productions
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- A copied project brings its shot plan along too, but nothing that was filmed.
create or replace function public.duplicate_project(source_project uuid)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  copy_id uuid;
  source record;
  script_copy uuid;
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
  for source in
    select * from public.scripts where project_id = source_project order by created_at, id
  loop
    insert into public.scripts
        (project_id, title, platform, language, target_seconds, brief, scenes, created_at)
      values (copy_id, source.title, source.platform, source.language,
              source.target_seconds, source.brief, source.scenes, source.created_at)
      returning id into script_copy;
    insert into public.script_productions (script_id, plan)
      select script_copy, plan from public.script_productions
      where script_id = source.id;
  end loop;
  return copy_id;
end;
$$;
