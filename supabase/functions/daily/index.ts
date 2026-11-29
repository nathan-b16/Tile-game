// Daily puzzle (docs/roadmap-features-and-engineering.md, A1).
// POST { action: 'get' }                          → today's board (the clock starts the first time)
// POST { action: 'submit', turns, buildMs }       → checks the board, saves the result, updates the streak,
//                                                    and says how many of today's players solved it
// The board is rebuilt from the day + DAILY_SECRET with the same code as the app (_shared/game.ts,
// _shared/daily.ts), so everyone gets the same board and nobody can work it out ahead of time.
import { admin, cors, json } from '../_shared/purchases.ts';
import { checkBoard, createRound, hashString, scoreStars } from '../_shared/game.ts';
import { dailyDef, utcDayString } from '../_shared/daily.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const secret = Deno.env.get('DAILY_SECRET');
  if (!secret) return json({ error: 'Daily puzzle is not set up' }, 500);

  const db = admin();
  const token = req.headers.get('Authorization')?.replace('Bearer ', '');
  const { data: auth, error: authError } = await db.auth.getUser(token);
  if (authError || !auth.user) return json({ error: 'sign in first' }, 401);
  const uid = auth.user.id;

  const body = await req.json().catch(() => ({}));
  const day = utcDayString();
  const def = dailyDef(day);
  const round = createRound(def, hashString(`${secret}:${day}`));

  if (body.action === 'get') {
    // The first open of the day starts the clock; opening again continues the same try.
    await db.from('daily_starts').upsert({ user_id: uid, day }, { onConflict: 'user_id,day', ignoreDuplicates: true });
    const [{ data: start }, { data: result }] = await Promise.all([
      db.from('daily_starts').select('started_at').eq('user_id', uid).eq('day', day).single(),
      db.from('daily_results').select('correct,total,ms,stars').eq('user_id', uid).eq('day', day).maybeSingle(),
    ]);
    return json({ day, def, round, startedAt: start?.started_at, result });
  }

  if (body.action === 'submit') {
    const turns: unknown = body.turns;
    if (!Array.isArray(turns) || turns.length !== round.target.length || !turns.every((t) => Number.isInteger(t))) {
      return json({ error: 'bad turns' }, 400);
    }
    const { data: start } = await db.from('daily_starts').select('started_at').eq('user_id', uid).eq('day', day).maybeSingle();
    if (!start) return json({ error: 'open the puzzle first' }, 400);

    const results = checkBoard(round, turns as number[]);
    const correct = results.filter(Boolean).length;
    // Time = from opening the puzzle to now, measured by the server (the phone's clock isn't trusted).
    const ms = Math.max(0, Date.now() - Date.parse(start.started_at));
    // Stars use the rebuild time the app reports, but never more generous than the server's clock allows.
    const buildMs = Math.min(Math.max(0, Number(body.buildMs) || 0), ms);
    const stars = scoreStars(def, correct, Math.round(buildMs / 1000), 0);

    const { data: streak, error } = await db.rpc('record_daily', { p_user: uid, p_day: day, p_correct: correct, p_total: results.length, p_ms: ms, p_stars: stars });
    if (error) return json({ error: error.message }, 500);
    if (streak?.duplicate) return json({ error: "You've already played today's puzzle." }, 409);
    // How many of today's players solved it (all tiles right), including this one.
    const { data: share } = await db.rpc('daily_solved_share', { p_day: day });
    const row = Array.isArray(share) ? share[0] : share;
    return json({ day, results, correct, total: results.length, ms, stars, streak, players: Number(row?.players ?? 1), solved: Number(row?.solved ?? 0) });
  }

  return json({ error: 'unknown action' }, 400);
});
