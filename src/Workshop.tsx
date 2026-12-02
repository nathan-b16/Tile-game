import { ReactNode, useContext, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { enterDelay } from './Board';
import { PaneActive } from './KeepAlive';
import { TESTING } from './testing';
import type { ColorName } from './game';
import { useFit } from './layout';
import { ANIMATIONS, AnimationId, BANNERS, BannerId, Equipped, MAX_SHIELDS, Owned, SHIELD_STARS, WOODS, WoodId } from './skins';
import { INK } from './theme';
import { Tile } from './Tile';
import { Banner } from './banners';
import { BackIcon, Block, Carved, CrownIcon, HammerIcon, LockIcon, ShieldIcon, StarIcon, type } from './ui';
import { PREMIUM_SHOWN } from './Paywall';

type Props = {
  premium: boolean;
  /** Premium Plus active: members-only items can be used. */
  plusActive: boolean;
  onOpenPaywall: () => void;
  starWallet: number;
  crowns: number;
  shields: number;
  owned: Owned;
  equipped: Equipped;
  onBack: () => void;
  onBuyWood: (id: WoodId, price: number) => void;
  onBuyAnimation: (id: AnimationId, price: number) => void;
  onBuyBanner: (id: BannerId, price: number) => void;
  onBuyShield: () => void;
  onEquip: (e: Partial<Equipped>) => void;
  // testing helpers (remove before release)
  onTogglePremium: () => void;
  onTestCrowns: () => void;
  onTestStars: () => void;
  onTestGold: () => void;
};

/** Carpentry Workshop: Premium-only store. Direct purchases only, with earned stars or crowns. */
export function Workshop(p: Props) {
  const { w } = useFit();
  // About two and a half cards show at once, so the cut-off card hints that the row scrolls sideways.
  const cardW = Math.min(170, Math.floor((w - 40 - 24) / 2.4));
  // Build the shelves one frame at a time (woods, then animations, then banners), so the screen
  // appears the moment you tap Workshop instead of after everything is built.
  const [stage, setStage] = useState(0);
  useEffect(() => {
    if (stage >= 3) return;
    const id = requestAnimationFrame(() => setStage((s) => s + 1));
    return () => cancelAnimationFrame(id);
  }, [stage]);

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.header}>
        <Pressable onPress={p.onBack} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Back to home" hitSlop={8}>
          <BackIcon />
        </Pressable>
        <View style={styles.wallets}>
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

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <View style={styles.titleRow}>
          <HammerIcon size={30} />
          <Text style={[type.display, styles.title]}>Carpentry Workshop</Text>
        </View>

        {!p.premium ? (
          <View style={styles.locked}>
            <LockIcon size={34} />
            {PREMIUM_SHOWN ? (
              <>
                <Text style={[type.display, styles.lockedTitle]}>The Workshop is for Premium players</Text>
                <Text style={[type.body, styles.lockedLine]}>
                  Premium opens Shapes, Twists and the Workshop, where you spend the stars and crowns you earn on new woods, tile animations and banners.
                </Text>
                <Block paint="red" label="See Premium" onPress={p.onOpenPaywall} style={{ marginTop: 18 }} />
              </>
            ) : (
              <>
                <Text style={[type.display, styles.lockedTitle]}>The Workshop is coming soon</Text>
                <Text style={[type.body, styles.lockedLine]}>
                  {"Soon you'll spend the stars and crowns you earn here on new woods, tile animations and banners. Keep collecting!"}
                </Text>
              </>
            )}
          </View>
        ) : (
          <>
            <Section ready={stage >= 1} title="Wood backgrounds" line="Changes the screen, trays and drawer. Paid with crowns from the weekly league. Midnight Velvet is free for Premium Plus members.">
              <Row>
                {WOODS.map((wd) => {
                  const own = p.owned.woods.includes(wd.id);
                  return (
                    <Card key={wd.id} width={cardW} name={wd.name}>
                      <View style={[styles.woodSwatch, { backgroundColor: wd.wood.birch }]}>
                        {wd.pattern === 'planks' && (
                          <View style={[StyleSheet.absoluteFill, styles.planks]} pointerEvents="none">
                            {[0, 1, 2, 3, 4, 5].map((i) => (
                              <View key={i} style={[styles.plank, { opacity: i % 2 ? 0.9 : 1 }]}>
                                <View style={[styles.plankChip, { backgroundColor: wd.chip, top: 8 + ((i * 23) % 44) }]} />
                              </View>
                            ))}
                          </View>
                        )}
                        <View style={[styles.woodTray, { backgroundColor: wd.wood.birchLight, borderColor: wd.wood.birchEdge }]}>
                          <View style={[styles.woodGroove, { backgroundColor: wd.wood.groove }]}>
                            {['#E2402F', '#2361D3', '#F7BD22', '#3F9E46'].map((c) => (
                              <View key={c} style={[styles.woodTile, { backgroundColor: c }]} />
                            ))}
                          </View>
                        </View>
                      </View>
                      {wd.plusOnly && !p.plusActive ? (
                        // Members-only: free with Premium Plus.
                        <Block paint="yellow" label="Premium Plus" onPress={p.onOpenPaywall} />
                      ) : (
                        <Action
                          equipped={p.equipped.wood === wd.id}
                          owned={own || !!wd.plusOnly}
                          earnOnly={wd.earnOnly}
                          price={wd.crowns}
                          currency="crowns"
                          canAfford={wd.crowns !== null && p.crowns >= wd.crowns}
                          onBuy={() => wd.crowns !== null && p.onBuyWood(wd.id, wd.crowns)}
                          onUse={() => p.onEquip({ wood: wd.id })}
                        />
                      )}
                    </Card>
                  );
                })}
              </Row>
            </Section>

            <Section ready={stage >= 2} title="Tile animations" line="Plays when you go on to the next puzzle.">
              <Row>
                {ANIMATIONS.map((a) => {
                  const own = p.owned.animations.includes(a.id);
                  const size = Math.min(72, cardW - 50);
                  return (
                    <Card key={a.id} width={cardW} name={a.name}>
                      <View style={[styles.preview, { height: size + 8, overflow: 'hidden' }]}>
                        <AnimationPreview id={a.id} size={size} />
                      </View>
                      <Action
                        equipped={p.equipped.animation === a.id}
                        owned={own}
                        earnOnly={a.earnOnly}
                        price={a.stars}
                        currency="stars"
                        canAfford={a.stars !== null && p.starWallet >= a.stars}
                        onBuy={() => a.stars !== null && p.onBuyAnimation(a.id, a.stars)}
                        onUse={() => p.onEquip({ animation: a.id })}
                      />
                    </Card>
                  );
                })}
              </Row>
            </Section>

            <Section ready={stage >= 3} title="Banners" line="A picture at the top of your profile. Other players see it when they tap your name in the League.">
              <Row>
                {BANNERS.map((b) => {
                  const own = p.owned.banners.includes(b.id);
                  return (
                    <Card key={b.id} width={cardW} name={b.name}>
                      <View style={[styles.preview, { height: Math.round((cardW - 20) / 3) }]}>
                        {b.id === 'none' ? (
                          <Text style={[type.body, { fontSize: 13 }]}>Just your name</Text>
                        ) : (
                          <Banner id={b.id} radius={10} />
                        )}
                      </View>
                      <Action
                        equipped={p.equipped.banner === b.id}
                        owned={own}
                        price={b.stars}
                        currency="stars"
                        canAfford={b.stars !== null && p.starWallet >= b.stars}
                        onBuy={() => b.stars !== null && p.onBuyBanner(b.id, b.stars)}
                        onUse={() => p.onEquip({ banner: b.id })}
                      />
                    </Card>
                  );
                })}
              </Row>
            </Section>

            <Section title="Streak shields" line={`Protects your streak once. You can hold up to ${MAX_SHIELDS}. A shield is used by itself when you miss a day of the Daily puzzle.`}>
              <View style={styles.bannerRow}>
                <View style={[styles.shieldRow, { flex: 1 }]}>
                  {Array.from({ length: MAX_SHIELDS }, (_, i) => (
                    <ShieldIcon key={i} size={30} filled={i < p.shields} />
                  ))}
                  <Text style={[type.bold, { fontSize: 15, marginLeft: 6 }]}>
                    {p.shields} of {MAX_SHIELDS}
                  </Text>
                </View>
                <View style={{ width: 120 }}>
                  {p.shields >= MAX_SHIELDS ? (
                    <Block paint="wood" label="Full" disabled onPress={() => {}} />
                  ) : (
                    <Block
                      paint="yellow"
                      icon={<StarIcon size={16} />}
                      label={`${SHIELD_STARS}`}
                      disabled={p.starWallet < SHIELD_STARS}
                      onPress={p.onBuyShield}
                    />
                  )}
                </View>
              </View>
            </Section>
          </>
        )}

        {/* Testing switches: development and preview builds only (src/testing.ts) */}
        {TESTING && (
        <View style={styles.testing}>
          <Text style={[type.body, { fontSize: 13, textAlign: 'center' }]}>Testing</Text>
          <View style={styles.testRow}>
            <TestButton label="+50 crowns" onPress={p.onTestCrowns} />
            <TestButton label="+100 stars" onPress={p.onTestStars} />
            <TestButton label="Give Gold burst" onPress={p.onTestGold} />
            <TestButton label={p.premium ? 'Premium off' : 'Premium on'} onPress={p.onTogglePremium} />
          </View>
        </View>
        )}
      </ScrollView>
    </View>
  );
}

