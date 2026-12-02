import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { formatTime } from './game';
import { endsInText, zoneSizes } from './leagueRules';
import type { LeagueData, Standing } from './leagueClient';
import { LEAGUE_RUNS_PER_DAY, Meta, Rank } from './meta';
import { Sheet } from './Sheet';
import { NameBanner } from './banners';
import { ChampionsCupTrophy } from './ChampionsCup';
import { INK, PAINT } from './theme';
import { Block, Carved, CrownIcon, LockIcon, StarIcon, TrophyIcon, type } from './ui';

const RANK_COLORS: Record<Rank, { face: string; edge: string; ink: string }> = {
  Bronze: { face: '#CD8A4B', edge: '#8C5526', ink: '#FBE3C4' },
  Silver: { face: '#C9D0D6', edge: '#8A949D', ink: '#FFFFFF' },
  Gold: { face: '#F2C94C', edge: '#B8891A', ink: '#FFF4C7' },
};

/** Round medal on a ribbon, in the rank's metal (Bronze, Silver or Gold), with a star in the middle. */
export function RankBadge({ rank, size = 22 }: { rank: Rank; size?: number }) {
  const c = RANK_COLORS[rank];
  return (
    <View style={{ width: size, height: size }} accessibilityLabel={`${rank} rank`}>
      <Svg width={size} height={size} viewBox="0 0 24 24" style={StyleSheet.absoluteFill}>
        {/* Ribbon tails */}
        <Path d="M6.5 1.5h4.2l2 8.5-3.6 1.6z" fill={PAINT.red.face} stroke={PAINT.red.side} strokeWidth={0.8} strokeLinejoin="round" />
        <Path d="M17.5 1.5h-4.2l-2 8.5 3.6 1.6z" fill={PAINT.blue.face} stroke={PAINT.blue.side} strokeWidth={0.8} strokeLinejoin="round" />
        {/* Medal */}
        <Circle cx={12} cy={15} r={8} fill={c.face} stroke={c.edge} strokeWidth={1.6} />
        <Circle cx={12} cy={15} r={5.6} fill="none" stroke={c.edge} strokeWidth={0.9} opacity={0.7} />
        <Path d="M12 10.6l1.3 2.7 3 .4-2.2 2.1.6 3-2.7-1.5-2.7 1.5.6-3-2.2-2.1 3-.4z" fill={c.ink} stroke={c.edge} strokeWidth={0.5} strokeLinejoin="round" />
      </Svg>
    </View>
  );
}

type Props = {
  meta: Meta;
  premium: boolean;
  /** Premium is on only through the testing switch: the server doesn't see it. */
  premiumOnThisPhoneOnly?: boolean;
  /** The backend is set up and this phone has a session (guest or account). */
  connected: boolean;
  league: LeagueData;
  /** Runs left today for this player (League Runs, 3 a day). */
  runsLeft: number;
  /** A run is being started (waiting for the server). */
  busy: boolean;
  onStartRun: () => void;
  onOpenPaywall: () => void;
  onOpenSignIn: () => void;
  onIntroSeen: () => void;
};

type View_ = 'week' | 'cup' | 'fame' | 'rules';

