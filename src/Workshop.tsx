import { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFit } from './layout';
import { BANNERS, BannerId, Equipped, FINISHES, FinishId, MAX_SHIELDS, Owned, SHIELD_STARS, WOODS, WoodId } from './skins';
import { INK } from './theme';
import { Tile } from './Tile';
import { BackIcon, Banner, Block, Carved, CrownIcon, HammerIcon, LockIcon, ShieldIcon, StarIcon, type } from './ui';

type Props = {
  premium: boolean;
  starWallet: number;
  crowns: number;
  shields: number;
  owned: Owned;
  equipped: Equipped;
  onBack: () => void;
  onBuyWood: (id: WoodId, price: number) => void;
  onBuyFinish: (id: FinishId, price: number) => void;
  onBuyBanner: (id: BannerId, price: number) => void;
  onBuyShield: () => void;
  onEquip: (e: Partial<Equipped>) => void;
  // testing helpers (remove before release)
  onTogglePremium: () => void;
  onTestCrowns: () => void;
  onTestStars: () => void;
};

/** Carpentry Workshop: Premium-only store. Direct purchases only, with earned stars or crowns. */
export function Workshop(p: Props) {
  const { w } = useFit();
  const cardW = Math.floor((w - 40 - 12) / 2);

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
            <Text style={[type.display, styles.lockedTitle]}>The Workshop is for Premium players</Text>
            <Text style={[type.body, styles.lockedLine]}>
              Premium opens Shapes, Twists and the Workshop, where you spend the stars and crowns you earn on new woods, finishes and banners.
            </Text>
            <Block paint="wood" label="Turn on Premium (testing)" onPress={p.onTogglePremium} style={{ marginTop: 18 }} />
          </View>
        ) : (
          <>
            <Section title="Wood backgrounds" line="Changes the screen, trays and drawer. Paid with crowns from the weekly league.">
              <View style={styles.grid}>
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
                      <Action
                        equipped={p.equipped.wood === wd.id}
                        owned={own}
                        earnOnly={wd.earnOnly}
                        price={wd.crowns}
                        currency="crowns"
                        canAfford={wd.crowns !== null && p.crowns >= wd.crowns}
                        onBuy={() => wd.crowns !== null && p.onBuyWood(wd.id, wd.crowns)}
                        onUse={() => p.onEquip({ wood: wd.id })}
                      />
                    </Card>
                  );
                })}
              </View>
            </Section>

            <Section title="Tile finishes" line="A new coat for every tile in every game.">
              <View style={styles.grid}>
                {FINISHES.map((f) => {
                  const own = p.owned.finishes.includes(f.id);
                  const tile = Math.min(64, cardW - 60);
                  return (
                    <Card key={f.id} width={cardW} name={f.name}>
                      <View style={[styles.preview, { height: tile + 8 }]}>
                        <View style={{ width: tile, height: tile }}>
                          <Tile shape="square" colors={['red', 'blue', 'yellow', 'green']} turns={0} width={tile} x={0} y={0} disabled finish={f.id} />
                        </View>
                      </View>
                      <Action
                        equipped={p.equipped.finish === f.id}
                        owned={own}
                        price={f.stars}
                        currency="stars"
                        canAfford={f.stars !== null && p.starWallet >= f.stars}
                        onBuy={() => f.stars !== null && p.onBuyFinish(f.id, f.stars)}
                        onUse={() => p.onEquip({ finish: f.id })}
                      />
                    </Card>
                  );
                })}
              </View>
            </Section>

            <Section title="Banners" line="A painted strip under the name on your home screen.">
              {BANNERS.map((b) => {
                const own = p.owned.banners.includes(b.id);
                return (
                  <View key={b.id} style={styles.bannerRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={[type.bold, styles.cardName]}>{b.name}</Text>
                      {b.id === 'none' ? (
                        <Text style={[type.body, { fontSize: 13 }]}>No banner</Text>
                      ) : (
                        <View style={{ marginTop: 6 }}>
                          <Banner id={b.id} width={w - 40 - 24 - 130} height={20} />
                        </View>
                      )}
                    </View>
                    <View style={{ width: 120 }}>
                      <Action
                        equipped={p.equipped.banner === b.id}
                        owned={own}
                        price={b.stars}
                        currency="stars"
                        canAfford={b.stars !== null && p.starWallet >= b.stars}
                        onBuy={() => b.stars !== null && p.onBuyBanner(b.id, b.stars)}
                        onUse={() => p.onEquip({ banner: b.id })}
                      />
                    </View>
                  </View>
                );
              })}
            </Section>

            <Section title="Streak shields" line={`Protects your streak once. You can hold up to ${MAX_SHIELDS}. Streaks start with the Daily puzzle.`}>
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

        {/* Testing only: remove before release */}
        <View style={styles.testing}>
          <Text style={[type.body, { fontSize: 13, textAlign: 'center' }]}>Testing</Text>
          <View style={styles.testRow}>
            <TestButton label="+50 crowns" onPress={p.onTestCrowns} />
            <TestButton label="+100 stars" onPress={p.onTestStars} />
            <TestButton label={p.premium ? 'Premium off' : 'Premium on'} onPress={p.onTogglePremium} />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function Section({ title, line, children }: { title: string; line: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={[type.display, { fontSize: 20 }]}>{title}</Text>
      <Text style={[type.body, styles.sectionLine]}>{line}</Text>
      {children}
    </View>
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
  sectionLine: { fontSize: 13, marginTop: 2, marginBottom: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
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

