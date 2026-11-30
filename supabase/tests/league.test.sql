-- League database tests (pgTAP). Run: .\scripts\supabase.ps1 test db
begin;
select plan(33);

-- Players: p1..p8 finished accounts with Premium; g1 a guest; f1 a free account.
insert into auth.users (id, instance_id, aud, role, email, is_anonymous)
select ('00000000-0000-0000-0000-0000000001' || lpad(n::text, 2, '0'))::uuid, '00000000-0000-0000-0000-000000000000',
       'authenticated', 'authenticated', 'p' || n || '@test.local', false
from generate_series(1, 8) n;
insert into auth.users (id, instance_id, aud, role, email, is_anonymous) values
  ('00000000-0000-0000-0000-000000000201', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true),
  ('00000000-0000-0000-0000-000000000301', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'f1@test.local', false);
update public.profiles set display_name = 'Player ' || right(id::text, 2)
  where id::text like '00000000-0000-0000-0000-0000000001%' or id = '00000000-0000-0000-0000-000000000301';
update public.entitlements set premium_lifetime = true where user_id::text like '00000000-0000-0000-0000-0000000001%';

-- Who may play
select throws_like($$select public.league_start('00000000-0000-0000-0000-000000000201', 1)$$, '%free account%', 'a guest can''t play');
select throws_like($$select public.league_start('00000000-0000-0000-0000-000000000301', 1)$$, '%Premium%', 'a free account can''t play');

-- Runs per day
select ok((public.league_start('00000000-0000-0000-0000-000000000101', 11) ->> 'runsUsed')::int = 1, 'first run of the day');
select is((select count(*)::int from public.division_members where user_id = '00000000-0000-0000-0000-000000000101'), 1, 'the first run joins a division');
select is((select rank from public.divisions d join public.division_members m on m.division_id = d.id
           where m.user_id = '00000000-0000-0000-0000-000000000101'), 'Bronze', 'new players start in Bronze');
select ok((public.league_start('00000000-0000-0000-0000-000000000101', 12) ->> 'runsUsed')::int = 2, 'second run');
select is((select count(*)::int from public.league_attempts where user_id = '00000000-0000-0000-0000-000000000101' and status = 'abandoned'), 1,
          'starting again ends the run left open');
select ok((public.league_start('00000000-0000-0000-0000-000000000101', 13) ->> 'runsUsed')::int = 3, 'third run');
select throws_like($$select public.league_start('00000000-0000-0000-0000-000000000101', 14)$$, '%No League Runs left%', 'a 4th run on the same day is refused');
select is((select count(*)::int from public.division_members where user_id = '00000000-0000-0000-0000-000000000101'), 1, 'still one division for the week');

-- Rounds: shown, then checked
create temp table run as
  select (public.league_start('00000000-0000-0000-0000-000000000102', 21) ->> 'attempt')::uuid as id;
select is(public.league_round('00000000-0000-0000-0000-000000000102', (select id from run), 1, 15000), 21::bigint, 'round 1 returns the run''s seed');
select throws_like($$select public.league_round('00000000-0000-0000-0000-000000000102', (select id from run), 3, 15000)$$, '%Wrong round%', 'rounds can''t be skipped');
select throws_like($$select public.league_round('00000000-0000-0000-0000-000000000101', (select id from run), 1, 15000)$$, '%not found%', 'nobody else can play your run');
select is((public.league_submit('00000000-0000-0000-0000-000000000102', (select id from run), 1, '{0,1}', true, 9000, 1000) ->> 'rounds')::int, 1, 'a right answer clears the round');
select throws_like($$select public.league_submit('00000000-0000-0000-0000-000000000102', (select id from run), 1, '{0}', true, 9000, 0)$$, '%Wrong round%', 'a round is checked once');
select is((select best_rounds || '/' || best_ms from public.division_members where user_id = '00000000-0000-0000-0000-000000000102'), '1/9000',
          'the best run updates as soon as a round is cleared');
