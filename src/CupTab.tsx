// League → Cup: the Champions' Cup bracket (docs/tournament-plan.md), sample players until the
// League backend exists. Your match (when you're in the Cup) sits on top with a Play button.
// Round 1 is a row of four matches; the bracket itself has two sides of 4 players (the
// quarter-finals), each side narrowing to a semi-final, with the Final in the middle. Every round
// has a live timer above it.
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { ChampionsCupTrophy } from './ChampionsCup';
import { cupInfo, CupMatch, CupPlayer, CupRound, CupView, ROUND_NAMES } from './cup';
import { formatTime, RunRecord } from './game';
import { INK, PAINT } from './theme';
import { Block, type } from './ui';

const HOUR = 3600000;
const DAY = 24 * HOUR;

// Bracket geometry: two rows a card, two cards a side column (centered at 1/4 and 3/4 of the height).
const CARD_W = 150;
const ROW_H = 30;
const CARD_H = ROW_H * 2 + 1;
const BODY_H = CARD_H * 2 + 44;
const LINK_W = 16;
const LINE = 'rgba(122,75,34,0.45)';

const yourResultText: Record<NonNullable<CupView['yourResult']>, string> = {
  playing: '',
  out: "You're out of this Cup. Well played! Qualify again for the next one.",
  champion: "You won the Champions' Cup! +15 crowns, the Cup trophy and a new title.",
  second: 'Runner-up! You reached the Final.',
  third: 'You won the 3rd-place match.',
  fourth: 'You reached the semi-finals.',
};

