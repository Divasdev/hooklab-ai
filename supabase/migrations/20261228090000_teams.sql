-- Teams: optional workspaces that several people share.
--
-- Every record has exactly one owner. It belongs to a person (user_id is set,
-- team_id is null) or to a team (team_id is set, user_id is null), never both.
-- That keeps the rules for personal work exactly as they were: they compare
-- user_id, which a team's record doesn't have. It also means that nobody's
-- account "holds" team work: someone can leave, be removed or delete their
-- account and the work stays, while they lose access with their membership.

-- Roles -----------------------------------------------------------------------

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.team_members (
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'editor', 'viewer')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (team_id, user_id)
);
create index team_members_user on public.team_members (user_id);
create unique index team_members_one_owner
  on public.team_members (team_id) where role = 'owner';

create trigger teams_updated_at before update on public.teams
  for each row execute function private.set_updated_at();
create trigger team_members_updated_at before update on public.team_members
  for each row execute function private.set_updated_at();

create function private.role_rank(role text) returns integer
language sql immutable set search_path = '' as $$
  select case role
    when 'viewer' then 1 when 'editor' then 2 when 'admin' then 3 when 'owner' then 4
  end;
$$;

-- What the signed-in person may do in a team: viewer < editor < admin < owner.
-- Runs as the owner because it is what the rules on team_members ask themselves.
create function private.has_team_role(team uuid, minimum text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.team_members m
    where m.team_id = team and m.user_id = (select auth.uid())
      and private.role_rank(m.role) >= private.role_rank(minimum)
  );
$$;

-- The same question for a whole list. The rules below ask it once per request
-- and not once per row, which also lets them use an index.
create function private.my_teams(minimum text) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(m.team_id), '{}') from public.team_members m
  where m.user_id = (select auth.uid())
    and private.role_rank(m.role) >= private.role_rank(minimum);
$$;

revoke all on function private.role_rank(text), private.has_team_role(uuid, text),
  private.my_teams(text) from public, anon, authenticated;
grant execute on function private.has_team_role(uuid, text), private.my_teams(text)
  to authenticated;

-- Records of a team -------------------------------------------------------------

-- Before the other triggers (they run by name), so the limits see the owner.
create function private.set_owner() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.team_id is not null then
    new.user_id := null;
  end if;
  return new;
end;
$$;

-- Nothing changes hands by editing a field. Work goes to a team or comes back
-- through copy_project, which someone has to choose.
create function private.keep_owner() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'owner_is_fixed' using errcode = '42501';
end;
$$;

-- Runs with the rights of whoever adds the row, so it only counts what they can
-- see: an outsider can't learn from it how much a team has.
create function private.limit_team_rows() returns trigger
language plpgsql set search_path = '' as $$
declare
  existing bigint;
begin
  execute format('select count(*) from %I.%I where team_id = $1',
                 tg_table_schema, tg_table_name)
    into existing using new.team_id;
  if existing >= tg_argv[0]::bigint then
    raise exception 'row_limit: % holds at most % rows per team',
      tg_table_name, tg_argv[0] using errcode = 'P0001';
  end if;
  return new;
end;
$$;

