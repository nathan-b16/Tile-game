import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { Account, CodeMode } from './account';
import { suggestName } from './names';
import { Sheet } from './Sheet';
import { INK, PAINT } from './theme';
import { Block, type } from './ui';

export type SignInResult = { provider: 'apple' | 'google' | 'email'; name: string; birthYear: number };

/**
 * "Continue with Apple / Google" on the sign-in screen. Off until their developer setup is done
 * (decided 2026-12-03): only "Continue with email" shows. docs/launch-day-preparation.md.
 */
export const SOCIAL_SIGN_IN = false;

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
type Backend = Pick<Account, 'sendCode' | 'verifyCode' | 'checkSignedIn' | 'completeProfile'>;

/**
 * Create an account: Apple / Google / email → pick a name → birth year → done.
 * With the backend, email sign-in is real (a 6-digit code by email); Apple and Google need
 * their developer setup first. Without it, everything is simulated on the phone.
 */
export function SignIn({
  visible,
  onClose,
  onComplete,
  backend,
  finishOnly,
  finishEmail,
  onStartOver,
}: {
  visible: boolean;
  onClose: () => void;
  onComplete: (r: SignInResult) => void;
  backend?: Backend;
  /** The email is already confirmed but the account has no name yet: start at "Pick your name". */
  finishOnly?: boolean;
  /** That account's email, shown so the player knows which account they're finishing. */
  finishEmail?: string | null;
  /** "Use a different email": leave the half-made account and start again from the providers. */
  onStartOver?: () => Promise<void>;
}) {
  const firstStep: Step = finishOnly ? 'name' : 'providers';
  const [step, setStep] = useState<Step>(firstStep);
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
    setStep(firstStep);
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
  /** The email was confirmed outside the app (the link in the email): carry on from there. */
  const confirmedElsewhere = (state: 'guest' | 'needsProfile' | 'done') => {
    if (state === 'needsProfile') setStep('name');
    else if (state === 'done') {
      onComplete({ provider: 'email', name: '', birthYear: 0 });
      close();
    }
  };
  const checkLink = () =>
    backend &&
    attempt(async () => {
      const state = await backend.checkSignedIn();
      if (state === 'guest') throw new Error('Not confirmed yet. Enter the 6-digit code from the email, or tap its link and try again.');
      confirmedElsewhere(state);
    });

  // While waiting for the code, check every few seconds whether the email was confirmed
  // another way, so the app moves on by itself.
  // (Refs: the parent passes a new `backend` object on every render, which mustn't restart the timer.)
  const live = useRef({ backend, confirmedElsewhere });
  useEffect(() => {
    live.current = { backend, confirmedElsewhere };
  });
  const waiting = !!backend && visible && step === 'email' && codeSent && !busy;
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => {
      live.current.backend
        ?.checkSignedIn()
        .then((s) => s !== 'guest' && live.current.confirmedElsewhere(s))
        .catch(() => {});
    }, 5000);
    return () => clearInterval(t);
  }, [waiting]);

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
    <Sheet compact visible={visible} onClose={close} title={step === 'providers' ? 'Sign in' : step === 'email' ? 'Sign in with email' : step === 'name' ? 'Pick your name' : 'One more thing'}>
      {step === 'providers' && (
        <View style={{ gap: 10, marginTop: 4 }}>
          <Text style={[type.body, styles.lead]}>
            {"Already have an account? Sign in the same way you did before. New here? We'll make you a free one, so your stars and items stay with you on any phone and you can join the weekly League."}
          </Text>
          {SOCIAL_SIGN_IN && (
            <>
              <Block paint="wood" label="Continue with Apple" onPress={() => choose('apple')} />
              <Block paint="wood" label="Continue with Google" onPress={() => choose('google')} />
            </>
          )}
          <Block paint={SOCIAL_SIGN_IN ? 'wood' : 'red'} label="Continue with email" onPress={() => choose('email')} />
          {error && <Text style={[type.bold, styles.error]}>{error}</Text>}
          <Pressable onPress={close} style={{ alignSelf: 'center', padding: 10 }}>
            <Text style={[type.body, { fontSize: 15 }]}>Not now</Text>
          </Pressable>
          {!backend && <Text style={[type.body, styles.small]}>Sign-in is simulated until the server is connected.</Text>}
        </View>
      )}

      {step === 'email' && (
        <View style={{ gap: 10, marginTop: 4 }}>
          {codeSent && backend && <Text style={[type.display, { fontSize: 20 }]}>{mode === 'signin' ? 'Welcome back!' : 'New here? Welcome!'}</Text>}
          <Text style={[type.body, styles.lead]}>
            {!codeSent
              ? "Type your email. If you already have an account we'll sign you in; if not, we'll make you one. Either way we email you a 6-digit code, no password needed."
              : mode === 'signin' && backend
                ? `This email already has an account. Enter the 6-digit code we sent to ${email.trim()} to sign in. Your progress on this phone comes with you.`
                : `Enter the 6-digit code we sent to ${email.trim()} to create your account. Your progress so far stays.`}
          </Text>
          {!codeSent ? (
            <>
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                autoFocus
                returnKeyType="send"
                onSubmitEditing={() => !busy && /^\S+@\S+\.\S+$/.test(email.trim()) && sendCode()}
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
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                autoFocus
                style={[styles.input, styles.code, { color: INK.main, borderColor: INK.soft }]}
                accessibilityLabel="Code"
              />
              <Block paint="red" label={busy ? 'Checking…' : 'Continue'} disabled={busy || code.length !== 6} onPress={checkCode} />
              {backend && (
                <Pressable onPress={checkLink} disabled={busy} style={{ alignSelf: 'center', padding: 8 }}>
                  <Text style={[type.body, { fontSize: 14, textDecorationLine: 'underline' }]}>I tapped the link in the email instead</Text>
                </Pressable>
              )}
              <Pressable
                onPress={() => {
                  setCodeSent(false);
                  setCode('');
                  setError(null);
                }}
                disabled={busy}
                style={{ alignSelf: 'center', padding: 8 }}
              >
                <Text style={[type.body, { fontSize: 14, textDecorationLine: 'underline' }]}>Use a different email</Text>
              </Pressable>
            </>
          )}
          {error && <Text style={[type.bold, styles.error]}>{error}</Text>}
        </View>
      )}

      {step === 'name' && (
        <View style={{ gap: 10, marginTop: 4 }}>
          {finishOnly ? (
            <Text style={[type.body, styles.lead]}>
              {`Your email ${finishEmail ? `(${finishEmail}) ` : ''}is already confirmed. Pick a name to finish your account. This is how other players see you on the League board.`}
            </Text>
          ) : (
            <Text style={[type.body, styles.lead]}>This is how other players see you on the League board.</Text>
          )}
          <NameEditor value={name} onChange={setName} />
          <Block paint="red" label="Continue" disabled={!!nameProblem(name)} onPress={() => setStep('age')} />
          {finishOnly && onStartOver && (
            <Pressable
              onPress={() => attempt(onStartOver)}
              disabled={busy}
              style={{ alignSelf: 'center', padding: 8 }}
              accessibilityRole="button"
            >
              <Text style={[type.body, { fontSize: 14, textDecorationLine: 'underline' }]}>{busy ? 'One moment…' : 'Use a different email'}</Text>
            </Pressable>
          )}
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
