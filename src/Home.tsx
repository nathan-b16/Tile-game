import { ReactNode, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Board } from './Board';
import { createRound, formatTime, LevelDef, Round, RunRecord } from './game';
import { COMING_SOON, ENDLESS, ENDLESS_LOCKED, EndlessMode, FREE_FOR_TEST, GAME_GOAL, GROUPS, LEVELS, PALETTES, prevOpenLevel, tierDef, Tier, TIERS, TierKey, SHOWN_TIERS, CLASSIC_HIDDEN } from './levels';
import { useFit } from './layout';
import { Sheet } from './Sheet';
import type { Trophy } from './meta';
import { INK, PAINT } from './theme';
import { Block, BoardGlyph, Carved, CrownIcon, Groove, HammerIcon, LockIcon, StarIcon, TrophyIcon, Tray, type } from './ui';
import { PREMIUM_SHOWN } from './Paywall';
import { ChampionsCupTrophy } from './ChampionsCup';
import { TESTING } from './testing';

type Size = TierKey;

type Props = {
  best: Record<number, number>;
  survivalBest: Record<EndlessMode, RunRecord>;
  tierStars: Record<Size, number>;
  tierPalette: Record<Size, number>;
  tierUnlocked: (key: Size) => boolean;
  onStartTier: (key: Size) => void;
  isUnlocked: (idx: number) => boolean;
  unlockAll: boolean;
  onToggleUnlockAll: () => void;
  onStartLevel: (idx: number) => void;
  onStartSurvival: (mode: EndlessMode) => void;
  /** Spendable stars and crowns (the Workshop wallet). */
  starWallet: number;
  crowns: number;
  onOpenWorkshop: () => void;
  premium: boolean;
  onTogglePremium: () => void;
  /** Free players: Endless runs left today (Infinity for Premium). */
  endlessRunsLeft: number;
  /** League trophies won (shown on the shelf); tapping the shelf opens the trophy cabinet. */
  trophies: Trophy[];
  onOpenTrophies: () => void;
  /** The "Today's puzzle" card (DailyCard), shown under the trophy shelf. */
  daily?: ReactNode;
};

const idxOf = (id: number) => LEVELS.findIndex((l) => l.id === id);

