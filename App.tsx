import {
  Grandstander_500Medium,
  Grandstander_700Bold,
  Grandstander_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/grandstander';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Board, enterWaveMs } from './src/Board';
import type { EnterKind } from './src/Tile';
import { betterRun, checkBoard, createRound, ECHO_MS, echoStars, spotStars, formatTime, LevelDef, norm, randInt, Round, RunRecord, scoreStars, sidesOf, tileCount } from './src/game';
import { Home } from './src/Home';
import { AnimationId, applySkin, BannerId, CLUES_PER_DAY, DEFAULT_EQUIPPED, DEFAULT_OWNED, Equipped, FREE_ENDLESS_RUNS, MAX_SHIELDS, Owned, SHIELD_STARS, WoodId } from './src/skins';
import { EMPTY_SAVE, localDay, loadSave, Save, writeSave } from './src/storage';
import { DailySubmit, Gift, planText, Product, useAccount } from './src/account';
import { DailyCard } from './src/DailyCard';
import { Confetti } from './src/Confetti';
import { TESTING } from './src/testing';
import { DailyResultView } from './src/DailyResult';
import { ringsDef, utcDayString } from './src/daily';
import { mergeSaves } from './src/sync';
import { Sheet } from './src/Sheet';
import { ErrorBoundary } from './src/ErrorBoundary';
import { PortalHost, TabPane } from './src/KeepAlive';
import { FEEDBACK, resultFeedback, tapFeedback } from './src/feedback';
import { playSound, SOUND, warmUpSounds } from './src/sound';
import { setMusic, Track } from './src/music';
import { climbNotes, resultSounds } from './src/reveal';
import { League } from './src/League';
import { leagueAbandon, LeagueResult, leagueResults, leagueRound, leagueStart, leagueSubmit, LeagueSubmit, markResultsSeen, useLeague } from './src/leagueClient';
import { CURRENT_NEWS, DEFAULT_META, HistoryEntry, LEAGUE_RUNS_PER_DAY, Meta } from './src/meta';
import { Paywall, PREMIUM_SHOWN } from './src/Paywall';
import { Profile } from './src/Profile';
import { Settings } from './src/Settings';
import { SignIn } from './src/SignIn';
import { Tab, TabBar } from './src/TabBar';
import { Tutorial } from './src/Tutorial';
import { WeeklyResults, WeekResult } from './src/WeeklyResults';
import { Workshop } from './src/Workshop';
import { WhatsNew } from './src/WhatsNew';
import { UpdateRequired } from './src/UpdateRequired';
import { needsStoreUpdate } from './src/updateGate';
import { fitBoard, MAX_WIDTH, useFit } from './src/layout';
import { COMING_SOON, ENDLESS, ENDLESS_LOCKED, ENDLESS_UNLIMITED, EndlessMode, FREE_FOR_TEST, GAME_GOAL, LEAGUE_NEEDS_PREMIUM, levelDef, NEXT_ROUND_STARS, LEVELS, nextOpenLevel, PALETTES, prevOpenLevel, survivalDef, tierDef, tierOf, tierOpen, TIERS, TierKey } from './src/levels';
import { randomSchemeIndex, schemesFor } from './src/palettes';
import { LOOK, PAINT, WOOD } from './src/theme';
import { BackIcon, Block, BulbIcon, Groove, Stars, Tray, type, WoodGrain } from './src/ui';

/** 'home' = the tab screens (Play, League, Workshop, Me); 'settings' sits on top of Me. */
type Phase = 'home' | 'memorize' | 'play' | 'result' | 'settings';
type Size = TierKey;
type Run =
  | { kind: 'level'; idx: number }
  | { kind: 'survival'; mode: EndlessMode; round: number }
  | { kind: 'tier'; key: Size }
  // preview: Rings tried out on this phone only (development builds); nothing is sent or saved.
  | { kind: 'daily'; day: string; preview?: boolean };

/** Decided once at start: this copy must be updated on Google Play first (src/updateGate.ts). */
const MUST_UPDATE = needsStoreUpdate();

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

function modeTitle(mode: EndlessMode) {
  if (mode === 'league') return 'League Run';
  return ENDLESS.find((e) => e.mode === mode)?.title ?? 'Endless';
}

/** A closed League week as the results ceremony shows it. */
function weekResultOf(r: LeagueResult): WeekResult {
  const entry: HistoryEntry = { week: r.week, rank: r.rankBefore, place: r.place ?? 0, size: r.size ?? 0, outcome: r.outcome ?? 'stay', crowns: r.crowns };
  return {
    entry,
    newRank: r.rankAfter,
    trophy: r.trophy ? { id: `league-w${r.week}`, week: r.week, place: r.trophy, rank: r.rankBefore, kind: 'weekly' } : null,
    title: r.title,
    top3: r.top3,
  };
}

function Game() {
  const [fontsLoaded] = useFonts({ Grandstander_500Medium, Grandstander_700Bold, Grandstander_800ExtraBold });
  const fit = useFit();
  const [phase, setPhase] = useState<Phase>('home');
  const [run, setRun] = useState<Run>({ kind: 'level', idx: 0 });
  const [round, setRound] = useState<Round | null>(null);
  const [gameId, setGameId] = useState(0);
  /**
   * Good rounds in a row of the same game (Classic board or level), for the check wave's climb:
   * each one starts the wave a note higher (src/reveal.ts, waveLift). `waveLiftNow` is this round's.
   */
  const goodRun = useRef<{ game: string; inARow: number }>({ game: '', inARow: 0 });
  const [waveLiftNow, setWaveLiftNow] = useState(0);
  /** Tile animation to play on this round's first board (only when going on from a result). */
  const [enterAnim, setEnterAnim] = useState<EnterKind | undefined>(undefined);
  const [turns, setTurns] = useState<number[]>([]);
  const [locked, setLocked] = useState<number[]>([]);
  /** Clues used in the current game (for scoring: any clue rules out three stars). */
  const [cluesUsedGame, setCluesUsedGame] = useState(0);
  const [memorizeStart, setMemorizeStart] = useState(0);
  const [now, setNow] = useState(0);
  /** Confetti for a perfect round: the game it was earned in (only that result screen shows it). */
  const [confettiGame, setConfettiGame] = useState(-1);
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
  const [endReason, setEndReason] = useState<'wrong' | 'left' | 'rejected' | 'offline' | null>(null);
  const [unlockAllSwitch, setUnlockAll] = useState(false);
  /** Testing switches count only where they are shown (src/testing.ts). */
  const unlockAll = TESTING && unlockAllSwitch;
  /** Classic boards: stars collected so far, and which color set the next game uses. */
  const [tierStars, setTierStars] = useState<Record<Size, number>>(EMPTY_SAVE.tierStars);
  const [tierPalette, setTierPalette] = useState<Record<Size, number>>(EMPTY_SAVE.tierPalette);
  /** Shapes/Twists: each level's color set for its next round (moves on only after a finished round). */
  const [levelScheme, setLevelScheme] = useState<Record<number, number>>({});
  /** Set after a classic game: the board it opened, if any. */
  const [justOpened, setJustOpened] = useState<Size | null>(null);
  /** Set after a Shapes/Twists round: the level (index) it opened, if any. */
  const [justOpenedLevel, setJustOpenedLevel] = useState<number | null>(null);
  /** Stars this round added to its game's collection (0 once all 50 are collected). */
  const [gained, setGained] = useState(0);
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
  /** The League Run being played: the server's run id (boards and checks come from the server). */
  const leagueAttempt = useRef<string | null>(null);
  /** Waiting for the server to start a run or hand out the next board. */
  const [leagueBusy, setLeagueBusy] = useState(false);
  /** The server's verdict on the last League round (null while it's checking). */
  const [leagueCheck, setLeagueCheck] = useState<{ ok: true; r: LeagueSubmit } | { ok: false; message: string } | null>(null);
  /** Closed League weeks not shown yet: the first one is on screen (WeeklyResults). */
  const [resultsQueue, setResultsQueue] = useState<LeagueResult[]>([]);
  /**
   * Tabs that have been built. They stay built (hidden) when you leave them, so switching back is
   * instant. Play is built first; the others are built in the background soon after start.
   */
  const [builtTabs, setBuiltTabs] = useState<Tab[]>(['play']);
  if (!builtTabs.includes(tab)) setBuiltTabs([...builtTabs, tab]); // shown = built, however it got there
  const showTab = setTab;
  const [paywallOpen, setPaywallOpen] = useState(false);
  /** "What's new" opened by hand (Settings → Help); it also opens by itself once after an update. */
  const [newsOpen, setNewsOpen] = useState(false);
  const [signInOpen, setSignInOpen] = useState(false);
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
      // League crowns are shown by the weekly results ceremony, not as a gift.
      const shown = gifts.filter((g) => g.source !== 'league_week');
      if (shown.length === 0) return;
      const shownStars = shown.reduce((s, g) => s + g.stars, 0);
      const shownCrowns = shown.reduce((s, g) => s + g.crowns, 0);
      const amount = [shownStars && `+${shownStars} stars`, shownCrowns && `+${shownCrowns} crowns`].filter(Boolean).join(' and ');
      const streakOnly = shown.every((g) => g.source === 'streak');
      playSound(streakOnly ? 'streak' : 'gift');
      setNotice(
        streakOnly
          ? { title: 'Streak reward!', line: `${amount} for 7 more days of Daily puzzles in a row. Keep it going!` }
          : { title: 'Your monthly gift', line: `${amount}. Thanks for being Premium Plus!` },
      );
    }, []),
  );
  const premium = (TESTING && testPremium) || !!account.ent?.premium;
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
    setLevelScheme(sv.levelScheme);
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
  // The color sets the next rounds start with, read when a round starts. A ref, because the Home
  // tab's buttons can hold an older copy of these functions (it skips re-rendering while hidden).
  const colorsRef = useRef({ levelScheme, tierPalette });
  useEffect(() => {
    colorsRef.current = { levelScheme, tierPalette };
  });
  const save: Save = { best, tierStars, tierPalette, levelScheme, survivalBest, starWallet, crowns, shields, owned, equipped, premium: testPremium, clueDay, endlessDay, meta };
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

  /** Email confirmed but no name chosen yet: the account isn't finished, so offer "Pick your name". */
  const needsName = account.connected && !!account.userId && !account.isGuest && !account.displayName;

  // ---- Daily allowances (reset at local midnight) ----
  const today = localDay();
  const plusActive = !!account.ent?.plus_active;
  const cluesLeft = (plusActive ? CLUES_PER_DAY.plus : premium ? CLUES_PER_DAY.premium : CLUES_PER_DAY.free) - (clueDay.day === today ? clueDay.used : 0);
  const endlessRunsLeft = premium || ENDLESS_UNLIMITED ? Infinity : Math.max(0, FREE_ENDLESS_RUNS - (endlessDay.day === today ? endlessDay.runs : 0));

  // ---- League (docs/league-backend-plan.md): the server keeps the board, the runs and the results ----
  const league = useLeague(account.connected ? account.userId : null);
  const leagueRunsLeft = league.board ? Math.max(0, LEAGUE_RUNS_PER_DAY - league.board.runsUsed) : 0;
  // The server decides who may play the League, so the League follows its Premium, not the
  // testing switch (with only the switch on, the server would refuse the run).
  // For the closed test the League is open to everyone signed in (LEAGUE_NEEDS_PREMIUM, src/levels.ts).
  const serverPremium = !!account.ent?.premium;
  const leagueAllowed = serverPremium || !LEAGUE_NEEDS_PREMIUM;
  const canPlayLeague = leagueAllowed && metaView.profile.signedIn && account.connected;
  // Your rank is kept by the server; this phone's copy (Me tab, history) follows it.
  const serverRank = league.board?.rank;
  if (serverRank && serverRank !== meta.league.rank) setMeta((m) => ({ ...m, league: { ...m.league, rank: serverRank } }));
  // Closed weeks you haven't seen: checked on start, after signing in, and when coming back to the app.
  const resultsFor = account.connected && account.userId && !account.isGuest ? account.userId : null;
  useEffect(() => {
    if (!resultsFor) return;
    let alive = true;
    const load = () =>
      leagueResults().then((list) => {
        if (alive && list.length) setResultsQueue((q) => (q.length ? q : list));
      });
    load();
    const sub = AppState.addEventListener('change', (st) => st === 'active' && load());
    return () => {
      alive = false;
      sub.remove();
    };
  }, [resultsFor]);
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

  // ---- Clock: ticks while memorizing (countdown, flash reveal). Endless play's total time is
  // drawn by RunClock, which ticks on its own so the whole screen isn't redrawn 10 times a second.
  useEffect(() => {
    if (phase !== 'memorize') return;
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [phase]);

  // ---- Endless is closed-book: leaving the app (e.g. to look at a screenshot) ends the run ----
  useEffect(() => {
    if (run.kind !== 'survival' || (phase !== 'memorize' && phase !== 'play')) return;
    const mode = run.mode;
    const cleared = run.round - 1;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') return;
      saveRecord(mode, cleared, runMs);
      endLeagueRun();
      setEndReason('left');
      setResults(null);
      setPhase('result');
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- saveRecord reads state set before the run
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
  // Music (src/music.ts): calm on the home screen and menus, its own track in puzzles, drums in Endless.
  const inGame = phase !== 'home' && phase !== 'settings';
  const musicTrack: Track | null = !loaded || !meta.settings.music ? null : !inGame ? 'chill' : run.kind === 'survival' ? 'drive' : 'focus';
  useEffect(() => setMusic(musicTrack), [musicTrack]);

  // Android back button / gesture. Open sheets close themselves first (src/Sheet.tsx). Settings and
  // other tabs step back; a game or the app itself asks "are you sure?" first.
  const [leaveAsk, setLeaveAsk] = useState<'app' | 'game' | null>(null);
  const onBack = useRef<() => boolean>(() => false);
  useEffect(() => {
    onBack.current = () => {
      if (leaveAsk) setLeaveAsk(null);
      else if (phase === 'settings') setPhase('home');
      else if (phase === 'result') goHome();
      else if (phase !== 'home') setLeaveAsk('game');
      else if (tab !== 'play') setTab('play');
      else setLeaveAsk('app');
      return true;
    };
  });
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => onBack.current());
    return () => sub.remove();
  }, []);
  // The last five seconds of looking: a soft tick for seconds 5 and 4, then a heartbeat for the last
  // three (twice a second in League Runs, where it counts). Echo times itself, so it has none.
  const lookKind = def?.kind;
  const leagueRun = run.kind === 'survival' && run.mode === 'league';
  const halfSecondsLeft = Math.max(0, Math.ceil((totalMs - elapsed) / 500));
  const beat = leagueRun && secondsLeft <= 3 ? halfSecondsLeft : secondsLeft;
  useEffect(() => {
    if (phase !== 'memorize' || lookKind === 'echo' || secondsLeft <= 0 || secondsLeft > 5) return;
    playSound(secondsLeft > 3 ? 'tick' : 'heartbeat');
  }, [phase, lookKind, secondsLeft, beat]);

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
  const echoOrder = round && def?.kind === 'echo' ? round.flashOrder : null;
  const echoActive = useMemo(() => echoOrder?.slice(0, echoStep), [echoOrder, echoStep]);

  // The board is memoized, so it gets handlers that never change and call the latest version.
  const handlers = useRef({ rotate, playAfterWave });
  useEffect(() => {
    handlers.current = { rotate, playAfterWave };
  });
  const onRotate = useCallback((i: number) => handlers.current.rotate(i), []);
  const onRevealEnd = useCallback(() => handlers.current.playAfterWave(), []);

  // ---- Actions ----
  /** Classic boards open by collecting stars on the board before (src/levels.ts, tierOpen). */
  const tierUnlocked = (key: Size) => unlockAll || tierOpen(key, tierStars);
  /** The biggest Classic board open (the home screen's main game). */
  const openTier = [...TIERS].reverse().find((t) => tierUnlocked(t.key)) ?? TIERS[0];
  /**
   * Shapes/Twists need Premium; then the first opens after a 4 by 4 win, the rest after the previous
   * playable level. Coming soon games (src/levels.ts) never open.
   */
  const isUnlocked = (i: number) => {
    if (COMING_SOON.has(LEVELS[i].id)) return false;
    // Opened for the closed test: open at once, no chain (src/levels.ts).
    if (FREE_FOR_TEST.has(LEVELS[i].id)) return true;
    const prev = prevOpenLevel(i);
    return unlockAll || (premium && (prev < 0 ? tierStars[4] >= 1 : (best[LEVELS[prev].id] ?? 0) >= 1));
  };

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
  /**
   * A Shape or Twist in its saved color set. Leaving and reopening keeps the same colors, so a hard
   * set can't be skipped; the set changes only after a finished round (collectLevelStars).
   */
  function levelInScheme(level: LevelDef) {
    return levelDef(level, colorsRef.current.levelScheme[level.id] ?? 0);
  }

  /**
   * A Shapes/Twists round adds its stars to the level's collection, up to GAME_GOAL (the wallet gets
   * the same). After that the level is for fun. The first star opens the next level.
   */
  function collectLevelStars(idx: number, s: number) {
    const id = LEVELS[idx].id;
    const before = best[id] ?? 0;
    const add = Math.max(0, Math.min(s, GAME_GOAL - before));
    // A good round (NEXT_ROUND_STARS or more) moves this level on to a different color set;
    // otherwise the player tries the same colors again.
    if (s >= NEXT_ROUND_STARS) {
      const count = schemesFor(LEVELS[idx].palette.length).length;
      setLevelScheme((m) => ({ ...m, [id]: randomSchemeIndex(m[id] ?? 0, Math.random, count) }));
    }
    setGained(add);
    setStarWallet((w) => w + add);
    setBest((b) => ({ ...b, [id]: before + add }));
    setJustOpenedLevel(before === 0 && add > 0 && nextOpenLevel(idx) >= 0 && !unlockAll ? nextOpenLevel(idx) : null);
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
      if (limited && ENDLESS_LOCKED) return; // locked for the closed test (src/levels.ts)
      if (limited && endlessRunsLeft <= 0) return;
      if (!premium && limited) setEndlessDay((e) => ({ day: today, runs: (e.day === today ? e.runs : 0) + 1 }));
      setRunMs(0);
    }
    setEndReason(null);
    startRound(survivalDef(n, mode), { kind: 'survival', mode, round: n });
  };

  function saveRecord(mode: EndlessMode, rounds: number, ms: number) {
    // League Runs are recorded by the server (docs/league-backend-plan.md); Cup runs aren't open yet.
    if (mode === 'league' || mode === 'cup' || mode === 'cupFinal') return;
    setSurvivalBest((b) => (betterRun({ rounds, ms }, b[mode]) ? { ...b, [mode]: { rounds, ms } } : b));
  }

  /** The League Run ended on this phone (left the app, went home): tell the server, rounds cleared still count. */
  function endLeagueRun() {
    const attempt = leagueAttempt.current;
    if (!attempt) return;
    leagueAttempt.current = null;
    leagueAbandon(attempt).then(() => league.refresh());
  }

  /** Start a League Run: the server checks Premium and the 3 runs a day, and hands out the first board. */
  async function startLeagueRun() {
    if (!canPlayLeague || leagueRunsLeft <= 0 || leagueBusy) return;
    setLeagueBusy(true);
    try {
      const s = await leagueStart();
      leagueAttempt.current = s.attempt;
      setRunMs(0);
      setEndReason(null);
      setLeagueCheck(null);
      startRound(s.def, { kind: 'survival', mode: 'league', round: 1 }, s.round);
    } catch (e) {
      setNotice({ title: 'League Run', line: (e as Error).message });
    } finally {
      setLeagueBusy(false);
      league.refresh();
    }
  }

  /** The next board of the League Run, from the server (it notes when it was shown). */
  async function nextLeagueRound(n: number) {
    const attempt = leagueAttempt.current;
    if (!attempt || leagueBusy) return;
    setLeagueBusy(true);
    try {
      const r = await leagueRound(attempt, n);
      setEndReason(null);
      setLeagueCheck(null);
      startRound(r.def, { kind: 'survival', mode: 'league', round: n }, r.round);
    } catch (e) {
      leagueAttempt.current = null;
      setNotice({ title: 'League Run', line: (e as Error).message });
    } finally {
      setLeagueBusy(false);
    }
  }

  /** Check a League round on the server. The board shows the phone's verdict at once; the server's wins. */
  function submitLeagueRound(n: number, roundTurns: number[], roundMs: number) {
    const attempt = leagueAttempt.current;
    if (!attempt) {
      setLeagueCheck({ ok: false, message: 'This run has ended.' });
      setEndReason('offline');
      return;
    }
    leagueSubmit(attempt, n, roundTurns, roundMs)
      .then((r) => {
        setResults(r.results);
        setRunMs(r.totalMs);
        if (!r.correct) {
          leagueAttempt.current = null;
          setEndReason(r.rejected ? 'rejected' : 'wrong');
        }
        setLeagueCheck({ ok: true, r });
        league.refresh();
      })
      .catch((e) => {
        leagueAttempt.current = null;
        setLeagueCheck({ ok: false, message: (e as Error).message });
        setEndReason('offline');
        league.refresh();
      });
  }

  /** A closed League week (or season) was shown: keep its trophy, title and history on this phone. */
  function closeResult() {
    const r = resultsQueue[0];
    if (!r) return;
    if (r.kind === 'week') {
      const w = weekResultOf(r);
      if (r.place === 1 && r.trophy) giveGoldBurst();
      setMeta((m) => ({
        ...m,
        league: { ...m.league, rank: r.rankAfter },
        trophies: w.trophy && !m.trophies.some((t) => t.id === w.trophy!.id) ? [...m.trophies, w.trophy] : m.trophies,
        titles: r.title && !m.titles.includes(r.title) ? [...m.titles, r.title] : m.titles,
        history: m.history.some((h) => h.week === r.week) ? m.history : [...m.history, w.entry],
      }));
    } else {
      const id = `league-s${r.season}`;
      setMeta((m) => ({
        ...m,
        league: { ...m.league, rank: r.rankAfter },
        trophies: m.trophies.some((t) => t.id === id) ? m.trophies : [...m.trophies, { id, week: r.week, place: 1, rank: r.rankBefore, kind: 'monthly' }],
      }));
    }
    markResultsSeen([r.id]);
    setResultsQueue((q) => q.slice(1));
    league.refresh();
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
    setLevelScheme(e.levelScheme);
    setSurvivalBest(e.survivalBest);
    setStarWallet(e.starWallet);
    setCrowns(e.crowns);
    setShields(e.shields);
    setOwned(e.owned);
    setEquipped(e.equipped);
    setPremium(e.premium);
    setClueDay(e.clueDay);
    setEndlessDay(e.endlessDay);
    // Like a fresh install, so no "What's new" afterwards either.
    setMeta((m) => (keepTutorial ? { ...e.meta, settings: m.settings, tutorialDone: true, newsSeen: CURRENT_NEWS } : { ...e.meta, newsSeen: CURRENT_NEWS }));
    setUnlockAll(false);
    setTab('play');
    setPhase('home');
  }
  const startTier = (key: Size) => startRound(tierDef(tierOf(key), colorsRef.current.tierPalette[key]), { kind: 'tier', key });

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

  /** Rings preview (development builds only): a local round, no server, no streak, nothing saved. */
  // Saved for later: nothing calls it while the preview link below is commented out.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  function startRingsPreview() {
    const day = utcDayString();
    startRound(ringsDef(day), { kind: 'daily', day, preview: true });
  }

  function startPlay() {
    // The pattern hides: a quiet whoosh (not in Echo, where the tiles go out one by one).
    if (phase === 'memorize' && def?.kind !== 'echo') playSound('whoosh');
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

  /** Which game a run is, for counting good rounds in a row (null: no check wave, e.g. Endless). */
  function climbGame(): string | null {
    if (run.kind === 'tier') return `tier-${run.key}`;
    if (run.kind === 'level') return `level-${run.idx}`;
    if (run.kind === 'daily') return 'daily';
    return null;
  }

  function check() {
    if (!round) return;
    const climb = climbGame();
    setWaveLiftNow(climb && goodRun.current.game === climb ? goodRun.current.inARow : 0);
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
        collectLevelStars(run.idx, s);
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
      collectLevelStars(run.idx, s);
    } else if (run.kind === 'daily' && run.preview) {
      setStars(scoreStars(round.def, correct, time, 0));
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
      const tier = tierOf(run.key);
      const before = tierStars[run.key];
      // Classic boards are collections too: stars count up to the goal, then it's for fun.
      const add = Math.max(0, Math.min(s, tier.goal - before));
      const after = before + add;
      setStars(s);
      setGained(add);
      setTierStars((t) => ({ ...t, [run.key]: after }));
      setStarWallet((w) => w + add);
      // A good round moves on to a random other color set for this board; otherwise the same colors again.
      if (s >= NEXT_ROUND_STARS) setTierPalette((p) => ({ ...p, [run.key]: randomSchemeIndex(p[run.key], Math.random, PALETTES.length) }));
      const next = TIERS[TIERS.indexOf(tier) + 1];
      // Only when this round opened it (not already open from an older save, not Coming soon).
      setJustOpened(next && !tierUnlocked(next.key) && tierOpen(next.key, { ...tierStars, [run.key]: after }) ? next.key : null);
    } else {
      // Endless: a round's rebuild time is added only when the round is cleared.
      const roundMs = Date.now() - playStart;
      if (run.mode === 'league') {
        // Shown now (same board as the server's); the server's check and time are what count.
        setLeagueCheck(null);
        if (correct !== res.length) setEndReason('wrong');
        else setRunMs(runMs + roundMs);
        submitLeagueRound(run.round, turns, roundMs);
      } else if (correct === res.length) {
        const sum = runMs + roundMs;
        setRunMs(sum);
        saveRecord(run.mode, run.round, sum);
      } else {
        saveRecord(run.mode, run.round - 1, runMs);
        setEndReason('wrong');
      }
      // A cleared round: two notes, a step higher each round, so the run climbs as it goes.
      if (correct === res.length) climbNotes(run.round).forEach((n) => setTimeout(() => playSound(n.name), 150 + n.after));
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
    if (run.kind === 'survival' && phase !== 'result') saveRecord(run.mode, run.round - 1, runMs);
    // League Runs go back to the League board (leaving ends the run on the server); everything else
    // to the tab you came from.
    if (run.kind === 'survival' && run.mode === 'league') {
      endLeagueRun();
      setTab('league');
    }
    setPhase('home');
  }

  if (!fontsLoaded || !loaded) return <View style={[styles.root, { backgroundColor: WOOD.birch }]} />;
  // A store copy too old to keep playing: only the way to Google Play (src/updateGate.ts).
  if (MUST_UPDATE) return <UpdateRequired />;

  /** League Run result: the server's verdict, your best this week and your place. */
  function leagueLine() {
    if (!leagueCheck) return 'Checking with the server…';
    if (!leagueCheck.ok) return `${leagueCheck.message} The rounds you cleared still count.`;
    if (leagueCheck.r.rejected) return "That round was faster than anyone can play, so it wasn't counted and the run ended.";
    const best = leagueCheck.r.best;
    if (!best.rounds) return 'Clear at least one round to get on the board.';
    const members = league.board?.members ?? [];
    const place = members.findIndex((m) => m.you) + 1;
    return `Your best this week: round ${best.rounds} in ${formatTime(best.ms)}${place ? `, place ${place} of ${members.length}` : ''}.`;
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
    if (stars === 3) setConfettiGame(gameId);
    // Count good rounds in a row of this game: the next wave starts a note higher (src/reveal.ts).
    const climb = climbGame();
    if (climb) {
      const same = goodRun.current.game === climb ? goodRun.current.inARow : 0;
      goodRun.current = { game: climb, inARow: stars >= NEXT_ROUND_STARS ? same + 1 : 0 };
    }
    resultSounds(correctCount, total, stars).forEach((s) => (s.after ? setTimeout(() => playSound(s.name), s.after) : playSound(s.name)));
  }
  const allCorrect = correctCount === total;
  // Classic, Shapes and Twists: new colors after a good round, otherwise the same ones again.
  const movedOn = stars >= NEXT_ROUND_STARS;
  const roundLabel = movedOn ? 'Next round' : 'Play again';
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
                // Rings preview: saved for the future (2026-12-06). Remove the // to try it again.
                // onPreview={__DEV__ ? startRingsPreview : undefined}
              />
            }
          />
          </TabPane>
        )}

        {builtTabs.includes('league') && (
          <TabPane active={phase === 'home' && tab === 'league'}>
          <League
            meta={metaView}
            premium={leagueAllowed}
            premiumOnThisPhoneOnly={premium && !leagueAllowed}
            connected={account.connected}
            league={league}
            runsLeft={leagueRunsLeft}
            busy={leagueBusy}
            onStartRun={startLeagueRun}
            onOpenPaywall={() => setPaywallOpen(true)}
            onOpenSignIn={() => setSignInOpen(true)}
            onIntroSeen={() => setMeta((m) => ({ ...m, league: { ...m.league, seenIntro: true } }))}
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
              } else setMeta((m) => ({ ...DEFAULT_META, settings: m.settings, tutorialDone: true, purchasedPremium: m.purchasedPremium, newsSeen: CURRENT_NEWS }));
            }}
            onOpenPaywall={() => setPaywallOpen(true)}
            onRestore={restorePurchases}
            onReplayTutorial={() => setMeta((m) => ({ ...m, tutorialDone: false }))}
            onShowNews={() => setNewsOpen(true)}
            onShowRules={() => {
              setTab('league');
              setPhase('home');
            }}
            testing={TESTING ? {
              unlockAll,
              onToggleUnlockAll: () => setUnlockAll((u) => !u),
              onTogglePremium: () => setPremium((v) => !v),
              onAddCrowns: () => setCrowns((c) => c + 50),
              onAddStars: () => setStarWallet((w) => w + 100),
              // Like a fresh install: sign out first (a new guest), then wipe this phone's save.
              onResetAll: async () => {
                if (account.connected) await account.signOut();
                resetAll();
              },
              onStoreEvent: account.connected
                ? (product, type, refund) =>
                    account.testPurchase(product, type, refund).catch((e) => setNotice({ title: 'Test event failed', line: String(e.message ?? e) }))
                : undefined,
            } : undefined}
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
                      ? `${def.tag}, ${Math.min(tierStars[run.key], tierOf(run.key).goal)} of ${tierOf(run.key).goal} stars`
                      : run.kind === 'daily'
                        ? run.preview
                          ? `${def.tag}, preview`
                          : `${def.tag}, one try today`
                        : `${def.scheme ? `${def.scheme} colors, ` : ''}${Math.min(best[def.id] ?? 0, GAME_GOAL)} of ${GAME_GOAL} stars`}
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
                      <RunClock base={runMs} since={playStart} />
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
                    onRotate={onRotate}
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
                {run.kind === 'daily' && run.preview ? (
                  <>
                    <Stars count={stars} size={40} />
                    <Text style={[type.display, styles.resultTitle]}>{allCorrect ? 'Solved!' : `${correctCount} of ${total} rings right`}</Text>
                    <Text style={[type.body, styles.resultLine]}>
                      {`Rings preview, ${playTime} ${playTime === 1 ? 'second' : 'seconds'}. Only on this phone: nothing is saved and the streak doesn't change.`}
                    </Text>
                  </>
                ) : run.kind === 'daily' ? (
                  <DailyResultView outcome={dailyOutcome} error={dailyError} stars={stars} correct={correctCount} total={total} />
                ) : run.kind === 'tier' ? (
                  <TierResult
                    tierKey={run.key}
                    stars={stars}
                    correct={correctCount}
                    total={total}
                    seconds={playTime}
                    hintsUsed={hintsUsed}
                    collected={tierStars[run.key]}
                    gained={gained}
                    nextColors={PALETTES[tierPalette[run.key]].name}
                    retry={!movedOn}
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
                      <Text style={[type.display, styles.resultTitle]}>{echoOutcome === 'done' ? 'Perfect echo' : stars > 0 ? 'Nice one' : 'Not quite'}</Text>
                      <Text style={[type.body, styles.resultLine]}>
                        {echoOutcome === 'done'
                          ? `All ${total} tiles in a row.`
                          : `You repeated ${echoStep - 1} of ${total} tiles.${stars === 0 ? ` Reach ${Math.ceil(total / 2)} to earn stars.` : ''}${stars > 0 && stars < 3 ? ` All ${total} for three stars.` : ''}`}
                      </Text>
                      <GameProgress title={def.title} collected={best[def.id] ?? 0} gained={gained} opened={justOpenedLevel === null ? null : LEVELS[justOpenedLevel].title} nextColors={null} retry={!movedOn} />
                    </>
                  )
                ) : run.kind === 'level' && def.kind === 'spot' ? (
                  <>
                    <Stars count={stars} size={40} />
                    <Text style={[type.display, styles.resultTitle]}>
                      {stars === 0 ? 'Not quite' : stars === 3 ? 'Sharp eyes' : 'Nice one'}
                    </Text>
                    <Text style={[type.body, styles.resultLine]}>
                      {`You found ${round.changed.filter((i) => marked.includes(i)).length} of ${round.changed.length} changed ${round.changed.length === 1 ? 'tile' : 'tiles'}`}
                      {marked.some((i) => !round.changed.includes(i)) ? ` and marked ${marked.filter((i) => !round.changed.includes(i)).length} that didn't change` : ''}
                      {` in ${playTime} ${playTime === 1 ? 'second' : 'seconds'}.`}
                      {stars === 0 ? ' Find every change with at most one slip to earn stars.' : ''}
                      {stars > 0 && stars < 3 ? ` For three stars: all right, under ${def.parSeconds} seconds.` : ''}
                    </Text>
                    <GameProgress title={def.title} collected={best[def.id] ?? 0} gained={gained} opened={justOpenedLevel === null ? null : LEVELS[justOpenedLevel].title} nextColors={null} retry={!movedOn} />
                  </>
                ) : run.kind === 'level' ? (
                  <>
                    <Stars count={stars} size={40} />
                    <Text style={[type.display, styles.resultTitle]}>
                      {stars === 0 ? 'Not quite' : stars === 3 ? 'Perfect' : 'Nice one'}
                    </Text>
                    <Text style={[type.body, styles.resultLine]}>
                      {correctCount} of {total} tiles right in {playTime} {playTime === 1 ? 'second' : 'seconds'}
                      {hintsUsed > 0 ? `, ${hintsUsed} ${hintsUsed === 1 ? 'hint' : 'hints'} used` : ''}.
                      {stars === 0 ? ' Get 3 out of 4 right to earn stars.' : ''}
                      {stars > 0 && stars < 3 ? ` For three stars: all right, no hints, under ${def.parSeconds} seconds.` : ''}
                    </Text>
                    <GameProgress title={def.title} collected={best[def.id] ?? 0} gained={gained} opened={justOpenedLevel === null ? null : LEVELS[justOpenedLevel].title} nextColors={null} retry={!movedOn} />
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
                        : `${endReason === 'left' ? 'You left the app, so the run ended. ' : ''}You cleared ${run.round - 1} ${run.round - 1 === 1 ? 'round' : 'rounds'} in that time. ${run.mode === 'league' ? leagueLine() : `Best: ${recordText(survivalBest[run.mode])}.`}`}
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
                    onRevealEnd={onRevealEnd}
                    waveLift={waveLiftNow}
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
                  {/* Classic, Shapes and Twists go on round after round; the back arrow leaves. */}
                  {(run.kind === 'daily' || run.kind === 'survival') && (
                    <Block paint="wood" label={run.kind === 'survival' && run.mode === 'league' ? 'Board' : 'Home'} onPress={goHome} />
                  )}
                  {run.kind === 'daily' && run.preview ? (
                    <Block paint="red" label="Try again" onPress={startRingsPreview} style={{ flex: 1 }} />
                  ) : run.kind === 'daily' ? (
                    <Block paint="red" label={`Play ${openTier.title}`} onPress={() => startTier(openTier.key)} style={{ flex: 1 }} />
                  ) : run.kind === 'tier' ? (
                    justOpened ? (
                      <>
                        <Block paint="wood" label={roundLabel} onPress={() => startTier(run.key)} style={{ flex: 1 }} />
                        <Block paint="red" label={`Play ${tierOf(justOpened).title}`} onPress={() => startTier(justOpened)} style={{ flex: 1 }} />
                      </>
                    ) : (
                      <Block paint="red" label={roundLabel} onPress={() => startTier(run.key)} style={{ flex: 1 }} />
                    )
                  ) : run.kind === 'level' && def.kind === 'echo' && echoOutcome === 'next' ? (
                    <Block paint="red" label="Next step" onPress={() => startEcho(run.idx, echoStep + 1, round)} style={{ flex: 1 }} />
                  ) : run.kind === 'level' ? (
                    justOpenedLevel !== null ? (
                      <>
                        <Block paint="wood" label={roundLabel} onPress={() => startLevel(run.idx)} style={{ flex: 1 }} />
                        <Block paint="red" label={`Play ${LEVELS[justOpenedLevel].title}`} onPress={() => startLevel(justOpenedLevel)} style={{ flex: 1 }} />
                      </>
                    ) : (
                      <Block paint="red" label={roundLabel} onPress={() => startLevel(run.idx)} style={{ flex: 1 }} />
                    )
                  ) : !endReason && run.mode === 'league' ? (
                    // The next board comes from the server, once it has checked this one.
                    <Block
                      paint="red"
                      label={!leagueCheck ? 'Checking…' : leagueBusy ? 'Loading…' : 'Next round'}
                      disabled={!leagueCheck || leagueBusy}
                      onPress={() => nextLeagueRound(run.round + 1)}
                      style={{ flex: 1 }}
                    />
                  ) : !endReason ? (
                    <Block paint="red" label="Next round" onPress={() => startSurvival(run.mode, run.round + 1)} style={{ flex: 1 }} />
                  ) : run.mode === 'league' ? (
                    <Block
                      paint="red"
                      label={leagueBusy ? 'Starting…' : leagueRunsLeft > 0 ? `Run again (${leagueRunsLeft} left today)` : 'No runs left today'}
                      disabled={leagueRunsLeft <= 0 || leagueBusy || !leagueCheck}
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
            {phase === 'result' && confettiGame === gameId && <Confetti key={gameId} />}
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
        visible={paywallOpen && PREMIUM_SHOWN}
        onClose={() => setPaywallOpen(false)}
        premium={premium}
        plusActive={!!account.ent?.plus_active}
        connected={account.connected}
        onBuy={buy}
        onRestore={restorePurchases}
      />
      <SignIn
        key={needsName ? 'finish' : 'start'}
        finishOnly={needsName}
        finishEmail={account.email}
        onStartOver={async () => {
          // A different email: leave this half-made account (a new guest takes its place).
          await account.signOut();
          resetAll(true);
        }}
        visible={signInOpen}
        onClose={() => setSignInOpen(false)}
        backend={account.connected ? account : undefined}
        onComplete={(r) => {
          if (!account.connected) setMeta((m) => ({ ...m, profile: { ...m.profile, signedIn: true, provider: r.provider, name: r.name, birthYear: r.birthYear } }));
          setPhase('home');
          showTab('me');
          // Say so, so signing in never looks like nothing happened. (An existing account comes
          // back with no name here; the account loads it.) Wait for the sign-in sheet to finish
          // closing first: phones won't open a new pop-up while another is still closing.
          setTimeout(
            () =>
              setNotice(
                r.name
                  ? { title: "You're signed in", line: `Welcome, ${r.name}! Your stars, items and League place are now saved to your account.` }
                  : { title: 'Welcome back!', line: "You're signed in. Your progress from this account is loading now." },
              ),
            450,
          );
        }}
      />
      <Sheet compact visible={!!notice} onClose={() => setNotice(null)} title={notice?.title ?? ''}>
        <Text style={[type.body, { fontSize: 16, lineHeight: 22, marginTop: 4 }]}>{notice?.line}</Text>
        <Block paint="red" label="OK" onPress={() => setNotice(null)} style={{ marginTop: 14 }} />
      </Sheet>
      {/* Android back: "are you sure?" before leaving a game or the app. */}
      <Sheet compact visible={!!leaveAsk} onClose={() => setLeaveAsk(null)} title={leaveAsk === 'app' ? 'Leave Twirly Tiles?' : 'Leave this game?'}>
        <Text style={[type.body, { fontSize: 16, lineHeight: 22, marginTop: 4 }]}>
          {leaveAsk === 'app'
            ? 'Your progress is saved. Come back any time.'
            : run.kind === 'survival'
              ? 'Your run ends here. The rounds you cleared still count.'
              : "This round won't count."}
        </Text>
        <Block paint="red" label={leaveAsk === 'app' ? 'Stay' : 'Keep playing'} onPress={() => setLeaveAsk(null)} style={{ marginTop: 14 }} />
        <Block
          paint="wood"
          label="Leave"
          onPress={() => {
            const what = leaveAsk;
            setLeaveAsk(null);
            if (what === 'app') BackHandler.exitApp();
            else goHome();
          }}
          style={{ marginTop: 10 }}
        />
      </Sheet>
      <WeeklyResults
        result={resultsQueue[0]?.kind === 'week' ? weekResultOf(resultsQueue[0]) : null}
        onWearTitle={(t) => setMeta((m) => ({ ...m, title: t }))}
        onClose={() => {
          closeResult();
          setTab('league');
          setPhase('home');
        }}
      />
      {/* The end of a season (every 4 weeks): the monthly trophy and the rank drop. */}
      <Sheet visible={resultsQueue[0]?.kind === 'season'} onClose={closeResult} title={`Season ${resultsQueue[0]?.season ?? ''} is over`}>
        {resultsQueue[0]?.kind === 'season' && (
          <View style={{ gap: 10, marginTop: 6 }}>
            <Text style={[type.body, { fontSize: 15, lineHeight: 22 }]}>
              {`Your monthly trophy is in ${resultsQueue[0].rankBefore}, the best rank you reached. A new season starts: everyone moves down one rank, so you're in ${resultsQueue[0].rankAfter} now. Climb again!`}
            </Text>
            <Block paint="red" label="See the new season" onPress={closeResult} />
          </View>
        )}
      </Sheet>
      {/* Once for players who had the app before this update (meta.ts, CURRENT_NEWS); on the home
          screen, after the tutorial and any other message. */}
      <WhatsNew
        visible={newsOpen || (meta.tutorialDone && meta.newsSeen !== CURRENT_NEWS && phase === 'home' && !notice && resultsQueue.length === 0)}
        onClose={() => {
          setNewsOpen(false);
          setMeta((m) => ({ ...m, newsSeen: CURRENT_NEWS }));
        }}
      />
      <Tutorial
        visible={!meta.tutorialDone}
        onDone={() => {
          // Finished or skipped: straight to the home screen (also when replayed from Settings).
          setMeta((m) => ({ ...m, tutorialDone: true }));
          setPhase('home');
          setTab('play');
        }}
      />
    </View>
  );
}

