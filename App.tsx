import {
  Grandstander_500Medium,
  Grandstander_700Bold,
  Grandstander_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/grandstander';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Board, enterWaveMs } from './src/Board';
import type { EnterKind } from './src/Tile';
import { betterRun, checkBoard, createRound, ECHO_MS, echoStars, spotStars, formatTime, LevelDef, norm, randInt, Round, RunRecord, scoreStars, sidesOf, tileCount } from './src/game';
import { Home } from './src/Home';
import { AnimationId, applySkin, BannerId, CLUES_PER_DAY, DEFAULT_EQUIPPED, DEFAULT_OWNED, Equipped, FREE_ENDLESS_RUNS, MAX_SHIELDS, Owned, SHIELD_STARS, WoodId } from './src/skins';
import { EMPTY_SAVE, localDay, loadSave, Save, writeSave } from './src/storage';
import { DailySubmit, Gift, planText, Product, useAccount } from './src/account';
import { DailyCard } from './src/DailyCard';
import { DailyResultView } from './src/DailyResult';
import { mergeSaves } from './src/sync';
import { Sheet } from './src/Sheet';
import { ErrorBoundary } from './src/ErrorBoundary';
import { PortalHost, TabPane } from './src/KeepAlive';
import { FEEDBACK, resultFeedback, tapFeedback } from './src/feedback';
import { playSound, SOUND, warmUpSounds } from './src/sound';
import { resultSounds } from './src/reveal';
import { League } from './src/League';
import { CUP_CROWNS, cupInfo, cupMode, CupRound, cupView, ROUND_NAMES } from './src/cup';
import { sampleDivision, utcDay, weekInfo } from './src/leagueData';
import { DEFAULT_META, HistoryEntry, LEAGUE_RUNS_PER_DAY, Meta, RANKS } from './src/meta';
import { Paywall } from './src/Paywall';
import { Profile } from './src/Profile';
import { Settings } from './src/Settings';
import { SignIn } from './src/SignIn';
import { Tab, TabBar } from './src/TabBar';
import { Tutorial } from './src/Tutorial';
import { WeeklyResults, WeekResult } from './src/WeeklyResults';
import { Workshop } from './src/Workshop';
import { fitBoard, MAX_WIDTH, useFit } from './src/layout';
import { ENDLESS, EndlessMode, levelDef, LEVELS, PALETTES, survivalDef, tierDef, TIERS } from './src/levels';
import { randomSchemeIndex } from './src/palettes';
import { LOOK, PAINT, WOOD } from './src/theme';
import { BackIcon, Block, BulbIcon, Groove, Stars, Tray, type, WoodGrain } from './src/ui';

/** 'home' = the tab screens (Play, League, Workshop, Me); 'settings' sits on top of Me. */
type Phase = 'home' | 'memorize' | 'play' | 'result' | 'settings';
type Size = 3 | 4 | 5;
type Run =
  | { kind: 'level'; idx: number }
  | { kind: 'survival'; mode: EndlessMode; round: number }
  | { kind: 'tier'; size: Size }
  | { kind: 'daily'; day: string };

const tierOf = (size: Size) => TIERS.find((t) => t.size === size)!;
const prevTier = (size: Size) => TIERS[TIERS.findIndex((t) => t.size === size) - 1];

const TWIST = { mirror: 'flipped left to right', turn: 'turned a quarter to the right' } as const;
const recordText = (r: RunRecord) => (r.rounds ? `round ${r.rounds} in ${formatTime(r.ms)}` : 'none yet');
const boardText = (d: LevelDef) => (d.shape === 'hex' ? 'honeycomb board' : `${d.rows[0]} by ${d.rows.length} board`);

export default function App() {
  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <PortalHost>
          <Game />
        </PortalHost>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}

const isCup = (mode: EndlessMode) => mode === 'cup' || mode === 'cupFinal';
function modeTitle(mode: EndlessMode) {
  if (mode === 'league') return 'League Run';
  if (mode === 'cup') return "Champions' Cup";
  if (mode === 'cupFinal') return 'Cup Final';
  return ENDLESS.find((e) => e.mode === mode)?.title ?? 'Endless';
}

function Game() {
  const [fontsLoaded] = useFonts({ Grandstander_500Medium, Grandstander_700Bold, Grandstander_800ExtraBold });
  const fit = useFit();
  const [phase, setPhase] = useState<Phase>('home');
  const [run, setRun] = useState<Run>({ kind: 'level', idx: 0 });
  const [round, setRound] = useState<Round | null>(null);
  const [gameId, setGameId] = useState(0);
  /** Tile animation to play on this round's first board (only when going on from a result). */
  const [enterAnim, setEnterAnim] = useState<EnterKind | undefined>(undefined);
  const [turns, setTurns] = useState<number[]>([]);
  const [locked, setLocked] = useState<number[]>([]);
  /** Clues used in the current game (for scoring: any clue rules out three stars). */
  const [cluesUsedGame, setCluesUsedGame] = useState(0);
  const [memorizeStart, setMemorizeStart] = useState(0);
  const [now, setNow] = useState(0);
  const [playStart, setPlayStart] = useState(0);
  const [playTime, setPlayTime] = useState(0);
  const [results, setResults] = useState<boolean[] | null>(null);
  const [stars, setStars] = useState(0);
  /** Best stars per level id, and best Survival round. In memory only for this sample. */
  const [best, setBest] = useState<Record<number, number>>({});
  /** Endless records: most rounds cleared, and the total rebuild time it took (lower wins ties). */
  const [survivalBest, setSurvivalBest] = useState<Record<EndlessMode, RunRecord>>({
    grow: { rounds: 0, ms: 0 },
    classic: { rounds: 0, ms: 0 },
    league: { rounds: 0, ms: 0 },
    cup: { rounds: 0, ms: 0 },
    cupFinal: { rounds: 0, ms: 0 },
  });
  /** Endless: rebuild time of every cleared round in this run, added up. */
  const [runMs, setRunMs] = useState(0);
  /** Why the last Endless run ended (null = the round was cleared). */
  const [endReason, setEndReason] = useState<'wrong' | 'left' | null>(null);
  const [unlockAll, setUnlockAll] = useState(false);
  /** Classic boards: stars collected so far, and which color set the next game uses. */
  const [tierStars, setTierStars] = useState<Record<Size, number>>({ 3: 0, 4: 0, 5: 0 });
  const [tierPalette, setTierPalette] = useState<Record<Size, number>>({ 3: 0, 4: 0, 5: 0 });
  /** Set after a classic game: the board size it opened, if any. */
  const [justOpened, setJustOpened] = useState<Size | null>(null);
  /** Echo: how many tiles of the sequence are in play this step; how the last step ended. */
  const [echoStep, setEchoStep] = useState(1);
  const [echoOutcome, setEchoOutcome] = useState<'next' | 'over' | 'done' | null>(null);
  /** Spot the Change: tiles the player marked as changed. */
  const [marked, setMarked] = useState<number[]>([]);
  /** Workshop economy: spendable stars (separate from stars earned), crowns, streak shields. */
  const [starWallet, setStarWallet] = useState(0);
  const [crowns, setCrowns] = useState(0);
  const [shields, setShields] = useState(0);
  const [owned, setOwned] = useState<Owned>(DEFAULT_OWNED);
  const [equipped, setEquipped] = useState<Equipped>(DEFAULT_EQUIPPED);
  /** The testing switch for Premium (and simulated purchases when there's no backend). */
  const [testPremium, setPremium] = useState(false);
  const [clueDay, setClueDay] = useState({ day: '', used: 0 });
  const [endlessDay, setEndlessDay] = useState({ day: '', runs: 0 });
  /** Profile, League standing, trophies, titles, history, settings (see src/meta.ts). */
  const [meta, setMeta] = useState<Meta>(DEFAULT_META);
  const [tab, setTab] = useState<Tab>('play');
  /** Champions' Cup: the round of the Cup run being played, and opening League on the Cup view. */
  const [cupRound, setCupRound] = useState<CupRound>(1);
  /** Bumped to make the League tab show the Cup (back from a Cup run). */
  const [cupFocus, setCupFocus] = useState(0);
  /**
   * Tabs that have been built. They stay built (hidden) when you leave them, so switching back is
   * instant. Play is built first; the others are built in the background soon after start.
   */
  const [builtTabs, setBuiltTabs] = useState<Tab[]>(['play']);
  if (!builtTabs.includes(tab)) setBuiltTabs([...builtTabs, tab]); // shown = built, however it got there
  const showTab = setTab;
  const cupRewardRef = useRef<number | null>(null);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [signInOpen, setSignInOpen] = useState(false);
  const [weekResult, setWeekResult] = useState<WeekResult | null>(null);
  /** True once the saved progress has been read (nothing is saved before that). */
  const [loaded, setLoaded] = useState(false);
  // Soon after start, build the other tabs in the background (hidden), so the first visit to
  // each is as quick as coming back to it.
  useEffect(() => {
    if (!loaded) return;
    const id = setTimeout(() => setBuiltTabs(['play', 'league', 'workshop', 'me']), 1200);
    return () => clearTimeout(id);
  }, [loaded]);
  /** A short message in a sheet (gifts, Premium unlocked elsewhere, account errors). */
  const [notice, setNotice] = useState<{ title: string; line: string } | null>(null);
  // Daily puzzle: fetching today's board, and the server's verdict.
  const [dailyLoading, setDailyLoading] = useState(false);
  const [dailyOutcome, setDailyOutcome] = useState<DailySubmit | null>(null);
  const [dailyError, setDailyError] = useState<string | null>(null);

  // ---- Account (backend): guest/real sign-in, Premium from any store or the web, gifts ----
  const account = useAccount(
    useCallback((gifts: Gift[]) => {
      const giftStars = gifts.reduce((s, g) => s + g.stars, 0);
      const giftCrowns = gifts.reduce((s, g) => s + g.crowns, 0);
      setStarWallet((w) => w + giftStars);
      setCrowns((c) => c + giftCrowns);
      const amount = [giftStars && `+${giftStars} stars`, giftCrowns && `+${giftCrowns} crowns`].filter(Boolean).join(' and ');
      const streakOnly = gifts.every((g) => g.source === 'streak');
      playSound(streakOnly ? 'streak' : 'gift');
      setNotice(
        streakOnly
          ? { title: 'Streak reward!', line: `${amount} for 7 more days of Daily puzzles in a row. Keep it going!` }
          : { title: 'Your monthly gift', line: `${amount}. Thanks for being Premium Plus!` },
      );
    }, []),
  );
  const premium = testPremium || !!account.ent?.premium;
  /** Streak shields: held on the server with the streak (the old local count is only used offline). */
  const shownShields = account.connected ? (account.streak?.shields ?? 0) : shields;

  // Premium turned on from somewhere else (the website, another phone) while the app is open:
  // only when the same account goes from a loaded "not Premium" to Premium (not on app start
  // or when signing in to an account that already has it).
  const entNow = account.ent ? { uid: account.userId, premium: account.ent.premium } : null;
  const [entSeen, setEntSeen] = useState(entNow);
  if (entNow && (entNow.uid !== entSeen?.uid || entNow.premium !== entSeen?.premium)) {
    setEntSeen(entNow);
    if (entSeen && entSeen.uid === entNow.uid && !entSeen.premium && entNow.premium && !paywallOpen) {
      setNotice({ title: 'Premium is on', line: 'Your purchase reached this phone. Everything is open. Have fun!' });
    }
  }

  function applySave(sv: Save) {
    setBest(sv.best);
    setTierStars(sv.tierStars);
    setTierPalette(sv.tierPalette);
    setSurvivalBest(sv.survivalBest);
    setStarWallet(sv.starWallet);
    setCrowns(sv.crowns);
    setShields(sv.shields);
    setOwned(sv.owned);
    setEquipped(sv.equipped);
    setPremium(sv.premium);
    setClueDay(sv.clueDay);
    setEndlessDay(sv.endlessDay);
    setMeta(sv.meta);
  }

  // ---- Saved progress: load once, then save whenever it changes ----
  useEffect(() => {
    loadSave().then((sv) => {
      applySave(sv);
      setLoaded(true);
    });
  }, []);
  const save: Save = { best, tierStars, tierPalette, survivalBest, starWallet, crowns, shields, owned, equipped, premium: testPremium, clueDay, endlessDay, meta };
  const saveText = JSON.stringify(save);
  useEffect(() => {
    if (!loaded) return;
    writeSave(JSON.parse(saveText));
  }, [loaded, saveText]);

  // ---- Cloud save: merge with the account's save once per account, then upload changes ----
  const [syncedFor, setSyncedFor] = useState<string | null>(null);
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  useEffect(() => {
    if (!loaded || !account.userId || syncedFor === account.userId) return;
    const uid = account.userId;
    account.downloadSave().then((cloud) => {
      const merged = cloud ? mergeSaves(saveRef.current, cloud) : saveRef.current;
      if (cloud) applySave(merged);
      account.uploadSave(merged);
      setSyncedFor(uid);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per account
  }, [loaded, account.userId, syncedFor]);
  /**
   * Merge this phone's save with the latest cloud copy, then upload. Anything another phone
   * (or support) added in the cloud meanwhile, like trophies, is kept and appears here too.
   */
  async function syncWithCloud() {
    const cloud = await account.downloadSave();
    const local = saveRef.current;
    const merged = cloud ? mergeSaves(local, cloud, 'update') : local;
    if (cloud && JSON.stringify(merged) !== JSON.stringify(local)) applySave(merged);
    await account.uploadSave(merged);
  }
  const syncRef = useRef(syncWithCloud);
  useEffect(() => {
    syncRef.current = syncWithCloud;
  });
  // Coming back to the app: pick up what changed elsewhere.
  useEffect(() => {
    if (!syncedFor || syncedFor !== account.userId) return;
    const sub = AppState.addEventListener('change', (st) => st === 'active' && syncRef.current());
    return () => sub.remove();
  }, [syncedFor, account.userId]);
  useEffect(() => {
    if (!syncedFor || syncedFor !== account.userId) return;
    const t = setTimeout(() => syncRef.current(), 2500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- upload when the save changes
  }, [saveText, syncedFor, account.userId]);

  // Your banner and title go to your public profile, for other players' League cards.
  useEffect(() => {
    if (!account.userId || account.isGuest) return;
    account.setLook(meta.title, equipped.banner);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the look or account changes
  }, [account.userId, account.isGuest, meta.title, equipped.banner]);

  /** With the backend, the account decides who's signed in; offline, the local (simulated) profile does. */
  const metaView: Meta = account.connected
    ? {
        ...meta,
        profile: {
          ...meta.profile,
          signedIn: !account.isGuest && !!account.displayName,
          provider: account.isGuest ? null : account.provider,
          name: account.isGuest ? null : account.displayName,
          renamedAt: account.nameChangedAt,
        },
      }
    : meta;

  // ---- Champions' Cup (sample players until the League is online; docs/tournament-plan.md) ----
  const cupYouName = metaView.profile.name ?? 'You';
  const cupYou = useMemo(
    () => ({ name: cupYouName, banner: equipped.banner, title: meta.title, trophies: metaView.trophies.map((t) => ({ place: t.place, week: t.week, cup: t.kind === 'cup' })) }),
    [cupYouName, equipped.banner, meta.title, metaView.trophies],
  );
  const cupNow = useMemo(() => cupView(meta.cup, cupYou), [meta.cup, cupYou]);
  /** Hall of Fame: your Cup wins and the (sample) champions of the last few Cups, newest first. */
  const cupChampions = useMemo(() => {
    const info = cupInfo();
    const list: { number: number; name: string; you?: boolean }[] = meta.cupWins.map((n) => ({ number: n, name: cupYouName, you: true }));
    for (let k = info.running ? 1 : 0; k < 4; k++) {
      const n = info.number - k;
      if (n <= 0 || meta.cupWins.includes(n)) continue;
      const champ = cupView(null, cupYou, info.startsAt - k * 14 * 86400000 + 7 * 86400000 + 1000).champion;
      if (champ) list.push({ number: n, name: champ.name });
    }
    return list.sort((a, b) => b.number - a.number);
  }, [meta.cupWins, cupYou, cupYouName]);
  // Winning the Cup: 15 crowns, the Cup trophy and a title, once.
  useEffect(() => {
    const entry = meta.cup;
    if (!entry || entry.rewarded || cupNow.yourResult !== 'champion' || cupRewardRef.current === entry.number) return;
    cupRewardRef.current = entry.number;
    const title = `Champions' Cup Winner, ${new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })}`;
    setCrowns((c) => c + CUP_CROWNS);
    setMeta((m) => ({
      ...m,
      cup: m.cup ? { ...m.cup, rewarded: true } : m.cup,
      trophies: [...m.trophies, { id: `cup-${entry.number}-${Date.now()}`, week: entry.number, place: 1, rank: 'Gold Leaf', kind: 'cup' }],
      titles: m.titles.includes(title) ? m.titles : [...m.titles, title],
      cupWins: m.cupWins.includes(entry.number) ? m.cupWins : [...m.cupWins, entry.number],
    }));
    setNotice({ title: "You won the Champions' Cup!", line: `+${CUP_CROWNS} crowns, the Cup trophy on your shelf and a new title: ${title}.` });
  }, [meta.cup, cupNow.yourResult]);

  // ---- Daily allowances (reset at local midnight) ----
  const today = localDay();
  const plusActive = !!account.ent?.plus_active;
  const cluesLeft = (plusActive ? CLUES_PER_DAY.plus : premium ? CLUES_PER_DAY.premium : CLUES_PER_DAY.free) - (clueDay.day === today ? clueDay.used : 0);
  const endlessRunsLeft = premium ? Infinity : Math.max(0, FREE_ENDLESS_RUNS - (endlessDay.day === today ? endlessDay.runs : 0));

  // ---- League (sample data until the backend exists) ----
  const week = weekInfo();
  const leagueRunsLeft = Math.max(0, LEAGUE_RUNS_PER_DAY - (meta.league.runsDay.day === utcDay() ? meta.league.runsDay.used : 0));
  const leagueBest = meta.league.weekId === week.id ? meta.league.best : { rounds: 0, ms: 0 };
  const canPlayLeague = premium && metaView.profile.signedIn;
  const starsEarned = Object.values(tierStars).reduce((a, b) => a + b, 0) + Object.values(best).reduce((a, b) => a + b, 0);
  FEEDBACK.haptics = meta.settings.haptics;
  SOUND.enabled = meta.settings.sound; // read by playSound()
  SOUND.onSilent = meta.settings.soundOnSilent;
  LOOK.symbols = meta.settings.symbols; // read by Board/Tile while drawing

  // The equipped wood / banner drive the shared theme; every component reads it while drawing.
  applySkin(equipped, plusActive);

  const def = round?.def;
  // Board fills the space the screen has left: width minus tray and margins, height minus header,
  // instructions and buttons (memorize has the timer groove + one more button than play).
  const boardSize = def ? fitBoard(def, fit.w, fit.h, phase === 'play' ? 270 : 310) : 300;

  const endless = run.kind === 'survival';

  // ---- Clock: ticks while memorizing (countdown, flash reveal) and during Endless play (total time) ----
  useEffect(() => {
    if (phase !== 'memorize' && !(phase === 'play' && endless)) return;
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [phase, endless]);

  // ---- Endless is closed-book: leaving the app (e.g. to look at a screenshot) ends the run ----
  useEffect(() => {
    if (run.kind !== 'survival' || (phase !== 'memorize' && phase !== 'play')) return;
    const mode = run.mode;
    const cleared = run.round - 1;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') return;
      saveRecord(mode, cleared, runMs);
      finishCup(mode, cleared, runMs);
      setEndReason('left');
      setResults(null);
      setPhase('result');
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- saveRecord/finishCup read state set before the run
  }, [run, phase, runMs]);

  // Echo shows each tile of the current step for ECHO_MS; everything else uses the level's seconds.
  const totalMs = def?.kind === 'echo' ? echoStep * ECHO_MS : (def?.seconds ?? 0) * 1000;
  // Before memorizeStart the Flip over animation is still playing; the look time hasn't started.
  const elapsed = Math.max(0, now - memorizeStart);
  const secondsLeft = Math.max(0, Math.ceil((totalMs - elapsed) / 1000));

  useEffect(() => {
    if (phase === 'memorize' && elapsed >= totalMs) startPlay();
  }, [phase, elapsed, totalMs]);

  // Sounds: get the busy ones ready once settings are loaded, and follow the silent-mode setting.
  useEffect(() => {
    if (loaded) warmUpSounds(meta.settings.soundOnSilent);
  }, [loaded, meta.settings.soundOnSilent]);
  // A soft tick for each of the last five seconds of looking (Echo times itself, so it has none).
  const lookKind = def?.kind;
  useEffect(() => {
    if (phase === 'memorize' && lookKind !== 'echo' && secondsLeft > 0 && secondsLeft <= 5) playSound('tick');
  }, [phase, lookKind, secondsLeft]);

  let litIndex: number | null = null;
  let flashStep = 0;
  if (round && def?.kind === 'echo') {
    flashStep = Math.min(echoStep - 1, Math.floor(elapsed / ECHO_MS));
    litIndex = round.flashOrder[flashStep];
  } else if (round && def?.reveal === 'flash') {
    const count = tileCount(def);
    flashStep = Math.min(count - 1, Math.floor(elapsed / (totalMs / count)));
    litIndex = round.flashOrder[flashStep];
  }

  /** Echo: the tiles in play this step (the first `echoStep` tiles of the sequence). */
  const echoActive = round && def?.kind === 'echo' ? round.flashOrder.slice(0, echoStep) : undefined;

  // ---- Actions ----
  /** Classic boards open by collecting stars on the size before. */
  const tierUnlocked = (size: Size) => {
    const prev = prevTier(size);
    return unlockAll || !prev || tierStars[prev.size] >= prev.goal;
  };
  /** Shapes/Twists need Premium; then the first opens after a 4 by 4 win, the rest after the previous level. */
  const isUnlocked = (i: number) =>
    unlockAll || (premium && (i === 0 ? tierStars[4] >= 1 : (best[LEVELS[i - 1].id] ?? 0) >= 1));

  function startRound(d: LevelDef, r: Run, prepared?: Round, startTurns?: number[]) {
    const rd = prepared ?? createRound(d);
    // Tile animation: plays only when going on from a result to the next puzzle, and the
    // look time starts once the animation has finished.
    const anim = phase === 'result' && equipped.animation !== 'none' ? equipped.animation : undefined;
    const t = Date.now() + (anim ? enterWaveMs(d, anim) : 0);
    setEnterAnim(anim);
    setRun(r);
    setRound(rd);
    // Spot the Change shows the pattern with some tiles turned; everything else starts scrambled.
    setTurns(startTurns ?? (d.kind === 'spot' ? rd.spotTurns : rd.start));
    setMarked([]);
    setLocked([]);
    setCluesUsedGame(0);
    setResults(null);
    setMemorizeStart(t);
    setNow(t);
    setGameId((g) => g + 1);
    setPhase('memorize');
  }

  /** Four-color levels get a random color scheme each time they start (never the same twice in a row). */
  const lastScheme = useRef<number | undefined>(undefined);
  function levelInScheme(level: LevelDef) {
    if (level.palette.length !== 4) return level;
    lastScheme.current = randomSchemeIndex(lastScheme.current);
    return levelDef(level, lastScheme.current);
  }

  const startLevel = (idx: number) =>
    LEVELS[idx].kind === 'echo' ? startEcho(idx, 1) : startRound(levelInScheme(LEVELS[idx]), { kind: 'level', idx });

  /** Echo step: same board and sequence all run long; the first `step` tiles are scrambled again. */
  function startEcho(idx: number, step: number, prepared?: Round) {
    const d = prepared ? prepared.def : levelInScheme(LEVELS[idx]); // later steps keep the run's colors
    const rd = prepared ?? createRound(d);
    const sides = sidesOf(d);
    const active = rd.flashOrder.slice(0, step);
    const startTurns = rd.target.map((t, i) => (active.includes(i) ? t + 1 + randInt(sides - 1) : t));
    setEchoStep(step);
    setEchoOutcome(null);
    startRound(d, { kind: 'level', idx }, rd, startTurns);
  }
  const startSurvival = (mode: EndlessMode, n = 1) => {
    if (n === 1) {
      // Free players get a few new Endless runs a day (League Runs have their own 3 a day);
      // carrying on with the next round is always allowed.
      const limited = mode === 'grow' || mode === 'classic';
      if (limited && endlessRunsLeft <= 0) return;
      if (!premium && limited) setEndlessDay((e) => ({ day: today, runs: (e.day === today ? e.runs : 0) + 1 }));
      setRunMs(0);
    }
    setEndReason(null);
    startRound(survivalDef(n, mode), { kind: 'survival', mode, round: n });
  };

  function saveRecord(mode: EndlessMode, rounds: number, ms: number) {
    if (mode === 'cup' || mode === 'cupFinal') return; // a Cup run counts once, when it ends (finishCup)
    if (mode === 'league') {
      // League: your best run of this week counts.
      setMeta((m) => (betterRun({ rounds, ms }, m.league.best) ? { ...m, league: { ...m.league, best: { rounds, ms } } } : m));
      return;
    }
    setSurvivalBest((b) => (betterRun({ rounds, ms }, b[mode]) ? { ...b, [mode]: { rounds, ms } } : b));
  }

  /** A Champions' Cup run ended: it's your one run for that round (only the first one counts). */
  function finishCup(mode: EndlessMode, rounds: number, ms: number) {
    if (mode !== 'cup' && mode !== 'cupFinal') return;
    setMeta((m) => (m.cup && !m.cup.runs[cupRound] ? { ...m, cup: { ...m.cup, runs: { ...m.cup.runs, [cupRound]: { rounds, ms } } } } : m));
  }

  /** Play your run in a Cup round (one per round, Premium only, no daily limit). */
  function startCupRun(round: CupRound) {
    if (!premium || !meta.cup || meta.cup.runs[round]) return;
    setCupRound(round);
    startSurvival(cupMode(round), 1);
  }

  /** Start a League Run: uses one of today's 3 runs (counted at start), resets stats on a new week. */
  function startLeagueRun() {
    if (!canPlayLeague || leagueRunsLeft <= 0) return;
    const day = utcDay();
    setMeta((m) => ({
      ...m,
      league: {
        ...m.league,
        weekId: week.id,
        best: m.league.weekId === week.id ? m.league.best : { rounds: 0, ms: 0 },
        runsDay: { day, used: (m.league.runsDay.day === day ? m.league.runsDay.used : 0) + 1 },
      },
    }));
    startSurvival('league', 1);
  }

  /** Your place in this week's (sample) division, given a score. */
  function placeWith(score: RunRecord) {
    const div = sampleDivision(week.id, meta.league.rank, { name: metaView.profile.name ?? 'You', title: meta.title, best: score, trophies: [], weeks: 0 });
    return { place: div.findIndex((d) => d.you) + 1, size: div.length, div };
  }

  /** Testing: close the League week now and show the results ceremony (server job later). */
  function endWeekNow() {
    const rank = meta.league.rank;
    const r = RANKS.indexOf(rank);
    const played = leagueBest.rounds > 0;
    const { place, size, div } = played ? placeWith(leagueBest) : { place: 30, size: 30, div: sampleDivision(week.id, rank, null) };
    const outcome: HistoryEntry['outcome'] = place <= 5 && r < RANKS.length - 1 ? 'up' : place > size - 5 && r > 0 ? 'down' : 'stay';
    const crownsWon = place === 1 ? 15 : place === 2 ? 10 : place === 3 ? 5 : 0;
    const newRank = RANKS[r + (outcome === 'up' ? 1 : outcome === 'down' ? -1 : 0)];
    const entry: HistoryEntry = { week: week.number, rank, place, size, outcome, crowns: crownsWon };
    const trophy = place <= 3 ? { id: `w${week.number}-${Date.now()}`, week: week.number, place: place as 1 | 2 | 3, rank, kind: 'weekly' as const } : null;
    const title = place === 1 ? `Week ${week.number} Champion` : null;
    setCrowns((c) => c + crownsWon);
    if (place === 1) giveGoldBurst();
    setMeta((m) => ({
      ...m,
      league: { ...m.league, rank: newRank, weekId: '', best: { rounds: 0, ms: 0 } },
      trophies: trophy ? [...m.trophies, trophy] : m.trophies,
      titles: title && !m.titles.includes(title) ? [...m.titles, title] : m.titles,
      history: [...m.history, entry],
    }));
    setWeekResult({ entry, newRank, trophy, title, top3: div.slice(0, 3).map((d) => ({ name: d.name, you: d.you })) });
  }

  /** Restore purchases: ask the server again (RevenueCat will also re-check the store later). */
  async function restorePurchases() {
    if (account.connected) {
      await account.refresh();
      return !!account.ent?.premium || testPremium;
    }
    if (meta.purchasedPremium) setPremium(true);
    return meta.purchasedPremium;
  }

  /** Buy (test) a product. With the backend it goes through the server like a real store purchase. */
  async function buy(product: Product) {
    if (account.connected) {
      await account.testPurchase(product);
      return;
    }
    setPremium(true);
    setMeta((m) => ({ ...m, purchasedPremium: true }));
  }

  /** Wipe everything on this phone, like a fresh install (testing, sign-out, account deletion). */
  function resetAll(keepTutorial = false) {
    const e = EMPTY_SAVE;
    setBest(e.best);
    setTierStars(e.tierStars);
    setTierPalette(e.tierPalette);
    setSurvivalBest(e.survivalBest);
    setStarWallet(e.starWallet);
    setCrowns(e.crowns);
    setShields(e.shields);
    setOwned(e.owned);
    setEquipped(e.equipped);
    setPremium(e.premium);
    setClueDay(e.clueDay);
    setEndlessDay(e.endlessDay);
    setMeta((m) => (keepTutorial ? { ...e.meta, settings: m.settings, tutorialDone: true } : e.meta));
    setUnlockAll(false);
    setTab('play');
    setPhase('home');
  }
  const startTier = (size: Size) => startRound(tierDef(tierOf(size), tierPalette[size]), { kind: 'tier', size });

  /** Daily puzzle: the server hands out today's board (and starts its clock). */
  async function startDaily() {
    setDailyLoading(true);
    try {
      const d = await account.getDaily();
      if (d.result) {
        setNotice({ title: "Today's puzzle", line: "You've already played today's puzzle. A new one comes at midnight (UTC)." });
        return;
      }
      setDailyOutcome(null);
      setDailyError(null);
      startRound(d.def, { kind: 'daily', day: d.day }, d.round);
    } catch (e) {
      setNotice({ title: "Today's puzzle", line: (e as Error).message });
    } finally {
      setDailyLoading(false);
    }
  }

  function startPlay() {
    setPlayStart(Date.now());
    setPhase('play');
  }

  function rotate(i: number) {
    if (def?.kind === 'spot') {
      setMarked((m) => (m.includes(i) ? m.filter((j) => j !== i) : [...m, i]));
      return;
    }
    tapFeedback();
    setTurns((t) => t.map((v, j) => (j === i ? v + 1 : v)));
  }

  /** Hint: solve one random tile, preferring a wrong one, and lock it so it can't be undone. */
  function giveHint() {
    // Clues come from the daily budget, and only in modes that allow them (never Endless/League).
    if (!round || round.def.hints <= 0 || cluesLeft <= 0) return;
    const sides = sidesOf(round.def);
    const open = turns.map((_, i) => i).filter((i) => !locked.includes(i));
    if (open.length === 0) return;
    const wrong = open.filter((i) => norm(turns[i], sides) !== round.target[i]);
    const pool = wrong.length ? wrong : open;
    const i = pool[Math.floor(Math.random() * pool.length)];
    const steps = norm(round.target[i] - turns[i], sides); // always turn forward (clockwise)
    setTurns((t) => t.map((v, j) => (j === i ? v + steps : v)));
    setLocked((l) => [...l, i]);
    setCluesUsedGame((n) => n + 1);
    setClueDay((c) => ({ day: today, used: (c.day === today ? c.used : 0) + 1 }));
  }

  function check() {
    if (!round) return;
    if (round.def.kind === 'echo' && run.kind === 'level') {
      const sides = sidesOf(round.def);
      const active = round.flashOrder.slice(0, echoStep);
      const res = round.target.map((t, i) => !active.includes(i) || norm(turns[i], sides) === t);
      const ok = res.every(Boolean);
      const count = round.target.length;
      const outcome = ok ? (echoStep === count ? 'done' : 'next') : 'over';
      setResults(res);
      resultFeedback(ok);
      setEchoOutcome(outcome);
      if (outcome !== 'next') {
        const s = echoStars(ok ? echoStep : echoStep - 1, count);
        setStars(s);
        setStarWallet((w) => w + Math.max(0, s - (best[round.def.id] ?? 0)));
        setBest((b) => ({ ...b, [round.def.id]: Math.max(b[round.def.id] ?? 0, s) }));
      }
      setPhase('result');
      return;
    }
    // Spot the Change: a tile is right when it's marked exactly if it changed.
    const res =
      round.def.kind === 'spot'
        ? round.target.map((_, i) => marked.includes(i) === round.changed.includes(i))
        : checkBoard(round, turns);
    const correct = res.filter(Boolean).length;
    const time = Math.round((Date.now() - playStart) / 1000);
    setResults(res);
    resultFeedback(correct === res.length);
    setPlayTime(time);
    if (run.kind === 'level') {
      const s =
        round.def.kind === 'spot'
          ? spotStars(
              round.changed.filter((i) => marked.includes(i)).length,
              round.changed.length,
              marked.filter((i) => !round.changed.includes(i)).length,
              time,
              round.def.parSeconds,
            )
          : scoreStars(round.def, correct, time, cluesUsedGame);
      setStars(s);
      // A level adds to the wallet only when it beats your best, so replays can't farm stars.
      setStarWallet((w) => w + Math.max(0, s - (best[round.def.id] ?? 0)));
      setBest((b) => ({ ...b, [round.def.id]: Math.max(b[round.def.id] ?? 0, s) }));
    } else if (run.kind === 'daily') {
      // Shown now; the server checks the board, keeps the score and updates the streak.
      setStars(scoreStars(round.def, correct, time, 0));
      account
        .submitDaily(turns, Date.now() - playStart)
        .then((r) => {
          setDailyOutcome(r);
          setStars(r.stars);
        })
        .catch((e) => setDailyError((e as Error).message));
    } else if (run.kind === 'tier') {
      const s = scoreStars(round.def, correct, time, cluesUsedGame);
      const tier = tierOf(run.size);
      const before = tierStars[run.size];
      const after = before + s;
      setStars(s);
      setTierStars((t) => ({ ...t, [run.size]: after }));
      setStarWallet((w) => w + s); // classic boards are collections: every game's stars count
      // Passing switches the color set for the next game on this board.
      if (s > 0) setTierPalette((p) => ({ ...p, [run.size]: (p[run.size] + 1) % PALETTES.length }));
      const next = TIERS[TIERS.indexOf(tier) + 1];
      setJustOpened(next && before < tier.goal && after >= tier.goal ? next.size : null);
    } else {
      // Endless: a round's rebuild time is added only when the round is cleared.
      const roundMs = Date.now() - playStart;
      if (correct === res.length) {
        const sum = runMs + roundMs;
        setRunMs(sum);
        saveRecord(run.mode, run.round, sum);
      } else {
        saveRecord(run.mode, run.round - 1, runMs);
        finishCup(run.mode, run.round - 1, runMs);
        setEndReason('wrong');
      }
    }
    setPhase('result');
  }

  // ---- Carpentry Workshop: direct purchases with earned stars / crowns ----
  function buyWood(id: WoodId, price: number) {
    if (crowns < price || owned.woods.includes(id)) return;
    setCrowns((c) => c - price);
    setOwned((o) => ({ ...o, woods: [...o.woods, id] }));
    setEquipped((e) => ({ ...e, wood: id }));
  }
  /** Gold burst is never sold: winning a League week (1st place) gives it. */
  function giveGoldBurst() {
    setOwned((o) => (o.animations.includes('gold') ? o : { ...o, animations: [...o.animations, 'gold'] }));
  }
  function buyAnimation(id: AnimationId, price: number) {
    if (starWallet < price || owned.animations.includes(id)) return;
    setStarWallet((w) => w - price);
    setOwned((o) => ({ ...o, animations: [...o.animations, id] }));
    setEquipped((e) => ({ ...e, animation: id }));
  }
  function buyBanner(id: BannerId, price: number) {
    if (starWallet < price || owned.banners.includes(id)) return;
    setStarWallet((w) => w - price);
    setOwned((o) => ({ ...o, banners: [...o.banners, id] }));
    setEquipped((e) => ({ ...e, banner: id }));
  }
  /** Streak shields live on the server with the streak; the stars come from this phone's wallet. */
  async function buyShield() {
    if (starWallet < SHIELD_STARS || shownShields >= MAX_SHIELDS) return;
    if (!account.connected) {
      setNotice({ title: 'Streak shields', line: 'Connect to the internet to buy shields.' });
      return;
    }
    try {
      await account.buyShield();
      setStarWallet((w) => w - SHIELD_STARS);
    } catch (e) {
      setNotice({ title: 'Streak shields', line: (e as Error).message });
    }
  }

  function goHome() {
    if (run.kind === 'survival' && phase !== 'result') {
      saveRecord(run.mode, run.round - 1, runMs);
      finishCup(run.mode, run.round - 1, runMs);
    }
    // League Runs go back to the League board, Cup runs to the bracket; everything else to the tab you came from.
    if (run.kind === 'survival' && run.mode === 'league') setTab('league');
    if (run.kind === 'survival' && isCup(run.mode)) {
      setCupFocus((n) => n + 1);
      setTab('league');
    }
    setPhase('home');
  }

  if (!fontsLoaded || !loaded) return <View style={[styles.root, { backgroundColor: WOOD.birch }]} />;

  /** League Run result: this week's best and your place in the division. */
  function leagueLine() {
    const sum = { rounds: run.kind === 'survival' ? run.round - 1 : 0, ms: runMs };
    const bestNow = betterRun(sum, leagueBest) ? sum : leagueBest;
    if (!bestNow.rounds) return 'Clear at least one round to get on the board.';
    const { place, size } = placeWith(bestNow);
    return `Your best this week: round ${bestNow.rounds} in ${formatTime(bestNow.ms)}, place ${place} of ${size}.`;
  }

  /** Cup run result: how your run compares with your opponent's. */
  function cupLine() {
    const m = cupNow.matches.find((x) => x.round === cupRound && (x.a?.you || x.b?.you));
    if (!m) return '';
    const opp = m.a?.you ? m.b : m.a;
    const oppRun = m.a?.you ? m.rb : m.ra;
    const name = opp?.name ?? 'your opponent';
    if (m.status !== 'done' || !oppRun) return `${ROUND_NAMES[cupRound]}: ${name} hasn't played yet.`;
    const theirs = `${oppRun.rounds} ${oppRun.rounds === 1 ? 'board' : 'boards'} in ${formatTime(oppRun.ms)}`;
    return m.winner?.you ? `You beat ${name} (${theirs}).` : `${name} won with ${theirs}.`;
  }

  // ---- Screens ----
  const correctCount = results?.filter(Boolean).length ?? 0;
  const total = def ? tileCount(def) : 0;

  /**
   * Called by the board when the last tile of the check wave has finished: a flourish for a
   * perfect board, a soft sigh when one tile is wrong, otherwise notes for the stars. Endless has
   * no wave, and an Echo step that moves on isn't a result yet.
   */
  function playAfterWave() {
    if (run.kind === 'survival' || (def?.kind === 'echo' && echoOutcome === 'next')) return;
    resultSounds(correctCount, total, stars).forEach((s) => (s.after ? setTimeout(() => playSound(s.name), s.after) : playSound(s.name)));
  }
  const allCorrect = correctCount === total;
  const hintsUsed = cluesUsedGame;

  return (
    <View style={[styles.root, { backgroundColor: WOOD.birch }]}>
      <WoodGrain />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.column}>
        <StatusBar style="dark" />

        {builtTabs.includes('play') && (
          <TabPane active={phase === 'home' && tab === 'play'}>
          <Home
            best={best}
            survivalBest={survivalBest}
            tierStars={tierStars}
            tierPalette={tierPalette}
            tierUnlocked={tierUnlocked}
            onStartTier={startTier}
            isUnlocked={isUnlocked}
            unlockAll={unlockAll}
            onToggleUnlockAll={() => setUnlockAll((u) => !u)}
            onStartLevel={startLevel}
            onStartSurvival={(mode) => startSurvival(mode, 1)}
            starWallet={starWallet}
            crowns={crowns}
            onOpenWorkshop={() => showTab('workshop')}
            premium={premium}
            onTogglePremium={() => setPremium((v) => !v)}
            endlessRunsLeft={endlessRunsLeft}
            trophies={meta.trophies}
            onOpenTrophies={() => showTab('me')}
            daily={
              <DailyCard
                connected={account.connected}
                streak={account.streak}
                today={account.dailyToday}
                loading={dailyLoading}
                onPlay={startDaily}
              />
            }
          />
          </TabPane>
        )}

        {builtTabs.includes('league') && (
          <TabPane active={phase === 'home' && tab === 'league'}>
          <League
            meta={metaView}
            premium={premium}
            runsLeft={leagueRunsLeft}
            onStartRun={startLeagueRun}
            onOpenPaywall={() => setPaywallOpen(true)}
            onOpenSignIn={() => setSignInOpen(true)}
            onIntroSeen={() => setMeta((m) => ({ ...m, league: { ...m.league, seenIntro: true } }))}
            cup={cupNow}
            cupChampions={cupChampions}
            onPlayCup={startCupRun}
            cupFocus={cupFocus}
          />
          </TabPane>
        )}

        {builtTabs.includes('me') && (
          <TabPane active={phase === 'home' && tab === 'me'}>
          <Profile
            meta={metaView}
            premium={premium}
            starsEarned={starsEarned}
            starWallet={starWallet}
            crowns={crowns}
            survivalBest={survivalBest.grow}
            onOpenSettings={() => setPhase('settings')}
            onSignIn={() => setSignInOpen(true)}
            onRename={(name) =>
              account.connected
                ? account.rename(name).catch((e) => setNotice({ title: "Name not changed", line: String(e.message ?? e) }))
                : setMeta((m) => ({ ...m, profile: { ...m.profile, name, renamedAt: Date.now() } }))
            }
            onWearTitle={(t) => setMeta((m) => ({ ...m, title: t }))}
            onOpenPaywall={() => setPaywallOpen(true)}
          />
          </TabPane>
        )}

        {phase === 'settings' && (
          <Settings
            meta={metaView}
            premium={premium}
            plan={account.connected ? planText(account.ent, testPremium) : null}
            plusStore={account.ent?.plus_active ? account.ent.plus_store : null}
            email={account.isGuest ? null : account.email}
            onBack={() => setPhase('home')}
            onSettings={(st) => setMeta((m) => ({ ...m, settings: { ...m.settings, ...st } }))}
            onSignIn={() => setSignInOpen(true)}
            onSignOut={async () => {
              if (account.connected) {
                // This phone goes back to a fresh guest; the progress stays in the account.
                await account.signOut();
                resetAll(true);
              } else setMeta((m) => ({ ...m, profile: { ...m.profile, signedIn: false } }));
            }}
            onDeleteAccount={async () => {
              if (account.connected) {
                try {
                  await account.deleteAccount();
                  resetAll(true);
                } catch (e) {
                  setNotice({ title: 'Account not deleted', line: String((e as Error).message ?? e) });
                }
              } else setMeta((m) => ({ ...DEFAULT_META, settings: m.settings, tutorialDone: true, purchasedPremium: m.purchasedPremium }));
            }}
            onOpenPaywall={() => setPaywallOpen(true)}
            onRestore={restorePurchases}
            onReplayTutorial={() => setMeta((m) => ({ ...m, tutorialDone: false }))}
            onShowRules={() => {
              setTab('league');
              setPhase('home');
            }}
            testing={{
              unlockAll,
              onToggleUnlockAll: () => setUnlockAll((u) => !u),
              onTogglePremium: () => setPremium((v) => !v),
              onAddCrowns: () => setCrowns((c) => c + 50),
              onAddStars: () => setStarWallet((w) => w + 100),
              onWeeklyResults: endWeekNow,
              inCup: !!meta.cup,
              onJoinCup: (seed) => {
                setMeta((m) => ({ ...m, cup: { number: cupInfo().number, seed, runs: {}, test: true } }));
                if (!premium) setNotice({ title: "Champions' Cup", line: 'You joined the test Cup. Playing your runs needs Premium (turn it on just above).' });
              },
              onLeaveCup: () => setMeta((m) => ({ ...m, cup: null })),
              onNextRank: () => setMeta((m) => ({ ...m, league: { ...m.league, rank: RANKS[(RANKS.indexOf(m.league.rank) + 1) % RANKS.length], rankSetAt: Date.now() } })),
              onResetAll: () => resetAll(),
              onStoreEvent: account.connected
                ? (product, type, refund) =>
                    account.testPurchase(product, type, refund).catch((e) => setNotice({ title: 'Test event failed', line: String(e.message ?? e) }))
                : undefined,
            }}
          />
        )}

        {builtTabs.includes('workshop') && (
          <TabPane active={phase === 'home' && tab === 'workshop'}>
          <Workshop
            premium={premium}
            plusActive={plusActive}
            onOpenPaywall={() => setPaywallOpen(true)}
            starWallet={starWallet}
            crowns={crowns}
            shields={shownShields}
            owned={owned}
            equipped={equipped}
            onBack={() => showTab('play')}
            onBuyWood={buyWood}
            onBuyAnimation={buyAnimation}
            onBuyBanner={buyBanner}
            onBuyShield={buyShield}
            onEquip={(e) => setEquipped((cur) => ({ ...cur, ...e }))}
            onTogglePremium={() => setPremium((v) => !v)}
            onTestCrowns={() => setCrowns((c) => c + 50)}
            onTestStars={() => setStarWallet((w) => w + 100)}
            onTestGold={giveGoldBurst}
          />
          </TabPane>
        )}

        {round && def && phase !== 'home' && phase !== 'settings' && (
          <View style={{ flex: 1 }}>
            {/* Header */}
            <View style={styles.header}>
              <Pressable onPress={goHome} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Back to home" hitSlop={8}>
                <BackIcon />
              </Pressable>
              <View style={{ alignItems: 'center' }}>
                <Text style={[type.display, { fontSize: 20 }]}>{run.kind === 'survival' ? modeTitle(run.mode) : def.title}</Text>
                <Text style={[type.body, { fontSize: 13 }]}>
                  {run.kind === 'survival'
                    ? `Round ${run.round}, total ${formatTime(runMs)}`
                    : run.kind === 'tier'
                      ? `${def.tag}, ${Math.min(tierStars[run.size], tierOf(run.size).goal)} of ${tierOf(run.size).goal} stars`
                      : run.kind === 'daily'
                        ? `${def.tag}, one try today`
                        : `Level ${run.idx + 1} of ${LEVELS.length}`}
                </Text>
              </View>
              <View style={{ width: 40 }} />
            </View>

            {phase === 'memorize' && (
              <View style={styles.body}>
                <View style={styles.instructionRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[type.display, styles.instruction]}>
                      {def.kind === 'echo' ? 'Watch the tiles' : def.reveal === 'flash' ? 'Watch each tile' : 'Remember this'}
                    </Text>
                    <Text style={[type.body, styles.subInstruction]}>
                      {def.kind === 'echo'
                        ? `Tile ${flashStep + 1} of ${echoStep}`
                        : def.kind === 'spot'
                          ? 'Remember it. Some tiles will change.'
                          : def.transform
                        ? `You'll rebuild it ${TWIST[def.transform]}.`
                        : def.reveal === 'flash'
                          ? `Tile ${flashStep + 1} of ${total}`
                          : `${def.seconds} seconds, then it's hidden.`}
                    </Text>
                  </View>
                  <Text style={[type.display, styles.countdown, secondsLeft <= 5 && { color: PAINT.red.face }]}>
                    {secondsLeft}
                  </Text>
                </View>
                <Tray shape={def.shape} rows={def.rows} mask={def.mask} boardWidth={boardSize}>
                  <Board
                    def={def}
                    tiles={round.pattern.tiles}
                    turns={round.pattern.turns}
                    width={boardSize}
                    keyPrefix={`${gameId}-p`}
                    disabled
                    litIndex={litIndex}
                    enter={enterAnim}
                  />
                </Tray>
                <View style={[styles.timeGroove, { width: boardSize + 30 }]}>
                  <View style={[styles.timeFill, { width: `${Math.max(0, 1 - elapsed / totalMs) * 100}%` }]} />
                </View>
                <Block paint="wood" label="I've got it" onPress={startPlay} style={{ marginTop: 22 }} />
              </View>
            )}

            {phase === 'play' && (
              <View style={styles.body}>
                <View style={styles.instructionRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[type.display, styles.instruction]}>
                      {def.kind === 'spot'
                        ? 'What changed?'
                        : def.kind === 'echo'
                          ? `Set the ${echoStep === 1 ? 'tile' : `${echoStep} tiles`}`
                          : def.transform
                            ? `Now build it ${def.transform === 'mirror' ? 'flipped' : 'turned'}`
                            : 'Now build it'}
                    </Text>
                    <Text style={[type.body, styles.subInstruction]}>
                      {def.kind === 'spot'
                        ? `Tap the tiles that were turned. ${marked.length} marked.`
                        : def.kind === 'echo'
                          ? 'Only the tiles that lit up are in play.'
                          : run.kind === 'survival'
                            ? 'Tap a tile to turn it. One wrong tile ends the run.'
                            : 'Tap a tile to turn it.'}
                    </Text>
                  </View>
                  {endless && (
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={[type.body, { fontSize: 12 }]}>Total time</Text>
                      <Text style={[type.display, styles.clock]}>{formatTime(runMs + Math.max(0, now - playStart))}</Text>
                    </View>
                  )}
                </View>
                <Tray shape={def.shape} rows={def.rows} mask={def.mask} boardWidth={boardSize}>
                  <Board
                    def={def}
                    tiles={round.tiles}
                    turns={turns}
                    width={boardSize}
                    keyPrefix={`${gameId}-b`}
                    onRotate={rotate}
                    locked={locked}
                    active={echoActive}
                    marked={marked}
                  />
                </Tray>
                <View style={[styles.actionRow, { width: boardSize + 30 }]}>
                  {def.hints > 0 && (
                    <Block
                      paint="yellow"
                      icon={<BulbIcon size={22} />}
                      label={`${cluesLeft}`}
                      disabled={cluesLeft <= 0}
                      onPress={giveHint}
                    />
                  )}
                  <Block paint="red" label="Check" onPress={check} quiet style={{ flex: 1 }} />
                </View>
              </View>
            )}

            {phase === 'result' && (
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.resultBody}>
                {run.kind === 'daily' ? (
                  <DailyResultView outcome={dailyOutcome} error={dailyError} stars={stars} correct={correctCount} total={total} />
                ) : run.kind === 'tier' ? (
                  <TierResult
                    size={run.size}
                    stars={stars}
                    correct={correctCount}
                    total={total}
                    seconds={playTime}
                    hintsUsed={hintsUsed}
                    collected={tierStars[run.size]}
                    nextColors={PALETTES[tierPalette[run.size]].name}
                    opened={justOpened}
                    parSeconds={def.parSeconds}
                  />
                ) : run.kind === 'level' && def.kind === 'echo' ? (
                  echoOutcome === 'next' ? (
                    <>
                      <Text style={[type.display, styles.resultTitle]}>Step {echoStep} cleared</Text>
                      <Text style={[type.body, styles.resultLine]}>Next: {echoStep + 1} tiles in a row. Each one flashes, then you set them all.</Text>
                    </>
                  ) : (
                    <>
                      <Stars count={stars} size={40} />
                      <Text style={[type.display, styles.resultTitle]}>{echoOutcome === 'done' ? 'Perfect echo' : stars > 0 ? 'Level passed' : 'Not quite'}</Text>
                      <Text style={[type.body, styles.resultLine]}>
                        {echoOutcome === 'done'
                          ? `All ${total} tiles in a row.`
                          : `You repeated ${echoStep - 1} of ${total} tiles.${stars === 0 ? ` Reach ${Math.ceil(total / 2)} to pass.` : ''}${stars > 0 && stars < 3 ? ` All ${total} for three stars.` : ''}`}
                      </Text>
                    </>
                  )
                ) : run.kind === 'level' && def.kind === 'spot' ? (
                  <>
                    <Stars count={stars} size={40} />
                    <Text style={[type.display, styles.resultTitle]}>
                      {stars === 0 ? 'Not quite' : stars === 3 ? 'Sharp eyes' : 'Level passed'}
                    </Text>
                    <Text style={[type.body, styles.resultLine]}>
                      {`You found ${round.changed.filter((i) => marked.includes(i)).length} of ${round.changed.length} changed ${round.changed.length === 1 ? 'tile' : 'tiles'}`}
                      {marked.some((i) => !round.changed.includes(i)) ? ` and marked ${marked.filter((i) => !round.changed.includes(i)).length} that didn't change` : ''}
                      {` in ${playTime} ${playTime === 1 ? 'second' : 'seconds'}.`}
                      {stars === 0 ? ' Find every change with at most one slip to pass.' : ''}
                      {stars > 0 && stars < 3 ? ` For three stars: all right, under ${def.parSeconds} seconds.` : ''}
                    </Text>
                  </>
                ) : run.kind === 'level' ? (
                  <>
                    <Stars count={stars} size={40} />
                    <Text style={[type.display, styles.resultTitle]}>
                      {stars === 0 ? 'Not quite' : stars === 3 ? 'Perfect' : 'Level passed'}
                    </Text>
                    <Text style={[type.body, styles.resultLine]}>
                      {correctCount} of {total} tiles right in {playTime} {playTime === 1 ? 'second' : 'seconds'}
                      {hintsUsed > 0 ? `, ${hintsUsed} ${hintsUsed === 1 ? 'hint' : 'hints'} used` : ''}.
                      {stars === 0 ? ' Get 3 out of 4 right to pass.' : ''}
                      {stars > 0 && stars < 3 ? ` For three stars: all right, no hints, under ${def.parSeconds} seconds.` : ''}
                    </Text>
                  </>
                ) : (
                  <>
                    <Text style={[type.display, styles.resultTitle]}>
                      {!endReason ? `Round ${run.round} cleared` : 'Run over'}
                    </Text>
                    <Text style={[type.display, styles.bigClock]}>{formatTime(runMs)}</Text>
                    <Text style={[type.body, styles.resultLine]}>
                      {!endReason
                        ? `Total time so far. Next: a ${boardText(survivalDef(run.round + 1, run.mode))}, ${survivalDef(run.round + 1, run.mode).seconds} seconds to look.`
                        : `${endReason === 'left' ? 'You left the app, so the run ended. ' : ''}You cleared ${run.round - 1} ${run.round - 1 === 1 ? 'round' : 'rounds'} in that time. ${run.mode === 'league' ? leagueLine() : isCup(run.mode) ? cupLine() : `Best: ${recordText(survivalBest[run.mode])}.`}`}
                    </Text>
                  </>
                )}

                {endReason !== 'left' && (
                <Tray shape={def.shape} rows={def.rows} mask={def.mask} boardWidth={boardSize} style={{ marginTop: 16 }}>
                  <Board
                    def={def}
                    tiles={round.tiles}
                    turns={turns}
                    width={boardSize}
                    keyPrefix={`${gameId}-b`}
                    disabled
                    results={results}
                    locked={locked}
                    active={echoActive}
                    marked={def.kind === 'spot' ? marked : undefined}
                    revealCheck={run.kind !== 'survival'}
                    onRevealEnd={playAfterWave}
                  />
                </Tray>
                )}

                {!allCorrect && !(endless && endReason === 'left') && (
                  <View style={styles.answer}>
                    <Text style={[type.bold, { fontSize: 15 }]}>{def.kind === 'spot' ? 'The original' : 'The answer'}</Text>
                    <Tray pad={5} shape={def.shape} rows={def.rows} mask={def.mask} boardWidth={boardSize * 0.42} style={{ marginTop: 6 }}>
                      <Board
                        def={def}
                        tiles={round.tiles}
                        turns={round.target}
                        width={boardSize * 0.42}
                        keyPrefix={`${gameId}-a`}
                        disabled
                        active={echoActive}
                      />
                    </Tray>
                  </View>
                )}

                <View style={[styles.actionRow, { width: boardSize + 30 }]}>
                  <Block paint="wood" label={run.kind === 'survival' && run.mode === 'league' ? 'Board' : run.kind === 'survival' && isCup(run.mode) ? 'Bracket' : 'Home'} onPress={goHome} />
                  {run.kind === 'daily' ? (
                    <Block paint="red" label="Play 3 by 3" onPress={() => startTier(3)} style={{ flex: 1 }} />
                  ) : run.kind === 'tier' ? (
                    justOpened ? (
                      <>
                        <Block paint="wood" label="Again" onPress={() => startTier(run.size)} />
                        <Block paint="red" label={`Play ${tierOf(justOpened).title}`} onPress={() => startTier(justOpened)} style={{ flex: 1 }} />
                      </>
                    ) : (
                      <Block paint="red" label="Play again" onPress={() => startTier(run.size)} style={{ flex: 1 }} />
                    )
                  ) : run.kind === 'level' && def.kind === 'echo' && echoOutcome === 'next' ? (
                    <Block paint="red" label="Next step" onPress={() => startEcho(run.idx, echoStep + 1, round)} style={{ flex: 1 }} />
                  ) : run.kind === 'level' ? (
                    stars > 0 && run.idx < LEVELS.length - 1 ? (
                      <>
                        <Block paint="wood" label="Retry" onPress={() => startLevel(run.idx)} />
                        <Block paint="red" label="Next level" onPress={() => startLevel(run.idx + 1)} style={{ flex: 1 }} />
                      </>
                    ) : (
                      <Block paint="red" label="Try again" onPress={() => startLevel(run.idx)} style={{ flex: 1 }} />
                    )
                  ) : !endReason ? (
                    <Block paint="red" label="Next round" onPress={() => startSurvival(run.mode, run.round + 1)} style={{ flex: 1 }} />
                  ) : isCup(run.mode) ? (
                    <Block paint="red" label="Back to the Cup" onPress={goHome} style={{ flex: 1 }} />
                  ) : run.mode === 'league' ? (
                    <Block
                      paint="red"
                      label={leagueRunsLeft > 0 ? `Run again (${leagueRunsLeft} left today)` : 'No runs left today'}
                      disabled={leagueRunsLeft <= 0}
                      onPress={startLeagueRun}
                      style={{ flex: 1 }}
                    />
                  ) : (
                    <Block
                      paint="red"
                      label={endlessRunsLeft > 0 ? 'Start a new run' : 'No free runs left today'}
                      disabled={endlessRunsLeft <= 0}
                      onPress={() => startSurvival(run.mode, 1)}
                      style={{ flex: 1 }}
                    />
                  )}
                </View>
              </ScrollView>
            )}
          </View>
        )}

        {phase === 'home' && (
          <TabBar
            tab={tab}
            onTab={showTab}
            dots={{ league: canPlayLeague && leagueRunsLeft === LEAGUE_RUNS_PER_DAY, me: !metaView.profile.signedIn }}
          />
        )}
        </View>
      </SafeAreaView>

      <Paywall
        visible={paywallOpen}
        onClose={() => setPaywallOpen(false)}
        premium={premium}
        plusActive={!!account.ent?.plus_active}
        connected={account.connected}
        onBuy={buy}
        onRestore={restorePurchases}
      />
      <SignIn
        visible={signInOpen}
        onClose={() => setSignInOpen(false)}
        backend={account.connected ? account : undefined}
        onComplete={(r) => {
          if (!account.connected) setMeta((m) => ({ ...m, profile: { ...m.profile, signedIn: true, provider: r.provider, name: r.name, birthYear: r.birthYear } }));
        }}
      />
      <Sheet visible={!!notice} onClose={() => setNotice(null)} title={notice?.title ?? ''}>
        <Text style={[type.body, { fontSize: 16, lineHeight: 22, marginTop: 4 }]}>{notice?.line}</Text>
        <Block paint="red" label="OK" onPress={() => setNotice(null)} style={{ marginTop: 14 }} />
      </Sheet>
      <WeeklyResults
        result={weekResult}
        onWearTitle={(t) => setMeta((m) => ({ ...m, title: t }))}
        onClose={() => {
          setWeekResult(null);
          setTab('league');
          setPhase('home');
        }}
      />
      <Tutorial visible={!meta.tutorialDone} onDone={() => setMeta((m) => ({ ...m, tutorialDone: true }))} />
    </View>
  );
}

/** Result for a classic board: stars this game, progress toward the goal, what opened, next colors. */
function TierResult(p: {
  size: Size;
  stars: number;
  correct: number;
  total: number;
  seconds: number;
  hintsUsed: number;
  collected: number;
  nextColors: string;
  opened: Size | null;
  parSeconds: number;
}) {
  const tier = tierOf(p.size);
  const shown = Math.min(p.collected, tier.goal);
  return (
    <>
      <Stars count={p.stars} size={40} />
      <Text style={[type.display, styles.resultTitle]}>
        {p.stars === 0 ? 'Not quite' : p.stars === 3 ? 'Perfect' : 'Nice one'}
      </Text>
      <Text style={[type.body, styles.resultLine]}>
        {p.correct} of {p.total} tiles right in {p.seconds} {p.seconds === 1 ? 'second' : 'seconds'}
        {p.hintsUsed > 0 ? `, ${p.hintsUsed} ${p.hintsUsed === 1 ? 'hint' : 'hints'} used` : ''}.
        {p.stars === 0 ? ' Get 3 out of 4 right to earn stars.' : ''}
        {p.stars > 0 && p.stars < 3 ? ` For three stars: all right, no hints, under ${p.parSeconds} seconds.` : ''}
      </Text>
      <View style={styles.progress}>
        <View style={styles.progressHead}>
          <Text style={[type.bold, { fontSize: 15 }]}>
            {tier.title}: {shown} of {tier.goal} stars
          </Text>
          {p.stars > 0 && <Text style={[type.display, { fontSize: 15, color: PAINT.green.side }]}>+{p.stars}</Text>}
        </View>
        <Groove value={shown / tier.goal} />
        {p.opened ? (
          <Text style={[type.display, styles.opened]}>{tierOf(p.opened).title} is open!</Text>
        ) : p.stars > 0 ? (
          <Text style={[type.body, { fontSize: 13, marginTop: 6 }]}>Next game uses {p.nextColors} colors.</Text>
        ) : null}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  progress: { alignSelf: 'stretch', marginTop: 14, maxWidth: 360, width: '100%', marginHorizontal: 'auto' },
  progressHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  opened: { fontSize: 20, color: PAINT.red.face, marginTop: 8, textAlign: 'center' },
  root: { flex: 1 },
  column: { flex: 1, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(122,75,34,0.16)',
  },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, paddingBottom: 24 },
  instructionRow: { flexDirection: 'row', alignItems: 'flex-end', alignSelf: 'stretch', marginBottom: 14 },
  instruction: { fontSize: 28, lineHeight: 34 },
  subInstruction: { fontSize: 15, marginTop: 2 },
  clock: { fontSize: 30, lineHeight: 36, fontVariant: ['tabular-nums'] },
  bigClock: { fontSize: 44, lineHeight: 50, marginTop: 4, fontVariant: ['tabular-nums'] },
  countdown: { fontSize: 56, lineHeight: 60, minWidth: 64, textAlign: 'right' },
  timeGroove: {
    height: 10,
    borderRadius: 5,
    marginTop: 16,
    backgroundColor: 'rgba(122,75,34,0.2)',
    overflow: 'hidden',
    borderTopWidth: 2,
    borderColor: 'rgba(90,52,21,0.25)',
  },
  timeFill: { height: '100%', backgroundColor: PAINT.yellow.face },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 22 },
  resultBody: { alignItems: 'center', paddingHorizontal: 20, paddingTop: 18, paddingBottom: 32 },
  resultTitle: { fontSize: 34, marginTop: 8 },
  resultLine: { fontSize: 15, lineHeight: 21, textAlign: 'center', marginTop: 4, maxWidth: 320 },
  answer: { alignItems: 'center', marginTop: 16 },
});
