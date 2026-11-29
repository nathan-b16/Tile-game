import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { formatTime } from './game';
import {
  endsInText,
  hallOfFame,
  lastWeekPodium,
  PROMOTE,
  RELEGATE,
  sampleDivision,
  Standing,
  weekInfo,
} from './leagueData';
import { LEAGUE_RUNS_PER_DAY, Meta, Rank, RANKS } from './meta';
import { Sheet } from './Sheet';
import { NameBanner } from './banners';
import { ChampionsCupTrophy } from './ChampionsCup';
import { CupTab } from './CupTab';
import { CUP_PER_DIVISION, type CupRound, type CupView } from './cup';
import { INK, LOOK, PAINT } from './theme';
import { Block, Carved, CrownIcon, LockIcon, StarIcon, TrophyIcon, type } from './ui';

const RANK_COLORS: Record<Rank, { face: string; edge: string; ink: string }> = {
  Pine: { face: '#E2C68C', edge: '#B99654', ink: '#3A2313' },
  Oak: { face: '#C08D55', edge: '#8E6232', ink: '#fff' },
  Walnut: { face: '#7A5134', edge: '#523420', ink: '#fff' },
  Ebony: { face: '#2E2622', edge: '#120E0C', ink: '#F2E9DF' },
  'Gold Leaf': { face: '#E8C55B', edge: '#B08A2E', ink: '#3A2313' },
};

/** Little wooden shield with the rank's first letter, in the rank's wood. */
export function RankBadge({ rank, size = 22 }: { rank: Rank; size?: number }) {
  const c = RANK_COLORS[rank];
  return (
    <View style={{ width: size, height: size }} accessibilityLabel={`${rank} rank`}>
      <Svg width={size} height={size} viewBox="0 0 24 24" style={StyleSheet.absoluteFill}>
        <Path d="M12 1.5l9 3.2v6.8c0 5.6-3.9 9.6-9 11-5.1-1.4-9-5.4-9-11V4.7z" fill={c.face} stroke={c.edge} strokeWidth={1.6} />
      </Svg>
      <Text style={{ position: 'absolute', width: size, top: size * 0.16, textAlign: 'center', fontFamily: type.display.fontFamily, fontSize: size * 0.48, color: c.ink }}>
        {rank === 'Gold Leaf' ? 'G' : rank[0]}
      </Text>
    </View>
  );
}

type Props = {
  meta: Meta;
  premium: boolean;
  /** Runs left today for this player (League Runs, 3 a day). */
  runsLeft: number;
  onStartRun: () => void;
  onOpenPaywall: () => void;
  onOpenSignIn: () => void;
  onIntroSeen: () => void;
  /** The Champions' Cup as it stands, and starting your Cup run. */
  cup: CupView;
  cupChampions: { number: number; name: string; you?: boolean }[];
  onPlayCup: (round: CupRound) => void;
  /** Changes when the Cup view should come to the front (back from a Cup run). */
  cupFocus: number;
};

type View_ = 'week' | 'cup' | 'fame' | 'rules';

