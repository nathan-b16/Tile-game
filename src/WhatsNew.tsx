// "What's new": a window shown once to players who had the app before an update (meta.newsSeen,
// CURRENT_NEWS in meta.ts). Fresh installs never see it. Settings → Help can open it again.
import { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { FlameIcon } from './DailyCard';
import { Sheet } from './Sheet';
import { BoardGlyph, Block, LockIcon, StarIcon, type } from './ui';

const ITEMS: { icon: ReactNode; title: string; line: string }[] = [
  {
    icon: <BoardGlyph shape="square" rows={[2, 2]} />,
    title: 'New boards: 2 by 2 and 2 by 3',
    line: 'They come before 3 by 3, with 50 stars to collect on each. Boards you already opened stay open.',
  },
  {
    icon: <StarIcon size={30} />,
    title: 'Surprise colors',
    line: 'Every good round now picks a new color set at random.',
  },
  {
    icon: <FlameIcon size={30} />,
    title: 'A new Daily puzzle',
    line: "Today's puzzle is now a 2 by 2 or a 3 by 3, in surprise colors.",
  },
  {
    icon: <BoardGlyph shape="square" rows={[3, 3, 3]} />,
    title: 'Echo is open',
    line: 'Tiles light up one at a time. Repeat the sequence as it grows. Find it in All games.',
  },
  {
    icon: <LockIcon size={26} />,
    title: '4 by 4 is resting',
    line: "It's coming back soon.",
  },
];

export function WhatsNew({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <Sheet visible={visible} onClose={onClose} title="What's new">
      <View style={{ gap: 14, marginTop: 6 }}>
        {ITEMS.map((it) => (
          <View key={it.title} style={styles.item}>
            <View style={styles.icon}>{it.icon}</View>
            <View style={{ flex: 1 }}>
              <Text style={[type.bold, styles.title]}>{it.title}</Text>
              <Text style={[type.body, styles.line]}>{it.line}</Text>
            </View>
          </View>
        ))}
        <Block paint="red" label="Let's play" onPress={onClose} style={{ marginTop: 6 }} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  icon: {
    width: 46,
    height: 46,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(122,75,34,0.14)',
  },
  title: { fontSize: 17 },
  line: { fontSize: 14, lineHeight: 19, marginTop: 1 },
});