/** A Workshop shelf. Until `ready`, it shows an empty placeholder (see the staged build in Workshop). */
function Section({ title, line, children, ready = true }: { title: string; line: string; children: ReactNode; ready?: boolean }) {
  return (
    <View style={styles.section}>
      <Text style={[type.display, { fontSize: 20 }]}>{title}</Text>
      <Text style={[type.body, styles.sectionLine]}>{line}</Text>
      {ready ? children : <View style={styles.placeholder} />}
    </View>
  );
}

const PREVIEW: ColorName[][] = [
  ['red', 'blue', 'yellow', 'green'],
  ['blue', 'yellow', 'green', 'red'],
  ['green', 'red', 'blue', 'yellow'],
  ['yellow', 'green', 'red', 'blue'],
];

/** A 2×2 board playing the animation on a loop, so players see it before buying. */
function AnimationPreview({ id, size }: { id: AnimationId; size: number }) {
  const [loop, setLoop] = useState(0);
  // Loops only while the Workshop tab is on screen: a hidden tab replaying it would slow down games.
  const shown = useContext(PaneActive);
  useEffect(() => {
    if (id === 'none' || !shown) return;
    const t = setInterval(() => setLoop((n) => n + 1), 2200);
    return () => clearInterval(t);
  }, [id, shown]);
  const gap = 3;
  const tw = (size - gap) / 2;
  const kind = id === 'none' ? undefined : id;
  return (
    <View style={{ width: size, height: size }}>
      {PREVIEW.map((colors, i) => {
        const col = i % 2;
        const row = Math.floor(i / 2);
        return (
          <Tile
            key={`${loop}-${i}`}
            shape="square"
            colors={colors}
            turns={0}
            width={tw}
            x={col * (tw + gap)}
            y={row * (tw + gap)}
            disabled
            enterKind={kind}
            enterDelay={kind ? 250 + 1.6 * enterDelay(kind, { x: col * tw, y: row * tw }, tw, 2 * tw, 2 * tw) : undefined}
          />
        );
      })}
    </View>
  );
}

