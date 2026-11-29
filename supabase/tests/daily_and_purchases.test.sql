-- Database tests (pgTAP). Run: .\scripts\supabase.ps1 test db   (CI runs them on every push)
begin;
select plan(16);

-- Two test players
insert into auth.users (id, instance_id, aud, role, email)
values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a1@test.local'),
       ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'b2@test.local');

select ok(exists (select 1 from public.entitlements where user_id = '00000000-0000-0000-0000-0000000000a1'), 'a new user gets an entitlements row');

-- ---- Streaks ----
update public.streaks set shields = 1 where user_id = '00000000-0000-0000-0000-0000000000a1';
insert into public.streaks (user_id, shields) values ('00000000-0000-0000-0000-0000000000a1', 1) on conflict (user_id) do update set shields = 1;

select is((public.record_daily('00000000-0000-0000-0000-0000000000a1', '2027-01-01', 9, 9, 20000, 2) ->> 'current')::int, 1, 'first day starts the streak');
select is((public.record_daily('00000000-0000-0000-0000-0000000000a1', '2027-01-02', 9, 9, 20000, 2) ->> 'current')::int, 2, 'next day adds one');
select is((public.record_daily('00000000-0000-0000-0000-0000000000a1', '2027-01-02', 9, 9, 20000, 2) ->> 'duplicate')::boolean, true, 'only one result per day');
select is((public.record_daily('00000000-0000-0000-0000-0000000000a1', '2027-01-04', 9, 9, 20000, 2) ->> 'shieldsUsed')::int, 1, 'a missed day uses a shield');
select is((select current from public.streaks where user_id = '00000000-0000-0000-0000-0000000000a1'), 3, 'the shield kept the streak');
select public.record_daily('00000000-0000-0000-0000-0000000000a1', d::date, 9, 9, 20000, 2) from generate_series('2027-01-05'::date, '2027-01-08'::date, '1 day') d;
select is((select current from public.streaks where user_id = '00000000-0000-0000-0000-0000000000a1'), 7, 'seven days in a row');
select is((select stars from public.grants where user_id = '00000000-0000-0000-0000-0000000000a1' and source = 'streak'), 10, 'day 7 gives 10 stars');
select is((public.record_daily('00000000-0000-0000-0000-0000000000a1', '2027-01-12', 9, 9, 20000, 2) ->> 'current')::int, 1, 'missing days without shields resets the streak');
select is((select best from public.streaks where user_id = '00000000-0000-0000-0000-0000000000a1'), 7, 'the best streak is kept');

-- ---- Purchases ----
select is(public.apply_purchase_event('{"id":"t1","type":"INITIAL_PURCHASE","app_user_id":"00000000-0000-0000-0000-0000000000b2","product_id":"plus_yearly","store":"TEST"}'), 'ok', 'yearly purchase applied');
select is(public.apply_purchase_event('{"id":"t1","type":"INITIAL_PURCHASE","app_user_id":"00000000-0000-0000-0000-0000000000b2","product_id":"plus_yearly","store":"TEST"}'), 'duplicate', 'the same event twice is ignored');
select is((select premium from public.entitlements where user_id = '00000000-0000-0000-0000-0000000000b2'), true, 'Plus gives Premium');
select is((select stars || '/' || crowns from public.grants where user_id = '00000000-0000-0000-0000-0000000000b2'), '150/5', 'the purchase gives the monthly gift');
update public.grants set created_at = now() - interval '31 days' where user_id = '00000000-0000-0000-0000-0000000000b2';
select is(public.grant_yearly_gifts(), 1, 'yearly members get the next gift after 30 days');
select is(public.grant_yearly_gifts(), 0, 'but never twice');

select * from finish();
rollback;
