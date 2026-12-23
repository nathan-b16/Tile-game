import { ReactNode, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Meta } from './meta';
import { playSound } from './sound';
import { Sheet } from './Sheet';
import { INK, PAINT } from './theme';
import { BackIcon, Block, type } from './ui';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { PREMIUM_SHOWN } from './Paywall';

/** The game's website (Cloudflare Pages) and the support address players write to. */
const SITE = 'https://twirlytiles.nsg-labs.app';
const SUPPORT_EMAIL = 'support@nsg-labs.app';

/** Open a web page or the mail app; if the phone can't, nothing breaks. */
const openLink = (url: string) => Linking.openURL(url).catch(() => {});

/** An email to support with the app version, update and phone filled in, so reports are easy to act on. */
function feedbackMail(): string {
  const version = Constants.expoConfig?.version ?? '?';
  const update = Updates.updateId ? Updates.updateId.slice(0, 8) : 'built-in';
  const model = (Platform.constants as { Model?: string; Manufacturer?: string }) ?? {};
  const phone = [model.Manufacturer, model.Model].filter(Boolean).join(' ') || Platform.OS;
  const body = ['What happened, or what would you change?', '', '', '', '---', `Twirly Tiles ${version} (update ${update})`, `${phone}, ${Platform.OS} ${Platform.Version}`].join('\n');
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Twirly Tiles feedback')}&body=${encodeURIComponent(body)}`;
}

/** Where each store's subscriptions are cancelled or changed. */
const MANAGE: Record<string, string> = {
  app_store: 'in the App Store (Settings → your name → Subscriptions)',
  play_store: 'in Google Play (Payments & subscriptions)',
  stripe: 'on the Twirly Tiles website (Account)',
  test: 'here in Settings → Testing (test purchase)',
};

type Toggle ={ label: string; value: boolean; onChange: (v: boolean) => void; line?: string };

type Props = {
  meta: Meta;
  premium: boolean;
  /** "Premium Plus: renews on 3 January" etc. (null when there's no backend). */
  plan: string | null;
  /** Where an active Premium Plus is managed: app_store / play_store / stripe / test. */
  plusStore: string | null;
  email: string | null;
  onBack: () => void;
  onSettings: (s: Partial<Meta['settings']>) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onDeleteAccount: () => void;
  onOpenPaywall: () => void;
  onRestore: () => Promise<boolean>;
  onReplayTutorial: () => void;
  /** Opens the latest "What's new" window again. */
  onShowNews: () => void;
  onShowRules: () => void;
  /** The testing switches: only in development and preview builds (src/testing.ts). */
  testing?: {
    unlockAll: boolean;
    onToggleUnlockAll: () => void;
    onTogglePremium: () => void;
    onAddCrowns: () => void;
    onAddStars: () => void;
    onResetAll: () => void;
    /** Backend only: send a test store event (renewal, cancel, expiry, refund). */
    onStoreEvent?: (product: 'premium_lifetime' | 'plus_monthly', type: string, refund?: boolean) => void;
  };
};

