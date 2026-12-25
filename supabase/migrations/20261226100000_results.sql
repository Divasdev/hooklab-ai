-- What was posted, and how it did on the days somebody looked. Ownership works
-- as in the earlier files: every link names the owner too, so a stolen id fails
-- the foreign key.

create table public.posted_videos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The id the browser gave this video, so adding it again is a no-op.
  client_id text not null default gen_random_uuid()::text check (length(client_id) between 1 and 80),
  title text not null check (length(btrim(title)) between 1 and 200),
  platform text not null check (platform in ('YouTube Shorts', 'Instagram Reels', 'TikTok')),
  posted_on date not null check (posted_on between '2005-01-01' and '2100-01-01'),
  -- Shown as a link, so nothing but a web address may be kept here.
  url text not null default '' check (length(url) <= 500 and url ~ '^(https?://\S+)?$'),
  -- The first line as it was said, which can differ from the hook as written.
  hook text not null default '' check (length(hook) <= 400),
  framework text not null default '' check (length(framework) <= 80),
  purpose text check (purpose in ('reach', 'trust', 'connect', 'convert')),
  seconds integer check (seconds between 1 and 43200),
  -- What the creator says about it, with or without numbers.
  verdict text check (verdict in ('worked', 'average', 'flopped')),
  project_id uuid,
  script_id uuid,
  -- The client_id of the planned video, which is the id the app knows it by.
  calendar_entry_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, client_id),
  foreign key (project_id, user_id)
    references public.projects (id, user_id) on delete set null (project_id),
  foreign key (script_id, user_id)
    references public.scripts (id, user_id) on delete set null (script_id),
  foreign key (user_id, calendar_entry_id)
    references public.calendar_entries (user_id, client_id) on delete set null (calendar_entry_id)
);
create index posted_videos_days on public.posted_videos (user_id, posted_on desc);
create index posted_videos_project on public.posted_videos (project_id, user_id);
create index posted_videos_script on public.posted_videos (script_id, user_id);
create index posted_videos_entry on public.posted_videos (user_id, calendar_entry_id);

-- One row per video and day. A number nobody knows is null: missing isn't zero.
create table public.metric_snapshots (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The client_id of the video, so a video and its numbers can be added at once.
  video_id text not null,
  measured_on date not null check (measured_on between '2005-01-01' and '2100-01-01'),
  views bigint check (views between 0 and 1000000000000),
  likes bigint check (likes between 0 and 1000000000000),
  comments bigint check (comments between 0 and 1000000000000),
  shares bigint check (shares between 0 and 1000000000000),
  saves bigint check (saves between 0 and 1000000000000),
  -- Can go down: people also leave after a video.
  followers integer check (followers between -1000000000 and 1000000000),
  watch_seconds real check (watch_seconds between 0 and 43200),
  -- Over 100 when people watch it again.
  watched_percent real check (watched_percent between 0 and 1000),
  source text not null default 'typed' check (source in ('typed', 'file')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, video_id, measured_on),
  check (num_nonnulls(views, likes, comments, shares, saves, followers, watch_seconds, watched_percent) > 0),
  foreign key (user_id, video_id)
    references public.posted_videos (user_id, client_id) on delete cascade
);

-- Whether results may be kept in the account. Null until the creator answered;
-- before a yes they stay in the browser.
alter table public.user_preferences add column save_results boolean;

-- Which of the creator's own results an idea was made from.
alter table public.saved_ideas add column because text not null default ''
  check (length(because) <= 200);

create trigger posted_videos_updated_at before update on public.posted_videos
  for each row execute function private.set_updated_at();
create trigger posted_videos_limit before insert on public.posted_videos
  for each row execute function private.limit_rows('3000');
create trigger metric_snapshots_updated_at before update on public.metric_snapshots
  for each row execute function private.set_updated_at();
create trigger metric_snapshots_limit before insert on public.metric_snapshots
  for each row execute function private.limit_rows('20000');

-- Access ----------------------------------------------------------------------

alter table public.posted_videos enable row level security;
alter table public.metric_snapshots enable row level security;
revoke all on public.posted_videos, public.metric_snapshots from anon, authenticated;
grant select, insert, update, delete
  on public.posted_videos, public.metric_snapshots to authenticated;

create policy "Read own posted videos" on public.posted_videos
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Create own posted videos" on public.posted_videos
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Change own posted videos" on public.posted_videos
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Delete own posted videos" on public.posted_videos
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "Read own numbers" on public.metric_snapshots
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Create own numbers" on public.metric_snapshots
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Change own numbers" on public.metric_snapshots
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Delete own numbers" on public.metric_snapshots
  for delete to authenticated using ((select auth.uid()) = user_id);
