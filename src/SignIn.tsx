import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { Account, CodeMode } from './account';
import { suggestName } from './leagueData';
import { Sheet } from './Sheet';
import { INK, PAINT } from './theme';
import { Block, type } from './ui';

export type SignInResult = { provider: 'apple' | 'google' | 'email'; name: string; birthYear: number };

const BLOCKED = ['admin', 'twirly', 'official', 'moderator', 'support', 'fuck', 'shit', 'bitch', 'cunt', 'nazi', 'sex'];

/** Display-name rules: 3-16 letters, numbers or spaces; no reserved or rude words. */
export function nameProblem(name: string) {
  const n = name.trim();
  if (n.length < 3) return 'At least 3 characters.';
  if (n.length > 16) return 'At most 16 characters.';
  if (!/^[A-Za-z0-9 ]+$/.test(n)) return 'Letters, numbers and spaces only.';
  if (BLOCKED.some((b) => n.toLowerCase().replace(/\s/g, '').includes(b))) return 'Please choose a different name.';
  return null;
}

/** Name field with a dice button for a suggested wooden name, and live rule checking. */
export function NameEditor({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const problem = nameProblem(value);
  return (
    <View>
      <View style={styles.nameRow}>
        <TextInput
          value={value}
          onChangeText={onChange}
          maxLength={16}
          autoCapitalize="none"
          autoCorrect={false}
          style={[styles.input, { color: INK.main, borderColor: INK.soft }]}
          accessibilityLabel="Display name"
        />
        <Pressable onPress={() => onChange(suggestName(Date.now()))} style={[styles.dice, { borderColor: INK.soft }]} accessibilityRole="button" accessibilityLabel="Suggest another name">
          <Svg width={22} height={22} viewBox="0 0 24 24">
            <Path d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" fill="none" stroke={INK.main} strokeWidth={2} />
            <Path d="M8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01" stroke={INK.main} strokeWidth={3} strokeLinecap="round" />
          </Svg>
        </Pressable>
      </View>
      <Text style={[type.body, styles.rule, problem && { color: PAINT.red.face }]}>{problem ?? '3–16 letters, numbers or spaces. Looks good.'}</Text>
    </View>
  );
}

type Step = 'providers' | 'email' | 'name' | 'age';

/** The account actions SignIn needs when the backend is connected (see src/account.ts). */
type Backend = Pick<Account, 'sendCode' | 'verifyCode' | 'completeProfile'>;

/**
 * Create an account: Apple / Google / email → pick a name → birth year → done.
 * With the backend, email sign-in is real (a 6-digit code by email); Apple and Google need
 * their developer setup first. Without it, everything is simulated on the phone.
 */
export function SignIn({ visible, onClose, onComplete, backend }: { visible: boolean; onClose: () => void; onComplete: (r: SignInResult) => void; backend?: Backend }) {
  const [step, setStep] = useState<Step>('providers');
  const [provider, setProvider] = useState<SignInResult['provider']>('apple');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [mode, setMode] = useState<CodeMode>('upgrade');
  const [name, setName] = useState(() => suggestName());
  const [year, setYear] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const thisYear = new Date().getFullYear();
  const y = Number(year);
  const yearOk = year.length === 4 && y > 1900 && y <= thisYear;
  const under13 = yearOk && thisYear - y < 13;

  const close = () => {
    setStep('providers');
    setCodeSent(false);
    setCode('');
    setError(null);
    setBusy(false);
    onClose();
  };
  const choose = (p: SignInResult['provider']) => {
    if (backend && p !== 'email') {
      setError(`Sign in with ${p === 'apple' ? 'Apple' : 'Google'} needs its developer setup first. Use email for now.`);
      return;
    }
    setError(null);
    setProvider(p);
    setStep(p === 'email' ? 'email' : 'name');
  };
  /** Run a backend step, showing a spinner and any error. */
  const attempt = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const sendCode = () =>
    backend
      ? attempt(async () => {
          setMode(await backend.sendCode(email.trim()));
          setCodeSent(true);
        })
      : setCodeSent(true);
  const checkCode = () =>
    backend
      ? attempt(async () => {
          const needsProfile = await backend.verifyCode(email.trim(), code, mode);
          if (needsProfile) setStep('name');
          else {
            // Signed in to an existing account: nothing more to ask.
            onComplete({ provider: 'email', name: '', birthYear: 0 });
            close();
          }
        })
      : setStep('name');
  const finish = () => {
    const result: SignInResult = { provider, name: under13 ? suggestName(y) : name.trim(), birthYear: y };
    if (!backend) {
      onComplete(result);
      close();
      return;
    }
    attempt(async () => {
      await backend.completeProfile(result.name, y);
      onComplete(result);
      close();
    });
  };

  return (
    <Sheet visible={visible} onClose={close} title={step === 'providers' ? 'Save your progress' : step === 'email' ? 'Sign in with email' : step === 'name' ? 'Pick your name' : 'One more thing'}>
      {step === 'providers' && (
        <View style={{ gap: 10, marginTop: 4 }}>
          <Text style={[type.body, styles.lead]}>Create a free account to keep your stars and items on any phone, and to join the weekly League.</Text>
          <Block paint="wood" label="Continue with Apple" onPress={() => choose('apple')} />
          <Block paint="wood" label="Continue with Google" onPress={() => choose('google')} />
          <Block paint="wood" label="Continue with email" onPress={() => choose('email')} />
          {error && <Text style={[type.bold, styles.error]}>{error}</Text>}
          <Pressable onPress={close} style={{ alignSelf: 'center', padding: 10 }}>
            <Text style={[type.body, { fontSize: 15 }]}>Not now</Text>
          </Pressable>
          {!backend && <Text style={[type.body, styles.small]}>Sign-in is simulated until the server is connected.</Text>}
        </View>
      )}

      {step === 'email' && (
        <View style={{ gap: 10, marginTop: 4 }}>
          <Text style={[type.body, styles.lead]}>{codeSent ? `Enter the 6-digit code we sent to ${email}.` : "We'll email you a 6-digit code. No password needed."}</Text>
          {!codeSent ? (
            <>
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
                style={[styles.input, { color: INK.main, borderColor: INK.soft }]}
                accessibilityLabel="Email"
              />
              <Block paint="red" label={busy ? 'Sending…' : 'Send code'} disabled={busy || !/^\S+@\S+\.\S+$/.test(email.trim())} onPress={sendCode} />
            </>
          ) : (
            <>
              <TextInput
                value={code}
                onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                keyboardType="number-pad"
                style={[styles.input, styles.code, { color: INK.main, borderColor: INK.soft }]}
                accessibilityLabel="Code"
              />
              <Block paint="red" label={busy ? 'Checking…' : 'Continue'} disabled={busy || code.length !== 6} onPress={checkCode} />
            </>
          )}
          {error && <Text style={[type.bold, styles.error]}>{error}</Text>}
        </View>
      )}

      {step === 'name' && (
        <View style={{ gap: 10, marginTop: 4 }}>
          <Text style={[type.body, styles.lead]}>This is how other players see you on the League board.</Text>
          <NameEditor value={name} onChange={setName} />
          <Block paint="red" label="Continue" disabled={!!nameProblem(name)} onPress={() => setStep('age')} />
        </View>
      )}

      {step === 'age' && (
        <View style={{ gap: 10, marginTop: 4 }}>
          <Text style={[type.body, styles.lead]}>What year were you born? We only use it to keep younger players safe.</Text>
          <TextInput
            value={year}
            onChangeText={(t) => setYear(t.replace(/\D/g, '').slice(0, 4))}
            placeholder="2010"
            keyboardType="number-pad"
            style={[styles.input, styles.code, { color: INK.main, borderColor: INK.soft }]}
            accessibilityLabel="Birth year"
          />
          {under13 && <Text style={[type.body, styles.lead]}>{`Under 13: you'll appear on the board as ${suggestName(y)}, a name we pick for you.`}</Text>}
          <Block paint="red" label={busy ? 'Creating…' : 'Create account'} disabled={busy || !yearOk} onPress={finish} />
          {error && <Text style={[type.bold, styles.error]}>{error}</Text>}
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  lead: { fontSize: 15, lineHeight: 21 },
  small: { fontSize: 12, textAlign: 'center' },
  error: { fontSize: 14, color: PAINT.red.face, textAlign: 'center' },
  nameRow: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    borderWidth: 2,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 18,
    fontFamily: 'Grandstander_700Bold',
    backgroundColor: 'rgba(255,240,210,0.5)',
  },
  code: { letterSpacing: 6, textAlign: 'center' },
  dice: { width: 48, borderWidth: 2, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rule: { fontSize: 13, marginTop: 6 },
});