export function Home(p: Props) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  // Sizes follow the screen: the hero tray uses the height left over (less room with a banner).
  const { w, h, compact } = useFit();
  const heroBoard = Math.round(Math.min(w * 0.5, h - 600 - (p.daily ? 86 : 0), 240));
  const showHero = heroBoard >= 90;

  // The hero is the biggest classic board you've opened.
  const current = [...TIERS].reverse().find((t) => p.tierUnlocked(t.key)) ?? TIERS[0];
  // The next board players can see (hidden ones are left out: src/levels.ts, CLASSIC_HIDDEN).
  const currentNext = SHOWN_TIERS[SHOWN_TIERS.indexOf(current) + 1];
  const collected = Math.min(p.tierStars[current.key], current.goal);
  const heroKey = `${current.key}-${p.tierPalette[current.key]}`;

  // Picture of the current board in its next colors, re-made only when that changes.
  const [hero, setHero] = useState<{ key: string; round: Round } | null>(null);
  let heroRound = hero?.round;
  if (hero?.key !== heroKey) {
    heroRound = createRound(tierDef(current, p.tierPalette[current.key]));
    setHero({ key: heroKey, round: heroRound });
  }

  const launch = (fn: () => void) => {
    setDrawerOpen(false);
    fn();
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false} bounces={false}>
      <View style={styles.header}>
        <Text style={[type.display, styles.wordmark]} numberOfLines={1}>Twirly Tiles</Text>
        <View style={styles.counters}>
          {/* The wallet: spendable stars and crowns */}
          <Carved>
            <StarIcon size={18} />
            <Text style={[type.bold, styles.count]}>{p.starWallet}</Text>
          </Carved>
          <Carved>
            <CrownIcon size={18} />
            <Text style={[type.bold, styles.count]}>{p.crowns}</Text>
          </Carved>
        </View>
      </View>

      {/* Trophy shelf: weekly league trophies go here. Empty until the first one is won. */}
      {p.trophies.length === 0 ? (
        <View style={styles.trophyShelf}>
          <TrophyIcon size={34} color={INK.faint} />
          <View style={{ flex: 1 }}>
            <Text style={[type.bold, { fontSize: 16 }]}>Your trophy shelf</Text>
            <Text style={[type.body, styles.shelfLine]}>Win a weekly league to put your first trophy here.</Text>
          </View>
        </View>
      ) : (
        <TrophyShelf trophies={p.trophies} onOpen={p.onOpenTrophies} />
      )}

      {p.daily}

      <View style={styles.next}>
        {heroRound && showHero && (
          <Pressable onPress={() => p.onStartTier(current.key)} accessibilityLabel={`Play ${current.title}`} style={styles.hero}>
            <Tray pad={9}>
              <Board
                def={heroRound.def}
                tiles={heroRound.pattern.tiles}
                turns={heroRound.pattern.turns}
                width={heroBoard}
                keyPrefix={`hero-${heroKey}`}
                disabled
              />
            </Tray>
          </Pressable>
        )}
        <Text style={[type.display, styles.nextTitle, compact && { fontSize: 38, lineHeight: 44 }]}>{current.title}</Text>
        <View style={styles.heroProgress}>
          <StarIcon size={18} />
          <Text style={[type.bold, { fontSize: 16 }]}>
            {collected} of {current.goal}
          </Text>
          <Groove value={collected / current.goal} style={{ flex: 1 }} />
        </View>
        <Text style={[type.body, styles.nextLine]}>
          {currentNext
            ? `Collect ${current.goal} stars to open ${currentNext.title}.`
            : collected >= current.goal
              ? 'Every star collected. Try the twists next.'
              : `Collect all ${current.goal} stars.`}
        </Text>
      </View>

      <View style={styles.actions}>
        <Block size="lg" paint="red" label={`Play ${current.title}`} onPress={() => p.onStartTier(current.key)} />
        <View style={styles.actionRow}>
          <Block size="lg" paint="wood" label="All games" onPress={() => setDrawerOpen(true)} style={{ flex: 1 }} />
          <Block size="lg" paint="wood" icon={<HammerIcon size={22} />} label="Workshop" onPress={p.onOpenWorkshop} style={{ flex: 1 }} />
        </View>
      </View>

      <Sheet persistent visible={drawerOpen} onClose={() => setDrawerOpen(false)} title="All games">
            <View style={styles.group}>
              <Text style={[type.display, styles.groupTitle, { color: INK.soft }]}>Classic</Text>
              {SHOWN_TIERS.map((t, i) => (
                <TierRow
                  key={t.key}
                  tier={t}
                  prev={SHOWN_TIERS[i - 1]}
                  stars={p.tierStars[t.key]}
                  colors={PALETTES[p.tierPalette[t.key]].name}
                  open={p.tierUnlocked(t.key)}
                  onPress={() => launch(() => p.onStartTier(t.key))}
                />
              ))}
              {/* The next board, held back (src/levels.ts, CLASSIC_HIDDEN): no name, no picture, not playable. */}
              {CLASSIC_HIDDEN.size > 0 && (
                <Row glyph={<LockIcon />} title="Coming soon" line="A new game is on its way." right={null} disabled onPress={() => {}} />
              )}
            </View>

            {GROUPS.map((g) => (
              <View key={g.title} style={styles.group}>
                <Text style={[type.display, styles.groupTitle, { color: INK.soft }]}>{g.title}</Text>
                {g.ids.map((id) => {
                  const idx = idxOf(id);
                  const lvl = LEVELS[idx];
                  // Held-back games: no name, no picture, not playable (src/levels.ts).
                  if (COMING_SOON.has(id)) {
                    return <Row key={id} glyph={<LockIcon />} title="Coming soon" line="A new game is on its way." right={null} disabled onPress={() => {}} />;
                  }
                  const prev = prevOpenLevel(idx);
                  const open = p.isUnlocked(idx);
                  return (
                    <Row
                      key={id}
                      glyph={<BoardGlyph shape={lvl.shape} rows={lvl.rows} mask={lvl.mask} cubes={lvl.shape === 'hex' && lvl.palette.length === 3} />}
                      title={lvl.title}
                      line={
                        open
                          ? describe(lvl)
                          : !p.premium && !FREE_FOR_TEST.has(id) && !p.unlockAll
                            ? 'Coming soon'
                            : prev < 0
                              ? 'Win a 4 by 4 game to unlock'
                              : `Earn a star in ${LEVELS[prev].title} to unlock`
                      }
                      right={open ? <StarCount value={p.best[id] ?? 0} goal={GAME_GOAL} /> : <LockIcon />}
                      below={open ? <Groove value={Math.min(p.best[id] ?? 0, GAME_GOAL) / GAME_GOAL} height={6} style={{ marginTop: 8 }} /> : null}
                      disabled={!open}
                      onPress={() => launch(() => p.onStartLevel(idx))}
                    />
                  );
                })}
              </View>
            ))}

            <View style={styles.group}>
              <Text style={[type.display, styles.groupTitle, { color: INK.soft }]}>Endless</Text>
              {ENDLESS.map((e) => {
                const rec = p.survivalBest[e.mode];
                // Locked for the closed test (src/levels.ts): the name stays, with a lock.
                if (ENDLESS_LOCKED) {
                  return <Row key={e.mode} glyph={e.mode === 'grow' ? <CrownIcon size={26} /> : <BoardGlyph shape="square" rows={[3, 3, 3]} />} title={e.title} line="Coming soon" right={<LockIcon />} disabled onPress={() => {}} />;
                }
                return (
                  <Row
                    key={e.mode}
                    glyph={e.mode === 'grow' ? <CrownIcon size={26} /> : <BoardGlyph shape="square" rows={[3, 3, 3]} />}
                    title={e.title}
                    line={
                      p.endlessRunsLeft === Infinity
                        ? e.line
                        : p.endlessRunsLeft > 0
                          ? `${e.line} ${p.endlessRunsLeft} free ${p.endlessRunsLeft === 1 ? 'run' : 'runs'} left today.`
                          : PREMIUM_SHOWN ? 'Free runs used up today. Premium has unlimited runs.' : 'Free runs used up today. New runs tomorrow.'
                    }
                    disabled={p.endlessRunsLeft <= 0}
                    right={
                      rec.rounds ? (
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={[type.bold, styles.count]}>Round {rec.rounds}</Text>
                          <Text style={[type.body, { fontSize: 12 }]}>{formatTime(rec.ms)}</Text>
                        </View>
                      ) : (
                        <Text style={[type.body, { fontSize: 13 }]}>No run yet</Text>
                      )
                    }
                    onPress={() => launch(() => p.onStartSurvival(e.mode))}
                  />
                );
              })}
            </View>

            {TESTING && (
              <>
                <Pressable onPress={p.onToggleUnlockAll} style={styles.testToggle} accessibilityRole="checkbox" accessibilityState={{ checked: p.unlockAll }}>
                  <View style={[styles.box, { borderColor: INK.soft }, p.unlockAll && { backgroundColor: INK.soft }]} />
                  <Text style={[type.body, { fontSize: 13 }]}>Unlock everything (for testing)</Text>
                </Pressable>
                <Pressable onPress={p.onTogglePremium} style={styles.testToggle} accessibilityRole="checkbox" accessibilityState={{ checked: p.premium }}>
                  <View style={[styles.box, { borderColor: INK.soft }, p.premium && { backgroundColor: INK.soft }]} />
                  <Text style={[type.body, { fontSize: 13 }]}>Premium (for testing)</Text>
                </Pressable>
              </>
            )}
      </Sheet>
    </ScrollView>
  );
}