/** League tab: rank + division, last week's podium, runs left, standings, Cup, Hall of Fame, rules. */
export function League({ meta, premium, runsLeft, onStartRun, onOpenPaywall, onOpenSignIn, onIntroSeen, cup, cupChampions, onPlayCup, cupFocus }: Props) {
  const [view, setView] = useState<View_>('week');
  // The tab stays built between visits, so switch to the Cup when asked (state adjusted during render).
  const [seenCupFocus, setSeenCupFocus] = useState(cupFocus);
  if (cupFocus !== seenCupFocus) {
    setSeenCupFocus(cupFocus);
    setView('cup');
  }
  const [card, setCard] = useState<Standing | null>(null);
  const [introOpen, setIntroOpen] = useState(false);
  const week = weekInfo();
  const rank = meta.league.rank;
  const playedThisWeek = meta.league.weekId === week.id && meta.league.best.rounds > 0;
  const name = meta.profile.name ?? 'You';
  const standings = sampleDivision(
    week.id,
    rank,
    playedThisWeek ? { name, title: meta.title, best: meta.league.best, trophies: meta.trophies.map((t) => ({ place: t.place, week: t.week, cup: t.kind === 'cup' })), weeks: meta.history.length + 1, banner: LOOK.banner } : null,
  );
  const yourPlace = standings.findIndex((s) => s.you) + 1;
  const podium = lastWeekPodium(week.number, rank);
  const division = 1 + (week.number * 7 + RANKS.indexOf(rank) * 3) % 24;

  const canPlay = premium && meta.profile.signedIn;
  const start = () => {
    if (!meta.league.seenIntro) setIntroOpen(true);
    else onStartRun();
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {/* Rank, division, countdown */}
        <View style={styles.head}>
          <RankBadge rank={rank} size={44} />
          <View style={{ flex: 1 }}>
            <Text style={[type.display, styles.title]}>{rank} League</Text>
            <Text style={[type.body, { fontSize: 14 }]}>
              Division {division}. {endsInText(week.endsAt)}
            </Text>
          </View>
        </View>

        {/* Last week's top 3 */}
        <View style={styles.podium}>
          <Text style={[type.bold, styles.podiumLabel]}>Last week</Text>
          <View style={styles.podiumRow}>
            {[1, 0, 2].map((i) => (
              <Pressable key={i} onPress={() => setCard(podium[i])} style={[styles.podiumSpot, { marginTop: i === 0 ? 0 : 14 }]}>
                <TrophyIcon size={i === 0 ? 34 : 28} color={i === 0 ? PAINT.yellow.side : i === 1 ? '#8D8D8D' : '#A0603A'} />
                <Text style={[type.bold, styles.podiumName]} numberOfLines={1}>
                  {podium[i].name}
                </Text>
                <View style={[styles.podiumBlock, { height: i === 0 ? 34 : 22 }]}>
                  <Text style={[type.display, { fontSize: 16 }]}>{i + 1}</Text>
                </View>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Play area: depends on Premium and account */}
        <View style={styles.playBox}>
          {canPlay ? (
            <>
              <View style={styles.runsRow}>
                <Text style={[type.bold, { fontSize: 15 }]}>Runs left today</Text>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {Array.from({ length: LEAGUE_RUNS_PER_DAY }, (_, i) => (
                    <View key={i} style={[styles.runDot, { borderColor: INK.soft }, i < runsLeft && { backgroundColor: PAINT.red.face, borderColor: PAINT.red.side }]} />
                  ))}
                </View>
              </View>
              <Block
                paint="red"
                size="lg"
                label={runsLeft > 0 ? 'Start League Run' : 'No runs left today'}
                disabled={runsLeft <= 0}
                onPress={start}
                style={{ marginTop: 10 }}
              />
              {playedThisWeek ? (
                <Text style={[type.body, styles.note]}>
                  Your best this week: round {meta.league.best.rounds} in {formatTime(meta.league.best.ms)}. Place {yourPlace} of {standings.length}.
                </Text>
              ) : (
                <Text style={[type.body, styles.note]}>Play your first run to join this week.</Text>
              )}
            </>
          ) : premium ? (
            <>
              <Text style={[type.bold, styles.lockTitle]}>Create a free account to join</Text>
              <Text style={[type.body, styles.note]}>Your name and rank show on the board, and your progress is saved.</Text>
              <Block paint="red" label="Create account" onPress={onOpenSignIn} style={{ marginTop: 10 }} />
            </>
          ) : (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <LockIcon size={20} />
                <Text style={[type.bold, styles.lockTitle]}>Playing the League is Premium</Text>
              </View>
              <Text style={[type.body, styles.note]}>{"You can watch this week's standings. Premium lets you play 3 runs a day and climb the ranks."}</Text>
              <Block paint="red" label="Get Premium to play" onPress={onOpenPaywall} style={{ marginTop: 10 }} />
            </>
          )}
        </View>

        {/* Views */}
        <View style={styles.tabs}>
          {(
            [
              ['week', 'This week'],
              ['cup', 'Cup'],
              ['fame', 'Hall of Fame'],
              ['rules', 'Rules'],
            ] as [View_, string][]
          ).map(([id, label]) => (
            <Pressable key={id} onPress={() => setView(id)} style={[styles.tab, view === id && styles.tabOn]} accessibilityRole="tab" accessibilityState={{ selected: view === id }}>
              <Text style={[view === id ? type.bold : type.body, { fontSize: 14 }]}>{label}</Text>
            </Pressable>
          ))}
        </View>

        {view === 'week' && (
          <View>
            {standings.map((s, i) => (
              <View key={s.name + i}>
                {/* Gold Leaf can't move up: its top 4 play the Champions' Cup instead (3 divisions × 4 = the 12). */}
                {rank === 'Gold Leaf' ? i === CUP_PER_DIVISION && <Zone label="Top 4 enter the Champions' Cup" color={PAINT.blue.face} /> : i === PROMOTE && <Zone label="Top 5 move up" color={PAINT.green.face} />}
                {i === standings.length - RELEGATE && standings.length > PROMOTE + RELEGATE && <Zone label="Bottom 5 move down" color={PAINT.red.face} />}
                <Pressable onPress={() => setCard(s)} style={[styles.row, s.you && styles.rowYou]}>
                  <Text style={[type.display, styles.place]}>{i + 1}</Text>
                  <RankBadge rank={s.rank} />
                  <View style={{ flex: 1 }}>
                    <Text style={[type.bold, { fontSize: 15 }]} numberOfLines={1}>
                      {s.you ? `${s.name} (you)` : s.name}
                    </Text>
                    {s.title && <Text style={[type.body, { fontSize: 11 }]}>{s.title}</Text>}
                  </View>
                  <Text style={[type.bold, styles.score]}>R{s.rounds}</Text>
                  <Text style={[type.body, styles.time]}>{formatTime(s.ms)}</Text>
                </Pressable>
              </View>
            ))}
            <Text style={[type.body, styles.sample]}>Sample players until the League goes online.</Text>
          </View>
        )}

        {view === 'cup' && <CupTab view={cup} onPlay={onPlayCup} />}

        {view === 'fame' && (
          <View>
            {/* Champions' Cup winners share the Hall of Fame (decided 2026-11-29), marked with the cup. */}
            {cupChampions.map((c) => (
              <View key={`cup${c.number}`} style={[styles.plaque, styles.cupPlaque]}>
                <ChampionsCupTrophy size={34} />
                <View style={{ flex: 1 }}>
                  <Text style={[type.display, { fontSize: 15 }]}>{`Champions' Cup ${c.number}`}</Text>
                  <Text style={[type.bold, { fontSize: 15 }]}>{c.you ? `${c.name} (you)` : c.name}</Text>
                </View>
              </View>
            ))}
            <Text style={[type.body, styles.note]}>Gold Leaf winners, week by week.</Text>
            {hallOfFame(week.number).map((h) => (
              <View key={h.week} style={styles.plaque}>
                <Text style={[type.display, { fontSize: 15 }]}>Week {h.week}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <RankBadge rank="Gold Leaf" size={18} />
                  <Text style={[type.bold, { fontSize: 15 }]}>{h.name}</Text>
                </View>
                <Text style={[type.body, { fontSize: 13 }]}>
                  Round {h.rounds} in {formatTime(h.ms)}
                </Text>
              </View>
            ))}
            <Text style={[type.body, styles.sample]}>Sample winners until the League goes online.</Text>
          </View>
        )}

        {view === 'rules' && <Rules />}
      </ScrollView>

      <Sheet compact visible={!!card} onClose={() => setCard(null)} title="">
        {card && (
          <View style={{ gap: 10, marginTop: 2 }}>
            {/* Their banner, with their name, title and trophies on it */}
            <NameBanner id={card.banner} name={card.name} title={card.title} trophies={card.trophies} />

            <Text style={[type.body, { fontSize: 14 }]}>
              Best this week: round {card.rounds} in {formatTime(card.ms)}. {card.weeks} {card.weeks === 1 ? 'week' : 'weeks'} played.
            </Text>
            {!card.you && (
              <Pressable onPress={() => setCard(null)} style={{ alignSelf: 'flex-start', paddingVertical: 4 }}>
                <Text style={[type.body, { fontSize: 13, textDecorationLine: 'underline' }]}>Report this name</Text>
              </Pressable>
            )}
          </View>
        )}
      </Sheet>

      <Sheet visible={introOpen} onClose={() => setIntroOpen(false)} title="How the League works">
        <Rules />
        <Block
          paint="red"
          size="lg"
          label="Got it, start my run"
          onPress={() => {
            setIntroOpen(false);
            onIntroSeen();
            onStartRun();
          }}
          style={{ marginTop: 16 }}
        />
      </Sheet>
    </View>
  );
}

function Zone({ label, color }: { label: string; color: string }) {
  return (
    <View style={styles.zone}>
      <View style={[styles.zoneLine, { backgroundColor: color }]} />
      <Text style={[type.bold, { fontSize: 12, color }]}>{label}</Text>
      <View style={[styles.zoneLine, { backgroundColor: color }]} />
    </View>
  );
}

/** The League rules, used in the Rules tab and the first-time intro. */
export function Rules() {
  const items: [string, string][] = [
    ['Ranks', 'Pine, Oak, Walnut, Ebony, Gold Leaf. Everyone starts in Pine.'],
    ['Divisions', 'You play against about 30 players of your rank each week.'],
    ['Runs', '3 League Runs a day. Each run gets harder every round; one wrong tile ends it.'],
    ['Score', 'Your best run of the week counts: most rounds, then fastest total time.'],
    ['Moving', 'The top 5 move up a rank; the bottom 5 move down.'],
    ['Crowns', '1st place earns 15 crowns, 2nd 10, 3rd 5. Spend them in the Workshop.'],
    ['Seasons', 'Every 4 weeks: a monthly trophy, a season banner, and everyone drops one rank.'],
    ['Fair play', 'No clues in the League, and leaving the app during a run ends it.'],
    ['The week', 'Starts Sunday 00:00 UTC. The board shows how long is left.'],
  ];
  return (
    <View style={{ gap: 10, marginTop: 6 }}>
      {items.map(([h, t]) => (
        <View key={h}>
          <Text style={[type.bold, { fontSize: 15 }]}>{h}</Text>
          <Text style={[type.body, { fontSize: 14, lineHeight: 20 }]}>{t}</Text>
        </View>
      ))}
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
        <Carved>
          <CrownIcon size={16} />
          <Text style={[type.bold, { fontSize: 13 }]}>15 / 10 / 5</Text>
        </Carved>
        <Carved>
          <StarIcon size={16} />
          <Text style={[type.bold, { fontSize: 13 }]}>No clues</Text>
        </Carved>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: 20, paddingBottom: 30 },
  shelf: { flexDirection: 'row', gap: 8, padding: 8, borderRadius: 12, backgroundColor: 'rgba(122,75,34,0.12)' },
  shelfTrophy: { alignItems: 'center', minWidth: 48 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontSize: 28, lineHeight: 34 },
  podium: { marginTop: 16, backgroundColor: 'rgba(122,75,34,0.10)', borderRadius: 14, padding: 12 },
  podiumLabel: { fontSize: 14, textAlign: 'center' },
  podiumRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-start', gap: 8, marginTop: 6 },
  podiumSpot: { flex: 1, alignItems: 'center' },
  podiumName: { fontSize: 13, marginTop: 2 },
  podiumBlock: { alignSelf: 'stretch', marginTop: 4, borderRadius: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,240,210,0.45)' },
  playBox: { marginTop: 14 },
  runsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  runDot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2 },
  note: { fontSize: 14, lineHeight: 20, marginTop: 8 },
  lockTitle: { fontSize: 17 },
  tabs: { flexDirection: 'row', gap: 6, marginTop: 18, marginBottom: 10 },
  tab: { flex: 1, paddingVertical: 8, borderRadius: 18, alignItems: 'center', backgroundColor: 'rgba(122,75,34,0.10)' },
  tabOn: { backgroundColor: 'rgba(255,240,210,0.6)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, marginBottom: 4, backgroundColor: 'rgba(255,240,210,0.25)' },
  rowYou: { backgroundColor: 'rgba(247,189,34,0.45)' },
  place: { width: 26, fontSize: 16, textAlign: 'center' },
  score: { fontSize: 14, width: 34, textAlign: 'right' },
  time: { fontSize: 12, width: 52, textAlign: 'right', fontVariant: ['tabular-nums'] },
  zone: { flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 6 },
  zoneLine: { flex: 1, height: 2, borderRadius: 1 },
  sample: { fontSize: 12, textAlign: 'center', marginTop: 10 },
  plaque: { backgroundColor: 'rgba(255,240,210,0.35)', borderRadius: 12, padding: 12, marginTop: 8, gap: 3 },
  cupPlaque: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
