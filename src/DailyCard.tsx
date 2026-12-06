// Home: "Today's puzzle" card with the streak flame and shields (roadmap A1.5).
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { DailyResult, liveStreak, Streak } from './account';
import { dailyDef, utcDayString } from './daily';
import { PAINT } from './theme';
import { Block, ShieldIcon, Stars, type } from './ui';

export function FlameIcon({ size = 20, lit = true }: { size?: number; lit?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 1.6-4.8 3-6 .2 2 1 3 2 3.5C11 9 10.5 5 12 2z" fill={lit ? '#F57C00' : 'rgba(122,75,34,0.3)'} />
      {lit && <Path d="M12 12c.8 1.8 3 2.6 3 5a3 3 0 0 1-6 0c0-1.6 1-2.6 1.8-3.2.2 1 .6 1.5 1.2 1.7-.3-1.4-.3-2.4 0-3.5z" fill="#FFD54F" />}
    </Svg>
  );
}

type Props = {
  connected: boolean;
  streak: Streak | null;
  today: DailyResult | null;
  loading: boolean;
  onPlay: () => void;
  /** Development builds only: new Daily shapes to try on this phone (nothing is saved). */
  previews?: { label: string; onPress: () => void }[];
};

export function DailyCard({ connected, streak, today, loading, onPlay, previews }: Props) {
  const def = dailyDef(utcDayString());
  const live = liveStreak(streak);
  const shields = streak?.shields ?? 0;
  return (
    <View style={[styles.card, { backgroundColor: 'rgba(255,240,210,0.5)' }]}>
      <View style={{ flex: 1 }}>
        <Text style={[type.display, { fontSize: 19 }]}>{"Today's puzzle"}</Text>
        <Text style={[type.body, { fontSize: 13 }]} numberOfLines={1}>
          {def.dayName} · {def.shape === 'ring' ? 'Rings' : def.shape === 'oct' ? 'Octagons' : def.shape === 'pent' ? 'Pentagons' : `${def.rows.length} by ${def.rows.length}`}
        </Text>
        <View style={styles.streakRow}>
          <FlameIcon size={18} lit={live.days > 0} />
          <Text style={[type.bold, { fontSize: 14 }]}>{live.days === 1 ? '1 day' : `${live.days} days`}</Text>
          {[0, 1].map((i) => (
            <ShieldIcon key={i} size={16} filled={i < shields} />
          ))}
          {live.shieldsNeeded > 0 && <Text style={[type.bold, { fontSize: 11, color: PAINT.red.face }]}>Play today to keep it!</Text>}
        </View>
        {previews && previews.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 6 }}>
            {previews.map((p) => (
              <Pressable key={p.label} onPress={p.onPress} accessibilityRole="button" hitSlop={6}>
                <Text style={[type.bold, { fontSize: 13, color: PAINT.blue.face, textDecorationLine: 'underline' }]}>{p.label}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>
      {!connected ? (
        <Text style={[type.body, styles.offline]}>Connect to play</Text>
      ) : today ? (
        <View style={styles.done} accessible accessibilityLabel={`Done today, ${today.stars} stars. Come back tomorrow.`}>
          <Text style={[type.bold, { fontSize: 13, color: PAINT.green.side }]}>Done ✓</Text>
          <Stars count={today.stars} size={14} />
          <Text style={[type.body, { fontSize: 11 }]}>See you tomorrow</Text>
        </View>
      ) : (
        <Block paint="red" label={loading ? '…' : 'Play'} disabled={loading} onPress={onPlay} style={{ minWidth: 86 }} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 20, marginTop: 10, borderRadius: 16, padding: 12 },
  streakRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  done: { alignItems: 'center', gap: 2, paddingHorizontal: 6 },
  offline: { fontSize: 13, width: 80, textAlign: 'center' },
});
