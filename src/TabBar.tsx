import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Polygon } from 'react-native-svg';
import { playSound } from './sound';
import { INK, PAINT, WOOD } from './theme';
import { HammerIcon, TrophyIcon, type } from './ui';

export type Tab = 'play' | 'league' | 'workshop' | 'me';

const TileIcon = ({ size, active }: { size: number; active: boolean }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    {[
      ['12,12 4,4 20,4', PAINT.red.face],
      ['12,12 20,4 20,20', PAINT.blue.face],
      ['12,12 20,20 4,20', PAINT.yellow.face],
      ['12,12 4,20 4,4', PAINT.green.face],
    ].map(([pts, c]) => (
      <Polygon key={pts} points={pts} fill={c} opacity={active ? 1 : 0.55} />
    ))}
    <Circle cx={12} cy={12} r={2.2} fill="#fff" />
  </Svg>
);

const MeIcon = ({ size, color }: { size: number; color: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Circle cx={12} cy={8.5} r={4} fill="none" stroke={color} strokeWidth={2} />
    <Path d="M4.5 20.5c1.2-4 4-6 7.5-6s6.3 2 7.5 6" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" />
  </Svg>
);

/** Bottom tab bar: Play, League, Workshop, Me. A red dot marks something waiting. */
export function TabBar({ tab, onTab, dots }: { tab: Tab; onTab: (t: Tab) => void; dots: Partial<Record<Tab, boolean>> }) {
  const items: { id: Tab; label: string }[] = [
    { id: 'play', label: 'Play' },
    { id: 'league', label: 'League' },
    { id: 'workshop', label: 'Workshop' },
    { id: 'me', label: 'Me' },
  ];
  return (
    <View style={[styles.bar, { backgroundColor: WOOD.drawer, borderColor: WOOD.birchEdge }]}>
      {items.map((it) => {
        const active = tab === it.id;
        const color = active ? INK.main : INK.soft;
        return (
          <Pressable
            key={it.id}
            onPress={() => {
              if (!active) playSound('tap');
              onTab(it.id);
            }}
            style={styles.item}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={it.label}
          >
            <View style={[styles.iconWrap, active && { backgroundColor: 'rgba(255,240,210,0.45)' }]}>
              {it.id === 'play' && <TileIcon size={24} active={active} />}
              {it.id === 'league' && <TrophyIcon size={24} color={color} />}
              {it.id === 'workshop' && <HammerIcon size={24} color={color} />}
              {it.id === 'me' && <MeIcon size={24} color={color} />}
              {dots[it.id] && <View style={styles.dot} />}
            </View>
            <Text style={[active ? type.bold : type.body, styles.label, { color }]}>{it.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: 3,
    paddingTop: 6,
    paddingBottom: 4,
  },
  item: { flex: 1, alignItems: 'center' },
  // Corner radius must not exceed half the side: on phones a larger radius is ignored and the shape draws square.
  iconWrap: { width: 46, height: 32, borderRadius: 15, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 2, right: 8, width: 10, height: 10, borderRadius: 5, backgroundColor: PAINT.red.face, borderWidth: 2, borderColor: '#fff' },
  label: { fontSize: 12, marginTop: 1 },
});
