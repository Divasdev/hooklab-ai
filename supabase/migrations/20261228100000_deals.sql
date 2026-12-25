-- Brand deals: who the brand is, what was agreed, what has to be delivered and
-- what was paid. HookLab keeps these as notes; it never moves money.
--
-- Every row belongs to one person (user_id) or to one team (team_id), never to
-- both. The tables are made for a person first; share_with_teams, from the file
-- before this one, then lets them hold a team's rows too.
--
-- In a team, viewers read and editors work on deals and deliverables. Fees and
-- payments are tables of their own, because only admins and owners see those.

-- Private helpers ---------------------------------------------------------------

-- Runs with the rights of whoever adds the row, so it only counts what they can
-- see: a stranger learns nothing about someone else's deal.
create function private.limit_deal_rows() returns trigger
language plpgsql set search_path = '' as $$
declare
  existing bigint;
begin
  execute format('select count(*) from %I.%I where deal_id = $1',
                 tg_table_schema, tg_table_name)
    into existing using new.deal_id;
  if existing >= tg_argv[0]::bigint then
    raise exception 'row_limit: % holds at most % rows per deal',
      tg_table_name, tg_argv[0] using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function private.limit_deal_rows() from public, anon, authenticated;

-- The currencies of ISO 4217 in use. How many decimals each one has is decided
-- in src/data/currencies.ts, which holds the same list; a test compares them.
create function private.is_currency(code text) returns boolean
language sql immutable set search_path = '' as $$
  select code = any (string_to_array(
    'AED AFN ALL AMD AOA ARS AUD AWG AZN BAM BBD BDT BHD BIF BMD BND BOB BRL BSD '
    'BTN BWP BYN BZD CAD CDF CHF CLP CNY COP CRC CUP CVE CZK DJF DKK DOP DZD EGP '
    'ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS '
    'INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR '
    'LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN '
    'NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD '
    'SCR SDG SEK SGD SHP SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY '
    'TTD TWD TZS UAH UGX USD UYU UZS VES VND VUV WST XAF XCD XCG XOF XPF YER ZAR ZMW '
    'ZWG', ' '));
$$;
revoke all on function private.is_currency(text) from public, anon;
grant execute on function private.is_currency(text) to authenticated;

-- Tables ------------------------------------------------------------------------

create table public.deal_contacts (
  -- The browser makes the id, so saving the same thing twice makes one.
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 120),
  -- Their job, or the agency they write for.
  role text not null default '' check (length(role) <= 120),
  email text not null default '' check (length(email) <= 254),
  phone text not null default '' check (length(phone) <= 40),
  notes text not null default '' check (length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.deals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  contact_id uuid,
  brand text not null check (length(btrim(brand)) between 1 and 120),
  title text not null default '' check (length(title) <= 120),
  stage text not null default 'lead' check (
    stage in ('lead', 'talking', 'agreed', 'in_progress', 'delivered', 'closed', 'lost')
  ),
  brief text not null default '' check (length(brief) <= 8000),
  notes text not null default '' check (length(notes) <= 5000),
  -- What to do next, and by when.
  next_step text not null default '' check (length(next_step) <= 200),
  next_day date,
  -- When the campaign runs.
  start_day date,
  end_day date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_day >= start_day),
  unique (id, user_id),
  foreign key (contact_id, user_id)
    references public.deal_contacts (id, user_id) on delete set null (contact_id)
);