const describe = (l: LevelDef) =>
  // Echo times itself (each tile flashes in turn), so it has no "seconds to look".
  `${l.tag ?? (l.shape === 'hex' ? 'Honeycomb board' : `${l.rows[0]} by ${l.rows.length} board`)}${l.kind === 'echo' ? '' : `, ${l.seconds} seconds to look`}`;

/**
 * The won trophies in a row. It scrolls sideways only when they don't all fit, and shows the
 * scroll bar only then; tapping any trophy opens the trophy cabinet.
 */
function TrophyShelf({ trophies, onOpen }: { trophies: Trophy[]; onOpen: () => void }) {
  const [box, setBox] = useState(0);
  const [content, setContent] = useState(0);
  const overflow = box > 0 && content > box + 1;
  return (
    <View style={styles.trophyShelf}>
      <ScrollView
        horizontal
        style={{ flex: 1 }}
        onLayout={(e) => setBox(e.nativeEvent.layout.width)}
        onContentSizeChange={(w) => setContent(w)}
        scrollEnabled={overflow}
        showsHorizontalScrollIndicator={overflow}
        contentContainerStyle={styles.trophyRow}
      >
        {trophies.map((t) => (
          <Pressable key={t.id} onPress={onOpen} accessibilityRole="button" accessibilityLabel={`${trophies.length} trophies. Open the trophy cabinet`}>
            {t.kind === 'cup' ? (
              <ChampionsCupTrophy size={38} />
            ) : (
              <TrophyIcon size={34} color={t.place === 1 ? PAINT.yellow.side : t.place === 2 ? '#8D8D8D' : '#A0603A'} />
            )}
          </Pressable>
        ))}
      </ScrollView>
      <Pressable onPress={onOpen} hitSlop={10} accessibilityRole="button" accessibilityLabel="Open the trophy cabinet">
        <Text style={[type.bold, { fontSize: 14 }]}>{trophies.length}</Text>
      </Pressable>
    </View>
  );
}

