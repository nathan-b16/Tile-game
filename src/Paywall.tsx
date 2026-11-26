import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { Product } from './account';
import { MAX_WIDTH } from './layout';
import { INK, PAINT, WOOD } from './theme';
import { Block, type, WoodGrain } from './ui';

const PERKS = [
  'Shapes and Twists: 10 more ways to play',
  'The weekly League: ranks, trophies, crowns',
  'Carpentry Workshop: woods, tile animations, banners',
  'Unlimited Endless runs',
  '5 clues a day instead of 1',
  'No ads, ever',
];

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
 * Premium paywall: Premium ($4.99 once) and Premium Plus ($9.99/month with a monthly gift).
 * Purchases are test purchases (no store, no money) until RevenueCat and the stores are
 * connected (docs/accounts-and-payments-plan.md).
 */
export function Paywall({ visible, onClose, premium, plusActive, connected, onBuy, onRestore }: Props) {
  const [done, setDone] = useState<null | 'premium' | 'plus' | 'restored' | 'none'>(null);
  const [busy, setBusy] = useState<Product | 'restore' | null>(null);
  const [error, setError] = useState<string | null>(null);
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
      setDone(product === 'plus_monthly' ? 'plus' : 'premium');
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
              <View style={styles.perks}>
                {PERKS.map((p) => (
                  <View key={p} style={styles.perk}>
                    <Check />
                    <Text style={[type.bold, { fontSize: 16, flex: 1 }]}>{p}</Text>
                  </View>
                ))}
              </View>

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
                  label={premium ? 'You have Premium' : busy === 'premium_lifetime' ? 'Buying…' : 'Get Premium'}
                  disabled={premium || !!busy}
                  onPress={() => buy('premium_lifetime')}
                  style={{ marginTop: 10 }}
                />
              </View>

              {/* Premium Plus: monthly */}
              <View style={styles.plan}>
                <View style={styles.planHead}>
                  <Text style={[type.display, { fontSize: 22 }]}>Premium Plus</Text>
                  <Text style={[type.display, styles.now]}>
                    $9.99<Text style={[type.bold, { fontSize: 15 }]}>/month</Text>
                  </Text>
                </View>
                <Text style={[type.body, styles.planLine]}>Everything in Premium, plus 150 stars every month. Cancel any time.</Text>
                <Block
                  paint="yellow"
                  label={plusActive ? 'You have Premium Plus' : busy === 'plus_monthly' ? 'Subscribing…' : 'Get Premium Plus'}
                  disabled={plusActive || !!busy}
                  onPress={() => buy('plus_monthly')}
                  style={{ marginTop: 10 }}
                />
              </View>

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
  perks: { marginTop: 22, gap: 12 },
  perk: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  plan: { marginTop: 18, backgroundColor: 'rgba(255,240,210,0.42)', borderRadius: 16, padding: 14 },
  planHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 },
  planLine: { fontSize: 14, lineHeight: 20, marginTop: 4 },
  price: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  was: { fontSize: 17, textDecorationLine: 'line-through' },
  now: { fontSize: 26 },
  line: { fontSize: 15, textAlign: 'center', marginTop: 6 },
  link: { alignSelf: 'center', padding: 12, marginTop: 6 },
  small: { fontSize: 12, textAlign: 'center', marginTop: 6 },
});
