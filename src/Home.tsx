import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Board } from './Board';
import { createRound, formatTime, LevelDef, Round, RunRecord } from './game';
import { ENDLESS, EndlessMode, GROUPS, LEVELS, PALETTES, survivalDef, tierDef, Tier, TIERS } from './levels';
import { clamp, useFit } from './layout';
import { Sheet } from './Sheet';
import { INK } from './theme';
import { Block, BoardGlyph, Carved, CrownIcon, Groove, LockIcon, StarIcon, Stars, Tray, type } from './ui';

type Size = 3 | 4 | 5;

type Props = {
  best: Record<number, number>;
  survivalBest: Record<EndlessMode, RunRecord>;
  tierStars: Record<Size, number>;
  tierPalette: Record<Size, number>;
  tierUnlocked: (size: Size) => boolean;
  onStartTier: (size: Size) => void;
  isUnlocked: (idx: number) => boolean;
  unlockAll: boolean;
  onToggleUnlockAll: () => void;
  onStartLevel: (idx: number) => void;
  onStartSurvival: (mode: EndlessMode) => void;
};

const idxOf = (id: number) => LEVELS.findIndex((l) => l.id === id);
const HONEYCOMB = idxOf(4);
const MIRROR = idxOf(6);

export function Home(p: Props) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  // Sizes follow the screen: shelf trays scale with width, the hero tray uses the height left over.
  const { w, h, compact } = useFit();
  const shelfBoard = Math.round(clamp(w * 0.25, 72, 104));
  const heroBoard = Math.round(Math.min(w * 0.5, h - 600, 240));
  const showHero = heroBoard >= 90;
  // Sample boards that sit on the shelf as each mode's picture.
  const [shelfArt] = useState(() => ({
    survival: createRound(survivalDef(1)),
    mirror: createRound(LEVELS[MIRROR]),
    hex: createRound(LEVELS[HONEYCOMB]),
  }));

  const totalStars =
    Object.values(p.tierStars).reduce((a, b) => a + b, 0) + Object.values(p.best).reduce((a, b) => a + b, 0);

  // The hero is the biggest classic board you've opened.
  const current = [...TIERS].reverse().find((t) => p.tierUnlocked(t.size)) ?? TIERS[0];
  const currentNext = TIERS[TIERS.indexOf(current) + 1];
  const collected = Math.min(p.tierStars[current.size], current.goal);
  const heroKey = `${current.size}-${p.tierPalette[current.size]}`;

  // Picture of the current board in its next colors, re-made only when that changes.
  const [hero, setHero] = useState<{ key: string; round: Round } | null>(null);
  let heroRound = hero?.round;
  if (hero?.key !== heroKey) {
    heroRound = createRound(tierDef(current, p.tierPalette[current.size]));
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
          <Carved>
            <StarIcon size={18} />
            <Text style={[type.bold, styles.count]}>{totalStars}</Text>
          </Carved>
          <Carved>
            <CrownIcon size={18} />
            <Text style={[type.bold, styles.count]}>{Math.max(p.survivalBest.grow.rounds, p.survivalBest.classic.rounds)}</Text>
          </Carved>
        </View>
      </View>

      {/* The shelf: each mode is a little tray you can pick up */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.shelf}>
        <ShelfItem
          size={shelfBoard}
          round={shelfArt.survival}
          name="Survival"
          line={p.survivalBest.grow.rounds ? `Best: round ${p.survivalBest.grow.rounds} in ${formatTime(p.survivalBest.grow.ms)}` : 'Play until you miss'}
          onPress={() => p.onStartSurvival('grow')}
        />
        <ShelfItem
          size={shelfBoard}
          round={shelfArt.mirror}
          name="Mirror"
          line={p.isUnlocked(MIRROR) ? 'Rebuild it flipped' : 'Pass Flash first'}
          locked={!p.isUnlocked(MIRROR)}
          onPress={() => p.onStartLevel(MIRROR)}
        />
        <ShelfItem
          size={shelfBoard}
          round={shelfArt.hex}
          name="Honeycomb"
          line={p.isUnlocked(HONEYCOMB) ? 'Six sides, six colors' : `Pass ${LEVELS[HONEYCOMB - 1].title} first`}
          locked={!p.isUnlocked(HONEYCOMB)}
          onPress={() => p.onStartLevel(HONEYCOMB)}
        />
      </ScrollView>
      <View style={styles.shelfEdge} />

      <View style={styles.next}>
        {heroRound && showHero && (
          <Pressable onPress={() => p.onStartTier(current.size)} accessibilityLabel={`Play ${current.title}`} style={styles.hero}>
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
        <Block size="lg" paint="red" label={`Play ${current.title}`} onPress={() => p.onStartTier(current.size)} />
        <Block size="lg" paint="wood" label="All games" onPress={() => setDrawerOpen(true)} />
      </View>

      <Sheet visible={drawerOpen} onClose={() => setDrawerOpen(false)} title="All games">
            <View style={styles.group}>
              <Text style={[type.display, styles.groupTitle]}>Classic</Text>
              {TIERS.map((t, i) => (
                <TierRow
                  key={t.size}
                  tier={t}
                  prev={TIERS[i - 1]}
                  stars={p.tierStars[t.size]}
                  colors={PALETTES[p.tierPalette[t.size]].name}
                  open={p.tierUnlocked(t.size)}
                  onPress={() => launch(() => p.onStartTier(t.size))}
                />
              ))}
            </View>

            {GROUPS.map((g) => (
              <View key={g.title} style={styles.group}>
                <Text style={[type.display, styles.groupTitle]}>{g.title}</Text>
                {g.ids.map((id) => {
                  const idx = idxOf(id);
                  const lvl = LEVELS[idx];
                  const open = p.isUnlocked(idx);
                  return (
                    <Row
                      key={id}
                      glyph={<BoardGlyph shape={lvl.shape} rows={lvl.rows} />}
                      title={lvl.title}
                      line={open ? describe(lvl) : idx === 0 ? 'Win a 4 by 4 game to unlock' : `Pass ${LEVELS[idx - 1].title} to unlock`}
                      right={open ? <Stars count={p.best[id] ?? 0} size={17} /> : <LockIcon />}
                      disabled={!open}
                      onPress={() => launch(() => p.onStartLevel(idx))}
                    />
                  );
                })}
              </View>
            ))}

            <View style={styles.group}>
              <Text style={[type.display, styles.groupTitle]}>Endless</Text>
              {ENDLESS.map((e) => {
                const rec = p.survivalBest[e.mode];
                return (
                  <Row
                    key={e.mode}
                    glyph={e.mode === 'grow' ? <CrownIcon size={26} /> : <BoardGlyph shape="square" rows={[3, 3, 3]} />}
                    title={e.title}
                    line={e.line}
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

            <Pressable onPress={p.onToggleUnlockAll} style={styles.testToggle} accessibilityRole="checkbox" accessibilityState={{ checked: p.unlockAll }}>
              <View style={[styles.box, p.unlockAll && styles.boxOn]} />
              <Text style={[type.body, { fontSize: 13 }]}>Unlock everything (for testing)</Text>
            </Pressable>
      </Sheet>
    </ScrollView>
  );
}

const describe = (l: LevelDef) =>
  `${l.tag ?? (l.shape === 'hex' ? 'Honeycomb board' : `${l.rows[0]} by ${l.rows.length} board`)}, ${l.seconds} seconds to look`;

function TierRow(p: { tier: Tier; prev?: Tier; stars: number; colors: string; open: boolean; onPress: () => void }) {
  const shown = Math.min(p.stars, p.tier.goal);
  return (
    <Row
      glyph={<BoardGlyph shape="square" rows={Array(p.tier.size).fill(p.tier.size)} />}
      title={p.tier.title}
      line={
        p.open
          ? `${p.colors} colors next, ${p.tier.seconds} seconds to look`
          : `Collect ${p.prev!.goal} stars on ${p.prev!.title} to unlock`
      }
      right={
        p.open ? (
          <View style={styles.tierCount}>
            <StarIcon size={16} />
            <Text style={[type.bold, { fontSize: 15 }]}>
              {shown}/{p.tier.goal}
            </Text>
          </View>
        ) : (
          <LockIcon />
        )
      }
      below={p.open ? <Groove value={shown / p.tier.goal} height={6} style={{ marginTop: 8 }} /> : null}
      disabled={!p.open}
      onPress={p.onPress}
    />
  );
}

function ShelfItem({ size, round, name, line, locked, onPress }: { size: number; round: Round; name: string; line: string; locked?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={locked} accessibilityRole="button" accessibilityLabel={`${name}. ${line}`}>
      {({ pressed }) => (
        <View style={[{ width: size + 28 }, pressed && { transform: [{ translateY: 2 }] }]}>
          <View style={locked && { opacity: 0.45 }}>
            <Tray pad={6} shape={round.def.shape} rows={round.def.rows} boardWidth={round.def.shape === 'hex' ? size + 12 : size}>
              <Board
                def={round.def}
                tiles={round.pattern.tiles}
                turns={round.pattern.turns}
                width={round.def.shape === 'hex' ? size + 12 : size}
                keyPrefix="shelf"
                disabled
              />
            </Tray>
          </View>
          {locked && (
            <View style={[styles.shelfLock, { top: size / 2 - 7 }]}>
              <LockIcon size={26} color={INK.main} />
            </View>
          )}
          <Text style={[type.display, styles.shelfName]}>{name}</Text>
          <Text style={[type.body, styles.shelfLine]}>{line}</Text>
        </View>
      )}
    </Pressable>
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
  shelfEdge: { height: 6, marginHorizontal: 20, borderRadius: 3, backgroundColor: 'rgba(122,75,34,0.18)' },
  next: { flex: 1, justifyContent: 'center', paddingHorizontal: 24 },
  hero: { alignSelf: 'flex-start', marginBottom: 16, transform: [{ rotate: '-3deg' }] },
  nextTitle: { fontSize: 46, lineHeight: 52 },
  heroProgress: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6, maxWidth: 360 },
  nextLine: { fontSize: 16, marginTop: 8, lineHeight: 22 },
  actions: { paddingHorizontal: 20, paddingBottom: 26, gap: 12 },
  group: { marginTop: 14 },
  groupTitle: { fontSize: 18, color: INK.soft, marginBottom: 8 },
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
  box: { width: 16, height: 16, borderRadius: 4, borderWidth: 2, borderColor: INK.soft },
  boxOn: { backgroundColor: INK.soft },
});
