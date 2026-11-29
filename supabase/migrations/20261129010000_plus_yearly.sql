-- Premium Plus yearly ($59.99/year, decided 2026-11-29).
-- A yearly subscriber still gets the monthly gift every month: the first one with the purchase
-- (and each yearly renewal), the other eleven from a daily scheduled job.

-- Which Plus product the player has (plus_monthly / plus_yearly), for the gift job and "Your plan".
alter table public.entitlements add column plus_product text;

create or replace function public.apply_purchase_event(e jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  ev_id text := e ->> 'id';
  ev_type text := e ->> 'type';
  product text := e ->> 'product_id';
  uid uuid;
  is_plus boolean;
  expires timestamptz;
  refund boolean := coalesce(e ->> 'cancel_reason', '') = 'CUSTOMER_SUPPORT';
  gift jsonb;
begin
  if ev_id is null or ev_type is null then raise exception 'Event needs id and type'; end if;

  -- RevenueCat app_user_id is our account id. Anonymous RevenueCat ids ($RCAnonymousID…) are ignored.
  begin
    uid := (e ->> 'app_user_id')::uuid;
  exception when others then
    uid := null;
  end;

  -- Already handled? (webhooks can arrive more than once)
  insert into public.purchase_events (id, user_id, type, product_id, store, price, currency, happened_at, payload)
  values (
    ev_id, uid, ev_type, product, e ->> 'store',
    nullif(e ->> 'price', '')::numeric, e ->> 'currency',
    coalesce(to_timestamp((e ->> 'event_timestamp_ms')::bigint / 1000.0), now()), e
  )
  on conflict (id) do nothing;
  if not found then return 'duplicate'; end if;

  if uid is null or not exists (select 1 from auth.users where id = uid) then return 'unknown user'; end if;

  is_plus := product like 'plus%';
  expires := case when e ? 'expiration_at_ms' and e ->> 'expiration_at_ms' is not null
                  then to_timestamp((e ->> 'expiration_at_ms')::bigint / 1000.0) end;

  if not is_plus then
    -- One-time Premium
    if ev_type in ('INITIAL_PURCHASE', 'NON_RENEWING_PURCHASE') then
      update public.entitlements set premium_lifetime = true, last_event_id = ev_id, updated_at = now() where user_id = uid;
    elsif ev_type = 'CANCELLATION' and refund then
      update public.entitlements set premium_lifetime = false, last_event_id = ev_id, updated_at = now() where user_id = uid;
    end if;
    return 'ok';
  end if;

  -- Premium Plus subscription (monthly or yearly)
  if ev_type in ('INITIAL_PURCHASE', 'RENEWAL', 'UNCANCELLATION', 'PRODUCT_CHANGE') then
    update public.entitlements
      set plus_active = true, plus_expires_at = expires, plus_will_renew = true, plus_in_grace = false,
          plus_store = coalesce(lower(e ->> 'store'), plus_store), plus_product = product,
          last_event_id = ev_id, updated_at = now()
      where user_id = uid;
    -- Gift with every payment (first purchase and each renewal), once per event.
    if ev_type in ('INITIAL_PURCHASE', 'RENEWAL') then
      select value into gift from public.settings where key = 'plus_monthly_gift';
      insert into public.grants (user_id, source, stars, crowns, event_id)
      values (uid, 'plus_monthly', coalesce((gift ->> 'stars')::int, 0), coalesce((gift ->> 'crowns')::int, 0), ev_id)
      on conflict (event_id) do nothing;
    end if;
  elsif ev_type = 'CANCELLATION' then
    if refund then
      update public.entitlements set plus_active = false, plus_will_renew = false, plus_in_grace = false,
        last_event_id = ev_id, updated_at = now() where user_id = uid;
      -- Take back gifts not yet moved into the wallet.
      update public.grants set revoked_at = now()
        where user_id = uid and source = 'plus_monthly' and claimed_at is null and revoked_at is null;
    else
      -- Cancelled: stays active until the end of the paid period.
      update public.entitlements set plus_will_renew = false, last_event_id = ev_id, updated_at = now() where user_id = uid;
    end if;
  elsif ev_type = 'BILLING_ISSUE' then
    update public.entitlements set plus_in_grace = true, last_event_id = ev_id, updated_at = now() where user_id = uid;
  elsif ev_type = 'EXPIRATION' then
    update public.entitlements set plus_active = false, plus_will_renew = false, plus_in_grace = false,
      last_event_id = ev_id, updated_at = now() where user_id = uid;
  end if;
  return 'ok';
end $$;

revoke execute on function public.apply_purchase_event(jsonb) from public, anon, authenticated;
grant execute on function public.apply_purchase_event(jsonb) to service_role;

-- Monthly gifts for yearly subscribers: anyone on plus_yearly whose last gift is 30+ days old gets
-- the next one. Safe to run any number of times a day (one gift per player per 30 days).
create function public.grant_yearly_gifts() returns int
language plpgsql security definer set search_path = '' as $$
declare
  gift jsonb;
  n int;
begin
  select value into gift from public.settings where key = 'plus_monthly_gift';
  insert into public.grants (user_id, source, stars, crowns, event_id)
  select en.user_id, 'plus_monthly', coalesce((gift ->> 'stars')::int, 0), coalesce((gift ->> 'crowns')::int, 0),
         'yearly-' || en.user_id || '-' || to_char(now(), 'YYYY-MM-DD')
  from public.entitlements en
  where en.plus_active and en.plus_product = 'plus_yearly'
    and not exists (
      select 1 from public.grants g
      where g.user_id = en.user_id and g.source = 'plus_monthly' and g.created_at > now() - interval '30 days'
    )
  on conflict (event_id) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.grant_yearly_gifts() from public, anon, authenticated;

-- Run it every day at 03:00 UTC.
create extension if not exists pg_cron;
select cron.schedule('yearly-plus-gifts', '0 3 * * *', $$select public.grant_yearly_gifts()$$);
