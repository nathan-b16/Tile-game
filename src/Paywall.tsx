import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { MAX_WIDTH } from './layout';
import { INK, PAINT, WOOD } from './theme';
import { Block, type, WoodGrain } from './ui';

const PERKS = [
  'Shapes and Twists: 10 more ways to play',
  'The weekly League: ranks, trophies, crowns',
  'Carpentry Workshop: woods, finishes, banners',
  'Unlimited Endless runs',
  '5 clues a day instead of 1',
  'No ads, ever',
];

/**
 * Premium paywall. Purchases are simulated (no store, no money) until RevenueCat and the
 * stores are connected (docs/pricing-plan.md).
 */
export function Paywall({ visible, onClose, onBuy, onRestore }: { visible: boolean; onClose: () => void; onBuy: () => void; onRestore: () => boolean }) {
  const [done, setDone] = useState<null | 'bought' | 'restored' | 'none'>(null);
  const close = () => {
    setDone(null);
    onClose();
  };
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close} statusBarTranslucent>
      <View style={[styles.root, { backgroundColor: WOOD.birch }]}>
        <WoodGrain />
        <ScrollView contentContainerStyle={styles.body}>
          <Pressable onPress={close} style={styles.close} accessibilityRole="button" accessibilityLabel="Close">
            <Text style={[type.display, { fontSize: 22 }]}>✕</Text>
          </Pressable>

          {done === 'bought' || done === 'restored' ? (
            <View style={styles.center}>
              <Text style={[type.display, styles.big]}>Premium unlocked</Text>
              <Text style={[type.body, styles.line]}>{done === 'restored' ? 'Your purchase is back on this phone.' : 'Thank you! Everything is open.'}</Text>
              <Block paint="red" size="lg" label="Let's play" onPress={close} style={{ marginTop: 20, alignSelf: 'stretch' }} />
            </View>
          ) : (
            <>
              <Text style={[type.display, styles.big]}>Twirly Tiles Premium</Text>
              <View style={styles.perks}>
                {PERKS.map((p) => (
                  <View key={p} style={styles.perk}>
                    <Svg width={22} height={22} viewBox="0 0 24 24">
                      <Path d="M5 12.5l4.5 4.5L19 7.5" stroke={PAINT.green.face} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
                    </Svg>
                    <Text style={[type.bold, { fontSize: 16, flex: 1 }]}>{p}</Text>
                  </View>
                ))}
              </View>
              <View style={styles.price}>
                <Text style={[type.body, styles.was, { color: INK.faint }]}>$4.99</Text>
                <Text style={[type.display, styles.now]}>$2.99</Text>
                <Text style={[type.bold, { fontSize: 14 }]}>launch week</Text>
              </View>
              <Text style={[type.body, styles.line]}>One-time purchase. Yours forever.</Text>
              <Block
                paint="red"
                size="lg"
                label="Get Premium"
                onPress={() => {
                  onBuy();
                  setDone('bought');
                }}
                style={{ marginTop: 16 }}
              />
              {done === 'none' && <Text style={[type.body, styles.line]}>No purchases found for this store account.</Text>}
              <Pressable onPress={() => setDone(onRestore() ? 'restored' : 'none')} style={styles.link}>
                <Text style={[type.bold, { fontSize: 15 }]}>Restore purchases</Text>
              </Pressable>
              <Text style={[type.body, styles.small]}>Test purchase: no store, no money. Terms · Privacy (coming before launch)</Text>
            </>
          )}
        </ScrollView>
      </View>
    </Modal>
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
  price: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 10, marginTop: 26 },
  was: { fontSize: 20, textDecorationLine: 'line-through' },
  now: { fontSize: 40 },
  line: { fontSize: 15, textAlign: 'center', marginTop: 6 },
  link: { alignSelf: 'center', padding: 12, marginTop: 6 },
  small: { fontSize: 12, textAlign: 'center', marginTop: 6 },
});
