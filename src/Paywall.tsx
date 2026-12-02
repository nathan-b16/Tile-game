import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { Product } from './account';
import { MAX_WIDTH } from './layout';
import { INK, PAINT, WOOD } from './theme';
import { Block, type, WoodGrain } from './ui';

/**
 * What each plan includes, shown as a table so the differences are easy to see.
 * true = ✓, false = —, text = shown as is. Same rows as the website (web/premium.html).
 */
const PLAN_ROWS: [string, boolean | string, boolean | string, boolean | string][] = [
  ['Classic boards and Daily puzzle', true, true, true],
  ['Shapes and Twists', false, true, true],
  ['Endless runs', '3 a day', 'No limit', 'No limit'],
  ['Weekly League', 'Watch', 'Play', 'Play'],
  ['Carpentry Workshop', false, true, true],
  ['Clues a day', '1', '5', '8'],
  ['Stars every month', false, false, '150'],
  ['Crowns every month', false, false, '5'],
  ['Midnight Velvet wood', false, false, true],
  ['Ads', 'None', 'None', 'None'],
];

/** Prices (USD). In the stores these are the products' prices; launch week is an introductory offer. */
const LAUNCH_WEEK = true;
const PLUS = { monthly: '7.99', monthlyLaunch: '3.99', yearly: '59.99', yearlySave: 37 };

type Props = {
  visible: boolean;
  onClose: () => void;
  premium: boolean;
  plusActive: boolean;
  /** Backend connected: purchases go through the server (test purchases until the stores are set up). */
  connected: boolean;
  onBuy: (product: Product) => Promise<void>;
  onRestore: () => Promise<boolean>;
};

/**
 * Premium paywall: Premium ($4.99 once) and Premium Plus ($7.99/month or $59.99/year, with a monthly gift).
 * Purchases are test purchases (no store, no money) until RevenueCat and the stores are
 * connected (docs/accounts-and-payments-plan.md).
 */
/**
 * Purchases aren't connected to Google Play / the App Store yet (closed test, decided 2026-12-02):
 * the plans show, but their buttons say Coming soon. Set to true once store billing is in.
 */
export const PURCHASES_OPEN = false;

/**
 * Whether Premium shows anywhere: this page, and every "Get Premium" / "Compare plans" / "Restore"
 * button. Off for the closed test (decided 2026-12-02): Premium-only parts say "Coming soon" instead.
 */
export const PREMIUM_SHOWN = false;