do $$ begin perform public.league_round('00000000-0000-0000-0000-000000000102', (select id from run), 2, 12000); end $$;
select is((public.league_submit('00000000-0000-0000-0000-000000000102', (select id from run), 2, '{0}', true, 200, 3000) ->> 'rejected')::boolean, true,
          'an impossibly fast rebuild is rejected');
select is((select status from public.league_attempts where id = (select id from run)), 'rejected', 'the run is marked rejected');
select is((select best_rounds from public.division_members where user_id = '00000000-0000-0000-0000-000000000102'), 1, 'a rejected round doesn''t count');

-- A full division of 7 with scores: p3 best, then p4, p5, p2 (1 round), p6, p7, p8 nothing.
do $$
declare
  u int;
  a uuid;
  r int;
begin
  for u in 3..8 loop
    a := (public.league_start(('00000000-0000-0000-0000-0000000001' || lpad(u::text, 2, '0'))::uuid, u) ->> 'attempt')::uuid;
    for r in 1..greatest(0, 6 - u) loop
      perform public.league_round(('00000000-0000-0000-0000-0000000001' || lpad(u::text, 2, '0'))::uuid, a, r, 10000);
      perform public.league_submit(('00000000-0000-0000-0000-0000000001' || lpad(u::text, 2, '0'))::uuid, a, r, '{0}', true, 5000, 0);
    end loop;
  end loop;
end $$;
select is((select size from public.divisions d join public.division_members m on m.division_id = d.id
           where m.user_id = '00000000-0000-0000-0000-000000000101'), 8, 'everyone joined the same division');

-- Close the week (forced, it isn't over yet)
create temp table wk as select (public.league_week_at(now())).id as id;
-- Not the last week of a season here (that's tested below), whatever today's week is.
update public.league_weeks set number = 1001, season = 251 where id = (select id from wk);
select is(public.league_close_week((select id from wk)), 'not over yet', 'a week can''t close early by accident');
select ok(public.league_close_week((select id from wk), true) like 'closed%', 'the week closes');
select is((select final_place from public.division_members where user_id = '00000000-0000-0000-0000-000000000103'), 1, 'most rounds is 1st');
select is((select rank from public.profiles where id = '00000000-0000-0000-0000-000000000103'), 'Silver', '1st moves up');
select is((select rank from public.profiles where id = '00000000-0000-0000-0000-000000000101'), 'Bronze', 'Bronze can''t move down');
select is((select crowns from public.grants where user_id = '00000000-0000-0000-0000-000000000103' and source = 'league_week'), 15, '1st gets 15 crowns');
select is((select title from public.league_results where user_id = '00000000-0000-0000-0000-000000000103'), 'Week ' || (select number from public.league_weeks where id = (select id from wk)) || ' Champion',
          '1st gets the champion title');
select is((select count(*)::int from public.hall_of_fame where week_id = (select id from wk)), 1, 'the winner is in the Hall of Fame');
select is(public.league_close_week((select id from wk), true), 'already closed', 'closing twice does nothing');
select is((select count(*)::int from public.grants where source = 'league_week'), 3, 'only the top 3 get crowns, once');

-- The last week of a season: a monthly trophy in the best rank reached, then everyone drops one rank.
insert into public.league_weeks (id, number, season, starts_at, ends_at)
  values ('WT', 4000, 1000, now() - interval '8 days', now() - interval '1 day');
insert into public.divisions (week_id, rank, number, size) values ('WT', 'Silver', 1, 1);
insert into public.division_members (division_id, week_id, user_id, best_rounds, best_ms, best_at)
  select id, 'WT', '00000000-0000-0000-0000-000000000104', 4, 20000, now() from public.divisions where week_id = 'WT';
select ok(public.league_close_week('WT') like 'closed%', 'a finished week closes without forcing');
select is((select rank_before from public.league_results where week_id = 'WT' and kind = 'season'), 'Gold', 'the season trophy is in the best rank reached');
select is((select rank from public.profiles where id = '00000000-0000-0000-0000-000000000104'), 'Silver', 'a new season moves everyone down one rank');

select * from finish();
rollback;
