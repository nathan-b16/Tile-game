import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { formatTime, RunRecord } from './game';
import { useFit } from './layout';
import { RankBadge } from './League';
import { Meta, RANKS } from './meta';
import { NameEditor, nameProblem } from './SignIn';
import { Sheet } from './Sheet';
import { INK, LOOK, PAINT } from './theme';
import { Banner, Block, Carved, CrownIcon, StarIcon, TrophyIcon, type } from './ui';

const RENAME_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;

type Props = {
  meta: Meta;
  premium: boolean;
  starsEarned: number;
  starWallet: number;
  crowns: number;
  survivalBest: RunRecord;
  onOpenSettings: () => void;
  onSignIn: () => void;
  onRename: (name: string) => void;
  onWearTitle: (title: string | null) => void;
  onOpenPaywall: () => void;
};

/** "Me" tab: name, rank, title, trophies, titles, stats, League history. Settings from the gear. */
export function Profile(p: Props) {
  const { w } = useFit();
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState('');
  /** Days until the next free rename, worked out when the rename sheet opens. */
  const [renameWait, setRenameWait] = useState(0);
  const { profile, league } = p.meta;
  const best = RANKS[Math.max(RANKS.indexOf(league.rank), ...p.meta.history.map((h) => RANKS.indexOf(h.rank)))];
  const wins = p.meta.history.filter((h) => h.place === 1).length;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <View style={styles.topRow}>
          <View style={{ flex: 1 }} />
          <Pressable onPress={p.onOpenSettings} style={styles.gear} accessibilityRole="button" accessibilityLabel="Settings" hitSlop={8}>
            <Svg width={26} height={26} viewBox="0 0 24 24">
              <Circle cx={12} cy={12} r={3.2} fill="none" stroke={INK.main} strokeWidth={2} />
              <Path
                d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"
                stroke={INK.main}
                strokeWidth={2.2}
                strokeLinecap="round"
              />
            </Svg>
          </Pressable>
        </View>

        {LOOK.banner !== 'none' && <Banner id={LOOK.banner} width={w - 40} />}

        {/* Name card */}
        <View style={styles.card}>
          {profile.signedIn ? (
            <>
              <View style={styles.nameRow}>
                <RankBadge rank={league.rank} size={40} />
                <View style={{ flex: 1 }}>
                  <Text style={[type.display, styles.name]} numberOfLines={1}>
                    {profile.name}
                  </Text>
                  <Text style={[type.body, { fontSize: 14 }]}>{p.meta.title ?? `${league.rank} League`}</Text>
                </View>
                <Pressable
                  onPress={() => {
                    const next = profile.renamedAt ? profile.renamedAt + RENAME_DAYS * DAY : 0;
                    setRenameWait(Math.ceil((next - Date.now()) / DAY));
                    setDraft(profile.name ?? '');
                    setRenaming(true);
                  }}
                  style={styles.edit}
                  accessibilityRole="button"
                  accessibilityLabel="Change name"
                >
                  <Svg width={20} height={20} viewBox="0 0 24 24">
                    <Path d="M4 20h4L19 9l-4-4L4 16z" fill="none" stroke={INK.main} strokeWidth={2} strokeLinejoin="round" />
                  </Svg>
                </Pressable>
              </View>
              <Text style={[type.body, styles.small]}>
                Signed in with {profile.provider === 'apple' ? 'Apple' : profile.provider === 'google' ? 'Google' : 'email'}
                {p.premium ? '. Premium' : ''}
              </Text>
            </>
          ) : (
            <>
              <Text style={[type.display, styles.name]}>Guest</Text>
              <Text style={[type.body, { fontSize: 14, marginTop: 2 }]}>Create a free account to keep your progress on any phone and join the League.</Text>
              <Block paint="red" label="Create account" onPress={p.onSignIn} style={{ marginTop: 12 }} />
            </>
          )}
          {!p.premium && (
            <Pressable onPress={p.onOpenPaywall} style={{ marginTop: 10 }}>
              <Text style={[type.bold, { fontSize: 14, textDecorationLine: 'underline' }]}>Get Premium</Text>
            </Pressable>
          )}
        </View>

        {/* Wallet + stats */}
        <View style={styles.statsRow}>
          <Carved>
            <StarIcon size={18} />
            <Text style={[type.bold, styles.count]}>{p.starWallet}</Text>
          </Carved>
          <Carved>
            <CrownIcon size={18} />
            <Text style={[type.bold, styles.count]}>{p.crowns}</Text>
          </Carved>
        </View>
        <View style={styles.stats}>
          <Stat label="Stars earned" value={`${p.starsEarned}`} />
          <Stat label="Best rank" value={best} />
          <Stat label="League weeks" value={`${p.meta.history.length}`} />
          <Stat label="Wins" value={`${wins}`} />
          <Stat label="Survival best" value={p.survivalBest.rounds ? `R${p.survivalBest.rounds} ${formatTime(p.survivalBest.ms)}` : '—'} />
          <Stat label="Trophies" value={`${p.meta.trophies.length}`} />
        </View>

        {/* Trophy cabinet */}
        <Section title="Trophy cabinet">
          {p.meta.trophies.length === 0 ? (
            <Text style={[type.body, styles.empty]}>No trophies yet. Finish in the top 3 of your League division to win one.</Text>
          ) : (
            <View style={styles.trophies}>
              {p.meta.trophies.map((t) => (
                <View key={t.id} style={styles.trophy}>
                  <TrophyIcon size={34} color={t.place === 1 ? PAINT.yellow.side : t.place === 2 ? '#8D8D8D' : '#A0603A'} />
                  <Text style={[type.bold, { fontSize: 12, textAlign: 'center' }]}>
                    {t.place === 1 ? '1st' : t.place === 2 ? '2nd' : '3rd'}, {t.rank}
                  </Text>
                  <Text style={[type.body, { fontSize: 11 }]}>Week {t.week}</Text>
                </View>
              ))}
            </View>
          )}
        </Section>

        {/* Titles */}
        <Section title="Titles">
          {p.meta.titles.length === 0 ? (
            <Text style={[type.body, styles.empty]}>{'Win your division to earn a title like "Week 47 Champion".'}</Text>
          ) : (
            [null, ...p.meta.titles].map((t) => (
              <Pressable key={t ?? 'none'} onPress={() => p.onWearTitle(t)} style={styles.titleRow} accessibilityRole="radio" accessibilityState={{ checked: p.meta.title === t }}>
                <View style={[styles.radio, { borderColor: INK.soft }, p.meta.title === t && { backgroundColor: INK.soft }]} />
                <Text style={[type.bold, { fontSize: 15 }]}>{t ?? 'No title'}</Text>
              </Pressable>
            ))
          )}
        </Section>

        {/* League history */}
        <Section title="League history">
          {p.meta.history.length === 0 ? (
            <Text style={[type.body, styles.empty]}>Your weekly results will show here.</Text>
          ) : (
            p.meta.history
              .slice()
              .reverse()
              .map((h) => (
                <View key={h.week} style={styles.histRow}>
                  <Text style={[type.bold, { fontSize: 14, width: 70 }]}>Week {h.week}</Text>
                  <RankBadge rank={h.rank} size={18} />
                  <Text style={[type.body, { fontSize: 14, flex: 1 }]}>
                    {h.place} of {h.size}
                  </Text>
                  <Text style={[type.bold, { fontSize: 14, color: h.outcome === 'up' ? PAINT.green.side : h.outcome === 'down' ? PAINT.red.face : INK.soft }]}>
                    {h.outcome === 'up' ? '↑ up' : h.outcome === 'down' ? '↓ down' : '= stay'}
                  </Text>
                  {h.crowns > 0 && <Text style={[type.bold, { fontSize: 14, width: 44, textAlign: 'right' }]}>+{h.crowns}</Text>}
                </View>
              ))
          )}
        </Section>
      </ScrollView>

      <Sheet visible={renaming} onClose={() => setRenaming(false)} title="Change your name">
        {renameWait > 0 ? (
          <Text style={[type.body, { fontSize: 15, marginTop: 6 }]}>
            You can change your name once every {RENAME_DAYS} days. Next change in {renameWait} {renameWait === 1 ? 'day' : 'days'}.
          </Text>
        ) : (
          <View style={{ gap: 10, marginTop: 6 }}>
            <NameEditor value={draft} onChange={setDraft} />
            <Text style={[type.body, { fontSize: 13 }]}>One free change every {RENAME_DAYS} days.</Text>
            <Block
              paint="red"
              label="Save name"
              disabled={!!nameProblem(draft) || draft.trim() === profile.name}
              onPress={() => {
                p.onRename(draft.trim());
                setRenaming(false);
              }}
            />
          </View>
        )}
      </Sheet>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={[type.display, { fontSize: 18 }]} numberOfLines={1}>
        {value}
      </Text>
      <Text style={[type.body, { fontSize: 12 }]}>{label}</Text>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ marginTop: 22 }}>
      <Text style={[type.display, { fontSize: 20, marginBottom: 8 }]}>{title}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: 20, paddingBottom: 30 },
  topRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  gear: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(122,75,34,0.16)' },
  card: { marginTop: 12, backgroundColor: 'rgba(255,240,210,0.35)', borderRadius: 16, padding: 16 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { fontSize: 26, lineHeight: 32 },
  edit: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(122,75,34,0.14)' },
  small: { fontSize: 12, marginTop: 8 },
  statsRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  count: { fontSize: 17 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  stat: { width: '31%', flexGrow: 1, backgroundColor: 'rgba(122,75,34,0.10)', borderRadius: 12, padding: 10 },
  empty: { fontSize: 14, lineHeight: 20 },
  trophies: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  trophy: { width: 92, alignItems: 'center', gap: 2, backgroundColor: 'rgba(255,240,210,0.35)', borderRadius: 12, paddingVertical: 10 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2 },
  histRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, borderBottomWidth: 1, borderColor: 'rgba(122,75,34,0.15)' },
});
