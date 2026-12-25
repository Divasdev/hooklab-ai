-- Paid plans: who subscribed to what, what was paid, and which messages of the
-- payment provider were handled. People can read their own rows. Nobody writes to
-- these tables directly, not even the server's own key: every change goes through
-- one of the functions at the end, and only the server may call those.
--
-- Whether someone has Pro is never stored. It follows from the payments: Pro lasts
-- to the end of the last period that was paid and not refunded. That makes the
-- result the same in whatever order the provider's messages arrive.

create table public.billing_customers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  provider text not null check (provider ~ '^[a-z]{2,20}$'),
  provider_ref text not null check (length(provider_ref) between 1 and 80),
  created_at timestamptz not null default now(),
  -- One payer can pay for two accounts, so this isn't unique by itself.
  unique (user_id, provider, provider_ref)
);

create table public.billing_subscriptions (
  id uuid primary key default gen_random_uuid(),
  -- Records of money stay when an account is deleted, without the person.
  user_id uuid references auth.users (id) on delete set null,
  provider text not null check (provider ~ '^[a-z]{2,20}$'),
  mode text not null check (mode in ('test', 'live')),
  plan text not null check (plan in ('pro_monthly', 'pro_yearly')),
  -- What was agreed when it started. A later price doesn't change it.
  provider_plan text not null check (length(provider_plan) between 1 and 80),
  amount integer not null check (amount > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  provider_ref text check (length(provider_ref) between 1 and 80),
  status text not null default 'starting' check (status in (
    'starting', 'created', 'authenticated', 'active', 'pending', 'halted',
    'paused', 'cancelled', 'completed', 'expired'
  )),
  -- When the provider said so. An older message never replaces a newer one.
  status_at timestamptz not null default to_timestamp(0),
  period_start timestamptz,
  period_end timestamptz,
  ended_at timestamptz,
  checkout_url text check (length(checkout_url) <= 500),
  checkout_expires_at timestamptz,
  checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_ref)
);
create index billing_subscriptions_owner
  on public.billing_subscriptions (user_id, created_at desc);

create table public.billing_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  subscription_id uuid not null references public.billing_subscriptions (id),
  provider text not null,
  provider_ref text not null check (length(provider_ref) between 1 and 80),
  invoice_ref text check (length(invoice_ref) <= 80),
  amount integer not null check (amount >= 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  -- "mismatch": money arrived, but not the amount or plan that was agreed.
  status text not null check (status in ('paid', 'failed', 'mismatch')),
  refunded_amount integer not null default 0 check (refunded_amount >= 0),
  period_start timestamptz,
  period_end timestamptz,
  paid_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_ref)
);
create index billing_payments_owner on public.billing_payments (user_id, paid_at desc);
create index billing_payments_subscription on public.billing_payments (subscription_id);

-- One row per message, so none is handled twice. No names, addresses or card
-- details: the message itself is not kept.
create table public.billing_events (
  provider text not null,
  event_ref text not null check (length(event_ref) between 1 and 120),
  -- The same message under a new id is still the same message.
  body_hash text not null check (body_hash ~ '^[0-9a-f]{64}$'),
  kind text not null check (length(kind) <= 80),
  happened_at timestamptz not null,
  received_at timestamptz not null default now(),
  subscription_ref text,
  payment_ref text,
  refunded_amount integer,
  outcome text not null default 'received',
  primary key (provider, event_ref),
  unique (provider, body_hash)
);
create index billing_events_refunds on public.billing_events (provider, payment_ref)
  where refunded_amount is not null;

create trigger billing_subscriptions_updated_at before update on public.billing_subscriptions
  for each row execute function private.set_updated_at();
create trigger billing_payments_updated_at before update on public.billing_payments
  for each row execute function private.set_updated_at();

-- Deleting an account doesn't stop the provider from charging. So an account with
-- a running subscription can't be deleted before that subscription is cancelled.
create function private.keep_paying_account() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select 1 from public.billing_subscriptions s
    where s.user_id = old.id
      and s.status in ('authenticated', 'active', 'pending', 'halted', 'paused')
  ) then
    raise exception 'subscription_running: cancel it before deleting the account'
      using errcode = 'P0001';
  end if;
  return old;
