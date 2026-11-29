-- Daily puzzle: no worldwide leaderboard (decided 2026-11-29). At the end of the puzzle the
-- player sees what share of today's players solved it (all tiles right).
drop function if exists public.daily_leaderboard(date);

create function public.daily_solved_share(p_day date)
returns table (players bigint, solved bigint)
language sql stable security definer set search_path = '' as $$
  select count(*), count(*) filter (where correct = total)
  from public.daily_results
  where day = p_day and not offline;
$$;
revoke execute on function public.daily_solved_share(date) from public, anon;
grant execute on function public.daily_solved_share(date) to authenticated, service_role;