create table public.deal_deliverables (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  deal_id uuid not null,
  project_id uuid,
  script_id uuid,
  title text not null check (length(btrim(title)) between 1 and 120),
  details text not null default '' check (length(details) <= 2000),
  platform text check (platform in ('YouTube Shorts', 'Instagram Reels', 'TikTok')),
  status text not null default 'todo' check (status in ('todo', 'with_brand', 'delivered')),
  due_day date,
  delivered_day date,
  -- Where it can be seen once it is online.
  link text not null default '' check (link = '' or (link ~ '^https?://' and length(link) <= 500)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((delivered_day is not null) = (status = 'delivered')),
  foreign key (deal_id, user_id) references public.deals (id, user_id) on delete cascade,
  foreign key (project_id, user_id)
    references public.projects (id, user_id) on delete set null (project_id),
  foreign key (script_id, user_id)
    references public.scripts (id, user_id) on delete set null (script_id)
);

-- The whole fee, asked or agreed. Amounts are in the smallest unit of their
-- currency: paise, cents, fils, or whole yen.
create table public.deal_fees (
  deal_id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  amount bigint not null check (amount between 1 and 1000000000000),
  currency text not null check (private.is_currency(currency)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (deal_id, user_id) references public.deals (id, user_id) on delete cascade
);

-- One row per payment that was agreed. "Late" is not stored: it is a payment
-- whose due day has passed, and which day it is depends on where the creator is.
create table public.deal_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  deal_id uuid not null,
  label text not null default '' check (length(label) <= 120),
  amount bigint not null check (amount between 1 and 1000000000000),
  currency text not null check (private.is_currency(currency)),
  status text not null default 'expected' check (
    status in ('expected', 'invoiced', 'paid', 'cancelled')
  ),
  due_day date,
  invoiced_day date,
  paid_day date,
  invoice_number text not null default '' check (length(invoice_number) <= 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'invoiced' or invoiced_day is not null),
  check ((paid_day is not null) = (status = 'paid')),
  foreign key (deal_id, user_id) references public.deals (id, user_id) on delete cascade
);

-- What the creator wants to show brands: texts, and which of them are approved.
create table public.media_kits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique default auth.uid() references auth.users (id) on delete cascade,
  content jsonb not null default '{}' check (
    jsonb_typeof(content) = 'object' and length(content::text) <= 60000
  ),
  -- Works as on scripts: a save names the revision it started from.
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Deleting a project, script, contact, deal or team looks these up.
create index deal_contacts_owner on public.deal_contacts (user_id);
create index deals_owner on public.deals (user_id, created_at);
create index deals_contact on public.deals (contact_id);
create index deal_deliverables_owner on public.deal_deliverables (user_id, created_at);
create index deal_deliverables_deal on public.deal_deliverables (deal_id);
create index deal_deliverables_project on public.deal_deliverables (project_id);
create index deal_deliverables_script on public.deal_deliverables (script_id);
create index deal_fees_owner on public.deal_fees (user_id);
create index deal_payments_owner on public.deal_payments (user_id, created_at);
create index deal_payments_deal on public.deal_payments (deal_id);

create trigger deal_contacts_updated_at before update on public.deal_contacts
  for each row execute function private.set_updated_at();
create trigger deals_updated_at before update on public.deals
  for each row execute function private.set_updated_at();
create trigger deal_deliverables_updated_at before update on public.deal_deliverables
  for each row execute function private.set_updated_at();
create trigger deal_fees_updated_at before update on public.deal_fees
  for each row execute function private.set_updated_at();
create trigger deal_payments_updated_at before update on public.deal_payments
  for each row execute function private.set_updated_at();
create trigger media_kits_updated_at before update on public.media_kits
  for each row execute function private.set_updated_at();

create trigger media_kits_revision before insert or update on public.media_kits
  for each row execute function private.count_revision();

create trigger deal_contacts_limit before insert on public.deal_contacts
  for each row execute function private.limit_rows('1000');
create trigger deals_limit before insert on public.deals
  for each row execute function private.limit_rows('1000');
create trigger deal_deliverables_limit before insert on public.deal_deliverables
  for each row execute function private.limit_rows('3000');
create trigger deal_deliverables_deal_limit before insert on public.deal_deliverables
  for each row execute function private.limit_deal_rows('100');
create trigger deal_payments_limit before insert on public.deal_payments
  for each row execute function private.limit_rows('3000');
create trigger deal_payments_deal_limit before insert on public.deal_payments
  for each row execute function private.limit_deal_rows('100');

-- Access ------------------------------------------------------------------------

alter table public.deal_contacts enable row level security;
alter table public.deals enable row level security;
alter table public.deal_deliverables enable row level security;
alter table public.deal_fees enable row level security;
alter table public.deal_payments enable row level security;
alter table public.media_kits enable row level security;
revoke all on public.deal_contacts, public.deals, public.deal_deliverables,
  public.deal_fees, public.deal_payments, public.media_kits from anon, authenticated;
grant select, insert, delete on public.deal_contacts, public.deals,
  public.deal_deliverables, public.deal_fees, public.deal_payments,
  public.media_kits to authenticated;
-- The owner and the deal of a row are not in these lists, so they can't change.
grant update (name, role, email, phone, notes) on public.deal_contacts to authenticated;
grant update (contact_id, brand, title, stage, brief, notes, next_step, next_day,
  start_day, end_day) on public.deals to authenticated;
grant update (project_id, script_id, title, details, platform, status, due_day,
  delivered_day, link) on public.deal_deliverables to authenticated;
grant update (amount, currency) on public.deal_fees to authenticated;
grant update (label, amount, currency, status, due_day, invoiced_day, paid_day,
  invoice_number) on public.deal_payments to authenticated;
grant update (content) on public.media_kits to authenticated;

-- A person and their own rows. What a team may do is added below.
create policy "Own rows" on public.deal_contacts for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Own rows" on public.deals for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Own rows" on public.deal_deliverables for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Own rows" on public.deal_fees for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Own rows" on public.deal_payments for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Own rows" on public.media_kits for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Teams -------------------------------------------------------------------------

call private.share_with_teams('deal_contacts', 1000);
-- A deal takes its fee and payments with it, so deleting one needs an admin.
call private.share_with_teams('deals', 1000, 'editor', 'admin');
call private.share_with_teams('deal_deliverables', 3000);
call private.share_with_teams('deal_fees', 1000, 'admin', 'admin');
call private.share_with_teams('deal_payments', 3000, 'admin', 'admin');
call private.share_with_teams('media_kits', 30);

-- Money is not for everyone in the team.
alter policy "Team reads" on public.deal_fees
  using (team_id = any ((select private.my_teams('admin'))::uuid[]));
alter policy "Team reads" on public.deal_payments
  using (team_id = any ((select private.my_teams('admin'))::uuid[]));

-- A row and what it points at have the same owner. With user_id empty the keys
-- above don't apply, and these do. A stolen id fails here.
alter table public.deal_contacts
  add constraint deal_contacts_team_key unique (id, team_id);
alter table public.deals
  add constraint deals_team_key unique (id, team_id),
  add constraint deals_team_contact foreign key (contact_id, team_id)
    references public.deal_contacts (id, team_id) on delete set null (contact_id);
alter table public.deal_deliverables
  add constraint deal_deliverables_team_deal foreign key (deal_id, team_id)
    references public.deals (id, team_id) on delete cascade,
  add constraint deal_deliverables_team_project foreign key (project_id, team_id)
    references public.projects (id, team_id) on delete set null (project_id),
  add constraint deal_deliverables_team_script foreign key (script_id, team_id)
    references public.scripts (id, team_id) on delete set null (script_id);
alter table public.deal_fees
  add constraint deal_fees_team_deal foreign key (deal_id, team_id)
    references public.deals (id, team_id) on delete cascade;
alter table public.deal_payments
  add constraint deal_payments_team_deal foreign key (deal_id, team_id)
    references public.deals (id, team_id) on delete cascade;

-- A person has one kit. A team has one for each creator it works for.
alter table public.media_kits
  add column creator_profile_id uuid,
  add constraint media_kits_team_has_creator
    check ((team_id is null) = (creator_profile_id is null)),
  add constraint media_kits_team_creator_key unique (team_id, creator_profile_id),
  add constraint media_kits_team_creator foreign key (creator_profile_id, team_id)
    references public.creator_profiles (id, team_id) on delete cascade;

create index deal_contacts_team on public.deal_contacts (team_id) where team_id is not null;
create index deals_team on public.deals (team_id, created_at) where team_id is not null;
create index deal_deliverables_team on public.deal_deliverables (team_id, created_at)
  where team_id is not null;
create index deal_fees_team on public.deal_fees (team_id) where team_id is not null;
create index deal_payments_team on public.deal_payments (team_id, created_at)
  where team_id is not null;