end;
$$;
create trigger keep_paying_account before delete on auth.users
  for each row execute function private.keep_paying_account();

-- Access ----------------------------------------------------------------------

alter table public.billing_customers enable row level security;
alter table public.billing_subscriptions enable row level security;
alter table public.billing_payments enable row level security;
alter table public.billing_events enable row level security;
revoke all on public.billing_customers, public.billing_subscriptions,
  public.billing_payments, public.billing_events
  from anon, authenticated, service_role;
grant select on public.billing_customers, public.billing_subscriptions,
  public.billing_payments to authenticated;

create policy "Read own customer records" on public.billing_customers
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Read own subscriptions" on public.billing_subscriptions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Read own payments" on public.billing_payments
  for select to authenticated using ((select auth.uid()) = user_id);
-- billing_events has no policy on purpose: it is for the server only.

-- Shared steps ----------------------------------------------------------------

create function private.billing_time(value jsonb) returns timestamptz
language sql immutable set search_path = '' as $$
  -- Milliseconds, as the server writes them. JSON null and a missing field: null.
  select to_timestamp((value #>> '{}')::double precision / 1000)
$$;

create function private.billing_millis(value timestamptz) returns bigint
language sql stable set search_path = '' as $$
  select (extract(epoch from value) * 1000)::bigint
$$;

-- Later in life counts as newer when two messages carry the same second.
create function private.billing_rank(status text) returns integer
language sql immutable set search_path = '' as $$
  select array_position(array[
    'starting', 'created', 'authenticated', 'active', 'pending', 'halted',
    'paused', 'completed', 'expired', 'cancelled'
  ], status)
$$;

-- Takes over what the provider says about a subscription. True when it was news.
-- What the server has just read there itself (just_read) is always news.
create function private.billing_set_status(
  target uuid, said jsonb, said_at timestamptz, just_read boolean
) returns boolean language plpgsql set search_path = '' as $$
declare
  next_status text := said ->> 'status';
  finished constant text[] := array['cancelled', 'completed', 'expired'];
begin
  update public.billing_subscriptions as s set
      status = next_status,
      status_at = case when just_read then said_at else greatest(said_at, s.status_at) end,
      period_start = coalesce(private.billing_time(said -> 'periodStart'), s.period_start),
      period_end = coalesce(private.billing_time(said -> 'periodEnd'), s.period_end),
      ended_at = coalesce(private.billing_time(said -> 'endedAt'), s.ended_at)
    where s.id = target
      -- What has ended stays ended, and an end is never too late to hear.
      and s.status <> all (finished)
      and (
        just_read
        or next_status = any (finished)
        or said_at > s.status_at
        or (said_at = s.status_at
            and private.billing_rank(next_status) > private.billing_rank(s.status))
      );
  return found;
end;
$$;

-- Records one payment. What it paid for is fixed the first time it is recorded,
-- so sending the same message again can't make Pro last longer.
create function private.billing_add_payment(target uuid, said jsonb, plan_ref text)
returns text language plpgsql set search_path = '' as $$
declare
  sub public.billing_subscriptions;
  outcome text;
begin
  select * into strict sub from public.billing_subscriptions where id = target;
  outcome := case
    when said ->> 'state' <> 'captured' then 'failed'
    when (said ->> 'amount')::integer = sub.amount
      and said ->> 'currency' = sub.currency
      and plan_ref = sub.provider_plan
      and private.billing_time(said -> 'periodEnd') is not null then 'paid'
    else 'mismatch'
  end;
  insert into public.billing_payments as p
      (user_id, subscription_id, provider, provider_ref, invoice_ref, amount,
       currency, status, refunded_amount, period_start, period_end, paid_at)
    values (
      sub.user_id, sub.id, sub.provider, said ->> 'ref', said ->> 'invoiceRef',
      (said ->> 'amount')::integer, said ->> 'currency', outcome,
      greatest(
        coalesce((said ->> 'refunded')::integer, 0),
        -- A refund can be announced before the payment it belongs to.
        coalesce((
          select max(e.refunded_amount) from public.billing_events e
          where e.provider = sub.provider and e.payment_ref = said ->> 'ref'
        ), 0)
      ),
      private.billing_time(said -> 'periodStart'),
      private.billing_time(said -> 'periodEnd'),
      private.billing_time(said -> 'at')
    )
    on conflict (provider, provider_ref) do update set
      status = case when p.status = 'failed' or excluded.status = 'paid'
        then excluded.status else p.status end,
      period_start = coalesce(p.period_start, excluded.period_start),
      period_end = coalesce(p.period_end, excluded.period_end),
      refunded_amount = greatest(p.refunded_amount, excluded.refunded_amount)
      where p.subscription_id = excluded.subscription_id;
  return outcome;
end;
$$;

-- What decides about Pro, for each subscription of a person.
create function private.billing_standing(target public.billing_subscriptions)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', target.id,
    'plan', target.plan,
    'mode', target.mode,
    'status', target.status,
    'paidUntil', (
      select private.billing_millis(max(p.period_end)) from public.billing_payments p
      where p.subscription_id = target.id and p.status = 'paid'
        and p.refunded_amount < p.amount
    ),
    'refunded', coalesce((
      select p.refunded_amount >= p.amount from public.billing_payments p
      where p.subscription_id = target.id and p.status = 'paid'
      order by p.period_end desc limit 1
    ), false)
  )
$$;

-- What the server may do --------------------------------------------------------
-- p_user is always the account the server has verified, never a value from a page.

-- The least that is needed to answer "does this account have Pro?".
create function public.billing_access(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.billing_standing(s)), '[]')
  from public.billing_subscriptions s
  where s.user_id = p_user and s.status not in ('starting', 'created')