/** Result for a classic board: stars this game, progress toward the goal, what opened, next colors. */
function TierResult(p: {
  tierKey: Size;
  stars: number;
  correct: number;
  total: number;
  seconds: number;
  hintsUsed: number;
  collected: number;
  gained: number;
  nextColors: string;
  opened: Size | null;
  parSeconds: number;
  retry: boolean;
}) {
  const tier = tierOf(p.tierKey);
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
      <GameProgress
        title={tier.title}
        goal={tier.goal}
        collected={p.collected}
        gained={p.gained}
        opened={p.opened ? tierOf(p.opened).title : null}
        nextColors={p.nextColors}
        retry={p.retry}
      />
    </>
  );
}

/** Endless: the run's total time, ticking during play. */
function RunClock({ base, since }: { base: number; since: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, []);
  return <Text style={[type.display, styles.clock]}>{formatTime(base + Math.max(0, now - since))}</Text>;
}

/** A game's star collection after a round: "Flower: 23 of 50 stars", what opened, or "for fun". */
function GameProgress(p: { title: string; collected: number; gained: number; opened: string | null; nextColors: string | null; retry?: boolean; goal?: number }) {
  const goal = p.goal ?? GAME_GOAL;
  const shown = Math.min(p.collected, goal);
  const full = shown >= goal;
  return (
    <View style={styles.progress}>
      <View style={styles.progressHead}>
        <Text style={[type.bold, { fontSize: 15 }]}>
          {p.title}: {shown} of {goal} stars
        </Text>
        {p.gained > 0 && <Text style={[type.display, { fontSize: 15, color: PAINT.green.side }]}>+{p.gained}</Text>}
      </View>
      <Groove value={shown / goal} />
      {p.opened ? (
        <Text style={[type.display, styles.opened]}>{p.opened} is open!</Text>
      ) : full ? (
        <Text style={[type.body, { fontSize: 13, marginTop: 6 }]}>
          {p.gained > 0 ? 'All stars collected! From now on, play just for fun.' : 'All stars collected. Playing for fun.'}
        </Text>
      ) : p.retry ? (
        <Text style={[type.body, { fontSize: 13, marginTop: 6 }]}>Earn {NEXT_ROUND_STARS} stars to move on to new colors.</Text>
      ) : p.nextColors ? (
        <Text style={[type.body, { fontSize: 13, marginTop: 6 }]}>Next round uses {p.nextColors} colors.</Text>
      ) : null}
    </View>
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
