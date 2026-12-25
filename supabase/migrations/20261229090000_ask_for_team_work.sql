-- A version of the site from before teams lists projects, hooks and profiles
-- without asking whose they are, because back then there was only one answer. In
-- a team it would show the team's work among a person's own. So the database gives
-- team rows only to a version that says it knows teams. That makes it safe to put
-- an older version back online, and for tabs that are still open during an update.
--
-- This is about old code, not about access: who may read a team's rows is decided
-- by "Team reads" as before, and saying the word gives nobody anything more.

-- src/lib/supabase.ts adds "teams=1" to the header with which supabase-js names
-- itself. Without that header nothing is known, and only the usual rules apply.
create function private.knows_teams() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(
    nullif(current_setting('request.headers', true), '')::json ->> 'x-client-info'
      ~ '; teams=1(;|$)',
    true
  );
$$;
revoke all on function private.knows_teams() from public, anon;
grant execute on function private.knows_teams() to authenticated;

do $$
declare
  shared text;
begin
  -- The tables that were there before teams.
  foreach shared in array array['creator_profiles', 'projects', 'project_hooks'] loop
    execute format('create policy "Old versions see no team" on public.%I
      as restrictive for select to authenticated
      using (team_id is null or (select private.knows_teams()))', shared);
  end loop;
end;
$$;