/** Settings: account, purchases, notifications, sound & haptics, accessibility, help, legal, about. */
export function Settings(p: Props) {
  const s = p.meta.settings;
  const t = p.testing;
  const [deleting, setDeleting] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [note, setNote] = useState<string | null>(null);

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.header}>
        <Pressable onPress={p.onBack} style={styles.back} accessibilityRole="button" accessibilityLabel="Back" hitSlop={8}>
          <BackIcon />
        </Pressable>
        <Text style={[type.display, { fontSize: 22 }]}>Settings</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <Group title="Account">
          {p.meta.profile.signedIn ? (
            <>
              <Row label={`Signed in as ${p.meta.profile.name}`} line={p.email ?? undefined} />
              <Row label="Sign out" onPress={p.onSignOut} line="Your progress stays in your account. This phone goes back to a guest." />
              <Row label="Delete account" danger onPress={() => setDeleting(true)} />
            </>
          ) : (
            <Row label="Create account or sign in" onPress={p.onSignIn} line="Keep your progress on any phone and join the League." />
          )}
        </Group>

        {PREMIUM_SHOWN && (
        <Group title="Purchases">
          <Row
            label={p.plan ?? (p.premium ? 'Premium: active' : 'Free')}
            line={p.plusStore ? `Manage it ${MANAGE[p.plusStore] ?? 'where you bought it'}.` : undefined}
          />
          {!p.premium && <Row label="Get Premium" onPress={p.onOpenPaywall} />}
          <Row label="Compare plans" onPress={p.onOpenPaywall} line="Free, Premium and Premium Plus side by side." />
          <Row label="Restore purchases" onPress={async () => setNote((await p.onRestore()) ? 'Premium restored.' : 'No purchases found for this account.')} />
          {note && <Text style={[type.body, styles.note]}>{note}</Text>}
        </Group>
        )}

        <Group title="Notifications">
          {(
            [
              ['weekStart', 'A new League week started'],
              ['runsReminder', 'Daily runs reminder'],
              ['weekEnding', 'The week is ending soon'],
              ['results', 'Weekly results are in'],
            ] as [keyof Meta['settings']['notify'], string][]
          ).map(([k, label]) => (
            <ToggleRow key={k} label={label} value={s.notify[k]} onChange={(v) => p.onSettings({ notify: { ...s.notify, [k]: v } })} />
          ))}
          <Text style={[type.body, styles.note]}>Notifications start working once the League is online.</Text>
        </Group>

        <Group title="Sound and haptics">
          <ToggleRow label="Music" value={s.music} onChange={(v) => p.onSettings({ music: v })} line="Calm music at home, upbeat music in games." />
          <ToggleRow label="Sounds" value={s.sound} onChange={(v) => p.onSettings({ sound: v })} line="Tile turns, notes and chimes." />
          <Row
            label="Play a test sound"
            onPress={() => playSound('correct')}
            line="Hear nothing? Check the Sounds switch, your phone's volume and its silent switch."
          />
          <ToggleRow
            label="Sounds when phone is on silent"
            value={s.soundOnSilent}
            onChange={(v) => p.onSettings({ soundOnSilent: v })}
            line="Off: your phone's silent switch mutes the game."
          />
          <ToggleRow label="Vibration" value={s.haptics} onChange={(v) => p.onSettings({ haptics: v })} line="A light tap when tiles turn and when you check." />
        </Group>

        <Group title="Accessibility">
          <ToggleRow label="Tile symbols" value={s.symbols} onChange={(v) => p.onSettings({ symbols: v })} line="A different shape on every color, to help with color blindness." />
        </Group>

        <Group title="Help">
          <Row label="How to play" onPress={p.onReplayTutorial} line="Replay the short tutorial." />
          <Row label="What's new" onPress={p.onShowNews} line="The latest changes to the game." />
          <Row label="How the League works" onPress={p.onShowRules} />
          <Row label="Send feedback" onPress={() => openLink(feedbackMail())} line="Tell us what to fix or what you'd like next." />
          <Row label="Contact support" onPress={() => openLink(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Twirly Tiles support')}`)} line={SUPPORT_EMAIL} />
        </Group>

        <Group title="Legal">
          <Row label="Privacy policy" onPress={() => openLink(`${SITE}/privacy`)} />
          <Row label="Terms of use" onPress={() => openLink(`${SITE}/terms`)} />
        </Group>

        <Group title="About">
          <Row label="Twirly Tiles, version 1.0.0" />
        </Group>

        {t && (
          <Group title="Testing (preview builds only)">
            <ToggleRow label="Unlock everything" value={t.unlockAll} onChange={t.onToggleUnlockAll} />
            <ToggleRow label="Premium" value={p.premium} onChange={t.onTogglePremium} />
            <Row label="+50 crowns" onPress={t.onAddCrowns} />
            <Row label="+100 stars" onPress={t.onAddStars} />
            {t.onStoreEvent && (
              <>
                <Row label="Plus: next month renews" onPress={() => t.onStoreEvent!('plus_monthly', 'RENEWAL')} line="Pays the monthly gift again." />
                <Row label="Plus: cancel" onPress={() => t.onStoreEvent!('plus_monthly', 'CANCELLATION')} line="Stays on until the paid month ends." />
                <Row label="Plus: month ends" onPress={() => t.onStoreEvent!('plus_monthly', 'EXPIRATION')} />
                <Row label="Plus: payment fails" onPress={() => t.onStoreEvent!('plus_monthly', 'BILLING_ISSUE')} />
                <Row label="Premium: refund" onPress={() => t.onStoreEvent!('premium_lifetime', 'CANCELLATION', true)} />
              </>
            )}
            <Row label="Reset everything" danger onPress={t.onResetAll} line="Signs out and wipes all progress on this phone, like a fresh install." />
          </Group>
        )}
      </ScrollView>

      <Sheet visible={deleting} onClose={() => setDeleting(false)} title="Delete account">
        <View style={{ gap: 10, marginTop: 6 }}>
          <Text style={[type.body, { fontSize: 15, lineHeight: 21 }]}>
            This deletes your name, League history, trophies, titles and saved progress from your account. Premium stays with your store account and can be restored.
          </Text>
          {p.plusStore && (
            <Text style={[type.bold, { fontSize: 15, lineHeight: 21, color: PAINT.red.face }]}>
              {`You have Premium Plus. Deleting your account doesn't stop the subscription: cancel it ${MANAGE[p.plusStore] ?? 'where you bought it'} first.`}
            </Text>
          )}
          <Text style={[type.bold, { fontSize: 15 }]}>Type DELETE to confirm.</Text>
          <TextInput
            value={confirm}
            onChangeText={setConfirm}
            autoCapitalize="characters"
            style={[styles.input, { color: INK.main, borderColor: INK.soft }]}
            accessibilityLabel="Type DELETE to confirm"
          />
          <Block
            paint="red"
            label="Delete my account"
            disabled={confirm !== 'DELETE'}
            onPress={() => {
              setDeleting(false);
              setConfirm('');
              p.onDeleteAccount();
            }}
          />
        </View>
      </Sheet>
    </View>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ marginTop: 18 }}>
      <Text style={[type.display, { fontSize: 17, color: INK.soft, marginBottom: 6 }]}>{title}</Text>
      <View style={styles.group}>{children}</View>
    </View>
  );
}