-- Lets a table that belongs to a person hold a team's rows too: everyone in the
-- team reads them, "writer" and up add and change them, "remover" and up delete
-- them. The personal rules of the table are neither changed nor dropped. Only
-- for migrations; a later table can use it as well.
create procedure private.share_with_teams(
  shared text, most integer, writer text default 'editor', remover text default 'editor'
)
language plpgsql set search_path = '' as $$
begin
  execute format('alter table public.%I
      alter column user_id drop not null,
      add column team_id uuid references public.teams (id) on delete cascade,
      add constraint %I check ((user_id is null) <> (team_id is null))',
    shared, shared || '_one_owner');
  execute format('create trigger aa_set_owner before insert on public.%I
      for each row execute function private.set_owner()', shared);
  execute format('create trigger aa_keep_owner before update on public.%I for each row
      when (old.team_id is distinct from new.team_id or old.user_id is distinct from new.user_id)
      execute function private.keep_owner()', shared);
  execute format('create trigger %I before insert on public.%I for each row
      when (new.team_id is not null) execute function private.limit_team_rows(%L)',
    shared || '_team_limit', shared, most);
  execute format('create policy "Team reads" on public.%I for select to authenticated
      using (team_id = any ((select private.my_teams(''viewer''))::uuid[]))', shared);
  execute format('create policy "Team adds" on public.%I for insert to authenticated
      with check (team_id = any ((select private.my_teams(%L))::uuid[]))', shared, writer);
  execute format('create policy "Team changes" on public.%I for update to authenticated
      using (team_id = any ((select private.my_teams(%L))::uuid[]))
      with check (team_id = any ((select private.my_teams(%L))::uuid[]))',
    shared, writer, writer);
  execute format('create policy "Team deletes" on public.%I for delete to authenticated
      using (team_id = any ((select private.my_teams(%L))::uuid[]))', shared, remover);
end;
$$;
revoke all on procedure private.share_with_teams(text, integer, text, text)
  from public, anon, authenticated;

call private.share_with_teams('creator_profiles', 30, 'admin', 'admin');
-- A whole project leaves the team only through an admin.
call private.share_with_teams('projects', 3000, 'editor', 'admin');
call private.share_with_teams('project_hooks', 30000);
call private.share_with_teams('saved_ideas', 3000);
call private.share_with_teams('scripts', 3000);
call private.share_with_teams('script_versions', 60000);
call private.share_with_teams('script_productions', 3000);
call private.share_with_teams('calendar_entries', 9000);
call private.share_with_teams('publish_sets', 3000);
call private.share_with_teams('research_sources', 9000);

-- A row and what it points at have the same owner. The keys from the earlier
-- files say that for a person; with user_id null they don't apply, and these do.
alter table public.creator_profiles
  add constraint creator_profiles_team_key unique (id, team_id),
  -- "Primary" is a person's own profile.
  add constraint creator_profiles_team_not_primary check (team_id is null or not is_primary);
alter table public.projects
  add constraint projects_team_key unique (id, team_id),
  add constraint projects_team_origin unique (team_id, origin_id),
  add constraint projects_team_creator foreign key (creator_profile_id, team_id)
    references public.creator_profiles (id, team_id) on delete set null (creator_profile_id);
alter table public.scripts
  add constraint scripts_team_key unique (id, team_id),
  add constraint scripts_team_client unique (team_id, client_id),
  add constraint scripts_team_project foreign key (project_id, team_id)
    references public.projects (id, team_id) on delete set null (project_id),
  -- What an approval belongs to: the words, not settings or the project.
  add column text_hash text not null
    generated always as (md5(title || chr(10) || scenes::text)) stored;
alter table public.project_hooks
  add constraint project_hooks_team_project foreign key (project_id, team_id)
    references public.projects (id, team_id) on delete cascade;
alter table public.saved_ideas
  add constraint saved_ideas_team_client unique (team_id, client_id),
  add constraint saved_ideas_team_project foreign key (project_id, team_id)
    references public.projects (id, team_id) on delete set null (project_id);
alter table public.script_versions
  add constraint script_versions_team_script foreign key (script_id, team_id)
    references public.scripts (id, team_id) on delete cascade;
alter table public.script_productions
  add constraint script_productions_team_script foreign key (script_id, team_id)
    references public.scripts (id, team_id) on delete cascade;
alter table public.calendar_entries
  add constraint calendar_entries_team_client unique (team_id, client_id),
  add constraint calendar_entries_team_project foreign key (project_id, team_id)
    references public.projects (id, team_id) on delete set null (project_id),
  add constraint calendar_entries_team_script foreign key (script_id, team_id)
    references public.scripts (id, team_id) on delete set null (script_id);
alter table public.publish_sets
  add constraint publish_sets_team_client unique (team_id, client_id),
  add constraint publish_sets_team_script foreign key (script_id, team_id)
    references public.scripts (id, team_id) on delete cascade;
alter table public.research_sources
  add constraint research_sources_team_client unique (team_id, client_id),
  add constraint research_sources_team_project foreign key (project_id, team_id)
    references public.projects (id, team_id) on delete cascade,
  add constraint research_sources_team_script foreign key (script_id, team_id)
    references public.scripts (id, team_id) on delete cascade;

create index creator_profiles_team on public.creator_profiles (team_id) where team_id is not null;
create index projects_team_recent on public.projects (team_id, updated_at desc) where team_id is not null;
create index project_hooks_team on public.project_hooks (team_id, project_id) where team_id is not null;
create index saved_ideas_team on public.saved_ideas (team_id, created_at desc) where team_id is not null;
create index scripts_team_recent on public.scripts (team_id, updated_at desc) where team_id is not null;
create index script_versions_team on public.script_versions (team_id, script_id) where team_id is not null;
create index script_productions_team on public.script_productions (team_id) where team_id is not null;
create index calendar_entries_team on public.calendar_entries (team_id, post_day) where team_id is not null;
create index publish_sets_team on public.publish_sets (team_id, updated_at desc) where team_id is not null;
create index research_sources_team on public.research_sources (team_id, created_at desc) where team_id is not null;

-- A team always has a creator to write for.
create function private.keep_one_team_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.teams t where t.id = old.team_id)
    and not exists (select 1 from public.creator_profiles c
                    where c.team_id = old.team_id and c.id <> old.id) then
    raise exception 'last_profile' using errcode = 'P0001';
  end if;
  return old;
end;
$$;
create trigger creator_profiles_keep_one before delete on public.creator_profiles
  for each row when (old.team_id is not null)
  execute function private.keep_one_team_profile();

-- Working together --------------------------------------------------------------

create table public.team_invitations (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  email text not null check (email = lower(email) and length(email) between 3 and 254),
  role text not null check (role in ('admin', 'editor', 'viewer')),
  -- The link holds the token; only its hash is kept.
  token_hash text not null unique,
  invited_by uuid references auth.users (id) on delete set null,
  mails_sent smallint not null default 0,
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index team_invitations_team on public.team_invitations (team_id, created_at desc);
create index team_invitations_inviter on public.team_invitations (invited_by);

-- A link for one client: one project or one script of the team.
create table public.review_links (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  project_id uuid,
  script_id uuid,
  token_hash text not null unique,
  client_name text not null check (length(btrim(client_name)) between 1 and 60),
  can_comment boolean not null default true,
  can_approve boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_opened_at timestamptz,
  created_at timestamptz not null default now(),
  check ((project_id is null) <> (script_id is null)),
  unique (id, team_id),
  foreign key (project_id, team_id) references public.projects (id, team_id) on delete cascade,
  foreign key (script_id, team_id) references public.scripts (id, team_id) on delete cascade
);
create index review_links_team on public.review_links (team_id, created_at desc);
create index review_links_project on public.review_links (project_id, team_id);
create index review_links_script on public.review_links (script_id, team_id);
create index review_links_creator on public.review_links (created_by);

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  project_id uuid not null,
  title text not null check (length(btrim(title)) between 1 and 200),
  assignee_id uuid,
  due_day date,
  done_at timestamptz,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (project_id, team_id) references public.projects (id, team_id) on delete cascade,
  -- Only people of the team, and nobody any more once they have left it.
  foreign key (team_id, assignee_id) references public.team_members (team_id, user_id)
    on delete set null (assignee_id)
);
create index assignments_project on public.assignments (project_id, team_id);
create index assignments_open on public.assignments (team_id, assignee_id) where done_at is null;
create index assignments_creator on public.assignments (created_by);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  project_id uuid,
  script_id uuid,
  scene_id text check (length(scene_id) between 1 and 80),
  body text not null check (length(btrim(body)) between 1 and 2000),
  -- Someone of the team, or a client who gave this name on their link.
  author_id uuid default auth.uid() references auth.users (id) on delete set null,
  guest_name text check (length(btrim(guest_name)) between 1 and 60),
  -- Set for what is said on a client's link. The client sees these, and no others.
  link_id uuid,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  check ((project_id is null) <> (script_id is null)),
  check (scene_id is null or script_id is not null),
  foreign key (project_id, team_id) references public.projects (id, team_id) on delete cascade,
  foreign key (script_id, team_id) references public.scripts (id, team_id) on delete cascade,
  foreign key (link_id, team_id) references public.review_links (id, team_id) on delete cascade
);
create index comments_project on public.comments (project_id, created_at);
create index comments_script on public.comments (script_id, created_at);
create index comments_link on public.comments (link_id, created_at);
create index comments_author on public.comments (author_id);
create index comments_team on public.comments (team_id);

-- A request for a review, and what was decided about which text.
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  script_id uuid not null,
  status text not null default 'waiting' check (status in ('waiting', 'approved', 'changes')),
  -- The text this is about. A different scripts.text_hash means out of date.
  text_hash text not null,
  content jsonb not null check (jsonb_typeof(content) = 'object'),
  note text not null default '' check (length(note) <= 1000),
  asked_by uuid references auth.users (id) on delete set null,
  asked_note text not null default '' check (length(asked_note) <= 1000),
  decided_by uuid references auth.users (id) on delete set null,
  guest_name text check (length(btrim(guest_name)) between 1 and 60),
  link_id uuid,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  check ((status = 'waiting') = (decided_at is null)),
  foreign key (script_id, team_id) references public.scripts (id, team_id) on delete cascade,
  foreign key (link_id, team_id) references public.review_links (id, team_id)
    on delete set null (link_id)
);
create unique index reviews_one_waiting on public.reviews (script_id) where status = 'waiting';
create index reviews_script on public.reviews (script_id, created_at desc);
create index reviews_team on public.reviews (team_id, created_at desc);
create index reviews_asked on public.reviews (asked_by);
create index reviews_decided on public.reviews (decided_by);

-- What happened, written by the database itself.
create table public.team_activity (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  project_id uuid references public.projects (id) on delete cascade,
  script_id uuid references public.scripts (id) on delete set null,
  actor_id uuid references auth.users (id) on delete set null,
  kind text not null,
  -- Names as they were: a title, a role, a client. Never what was written.
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index team_activity_recent on public.team_activity (team_id, created_at desc);
create index team_activity_project on public.team_activity (project_id, created_at desc);
create index team_activity_script on public.team_activity (script_id);
create index team_activity_actor on public.team_activity (actor_id);

create trigger assignments_updated_at before update on public.assignments
  for each row execute function private.set_updated_at();
create trigger assignments_limit before insert on public.assignments
  for each row execute function private.limit_team_rows('10000');
create trigger comments_limit before insert on public.comments
  for each row execute function private.limit_team_rows('30000');

-- Work is given to people who can do it. A viewer only looks and comments.
create function private.check_assignee() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.assignee_id is not null and not exists (
    select 1 from public.team_members m
    where m.team_id = new.team_id and m.user_id = new.assignee_id
      and private.role_rank(m.role) >= private.role_rank('editor')
  ) then
    raise exception 'assignee_not_found' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger assignments_assignee before insert or update of assignee_id
  on public.assignments for each row execute function private.check_assignee();

-- Access ------------------------------------------------------------------------

alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.team_invitations enable row level security;
alter table public.review_links enable row level security;
alter table public.assignments enable row level security;
alter table public.comments enable row level security;
alter table public.reviews enable row level security;
alter table public.team_activity enable row level security;

revoke all on public.teams, public.team_members, public.team_invitations,
  public.review_links, public.assignments, public.comments, public.reviews,
  public.team_activity from anon, authenticated;

-- Where a column is missing from a grant, nobody can name it: who wrote a
-- comment, who made an assignment and the hash of a link are not up to the app.
grant select, delete, update (name) on public.teams to authenticated;
grant select on public.team_members, public.reviews, public.team_activity to authenticated;
grant select (id, team_id, email, role, invited_by, mails_sent, expires_at,
    accepted_at, revoked_at, created_at)
  on public.team_invitations to authenticated;
grant select (id, team_id, project_id, script_id, client_name, can_comment,
    can_approve, created_by, expires_at, revoked_at, last_opened_at, created_at)
  on public.review_links to authenticated;
grant select, delete,
    insert (team_id, project_id, title, assignee_id, due_day),
    update (title, assignee_id, due_day, done_at)
  on public.assignments to authenticated;
grant select, delete,
    insert (team_id, project_id, script_id, scene_id, body, link_id),
    update (resolved_at)
  on public.comments to authenticated;

create policy "Members see the team" on public.teams for select to authenticated
  using (id = any ((select private.my_teams('viewer'))::uuid[]));
create policy "Admins rename the team" on public.teams for update to authenticated
  using (private.has_team_role(id, 'admin')) with check (private.has_team_role(id, 'admin'));
create policy "The owner deletes the team" on public.teams for delete to authenticated
  using (private.has_team_role(id, 'owner'));

-- Joining, roles and leaving go through the functions below.
create policy "Members see who is in the team" on public.team_members
  for select to authenticated
  using (team_id = any ((select private.my_teams('viewer'))::uuid[]));
create policy "Admins see invitations" on public.team_invitations
  for select to authenticated
  using (team_id = any ((select private.my_teams('admin'))::uuid[]));
create policy "Admins see client links" on public.review_links
  for select to authenticated
  using (team_id = any ((select private.my_teams('admin'))::uuid[]));

create policy "Team reads" on public.assignments for select to authenticated
  using (team_id = any ((select private.my_teams('viewer'))::uuid[]));
create policy "Editors assign" on public.assignments for insert to authenticated
  with check (team_id = any ((select private.my_teams('editor'))::uuid[]));
create policy "Editors change assignments" on public.assignments for update to authenticated
  using (team_id = any ((select private.my_teams('editor'))::uuid[]))
  with check (team_id = any ((select private.my_teams('editor'))::uuid[]));
create policy "Editors remove assignments" on public.assignments for delete to authenticated
  using (team_id = any ((select private.my_teams('editor'))::uuid[]));

create policy "Team reads" on public.comments for select to authenticated
  using (team_id = any ((select private.my_teams('viewer'))::uuid[]));
-- An answer on a client's link goes outside the team, so it needs an editor.
create policy "Everyone in the team comments" on public.comments for insert to authenticated
  with check (team_id = any ((select private.my_teams(
    case when link_id is null then 'viewer' else 'editor' end))::uuid[]));
create policy "Editors settle comments" on public.comments for update to authenticated
  using (team_id = any ((select private.my_teams('editor'))::uuid[]))
  with check (team_id = any ((select private.my_teams('editor'))::uuid[]));
create policy "Delete own comments, or any as an admin" on public.comments
  for delete to authenticated using (
    (author_id = (select auth.uid()) and team_id = any ((select private.my_teams('viewer'))::uuid[]))
    or team_id = any ((select private.my_teams('admin'))::uuid[]));

create policy "Team reads" on public.reviews for select to authenticated
  using (team_id = any ((select private.my_teams('viewer'))::uuid[]));
create policy "Team reads" on public.team_activity for select to authenticated
  using (team_id = any ((select private.my_teams('viewer'))::uuid[]));

-- Activity ------------------------------------------------------------------------

create function private.log_activity(
  in_team uuid, on_project uuid, on_script uuid, what text, more jsonb default '{}'
) returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.team_activity (team_id, project_id, script_id, actor_id, kind, details)
    values (in_team, on_project, on_script, auth.uid(), what, more);
  delete from public.team_activity a where a.id in (
    select old.id from public.team_activity old where old.team_id = in_team
    order by old.created_at desc, old.id offset 2000
  );
end;
$$;

create function private.log_project() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform private.log_activity(new.team_id, new.id, null, 'project_added',
      jsonb_build_object('title', new.title));
  elsif tg_op = 'UPDATE' then
    perform private.log_activity(new.team_id, new.id, null, 'project_status',
      jsonb_build_object('status', new.status));
  elsif exists (select 1 from public.teams t where t.id = old.team_id) then
    perform private.log_activity(old.team_id, null, null, 'project_removed',
      jsonb_build_object('title', old.title));
  end if;
  return null;
end;
$$;
create trigger projects_log_added after insert on public.projects
  for each row when (new.team_id is not null) execute function private.log_project();
create trigger projects_log_status after update of status on public.projects
  for each row when (new.team_id is not null and old.status is distinct from new.status)
  execute function private.log_project();
create trigger projects_log_removed after delete on public.projects
  for each row when (old.team_id is not null) execute function private.log_project();

-- Saving happens every second while someone writes; that is one event.
create function private.log_script() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  latest record;
begin
  if tg_op = 'INSERT' then
    perform private.log_activity(new.team_id, new.project_id, new.id, 'script_added',
      jsonb_build_object('title', new.title));
    return null;
  end if;
  select a.* into latest from public.team_activity a
    where a.team_id = new.team_id and a.script_id = new.id
    order by a.created_at desc, a.id limit 1;
  if latest.actor_id = auth.uid() and latest.kind in ('script_edited', 'script_added')
    and latest.created_at > now() - interval '1 hour' then
    update public.team_activity a
      set created_at = now(), project_id = new.project_id,
          details = jsonb_build_object('title', new.title)
      where a.id = latest.id;
  else
    perform private.log_activity(new.team_id, new.project_id, new.id, 'script_edited',
      jsonb_build_object('title', new.title));
  end if;
  return null;
end;
$$;
create trigger scripts_log_added after insert on public.scripts
  for each row when (new.team_id is not null) execute function private.log_script();
create trigger scripts_log_edited after update on public.scripts
  for each row when (new.team_id is not null and old.text_hash is distinct from new.text_hash)
  execute function private.log_script();

create function private.log_assignment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.log_activity(new.team_id, new.project_id, null,
    case when tg_op = 'INSERT' then 'assigned' else 'assignment_done' end,
    jsonb_build_object('title', new.title, 'person', new.assignee_id));
  return null;
end;
$$;
create trigger assignments_log_added after insert on public.assignments
  for each row execute function private.log_assignment();
create trigger assignments_log_done after update of done_at on public.assignments
  for each row when (old.done_at is null and new.done_at is not null)
  execute function private.log_assignment();

create function private.log_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  on_project uuid := new.project_id;
begin
  if new.script_id is not null then
    select s.project_id into on_project from public.scripts s where s.id = new.script_id;
  end if;
  perform private.log_activity(new.team_id, on_project, new.script_id, 'commented',
    jsonb_strip_nulls(jsonb_build_object('client', new.guest_name)));
  return null;
end;
$$;
create trigger comments_log after insert on public.comments
  for each row execute function private.log_comment();

create function private.log_review() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.log_activity(new.team_id,
    (select s.project_id from public.scripts s where s.id = new.script_id), new.script_id,
    case new.status when 'waiting' then 'review_asked'
      when 'approved' then 'approved' else 'changes_asked' end,
    jsonb_strip_nulls(jsonb_build_object('client', new.guest_name)));
  return null;
end;
$$;
create trigger reviews_log_added after insert on public.reviews
  for each row execute function private.log_review();
create trigger reviews_log_decided after update of status on public.reviews
  for each row when (old.status is distinct from new.status)
  execute function private.log_review();

create function private.log_link() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.log_activity(new.team_id,
    coalesce(new.project_id, (select s.project_id from public.scripts s where s.id = new.script_id)),
    new.script_id,
    case when tg_op = 'INSERT' then 'link_made' else 'link_ended' end,
    jsonb_build_object('client', new.client_name));
  return null;
end;
$$;
create trigger review_links_log_made after insert on public.review_links
  for each row execute function private.log_link();
create trigger review_links_log_ended after update of revoked_at on public.review_links
  for each row when (old.revoked_at is null and new.revoked_at is not null)
  execute function private.log_link();

-- Leaving a team --------------------------------------------------------------------

-- Whoever stops being an admin may still know links they made. Those stop working
-- too, or a removed person could come back in with one.
create function private.after_membership() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and private.role_rank(new.role) >= private.role_rank('admin') then
    return null;
  end if;
  -- The team itself is being deleted: nothing is left to look after.
  if not exists (select 1 from public.teams t where t.id = old.team_id) then
    return null;
  end if;
  update public.team_invitations i set revoked_at = now()
    where i.team_id = old.team_id and i.invited_by = old.user_id
      and i.accepted_at is null and i.revoked_at is null;
  update public.review_links l set revoked_at = now()
    where l.team_id = old.team_id and l.created_by = old.user_id and l.revoked_at is null;
  -- An owner gets here by deleting their account; remove_member refuses them.
  -- Nobody becomes the owner of other people's work by accident, so while others
  -- are in the team the account stays until the team is handed over or deleted.
  -- A team without anyone else goes with the account.
  if tg_op = 'DELETE' and old.role = 'owner' then
    if exists (select 1 from public.team_members m where m.team_id = old.team_id) then
      raise exception 'owns_team: hand the team over or delete it before deleting the account'
        using errcode = 'P0001';
    end if;
    delete from public.teams t where t.id = old.team_id;
  end if;
  return null;
end;
$$;
create trigger team_members_after_leaving after delete on public.team_members
  for each row execute function private.after_membership();
create trigger team_members_after_role after update of role on public.team_members
  for each row when (old.role is distinct from new.role)
  execute function private.after_membership();

-- Nobody calls the trigger functions or the log directly.
revoke all on function
  private.set_owner(), private.keep_owner(), private.limit_team_rows(),
  private.keep_one_team_profile(), private.check_assignee(),
  private.log_activity(uuid, uuid, uuid, text, jsonb), private.log_project(),
  private.log_script(), private.log_assignment(), private.log_comment(),
  private.log_review(), private.log_link(), private.after_membership()
  from public, anon, authenticated;

-- Tokens ----------------------------------------------------------------------------

-- 244 random bits. The person who makes a link sees it once; we keep the hash.
create function private.new_token() returns text
language sql volatile set search_path = '' as $$
  select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
$$;
create function private.hash_token(token text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(token, 'UTF8')), 'hex');
$$;
revoke all on function private.new_token(), private.hash_token(text)
  from public, anon, authenticated;

create function private.need_role(team uuid, minimum text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.has_team_role(team, minimum) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
end;
$$;
revoke all on function private.need_role(uuid, text) from public, anon, authenticated;

-- Teams and people ----------------------------------------------------------------------
-- These run as the owner of the database because they change what people may do.
-- Each one checks the signed-in person first. A made-up id and somebody else's
-- team give the same answer.

create function public.list_teams() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', t.id, 'name', t.name, 'role', m.role) order by lower(t.name), t.id), '[]')
  from public.team_members m join public.teams t on t.id = m.team_id
  where m.user_id = (select auth.uid());
$$;

create function public.create_team(team_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  made uuid;
begin
  if me is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if (select count(*) from public.team_members m where m.user_id = me and m.role = 'owner') >= 10 then
    raise exception 'row_limit: teams' using errcode = 'P0001';
  end if;
  insert into public.teams (name) values (btrim(team_name)) returning id into made;
  insert into public.team_members (team_id, user_id, role) values (made, me, 'owner');
  insert into public.creator_profiles (team_id, is_primary, creator_name)
    values (made, false, btrim(team_name));
  return made;
end;
$$;

-- Names for everyone in the team, addresses for those who manage it.
create function public.team_people(team uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  manages boolean := private.has_team_role(team, 'admin');
begin
  perform private.need_role(team, 'viewer');
  return (
    select jsonb_agg(jsonb_build_object(
        'id', m.user_id, 'role', m.role, 'name', p.full_name, 'joinedAt', m.created_at,
        'email', case when manages or m.user_id = auth.uid() then u.email end)
      order by private.role_rank(m.role) desc, m.created_at, m.user_id)
    from public.team_members m
    join auth.users u on u.id = m.user_id
    left join public.profiles p on p.id = m.user_id
    where m.team_id = team
  );
end;
$$;

-- People below the caller, to a role below the caller's: an admin looks after
-- editors and viewers, only the owner makes or removes admins.
create function public.set_member_role(team uuid, member uuid, new_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  mine integer;
  theirs text;
begin
  select private.role_rank(m.role) into mine from public.team_members m
    where m.team_id = team and m.user_id = auth.uid();
  select m.role into theirs from public.team_members m
    where m.team_id = team and m.user_id = member for update;
  if mine is null or mine < private.role_rank('admin') or theirs is null
    or private.role_rank(theirs) >= mine
    or coalesce(private.role_rank(new_role), 99) >= mine then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if theirs = new_role then
    return;
  end if;
  update public.team_members m set role = new_role
    where m.team_id = team and m.user_id = member;
  perform private.log_activity(team, null, null, 'role_changed',
    jsonb_build_object('person', member, 'role', new_role));
end;
$$;

-- Removes someone, or leaves when "member" is the caller. The owner has to hand
-- the team over first.
create function public.remove_member(team uuid, member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  mine integer;
  theirs text;
  leaves boolean := member = auth.uid();
  person text;
begin
  select private.role_rank(m.role) into mine from public.team_members m
    where m.team_id = team and m.user_id = auth.uid();
  select m.role into theirs from public.team_members m
    where m.team_id = team and m.user_id = member for update;
  if mine is null or theirs is null or theirs = 'owner'
    or not (leaves or (mine >= private.role_rank('admin') and private.role_rank(theirs) < mine)) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select p.full_name into person from public.profiles p where p.id = member;
  delete from public.team_members m where m.team_id = team and m.user_id = member;
  perform private.log_activity(team, null, null,
    case when leaves then 'member_left' else 'member_removed' end,
    jsonb_build_object('name', coalesce(person, '')));
end;
$$;

create function public.transfer_team(team uuid, new_owner uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_role(team, 'owner');
  if new_owner = auth.uid() or not exists (
    select 1 from public.team_members m where m.team_id = team and m.user_id = new_owner
  ) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- There is one owner at any moment, so the old one steps down first.
  update public.team_members m set role = 'admin'
    where m.team_id = team and m.user_id = auth.uid();
  update public.team_members m set role = 'owner'
    where m.team_id = team and m.user_id = new_owner;
  perform private.log_activity(team, null, null, 'owner_changed',
    jsonb_build_object('person', new_owner));
end;
$$;

-- Invitations -----------------------------------------------------------------------------

create function public.invite_member(team uuid, address text, new_role text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  wanted text := lower(btrim(address));
  mine integer;
  token text := private.new_token();
  made public.team_invitations;
begin
  select private.role_rank(m.role) into mine from public.team_members m
    where m.team_id = team and m.user_id = auth.uid();
  if mine is null or mine < private.role_rank('admin')
    or coalesce(private.role_rank(new_role), 99) >= mine then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if wanted !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(wanted) > 254 then
    return jsonb_build_object('status', 'bad_address');
  end if;
  if exists (select 1 from public.team_members m join auth.users u on u.id = m.user_id
             where m.team_id = team and lower(u.email) = wanted) then
    return jsonb_build_object('status', 'member');
  end if;
  -- One at a time for a team, so the count below can't be outrun.
  perform 1 from public.teams t where t.id = team for update;
  if (select count(*) from public.team_invitations i
      where i.team_id = team and i.created_at > now() - interval '1 day') >= 20 then
    return jsonb_build_object('status', 'too_many');
  end if;
  -- A new link replaces the one before it.
  update public.team_invitations i set revoked_at = now()
    where i.team_id = team and i.email = wanted
      and i.accepted_at is null and i.revoked_at is null;
  insert into public.team_invitations (team_id, email, role, token_hash, invited_by)
    values (team, wanted, new_role, private.hash_token(token), auth.uid())
    returning * into made;
  return jsonb_build_object('status', 'invited', 'id', made.id, 'token', token,
    'expiresAt', made.expires_at);
end;
$$;

create function public.revoke_invitation(invitation uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.team_invitations i set revoked_at = now()
    where i.id = invitation and i.accepted_at is null and i.revoked_at is null
      and private.has_team_role(i.team_id, case i.role when 'admin' then 'owner' else 'admin' end);
  if not found then
    raise exception 'invitation_not_found' using errcode = 'P0001';
  end if;
end;
$$;

-- What the mail service may send: only to the invited address, only for someone
-- who manages the team, at most three times for one invitation.
create function public.invitation_mail(token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  found_one public.team_invitations;
begin
  select i.* into found_one from public.team_invitations i
    where i.token_hash = private.hash_token(token) for update;
  if found_one.id is null or not private.has_team_role(found_one.team_id, 'admin')
    or found_one.accepted_at is not null or found_one.revoked_at is not null
    or found_one.expires_at <= now() then
    return jsonb_build_object('status', 'gone');
  end if;
  if found_one.mails_sent >= 3 then
    return jsonb_build_object('status', 'too_many');
  end if;
  update public.team_invitations i set mails_sent = i.mails_sent + 1 where i.id = found_one.id;
  return jsonb_build_object('status', 'send', 'email', found_one.email,
    'role', found_one.role, 'expiresAt', found_one.expires_at,
    'team', (select t.name from public.teams t where t.id = found_one.team_id),
    'inviter', (select p.full_name from public.profiles p where p.id = auth.uid()));
end;
$$;

create function private.invitation_state(i public.team_invitations) returns text
language sql stable set search_path = '' as $$
  select case
    when i.id is null then 'unknown'
    when i.accepted_at is not null then 'used'
    when i.revoked_at is not null then 'revoked'
    when i.expires_at <= now() then 'expired'
    else 'open' end;
$$;
revoke all on function private.invitation_state(public.team_invitations)
  from public, anon, authenticated;

-- For whoever holds the link, before they sign in. The address is only hinted at.
create function public.read_invitation(token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  found_one public.team_invitations;
  state text;
begin
  select i.* into found_one from public.team_invitations i
    where i.token_hash = private.hash_token(token);
  state := private.invitation_state(found_one);
  if state <> 'open' then
    return jsonb_build_object('status', state);
  end if;
  return jsonb_build_object('status', 'open', 'role', found_one.role,
    'expiresAt', found_one.expires_at,
    'email', left(found_one.email, 1) || '…@' || split_part(found_one.email, '@', 2),
    'team', (select t.name from public.teams t where t.id = found_one.team_id),
    'inviter', coalesce(
      (select p.full_name from public.profiles p where p.id = found_one.invited_by), ''));
end;
$$;

create function public.accept_invitation(token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  found_one public.team_invitations;
  state text;
begin
  if me is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select i.* into found_one from public.team_invitations i
    where i.token_hash = private.hash_token(token) for update;
  state := private.invitation_state(found_one);
  -- Pressing the button twice is not a problem for the person who joined.
  if state = 'used' and exists (
    select 1 from public.team_members m join auth.users u on u.id = m.user_id
    where m.team_id = found_one.team_id and m.user_id = me and lower(u.email) = found_one.email
  ) then
    return jsonb_build_object('status', 'joined', 'team', found_one.team_id);
  end if;
  if state <> 'open' then
    return jsonb_build_object('status', state);
  end if;
  if not exists (select 1 from auth.users u where u.id = me
                 and lower(u.email) = found_one.email and u.email_confirmed_at is not null) then
    return jsonb_build_object('status', 'other_address');
  end if;
  if (select count(*) from public.team_members m where m.team_id = found_one.team_id) >= 50 then
    return jsonb_build_object('status', 'full');
  end if;
  update public.team_invitations i set accepted_at = now() where i.id = found_one.id;
  insert into public.team_members (team_id, user_id, role)
    values (found_one.team_id, me, found_one.role) on conflict do nothing;
  perform private.log_activity(found_one.team_id, null, null, 'member_joined',
    jsonb_build_object('person', me, 'role', found_one.role));
  return jsonb_build_object('status', 'joined', 'team', found_one.team_id);
end;
$$;

-- Sharing personal work ------------------------------------------------------------------------

-- Copies a whole project to a team, or to the caller's own work when target_team
-- is null: hooks, scripts with earlier versions, filming notes, planned days and
-- post texts. With remove_source the original goes, so the project moves. Runs
-- with the caller's own rights on both sides: they must be able to read the one,
-- write to the other and, for a move, delete the original. Comments, assignments
-- and approvals belong to the team and are not copied.
create function public.copy_project(
  source_project uuid, target_team uuid default null, remove_source boolean default false
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  source public.projects;
  script public.scripts;
  copy_id uuid;
  script_copy uuid;
  copies jsonb := '{}';
begin
  select p.* into source from public.projects p where p.id = source_project;
  if source.id is null then
    raise exception 'project_not_found' using errcode = 'P0001';
  end if;
  if source.team_id is not distinct from target_team then
    raise exception 'already_there' using errcode = 'P0001';
  end if;

  insert into public.projects
      (team_id, title, description, platform, content_type, status, original_idea,
       notes, is_favorite, archived_at, created_at)
    values (target_team, source.title, source.description, source.platform,
       source.content_type, source.status, source.original_idea, source.notes,
       source.is_favorite, source.archived_at, source.created_at)
    returning id into copy_id;
  insert into public.project_hooks
      (team_id, project_id, hook_text, framework, platform, language, scores, reasoning,
       on_screen_text, visual_direction, hook_window, is_selected, created_at)
    select target_team, copy_id, h.hook_text, h.framework, h.platform, h.language, h.scores,
           h.reasoning, h.on_screen_text, h.visual_direction, h.hook_window, h.is_selected,
           h.created_at
    from public.project_hooks h where h.project_id = source_project;

  for script in
    select s.* from public.scripts s where s.project_id = source_project order by s.created_at, s.id
  loop
    insert into public.scripts
        (team_id, project_id, title, platform, language, target_seconds, status, brief,
         scenes, created_at)
      values (target_team, copy_id, script.title, script.platform, script.language,
              script.target_seconds, script.status, script.brief, script.scenes,
              script.created_at)
      returning id into script_copy;
    copies := copies || jsonb_build_object(script.id::text, script_copy);
    insert into public.script_versions (team_id, script_id, reason, content, created_at)
      select target_team, script_copy, v.reason, v.content, v.created_at
      from public.script_versions v where v.script_id = script.id
      order by v.created_at, v.id;
    insert into public.script_productions (team_id, script_id, plan, progress)
      select target_team, script_copy, f.plan, f.progress
      from public.script_productions f where f.script_id = script.id;
    insert into public.publish_sets
        (team_id, script_id, title, language, transcript, versions, created_at)
      select target_team, script_copy, t.title, t.language, t.transcript, t.versions, t.created_at
      from public.publish_sets t where t.script_id = script.id;
  end loop;

  insert into public.calendar_entries
      (team_id, project_id, script_id, title, status, platform, purpose, post_day, post_time,
       time_zone, film_day, film_minutes, notes, idea, created_at)
    select target_team, case when e.project_id = source_project then copy_id end,
           (copies ->> e.script_id::text)::uuid, e.title, e.status, e.platform, e.purpose,
           e.post_day, e.post_time, e.time_zone, e.film_day, e.film_minutes, e.notes, e.idea,
           e.created_at
    from public.calendar_entries e
    where e.project_id = source_project or copies ? e.script_id::text;

  -- What is known for it, with the proof of what HookLab itself read.
  insert into public.research_sources
      (team_id, project_id, script_id, kind, title, url, body, source_day, read_day,
       origin, read_at, read_proof, created_at)
    select target_team, case when r.project_id = source_project then copy_id end,
           (copies ->> r.script_id::text)::uuid, r.kind, r.title, r.url, r.body, r.source_day,
           r.read_day, r.origin, r.read_at, r.read_proof, r.created_at
    from public.research_sources r
    where r.project_id = source_project or copies ? r.script_id::text;

  if remove_source then
    delete from public.calendar_entries e
      where e.project_id = source_project or copies ? e.script_id::text;
    delete from public.scripts s where s.project_id = source_project;
    delete from public.projects p where p.id = source_project;
    if not found then
      raise exception 'not_allowed' using errcode = '42501';
    end if;
  end if;
  return copy_id;
end;
$$;

-- A copy stays where the original is.
create or replace function public.duplicate_project(source_project uuid)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  copy_id uuid;
  owning_team uuid;
  source record;
  script_copy uuid;
begin
  insert into public.projects
      (team_id, creator_profile_id, title, description, platform, content_type, original_idea, notes)
    select team_id, creator_profile_id, left(title, 113) || ' (copy)', description,
           platform, content_type, original_idea, notes
    from public.projects where id = source_project
    returning id, team_id into copy_id, owning_team;
  if copy_id is null then
    raise exception 'project_not_found' using errcode = 'P0001';
  end if;
  insert into public.project_hooks
      (team_id, project_id, hook_text, framework, platform, language, scores, reasoning,
       on_screen_text, visual_direction, hook_window, is_selected, created_at)
    select owning_team, copy_id, hook_text, framework, platform, language, scores, reasoning,
           on_screen_text, visual_direction, hook_window, is_selected, created_at
    from public.project_hooks where project_id = source_project;
  for source in
    select * from public.scripts where project_id = source_project order by created_at, id
  loop
    insert into public.scripts
        (team_id, project_id, title, platform, language, target_seconds, brief, scenes, created_at)
      values (owning_team, copy_id, source.title, source.platform, source.language,
              source.target_seconds, source.brief, source.scenes, source.created_at)
      returning id into script_copy;
    insert into public.script_productions (team_id, script_id, plan)
      select owning_team, script_copy, plan from public.script_productions
      where script_id = source.id;
  end loop;
  return copy_id;
end;
$$;

-- Review and approval -----------------------------------------------------------------------------

create function private.reviewed_text(script public.scripts) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('title', script.title, 'scenes', coalesce((
    select jsonb_agg(jsonb_build_object(
        'id', scene ->> 'id', 'part', scene ->> 'part', 'spoken', scene ->> 'spoken',
        'onScreen', scene ->> 'onScreen', 'visual', scene ->> 'visual', 'hold', scene -> 'hold')
      order by place)
    from jsonb_array_elements(script.scenes) with ordinality as x (scene, place)), '[]'));
$$;
revoke all on function private.reviewed_text(public.scripts) from public, anon, authenticated;

create function public.ask_review(script uuid, message text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare
  asked public.scripts;
begin
  select s.* into asked from public.scripts s where s.id = script and s.team_id is not null;
  perform private.need_role(asked.team_id, 'editor');
  -- Asking again is about the text as it is now.
  delete from public.reviews r where r.script_id = script and r.status = 'waiting';
  insert into public.reviews (team_id, script_id, text_hash, content, asked_by, asked_note)
    values (asked.team_id, script, asked.text_hash, private.reviewed_text(asked), auth.uid(),
            btrim(message));
end;
$$;

-- "seen_text" is the hash of the text on the reader's screen. When someone has
-- changed it meanwhile nothing is decided, or an approval could land on words
-- that were never read.
create function public.decide_review(
  script uuid, decision text, message text, seen_text text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  judged public.scripts;
begin
  select s.* into judged from public.scripts s
    where s.id = script and s.team_id is not null for update;
  perform private.need_role(judged.team_id, 'admin');
  if decision is null or decision not in ('approved', 'changes') then
    raise exception 'bad_decision' using errcode = '22023';
  end if;
  if judged.text_hash is distinct from seen_text then
    return jsonb_build_object('status', 'changed');
  end if;
  update public.reviews r
    set status = decision, note = btrim(message), decided_by = auth.uid(), decided_at = now(),
        text_hash = judged.text_hash, content = private.reviewed_text(judged)
    where r.script_id = script and r.status = 'waiting';
  if not found then
    insert into public.reviews
        (team_id, script_id, status, text_hash, content, note, decided_by, decided_at)
      values (judged.team_id, script, decision, judged.text_hash, private.reviewed_text(judged),
              btrim(message), auth.uid(), now());
  end if;
  return jsonb_build_object('status', 'saved');
end;
$$;

-- Links for clients ---------------------------------------------------------------------------------

create function public.create_review_link(
  team uuid, client text, days integer, project uuid default null, script uuid default null,
  allow_comments boolean default true, allow_approval boolean default true
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  token text := private.new_token();
  made public.review_links;
begin
  perform private.need_role(team, 'admin');
  if days is null or days not between 1 and 90 then
    raise exception 'bad_days' using errcode = '22023';
  end if;
  if (select count(*) from public.review_links l
      where l.team_id = team and l.revoked_at is null and l.expires_at > now()) >= 200 then
    raise exception 'row_limit: review_links' using errcode = 'P0001';
  end if;
  insert into public.review_links
      (team_id, project_id, script_id, token_hash, client_name, can_comment, can_approve,
       created_by, expires_at)
    values (team, project, script, private.hash_token(token), btrim(client), allow_comments,
            allow_approval, auth.uid(), now() + make_interval(days => days))
    returning * into made;
  return jsonb_build_object('id', made.id, 'token', token, 'expiresAt', made.expires_at);
end;
$$;

create function public.revoke_review_link(link uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.review_links l set revoked_at = now()
    where l.id = link and l.revoked_at is null and private.has_team_role(l.team_id, 'admin');
  if not found then
    raise exception 'link_not_found' using errcode = 'P0001';
  end if;
end;
$$;

-- The link behind a token, while it works. Wrong, revoked and expired are all
-- "nothing" to the outside.
create function private.working_link(token text) returns public.review_links
language sql stable security definer set search_path = '' as $$
  select l from public.review_links l
  where l.token_hash = private.hash_token(token)
    and l.revoked_at is null and l.expires_at > now();
$$;
-- One script a link reaches, or nothing.
create function private.linked_script(link public.review_links, wanted uuid) returns public.scripts
language sql stable security definer set search_path = '' as $$
  select s from public.scripts s
  where s.id = wanted and s.team_id = link.team_id
    and (s.id = link.script_id or s.project_id = link.project_id);
$$;
revoke all on function private.working_link(text),
  private.linked_script(public.review_links, uuid) from public, anon, authenticated;

-- Everything a client gets to see. What is not named here stays inside: notes,
-- the idea, facts, other hooks, internal comments, names of the team.
create function public.open_review(token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  link public.review_links := private.working_link(token);
begin
  if link.id is null then
    return jsonb_build_object('status', 'closed');
  end if;
  update public.review_links l set last_opened_at = now() where l.id = link.id;
  return jsonb_build_object(
    'status', 'open', 'client', link.client_name, 'expiresAt', link.expires_at,
    'canComment', link.can_comment, 'canApprove', link.can_approve,
    'team', (select t.name from public.teams t where t.id = link.team_id),
    'project', (
      select jsonb_build_object('title', p.title, 'platform', p.platform, 'hook', (
          select h.hook_text from public.project_hooks h
          where h.project_id = p.id and h.is_selected))
      from public.projects p where p.id = link.project_id),
    'scripts', coalesce((
      select jsonb_agg(private.reviewed_text(s) || jsonb_build_object(
          'id', s.id, 'platform', s.platform, 'language', s.language,
          'seconds', s.target_seconds, 'textHash', s.text_hash,
          'decision', (
            select jsonb_build_object('status', r.status, 'name', r.guest_name, 'note', r.note,
                'at', r.decided_at, 'isCurrent', r.text_hash = s.text_hash)
            from public.reviews r where r.script_id = s.id and r.link_id = link.id
            order by r.decided_at desc limit 1))
        order by s.created_at, s.id)
      from public.scripts s
      where s.team_id = link.team_id
        and (s.id = link.script_id or s.project_id = link.project_id)), '[]'),
    'comments', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', c.id, 'scriptId', c.script_id, 'sceneId', c.scene_id, 'body', c.body,
          'name', c.guest_name, 'at', c.created_at)
        order by c.created_at, c.id)
      from public.comments c where c.link_id = link.id), '[]'));
end;
$$;

-- Without a script it is about the project. A null name on a comment above means
-- that the team answered.
create function public.comment_on_review(
  token text, author text, body text, script uuid default null, scene text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  link public.review_links := private.working_link(token);
  target public.scripts;
begin
  if link.id is null or not link.can_comment then
    return jsonb_build_object('status', 'closed');
  end if;
  target := private.linked_script(link, coalesce(script, link.script_id));
  if target.id is null and (script is not null or link.project_id is null) then
    return jsonb_build_object('status', 'closed');
  end if;
  if (select count(*) from public.comments c where c.link_id = link.id
      and c.created_at > now() - interval '1 hour') >= 60 then
    return jsonb_build_object('status', 'too_many');
  end if;
  insert into public.comments
      (team_id, project_id, script_id, scene_id, body, author_id, guest_name, link_id)
    values (link.team_id, case when target.id is null then link.project_id end, target.id,
            case when target.id is not null then scene end, btrim(body), null, btrim(author),
            link.id);
  return jsonb_build_object('status', 'saved');
end;
$$;

create function public.decide_on_review(
  token text, author text, script uuid, decision text, message text, seen_text text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  link public.review_links := private.working_link(token);
  target public.scripts;
begin
  if link.id is null or not link.can_approve then
    return jsonb_build_object('status', 'closed');
  end if;
  target := private.linked_script(link, script);
  if target.id is null then
    return jsonb_build_object('status', 'closed');
  end if;
  if decision is null or decision not in ('approved', 'changes') then
    raise exception 'bad_decision' using errcode = '22023';
  end if;
  if target.text_hash is distinct from seen_text then
    return jsonb_build_object('status', 'changed');
  end if;
  if (select count(*) from public.reviews r where r.link_id = link.id
      and r.created_at > now() - interval '1 hour') >= 60 then
    return jsonb_build_object('status', 'too_many');
  end if;
  insert into public.reviews
      (team_id, script_id, status, text_hash, content, note, guest_name, link_id, decided_at)
    values (link.team_id, target.id, decision, target.text_hash, private.reviewed_text(target),
            btrim(message), btrim(author), link.id, now());
  return jsonb_build_object('status', 'saved');
end;
$$;

-- Who may call what. Supabase gives new functions to everyone, so take that back.
revoke all on function
  public.list_teams(), public.create_team(text), public.team_people(uuid),
  public.set_member_role(uuid, uuid, text), public.remove_member(uuid, uuid),
  public.transfer_team(uuid, uuid), public.invite_member(uuid, text, text),
  public.revoke_invitation(uuid), public.invitation_mail(text),
  public.accept_invitation(text), public.copy_project(uuid, uuid, boolean),
  public.ask_review(uuid, text), public.decide_review(uuid, text, text, text),
  public.create_review_link(uuid, text, integer, uuid, uuid, boolean, boolean),
  public.revoke_review_link(uuid)
  from public, anon;
grant execute on function
  public.list_teams(), public.create_team(text), public.team_people(uuid),
  public.set_member_role(uuid, uuid, text), public.remove_member(uuid, uuid),
  public.transfer_team(uuid, uuid), public.invite_member(uuid, text, text),
  public.revoke_invitation(uuid), public.invitation_mail(text),
  public.accept_invitation(text), public.copy_project(uuid, uuid, boolean),
  public.ask_review(uuid, text), public.decide_review(uuid, text, text, text),
  public.create_review_link(uuid, text, integer, uuid, uuid, boolean, boolean),
  public.revoke_review_link(uuid)
  to authenticated;
-- For someone without an account who holds a link. The token is all they have.
revoke all on function
  public.read_invitation(text), public.open_review(text),
  public.comment_on_review(text, text, text, uuid, text),
  public.decide_on_review(text, text, uuid, text, text, text) from public;
grant execute on function
  public.read_invitation(text), public.open_review(text),
  public.comment_on_review(text, text, text, uuid, text),
  public.decide_on_review(text, text, uuid, text, text, text) to anon, authenticated;