const two = (n: number) => String(n).padStart(2, '0');
/** 1 d 04:12:09, or 04:12:09 under a day. */
function clock(ms: number) {
  const d = Math.floor(ms / DAY);
  const h = Math.floor((ms % DAY) / HOUR);
  const m = Math.floor((ms % HOUR) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${d > 0 ? `${d} d ` : ''}${two(h)}:${two(m)}:${two(s)}`;
}

type Info = ReturnType<typeof cupInfo>;

/** The timer above a round: starts in / ends in / finished. */
function RoundTimer({ round, info, now, running }: { round: CupRound; info: Info; now: number; running: boolean }) {
  const start = info.roundStartsAt(round);
  const end = info.roundEndsAt(round);
  const live = running && now >= start && now < end;
  const text = !running || now >= end ? 'Finished' : now < start ? `Starts in ${clock(start - now)}` : `Ends in ${clock(end - now)}`;
  return (
    <View style={[styles.timer, live ? { backgroundColor: PAINT.red.face } : { backgroundColor: 'rgba(122,75,34,0.12)' }]}>
      <Text style={[type.bold, styles.timerText, live && { color: '#fff' }]} numberOfLines={1}>
        {`⏱ ${text}`}
      </Text>
    </View>
  );
}

function RoundHead({ round, info, now, running, label }: { round: CupRound; info: Info; now: number; running: boolean; label?: string }) {
  return (
    <View style={styles.colHead}>
      <Text style={[type.display, { fontSize: 15 }]} numberOfLines={1}>
        {label ?? ROUND_NAMES[round]}
      </Text>
      <RoundTimer round={round} info={info} now={now} running={running} />
    </View>
  );
}

export function CupTab({ view, onPlay }: { view: CupView; onPlay: (round: CupRound) => void }) {
  // The timers tick every second.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  // The Cup on show (this one, or the last one between Cups), and its schedule.
  const info = cupInfo(now);
  const testing = view.running && !info.running;
  const running = view.running && !testing;
  const live = view.matches.find((m) => m.status === 'open');
  const you = view.players.find((p) => p.you);
  const ym = view.yourMatch;
  const opponent = ym ? (ym.a?.you ? ym.b : ym.a) : null;
  const yourBye = view.matches.find((m) => m.status === 'open' && m.walkover === 'bye' && (m.a?.you || m.b?.you));
  const byId = Object.fromEntries(view.matches.map((m) => [m.id, m])) as Record<string, CupMatch>;

  return (
    <View>
      {/* Header: the trophy, which Cup, and where it stands */}
      <View style={[styles.head, { backgroundColor: 'rgba(255,240,210,0.45)' }]}>
        <ChampionsCupTrophy size={64} />
        <View style={{ flex: 1 }}>
          <Text style={[type.display, { fontSize: 20 }]}>{`Champions' Cup ${view.number}`}</Text>
          <Text style={[type.body, styles.small]}>
            {testing
              ? 'Testing: every round is open now.'
              : running
                ? live
                  ? `${ROUND_NAMES[live.round]} is being played.`
                  : 'Being played this week.'
                : `Next Cup in ${clock(Math.max(0, info.nextStartsAt - now))}.`}
          </Text>
          <Text style={[type.body, styles.small]}>The top 4 of each Gold Leaf division, every two weeks. Deathmatch: most boards wins, then the fastest.</Text>
        </View>
      </View>

      {view.champion && (
        <Text style={[type.bold, styles.champion]}>{`🏆 Champion: ${view.champion.you ? `${view.champion.name} (you)` : view.champion.name}`}</Text>
      )}

      {/* You */}
      {you && (
        <View style={[styles.you, { borderColor: PAINT.yellow.side }]}>
          <Text style={[type.bold, { fontSize: 15 }]}>{`You're seed ${you.seed} of 12`}</Text>
          {ym ? (
            <>
              <Text style={[type.body, styles.small]}>
                {`${ROUND_NAMES[ym.round]} vs ${opponent?.name ?? '…'}. One run on the same boards: ${ym.round === 4 ? '16-hexagon Honeycomb, 15 s to look.' : '3×3, 10 s, growing every 5 boards.'}`}
              </Text>
              <Block paint="red" label="Play your run" onPress={() => onPlay(ym.round)} style={{ marginTop: 8 }} />
            </>
          ) : yourBye ? (
            <Text style={[type.body, styles.small]}>{`${ROUND_NAMES[yourBye.round]}: no opponent is coming (neither player of the match before played in time). You go through on your own when the round's time is up.`}</Text>
          ) : view.yourResult && view.yourResult !== 'playing' ? (
            <Text style={[type.body, styles.small]}>{yourResultText[view.yourResult]}</Text>
          ) : (
            <Text style={[type.body, styles.small]}>Waiting for your next opponent.</Text>
          )}
        </View>
      )}

      {/* Round 1: four matches; the winners meet seeds 1–4 in the quarter-finals */}
      <View style={styles.r1Head}>
        <Text style={[type.display, { fontSize: 17 }]}>Round 1</Text>
        <RoundTimer round={1} info={info} now={now} running={running} />
      </View>
      <Text style={[type.body, styles.small]}>Seeds 5–12. The winners meet seeds 1–4 in the quarter-finals.</Text>
      <View style={styles.r1Grid}>
        {(['r1b', 'r1a', 'r1c', 'r1d'] as const).map((id) => (
          <View key={id} style={styles.r1Cell}>
            <MatchCard m={byId[id]} wide />
            <Text style={[type.body, styles.feeds]}>{`→ meets seed ${QF_FROM[id]}`}</Text>
          </View>
        ))}
      </View>

      {/* The bracket: 4 players a side, the Final in the middle */}
      <View style={styles.bracketTitle}>
        <Text style={[type.display, { fontSize: 17 }]}>The bracket</Text>
        <Text style={[type.body, { fontSize: 12 }]}>Swipe to see both sides</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.bracket}>
        {/* Left side */}
        <View>
          <RoundHead round={2} info={info} now={now} running={running} />
          <View style={styles.pairCol}>
            <MatchCard m={byId.qf1} />
            <MatchCard m={byId.qf2} />
          </View>
        </View>
        <Link side="left" />
        <View>
          <RoundHead round={3} info={info} now={now} running={running} />
          <View style={styles.oneCol}>
            <MatchCard m={byId.sf1} />
          </View>
        </View>
        <View style={styles.straight} />

        {/* The Final, the trophy above it and the 3rd-place match under it */}
        <View>
          <RoundHead round={4} info={info} now={now} running={running} />
          <View style={styles.oneCol}>
            <View style={styles.finalTrophy}>
              <ChampionsCupTrophy size={40} />
            </View>
            <MatchCard m={byId.final} final />
          </View>
          <Text style={[type.bold, styles.thirdLabel]}>3rd-place match</Text>
          <MatchCard m={byId.third} />
        </View>

        {/* Right side */}
        <View style={styles.straight} />
        <View>
          <RoundHead round={3} info={info} now={now} running={running} />
          <View style={styles.oneCol}>
            <MatchCard m={byId.sf2} />
          </View>
        </View>
        <Link side="right" />
        <View>
          <RoundHead round={2} info={info} now={now} running={running} />
          <View style={styles.pairCol}>
            <MatchCard m={byId.qf3} />
            <MatchCard m={byId.qf4} />
          </View>
        </View>
      </ScrollView>

      <Text style={[type.body, styles.sample]}>
        No opponent when a round&apos;s time is up? You go through on your own. The Final ends 1 hour before the Cup is over.
      </Text>
      <Text style={[type.body, styles.sample]}>Sample players until the League goes online.</Text>
    </View>
  );
}

/** Which top seed each Round 1 match's winner meets in the quarter-finals. */
const QF_FROM: Record<'r1a' | 'r1b' | 'r1c' | 'r1d', number> = { r1b: 1, r1a: 4, r1c: 3, r1d: 2 };

/** What an empty slot will be filled by. */
const FROM_TEXT: Record<string, string> = {
  qf1: 'Winner of 8 v 9',
  qf2: 'Winner of 5 v 12',
  qf3: 'Winner of 6 v 11',
  qf4: 'Winner of 7 v 10',
  sf1: 'Quarter-final winner',
  sf2: 'Quarter-final winner',
  final: 'Semi-final winner',
  third: 'Semi-final loser',
};