$$;

-- For the plan page: subscriptions that matter now, and what was paid.
create function public.billing_overview(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'subscriptions', coalesce((
      select jsonb_agg(
        private.billing_standing(s) || jsonb_build_object(
          'amount', s.amount,
          'currency', s.currency,
          'periodEnd', private.billing_millis(s.period_end),
          'checkoutUrl', case when s.status = 'created' then s.checkout_url end,
          'checkoutExpiresAt', private.billing_millis(s.checkout_expires_at),
          'createdAt', private.billing_millis(s.created_at)
        ) order by s.created_at desc
      )
      from (
        select * from public.billing_subscriptions
        where user_id = p_user and status <> 'starting'
        order by created_at desc limit 20
      ) s
    ), '[]'),
    'payments', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', p.id,
          'ref', p.provider_ref,
          'plan', p.plan,
          'mode', p.mode,
          'amount', p.amount,
          'currency', p.currency,
          'status', p.status,
          'refunded', p.refunded_amount,
          'periodStart', private.billing_millis(p.period_start),
          'periodEnd', private.billing_millis(p.period_end),
          'at', private.billing_millis(p.paid_at)
        ) order by p.paid_at desc
      )
      from (
        select pay.*, sub.plan, sub.mode from public.billing_payments pay
        join public.billing_subscriptions sub on sub.id = pay.subscription_id
        where pay.user_id = p_user order by pay.paid_at desc limit 60
      ) p
    ), '[]')
  )
$$;

