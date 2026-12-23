// Daily puzzle result: stars, your place today, the streak, and when the next puzzle comes.
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { playInTurn } from './sound';
import type { DailySubmit } from './account';
import { FlameIcon } from './DailyCard';
import { msUntilNextDaily } from './daily';
import { formatTime } from './game';
import { INK, PAINT } from './theme';
import { Stars, type } from './ui';

/** "62% of players solved it today" (all tiles right). */
function shareText(players: number, solved: number) {
  if (players <= 1) return solved ? "You're the first to solve today's puzzle!" : "You're the first to play today's puzzle.";
  const pct = Math.round((solved / players) * 100);
  return `${pct}% of players solved it today (${solved} of ${players}).`;
}

function untilText(ms: number) {
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
}

export function DailyResultView(p: { outcome: DailySubmit | null; error: string | null; stars: number; correct: number; total: number }) {
  const o = p.outcome;
  // When a shield saves the streak, say it with a sound (a 7-day reward plays its own with the gift message).
  const shieldUsed = (o?.streak.shieldsUsed ?? 0) > 0;
  useEffect(() => {
    if (shieldUsed) playInTurn('shield');
  }, [shieldUsed]);
  return (
    <View style={{ alignItems: 'center' }}>
      <Stars count={p.stars} size={40} />
      <Text style={[type.display, styles.title]}>{p.correct === p.total ? 'Solved!' : `${p.correct} of ${p.total} right`}</Text>

      {p.error ? (
        <Text style={[type.bold, styles.line, { color: PAINT.red.face }]}>{p.error}</Text>
      ) : !o ? (
        <View style={styles.row}>
          <ActivityIndicator color={INK.main} />
          <Text style={[type.body, styles.line]}>Checking your board…</Text>
        </View>
      ) : (
        <>
          <Text style={[type.body, styles.line]}>{`Time ${formatTime(o.ms)} from opening the puzzle.`}</Text>
          <Text style={[type.bold, styles.share]}>{shareText(o.players, o.solved)}</Text>
          <View style={[styles.streak, { backgroundColor: 'rgba(245,124,0,0.14)' }]}>
            <FlameIcon size={30} />
            <View>
              <Text style={[type.display, { fontSize: 22 }]}>{o.streak.current === 1 ? '1-day streak' : `${o.streak.current}-day streak`}</Text>
              <Text style={[type.body, { fontSize: 13 }]}>
                {o.streak.shieldsUsed > 0
                  ? `${o.streak.shieldsUsed === 1 ? 'A shield' : `${o.streak.shieldsUsed} shields`} saved your streak!`
                  : o.streak.reward > 0
                    ? `+${o.streak.reward} stars for 7 days in a row!`
                    : `Best: ${o.streak.best} ${o.streak.best === 1 ? 'day' : 'days'}. Every 7 days in a row: +10 stars.`}
              </Text>
            </View>
          </View>
        </>
      )}
      <Text style={[type.body, styles.small]}>{`Next puzzle in ${untilText(msUntilNextDaily())}.`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 30, lineHeight: 36, textAlign: 'center', marginTop: 6 },
  line: { fontSize: 15, textAlign: 'center', marginTop: 6 },
  share: { fontSize: 16, textAlign: 'center', marginTop: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14, paddingVertical: 10, paddingHorizontal: 16, borderRadius: 14 },
  small: { fontSize: 13, marginTop: 10, textAlign: 'center' },
});