/** League tab: rank + division, last week's podium, runs left, standings, Cup, Hall of Fame, rules. */
export function League({ meta, premium, premiumOnThisPhoneOnly, connected, league, runsLeft, busy, onStartRun, onOpenPaywall, onOpenSignIn, onIntroSeen }: Props) {
  const [view, setView] = useState<View_>('week');
  const [card, setCard] = useState<Standing | null>(null);
  const [introOpen, setIntroOpen] = useState(false);
  const board = league.board;
  const rank: Rank = board?.rank ?? meta.league.rank;
  const standings = board?.members ?? [];
  const you = standings.find((s) => s.you);
  const yourPlace = standings.findIndex((s) => s.you) + 1;
  const zones = zoneSizes(standings.length);
  const endsAt = board ? Date.parse(board.week.endsAt) : 0;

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
            {board && (
              <Text style={[type.body, { fontSize: 14 }]}>
                {board.joined && board.division ? `Division ${board.division.number}. ` : ''}
                {board.week.status === 'open' ? endsInText(endsAt) : 'The week is closing…'}
              </Text>
            )}
          </View>
        </View>

        {!connected ? (
          <View style={styles.playBox}>
            <Text style={[type.bold, styles.lockTitle]}>The League needs the internet</Text>
            <Text style={[type.body, styles.note]}>{"Connect to see this week's board and play your League Runs."}</Text>
          </View>
        ) : !board ? (
          <View style={styles.playBox}>
            <Text style={[type.body, styles.note]}>{league.error ? `Couldn't load the board: ${league.error}` : 'Loading the board…'}</Text>
            {!!league.error && <Block paint="wood" label="Try again" onPress={league.refresh} style={{ marginTop: 10 }} />}
          </View>
        ) : (
          <>
            {/* Last week's top 3 */}
            {board.podium.length > 0 && (
              <View style={styles.podium}>
                <Text style={[type.bold, styles.podiumLabel]}>Last week</Text>
                <View style={styles.podiumRow}>
                  {[1, 0, 2].map((i) => {
                    const p = board.podium[i];
                    if (!p) return <View key={i} style={styles.podiumSpot} />;
                    return (
                      <View key={i} style={[styles.podiumSpot, { marginTop: i === 0 ? 0 : 14 }]}>
                        <TrophyIcon size={i === 0 ? 34 : 28} color={i === 0 ? PAINT.yellow.side : i === 1 ? '#8D8D8D' : '#A0603A'} />
                        <Text style={[type.bold, styles.podiumName]} numberOfLines={1}>
                          {p.you ? `${p.name} (you)` : p.name}
                        </Text>
                        <View style={[styles.podiumBlock, { height: i === 0 ? 34 : 22 }]}>
                          <Text style={[type.display, { fontSize: 16 }]}>{i + 1}</Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              </View>
            )}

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
                    label={busy ? 'Starting…' : runsLeft > 0 ? 'Start League Run' : 'No runs left today'}
                    disabled={runsLeft <= 0 || busy || board.week.status !== 'open'}
                    onPress={start}
                    style={{ marginTop: 10 }}
                  />
                  <Text style={[type.body, styles.note]}>
                    {!board.joined
                      ? 'Play your first run to join this week.'
                      : you && you.rounds > 0
                        ? `Your best this week: round ${you.rounds} in ${formatTime(you.ms)}. Place ${yourPlace} of ${standings.length}.`
                        : 'Clear at least one round to climb the board.'}
                  </Text>
                </>
              ) : premium ? (
                <>
                  <Text style={[type.bold, styles.lockTitle]}>Sign in to join</Text>
                  <Text style={[type.body, styles.note]}>{"Your name and rank show on the board, and your progress is saved. No account yet? It's free."}</Text>
                  <Block paint="red" label="Sign in or create account" onPress={onOpenSignIn} style={{ marginTop: 10 }} />
                </>
              ) : (
                <>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <LockIcon size={20} />
                    <Text style={[type.bold, styles.lockTitle]}>Playing the League is Premium</Text>
                  </View>
                  <Text style={[type.body, styles.note]}>
                    {premiumOnThisPhoneOnly
                      ? 'Premium is on only on this phone (the testing switch). The League checks Premium on the server, so this account needs real Premium to play.'
                      : "You can watch this week's standings. Premium lets you play 3 runs a day and climb the ranks."}
                  </Text>
                  <Block paint="red" label="Get Premium to play" onPress={onOpenPaywall} style={{ marginTop: 10 }} />
                </>
              )}
            </View>
          </>
        )}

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

        {view === 'week' && board && (
          <View>
            {!board.joined && standings.length > 0 && <Text style={[type.body, styles.small]}>{"The division you'd join this week:"}</Text>}
            {standings.length === 0 && (
              <Text style={[type.body, styles.empty]}>
                {board.joined ? 'Nobody has cleared a round in your division yet.' : `Nobody in the ${rank} League has played this week yet. Be the first!`}
              </Text>
            )}
            {standings.map((s, i) => (
              <View key={`${i}-${s.name}`}>
                {/* Gold can't move up. */}
                {rank !== 'Gold' && i === zones.up && <Zone label={`Top ${zones.up} move up`} color={PAINT.green.face} />}
                {rank !== 'Bronze' && zones.down > 0 && i === standings.length - zones.down && <Zone label={`Bottom ${zones.down} move down`} color={PAINT.red.face} />}
                <Pressable onPress={() => setCard(s)} style={[styles.row, s.you && styles.rowYou]}>
                  <Text style={[type.display, styles.place]}>{i + 1}</Text>
                  <RankBadge rank={rank} />
                  <View style={{ flex: 1 }}>
                    <Text style={[type.bold, { fontSize: 15 }]} numberOfLines={1}>
                      {s.you ? `${s.name} (you)` : s.name}
                    </Text>
                    {!!s.title && <Text style={[type.body, { fontSize: 11 }]}>{s.title}</Text>}
                  </View>
                  <Text style={[type.bold, styles.score]}>{s.rounds ? `R${s.rounds}` : '–'}</Text>
                  <Text style={[type.body, styles.time]}>{s.rounds ? formatTime(s.ms) : ''}</Text>
                </Pressable>
              </View>
            ))}
          </View>
        )}

        {view === 'cup' && (
          <View style={[styles.plaque, styles.cupPlaque]}>
            <ChampionsCupTrophy size={48} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[type.display, { fontSize: 17 }]}>{"Champions' Cup"}</Text>
              <Text style={[type.body, { fontSize: 14, lineHeight: 20 }]}>
                Every two weeks the top 4 of each Gold division play a knockout. It opens once enough players reach Gold.
              </Text>
            </View>
          </View>
        )}

        {view === 'fame' && (
          <View>
            <Text style={[type.body, styles.note]}>Gold division winners, week by week.</Text>
            {league.hall.length === 0 && <Text style={[type.body, styles.empty]}>No Gold winners yet. The first appear when a week closes.</Text>}
            {league.hall.map((h) => (
              <View key={`${h.week}-${h.division}`} style={styles.plaque}>
                <Text style={[type.display, { fontSize: 15 }]}>
                  Week {h.week}
                  {h.division > 1 ? `, division ${h.division}` : ''}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <RankBadge rank="Gold" size={18} />
                  <Text style={[type.bold, { fontSize: 15 }]}>{h.you ? `${h.name} (you)` : h.name}</Text>
                </View>
                <Text style={[type.body, { fontSize: 13 }]}>
                  Round {h.rounds} in {formatTime(h.ms)}
                </Text>
              </View>
            ))}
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
              {card.rounds ? `Best this week: round ${card.rounds} in ${formatTime(card.ms)}. ` : 'No rounds cleared this week yet. '}
              {card.weeks} {card.weeks === 1 ? 'week' : 'weeks'} played.
            </Text>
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
    ['Ranks', 'Bronze, Silver, Gold. Everyone starts in Bronze.'],
    ['Divisions', 'You play against up to 30 players of your rank each week. Your first run of the week puts you in one.'],
    ['Runs', '3 League Runs a day. Each run gets harder every round; one wrong tile ends it.'],
    ['Score', 'Your best run of the week counts: most rounds, then fastest total time.'],
    ['Moving', 'The top 5 move up a rank; the bottom 5 move down (fewer in a small division).'],
    ['Crowns', '1st place earns 15 crowns, 2nd 10, 3rd 5. Spend them in the Workshop.'],
    ['Seasons', 'Every 4 weeks: a monthly trophy in the best rank you reached, and everyone drops one rank.'],
    ['Fair play', 'No clues in the League, and leaving the app during a run ends it. The server checks every board.'],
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
  small: { fontSize: 13, marginBottom: 6 },
  empty: { fontSize: 14, lineHeight: 20, marginTop: 4 },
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
  plaque: { backgroundColor: 'rgba(255,240,210,0.35)', borderRadius: 12, padding: 12, marginTop: 8, gap: 3 },
  cupPlaque: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
