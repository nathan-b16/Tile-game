-- Table permissions for the app (docs/sign-in-flow.md).
--
-- Newer Supabase cloud projects no longer give the API roles access to new tables automatically,
-- so the app got "permission denied for table profiles / entitlements / streaks / game_saves..."
-- and could never load the signed-in account: it looked like a guest forever. (The local
-- Supabase still grants them by default, which is why it worked there.)
--
-- Row Level Security still decides WHICH rows each player sees (only their own, except public
-- profiles and settings). These grants only allow the kind of access the policies were written
-- for. Everything players must not write (entitlements, purchases, grants, streaks, Daily results)
-- stays read-only: those change only through the server functions.

grant usage on schema public to anon, authenticated, service_role;

-- Read: your own rows (RLS), public profiles and settings.
grant select on public.profiles, public.accounts_private, public.entitlements, public.purchase_events,
  public.grants, public.game_saves, public.devices, public.settings,
  public.daily_results, public.streaks
  to authenticated;
grant select on public.profiles, public.settings to anon;

-- Write: only the cloud save and your devices (RLS: your own rows only).
grant insert, update on public.game_saves to authenticated;
grant insert, update, delete on public.devices to authenticated;

-- The server (Edge Functions, webhooks) uses the service role: full access.
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- guest_merges, daily_starts: no player access at all (only the server functions use them).