export function Paywall({ visible, onClose, premium, plusActive, connected, onBuy, onRestore }: Props) {
  const [done, setDone] = useState<null | 'premium' | 'plus' | 'restored' | 'none'>(null);
  const [busy, setBusy] = useState<Product | 'restore' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [period, setPeriod] = useState<'plus_monthly' | 'plus_yearly'>('plus_yearly');
  const close = () => {
    setDone(null);
    setError(null);
    onClose();
  };
  const buy = async (product: Product) => {
    setBusy(product);
    setError(null);
    try {
      await onBuy(product);
      setDone(product === 'premium_lifetime' ? 'premium' : 'plus');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close} statusBarTranslucent>
      <View style={[styles.root, { backgroundColor: WOOD.birch }]}>
        <WoodGrain />
        <ScrollView contentContainerStyle={styles.body}>
          <Pressable onPress={close} style={styles.close} accessibilityRole="button" accessibilityLabel="Close">
            <Text style={[type.display, { fontSize: 22 }]}>✕</Text>
          </Pressable>

          {done === 'premium' || done === 'plus' || done === 'restored' ? (
            <View style={styles.center}>
              <Text style={[type.display, styles.big]}>{done === 'plus' ? 'Premium Plus is on' : 'Premium unlocked'}</Text>
              <Text style={[type.body, styles.line]}>
                {done === 'restored'
                  ? 'Your purchase is back on this phone.'
                  : done === 'plus'
                    ? 'Thank you! Everything is open, and your first monthly gift is on its way.'
                    : 'Thank you! Everything is open.'}
              </Text>
              <Block paint="red" size="lg" label="Let's play" onPress={close} style={{ marginTop: 20, alignSelf: 'stretch' }} />
            </View>
          ) : (
            <>
              <Text style={[type.display, styles.big]}>Twirly Tiles Premium</Text>
              <PlanTable current={plusActive ? 2 : premium ? 1 : 0} />

              {/* Premium: one-time */}
              <View style={styles.plan}>
                <View style={styles.planHead}>
                  <Text style={[type.display, { fontSize: 22 }]}>Premium</Text>
                  <View style={styles.price}>
                    <Text style={[type.body, styles.was, { color: INK.faint }]}>$4.99</Text>
                    <Text style={[type.display, styles.now]}>$2.99</Text>
                  </View>
                </View>
                <Text style={[type.body, styles.planLine]}>One-time purchase, yours forever. Launch-week price.</Text>
                <Block
                  paint="red"
                  label={premium ? 'You have Premium' : !PURCHASES_OPEN ? 'Coming soon' : busy === 'premium_lifetime' ? 'Buying…' : 'Get Premium'}
                  disabled={premium || !!busy || !PURCHASES_OPEN}
                  onPress={() => buy('premium_lifetime')}
                  style={{ marginTop: 10 }}
                />
              </View>

              {/* Premium Plus: monthly or yearly */}
              <View style={styles.plan}>
                <Text style={[type.display, { fontSize: 22 }]}>Premium Plus</Text>
                <View style={styles.periods}>
                  {(['plus_monthly', 'plus_yearly'] as const).map((id) => {
                    const on = period === id;
                    return (
                      <Pressable
                        key={id}
                        onPress={() => setPeriod(id)}
                        style={[styles.period, { borderColor: on ? INK.main : 'rgba(122,75,34,0.25)', backgroundColor: on ? 'rgba(255,240,210,0.8)' : 'transparent' }]}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: on }}
                      >
                        <Text style={[type.bold, { fontSize: 14 }]}>{id === 'plus_monthly' ? 'Monthly' : 'Yearly'}</Text>
                        <Text style={[type.display, { fontSize: 20 }]}>{id === 'plus_monthly' ? `$${PLUS.monthly}` : `$${PLUS.yearly}`}</Text>
                        <Text style={[type.body, { fontSize: 12 }]}>{id === 'plus_monthly' ? 'a month' : `a year · save ${PLUS.yearlySave}%`}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                {period === 'plus_monthly' && LAUNCH_WEEK && (
                  <Text style={[type.bold, styles.launch]}>{`Launch week: first month $${PLUS.monthlyLaunch}, then $${PLUS.monthly} a month`}</Text>
                )}
                <Text style={[type.body, styles.planLine]}>
                  Everything in Premium, plus 150 stars and 5 crowns every month, 8 clues a day, and the members-only Midnight Velvet wood. Cancel any time.
                </Text>
                <Block
                  paint="yellow"
                  label={plusActive ? 'You have Premium Plus' : !PURCHASES_OPEN ? 'Coming soon' : busy === period ? 'Subscribing…' : `Get Premium Plus ${period === 'plus_yearly' ? 'yearly' : 'monthly'}`}
                  disabled={plusActive || !!busy || !PURCHASES_OPEN}
                  onPress={() => buy(period)}
                  style={{ marginTop: 10 }}
                />
              </View>

              {!PURCHASES_OPEN && <Text style={[type.body, styles.line]}>Premium opens for purchase at launch.</Text>}
              {busy && <ActivityIndicator color={INK.main} style={{ marginTop: 12 }} />}
              {error && <Text style={[type.bold, styles.line, { color: PAINT.red.face }]}>{error}</Text>}
              {done === 'none' && <Text style={[type.body, styles.line]}>No purchases found for this account.</Text>}
              <Pressable
                onPress={async () => {
                  setBusy('restore');
                  setDone((await onRestore()) ? 'restored' : 'none');
                  setBusy(null);
                }}
                style={styles.link}
              >
                <Text style={[type.bold, { fontSize: 15 }]}>Restore purchases</Text>
              </Pressable>
              <Text style={[type.body, styles.small]}>
                {connected ? 'Test purchase through the server: no store, no money.' : 'Test purchase on this phone only: no store, no money.'} Terms · Privacy (coming before launch)
              </Text>
            </>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

/** Free / Premium / Premium Plus side by side. `current` marks the player's plan (0, 1 or 2). */
function PlanTable({ current }: { current: 0 | 1 | 2 }) {
  const cols = [
    { name: 'Free', price: '$0' },
    { name: 'Premium', price: '$4.99 once' },
    { name: 'Plus', price: `$${PLUS.monthly}/mo` },
  ];
  const cell = (v: boolean | string, col: number) =>
    v === true ? <Check /> : v === false ? <Text style={[type.bold, styles.dash, { color: INK.faint }]}>—</Text> : <Text style={[type.bold, styles.cellText, col === 2 && { color: INK.main }]}>{v}</Text>;
  return (
    <View style={styles.table} accessibilityRole="summary" accessibilityLabel="What each plan includes">
      {/* Header: plan names, prices, "Your plan" */}
      <View style={styles.tRow}>
        <View style={styles.tLabel} />
        {cols.map((c, i) => (
          <View key={c.name} style={[styles.tCol, i === 2 && styles.plusCol, i === 2 && styles.plusTop]}>
            <Text style={[type.display, { fontSize: 15 }]} numberOfLines={1}>
              {c.name}
            </Text>
            <Text style={[type.body, { fontSize: 10 }]} numberOfLines={1}>
              {c.price}
            </Text>
            {current === i && <Text style={[type.bold, styles.yours]}>You</Text>}
          </View>
        ))}
      </View>
      {PLAN_ROWS.map(([label, ...vals], r) => (
        <View key={label} style={[styles.tRow, r % 2 === 0 && styles.tStripe]}>
          <Text style={[type.bold, styles.tLabel, styles.tLabelText]}>{label}</Text>
          {vals.map((v, i) => (
            <View key={i} style={[styles.tCol, i === 2 && styles.plusCol, i === 2 && r === PLAN_ROWS.length - 1 && styles.plusBottom]}>
              {cell(v, i)}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

function Check() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      <Path d="M5 12.5l4.5 4.5L19 7.5" stroke={PAINT.green.face} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  body: { padding: 24, paddingTop: 50, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
  close: { position: 'absolute', top: 14, right: 18, padding: 8 },
  center: { alignItems: 'center', marginTop: 80 },
  big: { fontSize: 32, lineHeight: 38, textAlign: 'center' },
  table: { marginTop: 20, borderRadius: 14, overflow: 'hidden', backgroundColor: 'rgba(255,240,210,0.35)' },
  tRow: { flexDirection: 'row', alignItems: 'stretch' },
  tStripe: { backgroundColor: 'rgba(122,75,34,0.07)' },
  tLabel: { flex: 1, paddingVertical: 9, paddingLeft: 10, paddingRight: 4 },
  tLabelText: { fontSize: 13, lineHeight: 17 },
  tCol: { width: 66, alignItems: 'center', justifyContent: 'center', paddingVertical: 7 },
  plusCol: { backgroundColor: 'rgba(247,189,34,0.22)' },
  plusTop: { borderTopLeftRadius: 12, borderTopRightRadius: 12 },
  plusBottom: { borderBottomLeftRadius: 12, borderBottomRightRadius: 12 },
  cellText: { fontSize: 12, textAlign: 'center' },
  dash: { fontSize: 16 },
  yours: { fontSize: 10, marginTop: 2, paddingHorizontal: 6, borderRadius: 6, overflow: 'hidden', backgroundColor: 'rgba(63,158,70,0.25)' },
  plan: { marginTop: 18, backgroundColor: 'rgba(255,240,210,0.42)', borderRadius: 16, padding: 14 },
  planHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 },
  planLine: { fontSize: 14, lineHeight: 20, marginTop: 4 },
  periods: { flexDirection: 'row', gap: 10, marginTop: 10 },
  period: { flex: 1, borderWidth: 2, borderRadius: 14, paddingVertical: 10, alignItems: 'center' },
  launch: { fontSize: 14, marginTop: 8, color: PAINT.red.face },
  price: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  was: { fontSize: 17, textDecorationLine: 'line-through' },
  now: { fontSize: 26 },
  line: { fontSize: 15, textAlign: 'center', marginTop: 6 },
  link: { alignSelf: 'center', padding: 12, marginTop: 6 },
  small: { fontSize: 12, textAlign: 'center', marginTop: 6 },
});