-- Before a checkout is made at the provider. Gives back an unfinished one when it
-- is for the same thing, and names the others so the server can close them.
create function public.billing_start(
  p_user uuid, p_provider text, p_mode text, p_plan text,
  p_provider_plan text, p_amount integer, p_currency text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  open_one public.billing_subscriptions;
  new_id uuid;
begin
  -- Two clicks, or two tabs, one after the other.
  perform pg_advisory_xact_lock(hashtextextended('billing:' || p_user, 0));
  if exists (
    select 1 from public.billing_subscriptions s
    where s.user_id = p_user and s.mode = p_mode
      and (
        s.status in ('authenticated', 'active', 'pending', 'halted', 'paused')
        or (s.status in ('cancelled', 'completed')
            and (private.billing_standing(s) ->> 'paidUntil')::double precision
                > private.billing_millis(now()))
      )
  ) then
    raise exception 'already_subscribed' using errcode = 'P0001';
  end if;

  select * into open_one from public.billing_subscriptions s
    where s.user_id = p_user and s.provider = p_provider and s.mode = p_mode
      and s.plan = p_plan and s.provider_plan = p_provider_plan
      and s.amount = p_amount and s.currency = p_currency
      and s.status = 'created' and s.checkout_url is not null
      and s.checkout_expires_at > now() + interval '10 minutes'
    order by s.created_at desc limit 1;
  if open_one.id is null then
    if (
      select count(*) from public.billing_subscriptions s
      where s.user_id = p_user and s.created_at > now() - interval '1 day'
    ) >= 10 then
      raise exception 'too_many_checkouts' using errcode = 'P0001';
    end if;
    insert into public.billing_subscriptions
        (user_id, provider, mode, plan, provider_plan, amount, currency)
      values (p_user, p_provider, p_mode, p_plan, p_provider_plan, p_amount, p_currency)
      returning id into new_id;
  end if;
  return jsonb_build_object(
    'id', coalesce(open_one.id, new_id),
    'checkoutUrl', open_one.checkout_url,
    'replaces', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'ref', s.provider_ref))
      from public.billing_subscriptions s
      where s.user_id = p_user and s.provider = p_provider and s.mode = p_mode
        and s.status = 'created' and s.provider_ref is not null
        and s.id <> coalesce(open_one.id, new_id)
        and s.checkout_expires_at > now()
    ), '[]')
  );
end;
$$;