/** The "]" joining two quarter-finals to their semi-final (mirrored on the right side). */
function Link({ side }: { side: 'left' | 'right' }) {
  const left = side === 'left';
  return (
    <View style={{ width: LINK_W, height: BODY_H, marginTop: HEAD_H }}>
      <View
        style={{
          position: 'absolute',
          top: BODY_H / 4,
          height: BODY_H / 2,
          width: LINK_W / 2,
          [left ? 'left' : 'right']: 0,
          borderColor: LINE,
          borderTopWidth: 2,
          borderBottomWidth: 2,
          [left ? 'borderRightWidth' : 'borderLeftWidth']: 2,
          [left ? 'borderTopRightRadius' : 'borderTopLeftRadius']: 6,
          [left ? 'borderBottomRightRadius' : 'borderBottomLeftRadius']: 6,
        }}
      />
      <View style={{ position: 'absolute', top: BODY_H / 2 - 1, height: 2, width: LINK_W / 2, [left ? 'right' : 'left']: 0, backgroundColor: LINE }} />
    </View>
  );
}

function MatchCard({ m, wide, final }: { m: CupMatch; wide?: boolean; final?: boolean }) {
  const aGone = !m.a && m.walkover === 'bye' && !!m.b;
  const bGone = !m.b && m.walkover === 'bye' && !!m.a;
  return (
    <View style={[styles.match, wide ? { flex: 1 } : { width: CARD_W }, final && { borderWidth: 2, borderColor: PAINT.yellow.side }]}>
      <Side m={m} p={m.a} run={m.ra} gone={aGone || (m.empty && m.status === 'done')} from={FROM_TEXT[m.id]} full={wide} />
      <View style={styles.vs} />
      <Side m={m} p={m.b} run={m.rb} gone={bGone || (m.empty && m.status === 'done')} from={FROM_TEXT[m.id]} full={wide} />
    </View>
  );
}

function Side({ m, p, run, gone, from, full }: { m: CupMatch; p: CupPlayer | null; run: RunRecord | null; gone: boolean; from?: string; full?: boolean }) {
  const won = !!p && m.winner === p;
  const lost = !!p && m.loser === p;
  const noShow = lost && m.walkover === 'noShow';
  let right = '';
  // Bracket cards are narrow: boards only there (the time decides ties).
  if (run) right = full ? `${run.rounds} · ${formatTime(run.ms)}` : String(run.rounds);
  else if (won && m.walkover === 'bye') right = 'bye';
  else if (won && m.walkover === 'noShow') right = 'W/O';
  else if (noShow || (p && m.empty)) right = 'no show';
  else if (p && m.status === 'open') right = 'to play';
  return (
    <View style={[styles.side, p?.you && { backgroundColor: 'rgba(247,189,34,0.28)' }]}>
      <Text style={[type.body, styles.seed]}>{p ? p.seed : ''}</Text>
      <Text
        style={[p ? (won ? type.display : type.bold) : type.body, { flex: 1, fontSize: p ? 13 : 11, opacity: lost || (p && m.empty) ? 0.45 : p ? 1 : 0.7 }]}
        numberOfLines={1}
      >
        {p ? (p.you ? `${p.name} (you)` : p.name) : gone ? 'No one' : (from ?? '')}
      </Text>
      <Text style={[type.body, styles.run, { color: won ? PAINT.green.side : INK.main }]} numberOfLines={1}>
        {right}
        {won ? ' ✓' : ''}
      </Text>
    </View>
  );
}

const HEAD_H = 50;

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, padding: 12 },
  small: { fontSize: 13, marginTop: 2 },
  champion: { fontSize: 16, marginTop: 10, textAlign: 'center' },
  you: { marginTop: 12, borderWidth: 2, borderRadius: 14, padding: 12 },
  timer: { alignSelf: 'flex-start', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3, marginTop: 3 },
  timerText: { fontSize: 11, fontVariant: ['tabular-nums'] },
  r1Head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16 },
  r1Grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  r1Cell: { width: '48.5%' },
  feeds: { fontSize: 11, marginTop: 2, marginLeft: 4 },
  bracketTitle: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 18 },
  bracket: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 8, paddingRight: 4 },
  colHead: { height: HEAD_H, justifyContent: 'flex-start' },
  pairCol: { height: BODY_H, justifyContent: 'space-around' },
  oneCol: { height: BODY_H, justifyContent: 'center' },
  straight: { width: 12, height: 2, marginTop: HEAD_H + BODY_H / 2 - 1, backgroundColor: LINE },
  finalTrophy: { position: 'absolute', top: BODY_H / 2 - CARD_H / 2 - 46, alignSelf: 'center' },
  thirdLabel: { fontSize: 12, marginBottom: 4, textAlign: 'center' },
  match: { borderRadius: 10, overflow: 'hidden', backgroundColor: 'rgba(255,240,210,0.5)' },
  vs: { height: 1, backgroundColor: 'rgba(122,75,34,0.15)' },
  side: { flexDirection: 'row', alignItems: 'center', gap: 5, height: ROW_H, paddingHorizontal: 7 },
  seed: { width: 16, fontSize: 11, textAlign: 'right' },
  run: { fontSize: 11 },
  sample: { fontSize: 12, textAlign: 'center', marginTop: 10 },
});