/** One category's items in a row that scrolls sideways, running edge to edge of the screen. */
function Row({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.row} contentContainerStyle={styles.rowContent}>
      {children}
    </ScrollView>
  );
}

function Card({ width, name, children }: { width: number; name: string; children: ReactNode }) {
  return (
    <View style={[styles.card, { width }]}>
      <Text style={[type.bold, styles.cardName]} numberOfLines={1}>
        {name}
      </Text>
      {children}
    </View>
  );
}

/** The button under each item: Equipped / Use / League reward / Buy (price) / price you can't afford yet. */
function Action(p: {
  equipped: boolean;
  owned: boolean;
  earnOnly?: boolean;
  price: number | null;
  currency: 'stars' | 'crowns';
  canAfford: boolean;
  onBuy: () => void;
  onUse: () => void;
}) {
  if (p.equipped) return <Block paint="green" label="In use" disabled onPress={() => {}} />;
  if (p.owned) return <Block paint="wood" label="Use" onPress={p.onUse} />;
  if (p.earnOnly || p.price === null) return <Block paint="wood" label="League reward" disabled onPress={() => {}} />;
  const icon = p.currency === 'stars' ? <StarIcon size={16} /> : <CrownIcon size={16} />;
  return <Block paint="yellow" icon={icon} label={`${p.price}`} disabled={!p.canAfford} onPress={p.onBuy} />;
}

function TestButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.testBtn, { borderColor: INK.soft }]} accessibilityRole="button">
      <Text style={[type.body, { fontSize: 12 }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(122,75,34,0.16)',
  },
  wallets: { flexDirection: 'row', gap: 8 },
  count: { fontSize: 17 },
  body: { paddingHorizontal: 20, paddingBottom: 40 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 },
  title: { fontSize: 30, lineHeight: 36 },
  locked: { alignItems: 'center', marginTop: 40, paddingHorizontal: 10 },
  lockedTitle: { fontSize: 22, textAlign: 'center', marginTop: 12 },
  lockedLine: { fontSize: 15, lineHeight: 21, textAlign: 'center', marginTop: 6 },
  section: { marginTop: 22 },
  placeholder: { height: 150, borderRadius: 14, backgroundColor: 'rgba(255,240,210,0.25)' },
  sectionLine: { fontSize: 13, marginTop: 2, marginBottom: 10 },
  row: { marginHorizontal: -20 },
  rowContent: { paddingHorizontal: 20, gap: 12 },
  card: {
    backgroundColor: 'rgba(255,240,210,0.38)',
    borderRadius: 14,
    padding: 10,
    gap: 8,
  },
  cardName: { fontSize: 16 },
  woodSwatch: { height: 70, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  planks: { flexDirection: 'row', borderRadius: 10, overflow: 'hidden' },
  plank: { flex: 1, borderRightWidth: 1.5, borderColor: 'rgba(0,0,0,0.45)' },
  plankChip: { position: 'absolute', left: 6, width: 4, height: 9, borderRadius: 2 },
  woodTray: { padding: 5, borderRadius: 8, borderBottomWidth: 4 },
  woodGroove: { flexDirection: 'row', flexWrap: 'wrap', width: 40, gap: 2, padding: 3, borderRadius: 4 },
  woodTile: { width: 16, height: 16, borderRadius: 2 },
  preview: { alignItems: 'center', justifyContent: 'center' },
  bannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(255,240,210,0.38)',
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
  },
  shieldRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  testing: { marginTop: 30, opacity: 0.8 },
  testRow: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  testBtn: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6 },
});

