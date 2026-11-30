// League Runs (docs/league-backend-plan.md). The server makes every board and checks every answer,
// with the same code as the app (_shared/game.ts, _shared/leagueRules.ts), so a changed app can't
// claim a round it didn't solve.
//
// POST { action: 'start', version?, device? }        → a new run (one of 3 a day) and its first board
// POST { action: 'round', attempt, round }           → the next board (the server notes when it was shown)
// POST { action: 'submit', attempt, round, turns, ms } → checks the board; right = carry on, wrong = the run ends
// POST { action: 'abandon', attempt }                → the app was left: the run ends, cleared rounds count
//
// Each board comes from the run's random seed + LEAGUE_SECRET + the round number, so nobody can
// work boards out ahead of time, and the same round always gives the same board.
import { admin, cors, json } from '../_shared/purchases.ts';
import { checkBoard, createRound, hashString, norm, sidesOf } from '../_shared/game.ts';
import { leagueRoundDef } from '../_shared/leagueRules.ts';

/** Fastest believable rebuild: 0.3 s for every tile that needed turning. */
const MS_PER_TILE = 300;

function board(secret: string, seed: number, n: number) {
  const def = leagueRoundDef(n);
  return { def, round: createRound(def, hashString(`${secret}:${seed}:${n}`)) };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const secret = Deno.env.get('LEAGUE_SECRET');
  if (!secret) return json({ error: 'The League is not set up yet.' }, 500);

  const db = admin();
  const token = req.headers.get('Authorization')?.replace('Bearer ', '');
  const { data: auth, error: authError } = await db.auth.getUser(token);
  if (authError || !auth.user) return json({ error: 'Sign in first.' }, 401);
  const uid = auth.user.id;
  const body = await req.json().catch(() => ({}));

  // Next board of a run: record that it was shown, then build it from the seed.
  async function issue(attempt: string, n: number) {
    const def = leagueRoundDef(n);
    const { data: seed, error } = await db.rpc('league_round', { p_user: uid, p_attempt: attempt, p_round: n, p_memorize_ms: def.seconds * 1000 });
    if (error) throw new Error(error.message);
    return board(secret!, Number(seed), n);
  }

  try {
    if (body.action === 'start') {
      const seed = crypto.getRandomValues(new Uint32Array(1))[0];
      const { data, error } = await db.rpc('league_start', {
        p_user: uid,
        p_seed: seed,
        p_version: typeof body.version === 'string' ? body.version.slice(0, 32) : null,
        p_device: typeof body.device === 'string' ? body.device.slice(0, 64) : null,
      });
      if (error) return json({ error: error.message }, 400);
      const first = await issue(data.attempt, 1);
      return json({ attempt: data.attempt, runsUsed: data.runsUsed, n: 1, ...first });
    }

    if (body.action === 'round') {
      const n = Number(body.round);
      if (typeof body.attempt !== 'string' || !Number.isInteger(n) || n < 1) return json({ error: 'bad request' }, 400);
      return json({ n, ...(await issue(body.attempt, n)) });
    }

    if (body.action === 'submit') {
      const n = Number(body.round);
      const turns: unknown = body.turns;
      if (typeof body.attempt !== 'string' || !Number.isInteger(n) || n < 1) return json({ error: 'bad request' }, 400);
      const { data: run } = await db.from('league_attempts').select('seed').eq('id', body.attempt).eq('user_id', uid).maybeSingle();
      if (!run) return json({ error: 'Run not found.' }, 404);
      const { def, round } = board(secret, Number(run.seed), n);
      if (!Array.isArray(turns) || turns.length !== round.target.length || !turns.every((t) => Number.isInteger(t))) {
        return json({ error: 'bad turns' }, 400);
      }
      const results = checkBoard(round, turns as number[]);
      const correct = results.every(Boolean);
      const sides = sidesOf(def);
      const needed = round.target.filter((t, i) => norm(t - round.start[i], sides) !== 0).length;
      const { data, error } = await db.rpc('league_submit', {
        p_user: uid,
        p_attempt: body.attempt,
        p_round: n,
        p_turns: turns,
        p_correct: correct,
        p_client_ms: Math.max(0, Math.round(Number(body.ms) || 0)),
        p_min_ms: needed * MS_PER_TILE,
      });
      if (error) return json({ error: error.message }, 400);
      return json({ ...data, results });
    }

    if (body.action === 'abandon') {
      if (typeof body.attempt !== 'string') return json({ error: 'bad request' }, 400);
      await db.rpc('league_abandon', { p_user: uid, p_attempt: body.attempt });
      return json({ ok: true });
    }
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 400);
  }
  return json({ error: 'unknown action' }, 400);
});