/** "23/50" with a star: how many of a game's stars are collected. */
function StarCount({ value, goal }: { value: number; goal: number }) {
  return (
    <View style={styles.tierCount}>
      <StarIcon size={16} />
      <Text style={[type.bold, { fontSize: 15 }]}>
        {Math.min(value, goal)}/{goal}
      </Text>
    </View>
  );
}

function TierRow(p: { tier: Tier; prev?: Tier; stars: number; colors: string; open: boolean; onPress: () => void }) {
  const shown = Math.min(p.stars, p.tier.goal);
  return (
    <Row
      glyph={<BoardGlyph shape="square" rows={Array(p.tier.rows).fill(p.tier.cols)} />}
      title={p.tier.title}
      line={
        p.open
          ? `${p.colors} colors next, ${p.tier.seconds} seconds to look`
          : `Collect ${p.prev!.goal} stars on ${p.prev!.title} to unlock`
      }
      right={p.open ? <StarCount value={shown} goal={p.tier.goal} /> : <LockIcon />}
      below={p.open ? <Groove value={shown / p.tier.goal} height={6} style={{ marginTop: 8 }} /> : null}
      disabled={!p.open}
      onPress={p.onPress}
    />
  );
}

function Row(p: {
  glyph: React.ReactNode;
  title: string;
  line: string;
  right: React.ReactNode;
  below?: React.ReactNode;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={p.onPress} disabled={p.disabled} accessibilityRole="button">
      {({ pressed }) => (
        <View style={[styles.row, p.disabled && { opacity: 0.5 }, pressed && { backgroundColor: 'rgba(255,240,210,0.6)' }]}>
          <View style={styles.glyph}>{p.glyph}</View>
          <View style={{ flex: 1 }}>
            <Text style={[type.bold, styles.rowTitle]}>{p.title}</Text>
            <Text style={[type.body, styles.rowLine]}>{p.line}</Text>
            {p.below}
          </View>
          {p.right}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 14,
    marginBottom: 18,
  },
  wordmark: { fontSize: 29, letterSpacing: -0.5, flexShrink: 1, marginRight: 8 },
  counters: { flexDirection: 'row', gap: 8 },
  count: { fontSize: 17 },
  shelf: { paddingHorizontal: 20, gap: 18, paddingBottom: 14 },
  shelfLock: { position: 'absolute', top: 44, left: 0, right: 0, alignItems: 'center' },
  shelfName: { fontSize: 18, marginTop: 10 },
  shelfLine: { fontSize: 13, marginTop: 1, lineHeight: 17 },
  trophyShelf: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 20,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(122,75,34,0.10)',
  },
  actionRow: { flexDirection: 'row', gap: 12 },
  trophyRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  next: { flex: 1, justifyContent: 'center', paddingHorizontal: 24 },
  hero: { alignSelf: 'flex-start', marginBottom: 16, transform: [{ rotate: '-3deg' }] },
  nextTitle: { fontSize: 46, lineHeight: 52 },
  heroProgress: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6, maxWidth: 360 },
  nextLine: { fontSize: 16, marginTop: 8, lineHeight: 22 },
  actions: { paddingHorizontal: 20, paddingBottom: 26, gap: 12 },
  group: { marginTop: 14 },
  groupTitle: { fontSize: 18, marginBottom: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: 'rgba(255,240,210,0.38)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 8,
  },
  glyph: {
    width: 46,
    height: 46,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(122,75,34,0.14)',
  },
  rowTitle: { fontSize: 18 },
  rowLine: { fontSize: 13, marginTop: 1 },
  tierCount: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  testToggle: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'center', marginTop: 16, padding: 8 },
  box: { width: 16, height: 16, borderRadius: 4, borderWidth: 2 },
});