-- After the provider made it. A message can be quicker and is then left alone.
create function public.billing_attach(
  p_user uuid, p_id uuid, p_provider_ref text, p_checkout_url text, p_expires_at timestamptz
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.billing_subscriptions s set
      provider_ref = coalesce(s.provider_ref, p_provider_ref),
      checkout_url = p_checkout_url,
      checkout_expires_at = p_expires_at,
      status = case when s.status = 'starting' then 'created' else s.status end
    where s.id = p_id and s.user_id = p_user
      and (s.provider_ref is null or s.provider_ref = p_provider_ref);
  if not found then
    raise exception 'subscription_not_found' using errcode = 'P0001';
  end if;
end;
$$;

-- Finds a person's own subscription at the provider. With p_check it also notes
-- that the provider is about to be asked, at most once in ten seconds.
create function public.billing_find(p_user uuid, p_id uuid, p_check boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  sub public.billing_subscriptions;
begin
  select * into sub from public.billing_subscriptions s
    where s.id = p_id and s.user_id = p_user and s.provider_ref is not null
    for update;
  if not found then
    raise exception 'subscription_not_found' using errcode = 'P0001';
  end if;
  if p_check then
    if sub.checked_at > now() - interval '10 seconds' then
      raise exception 'checked_just_now' using errcode = 'P0001';
    end if;
    update public.billing_subscriptions set checked_at = now() where id = sub.id;
  end if;
  return private.billing_standing(sub) || jsonb_build_object('ref', sub.provider_ref);
end;
$$;

-- Takes over what the server itself has just read at the provider.
create function public.billing_sync(p_user uuid, p_id uuid, p_said jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  sub public.billing_subscriptions;
  payment jsonb;
begin
  select * into sub from public.billing_subscriptions s
    where s.id = p_id and s.user_id = p_user
      and s.provider_ref = p_said ->> 'subscriptionRef'
    for update;
  if not found then
    raise exception 'subscription_not_found' using errcode = 'P0001';
  end if;
  -- The provider dates its messages in whole seconds and by its own clock. A
  -- message about the very moment of this reading must not look older than it.
  perform private.billing_set_status(sub.id, p_said,
    private.billing_time(p_said -> 'at') - interval '2 seconds', true);
  for payment in select * from jsonb_array_elements(coalesce(p_said -> 'payments', '[]')) loop
    perform private.billing_add_payment(sub.id, payment, p_said ->> 'planRef');
  end loop;
end;
$$;

-- One message of the provider, after the server has checked its signature. All of
-- it happens or none of it: when it fails, the provider sends the message again.
create function public.billing_apply(p_event jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  provider_name constant text := p_event ->> 'provider';
  event_id constant text := p_event ->> 'id';
  sub_ref constant text := p_event ->> 'subscriptionRef';
  checkout constant text := p_event ->> 'checkoutRef';
  refund constant jsonb := p_event -> 'refund';
  payment constant jsonb := p_event -> 'payment';
  sub public.billing_subscriptions;
  news boolean := false;
  result text;
begin
  insert into public.billing_events
      (provider, event_ref, body_hash, kind, happened_at, subscription_ref,
       payment_ref, refunded_amount)
    values (
      provider_name, event_id, p_event ->> 'hash', p_event ->> 'kind',
      private.billing_time(p_event -> 'at'), sub_ref,
      coalesce(refund ->> 'paymentRef', payment ->> 'ref'),
      (refund ->> 'amount')::integer
    )
    on conflict do nothing;
  if not found then return 'duplicate'; end if;

  if refund ->> 'paymentRef' is not null then
    update public.billing_payments p
      set refunded_amount = greatest(p.refunded_amount, (refund ->> 'amount')::integer)
      where p.provider = provider_name and p.provider_ref = refund ->> 'paymentRef';
    -- Not known yet: billing_add_payment looks here when the payment arrives.
    result := case when found then 'applied' else 'waiting' end;
  elsif sub_ref is not null then
    select * into sub from public.billing_subscriptions s
      where s.provider = provider_name and s.provider_ref = sub_ref for update;
    if not found and checkout ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
      -- Made at the provider, but the answer never reached us.
      update public.billing_subscriptions s set provider_ref = sub_ref
        where s.id = checkout::uuid and s.provider = provider_name
          and s.provider_ref is null and s.provider_plan = p_event ->> 'planRef'
        returning * into sub;
    end if;
    if sub.id is null then
      result := 'unknown_subscription';
    else
      news := private.billing_set_status(
        sub.id, p_event, private.billing_time(p_event -> 'at'), false);
      if payment ->> 'ref' is not null then
        result := private.billing_add_payment(sub.id, payment, p_event ->> 'planRef');
      end if;
      result := case
        when result = 'mismatch' then 'mismatch'
        when result is not null or news then 'applied'
        else 'older'
      end;
      if sub.user_id is not null and p_event ->> 'customerRef' is not null then
        insert into public.billing_customers (user_id, provider, provider_ref)
          values (sub.user_id, provider_name, p_event ->> 'customerRef')
          on conflict do nothing;
      end if;
    end if;
  else
    result := 'ignored';
  end if;

  update public.billing_events set outcome = result
    where provider = provider_name and event_ref = event_id;
  return result;
end;
$$;

revoke all on function
  private.billing_time(jsonb), private.billing_millis(timestamptz),
  private.billing_rank(text),
  private.billing_set_status(uuid, jsonb, timestamptz, boolean),
  private.billing_add_payment(uuid, jsonb, text),
  private.billing_standing(public.billing_subscriptions),
  private.keep_paying_account()
  from public;
revoke all on function
  public.billing_access(uuid), public.billing_overview(uuid),
  public.billing_start(uuid, text, text, text, text, integer, text),
  public.billing_attach(uuid, uuid, text, text, timestamptz),
  public.billing_find(uuid, uuid, boolean), public.billing_sync(uuid, uuid, jsonb),
  public.billing_apply(jsonb)
  from public, anon, authenticated;
grant execute on function
  public.billing_access(uuid), public.billing_overview(uuid),
  public.billing_start(uuid, text, text, text, text, integer, text),
  public.billing_attach(uuid, uuid, text, text, timestamptz),
  public.billing_find(uuid, uuid, boolean), public.billing_sync(uuid, uuid, jsonb),
  public.billing_apply(jsonb)
  to service_role;