function Row({ label, onPress, line, danger }: { label: string; onPress?: () => void; line?: string; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={styles.row} accessibilityRole={onPress ? 'button' : undefined}>
      <View style={{ flex: 1 }}>
        <Text style={[type.bold, { fontSize: 16 }, danger && { color: PAINT.red.face }]}>{label}</Text>
        {line && <Text style={[type.body, { fontSize: 13, marginTop: 1 }]}>{line}</Text>}
      </View>
      {onPress && <Text style={[type.display, { fontSize: 18, color: INK.soft }]}>›</Text>}
    </Pressable>
  );
}

function ToggleRow({ label, value, onChange, line }: Toggle) {
  return (
    <Pressable onPress={() => onChange(!value)} style={styles.row} accessibilityRole="switch" accessibilityState={{ checked: value }}>
      <View style={{ flex: 1 }}>
        <Text style={[type.bold, { fontSize: 16 }]}>{label}</Text>
        {line && <Text style={[type.body, { fontSize: 13, marginTop: 1 }]}>{line}</Text>}
      </View>
      <View style={[styles.switch, { backgroundColor: value ? PAINT.green.face : 'rgba(122,75,34,0.25)' }]}>
        <View style={[styles.knob, value && { transform: [{ translateX: 18 }] }]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 12 },
  back: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(122,75,34,0.16)' },
  body: { paddingHorizontal: 20, paddingBottom: 40 },
  group: { backgroundColor: 'rgba(255,240,210,0.35)', borderRadius: 14, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderBottomWidth: 1, borderColor: 'rgba(122,75,34,0.12)' },
  note: { fontSize: 13, paddingHorizontal: 14, paddingVertical: 8 },
  switch: { width: 42, height: 24, borderRadius: 12, padding: 3 },
  knob: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#fff' },
  input: { borderWidth: 2, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 18, fontFamily: 'Grandstander_700Bold', backgroundColor: 'rgba(255,240,210,0.5)' },
});
