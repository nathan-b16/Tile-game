import { useEffect } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { playSound } from './sound';
import { RankBadge } from './League';
import { MAX_WIDTH } from './layout';
import { HistoryEntry, Rank, Trophy } from './meta';
import { PAINT, WOOD } from './theme';
import { Block, Carved, CrownIcon, TrophyIcon, type, WoodGrain } from './ui';

export type WeekResult = {
  entry: HistoryEntry;
  newRank: Rank;
  trophy: Trophy | null;
  title: string | null;
  top3: { name: string; you?: boolean }[];
};

/** Shown once after a League week closes: place, promotion, crowns, trophy, title. */
export function WeeklyResults({ result, onWearTitle, onClose }: { result: WeekResult | null; onWearTitle: (t: string) => void; onClose: () => void }) {
  // A flourish when the ceremony opens: the trophy fanfare, or the promotion one.
  useEffect(() => {
    if (!result) return;
    if (result.trophy) playSound('trophy');
    else if (result.entry.outcome === 'up') playSound('promote');
  }, [result]);
  if (!result) return null;
  const { entry, newRank, trophy, title, top3 } = result;
  const headline =
    entry.outcome === 'up' ? `Promoted to ${newRank}!` : entry.outcome === 'down' ? `Moved down to ${newRank}` : `You stay in ${newRank}`;
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.root, { backgroundColor: WOOD.birch }]}>
        <WoodGrain />
        <ScrollView contentContainerStyle={styles.body}>
          <Text style={[type.body, { fontSize: 16, textAlign: 'center' }]}>Week {entry.week} results</Text>
          <Text style={[type.display, styles.place]}>
            {entry.place}
            <Text style={[type.display, { fontSize: 26 }]}>{entry.place === 1 ? 'st' : entry.place === 2 ? 'nd' : entry.place === 3 ? 'rd' : 'th'}</Text>
          </Text>
          <Text style={[type.body, { fontSize: 15, textAlign: 'center' }]}>of {entry.size} in your division</Text>

          <View style={styles.rankRow}>
            <RankBadge rank={entry.rank} size={36} />
            {entry.outcome !== 'stay' && <Text style={[type.display, { fontSize: 24 }]}>→</Text>}
            {entry.outcome !== 'stay' && <RankBadge rank={newRank} size={44} />}
          </View>
          <Text style={[type.display, styles.headline, { color: entry.outcome === 'up' ? PAINT.green.side : entry.outcome === 'down' ? PAINT.red.face : undefined }]}>{headline}</Text>

          {(entry.crowns > 0 || trophy) && (
            <View style={styles.rewards}>
              {trophy && (
                <View style={styles.reward}>
                  <TrophyIcon size={52} color={trophy.place === 1 ? PAINT.yellow.side : trophy.place === 2 ? '#8D8D8D' : '#A0603A'} />
                  <Text style={[type.bold, { fontSize: 14 }]}>Trophy for your shelf</Text>
                </View>
              )}
              {entry.crowns > 0 && (
                <Carved>
                  <CrownIcon size={24} />
                  <Text style={[type.display, { fontSize: 22 }]}>+{entry.crowns}</Text>
                </Carved>
              )}
            </View>
          )}

          {title && (
            <View style={styles.titleBox}>
              <Text style={[type.body, { fontSize: 14 }]}>New title</Text>
              <Text style={[type.display, { fontSize: 20 }]}>{title}</Text>
              <Block paint="yellow" label="Wear it" onPress={() => onWearTitle(title)} style={{ marginTop: 8 }} />
            </View>
          )}

          <View style={styles.top3}>
            <Text style={[type.bold, { fontSize: 15, marginBottom: 4 }]}>{"Your division's top 3"}</Text>
            {top3.map((t, i) => (
              <Text key={t.name + i} style={[t.you ? type.bold : type.body, { fontSize: 15 }]}>
                {i + 1}. {t.name}
                {t.you ? ' (you)' : ''}
              </Text>
            ))}
          </View>

          <Block paint="red" size="lg" label="See the new week" onPress={onClose} style={{ marginTop: 24 }} />
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  body: { padding: 24, paddingTop: 60, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', alignItems: 'stretch' },
  place: { fontSize: 72, lineHeight: 80, textAlign: 'center', marginTop: 6 },
  rankRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14, marginTop: 18 },
  headline: { fontSize: 24, textAlign: 'center', marginTop: 10 },
  rewards: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 20, marginTop: 20 },
  reward: { alignItems: 'center', gap: 4 },
  titleBox: { alignItems: 'center', marginTop: 18, backgroundColor: 'rgba(255,240,210,0.4)', borderRadius: 14, padding: 14 },
  top3: { marginTop: 20, backgroundColor: 'rgba(122,75,34,0.10)', borderRadius: 14, padding: 14 },
});
