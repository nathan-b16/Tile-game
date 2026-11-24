import {
  Grandstander_500Medium,
  Grandstander_700Bold,
  Grandstander_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/grandstander';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Board } from './src/Board';
import { betterRun, checkBoard, createRound, formatTime, LevelDef, norm, Round, RunRecord, scoreStars, sidesOf, tileCount } from './src/game';
import { Home } from './src/Home';
import { fitBoard, MAX_WIDTH, useFit } from './src/layout';
import { ENDLESS, EndlessMode, LEVELS, PALETTES, survivalDef, tierDef, TIERS } from './src/levels';
import { INK, PAINT, WOOD } from './src/theme';
import { BackIcon, Block, BulbIcon, Groove, Stars, Tray, type, WoodGrain } from './src/ui';

type Phase = 'home' | 'memorize' | 'play' | 'result';
type Size = 3 | 4 | 5;
type Run = { kind: 'level'; idx: number } | { kind: 'survival'; mode: EndlessMode; round: number } | { kind: 'tier'; size: Size };

const tierOf = (size: Size) => TIERS.find((t) => t.size === size)!;
const prevTier = (size: Size) => TIERS[TIERS.findIndex((t) => t.size === size) - 1];

const TWIST = { mirror: 'flipped left to right', turn: 'turned a quarter to the right' } as const;
const recordText = (r: RunRecord) => (r.rounds ? `round ${r.rounds} in ${formatTime(r.ms)}` : 'none yet');
const boardText = (d: LevelDef) => (d.shape === 'hex' ? 'honeycomb board' : `${d.rows[0]} by ${d.rows.length} board`);

export default function App() {
  return (
    <SafeAreaProvider>
      <Game />
    </SafeAreaProvider>
  );
}

function Game() {
  const [fontsLoaded] = useFonts({ Grandstander_500Medium, Grandstander_700Bold, Grandstander_800ExtraBold });
  const fit = useFit();
  const [phase, setPhase] = useState<Phase>('home');
  const [run, setRun] = useState<Run>({ kind: 'level', idx: 0 });
  const [round, setRound] = useState<Round | null>(null);
  const [gameId, setGameId] = useState(0);
  const [turns, setTurns] = useState<number[]>([]);
  const [locked, setLocked] = useState<number[]>([]);
  const [hintsLeft, setHintsLeft] = useState(0);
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
      setEndReason('left');
      setResults(null);
      setPhase('result');
    });
    return () => sub.remove();
  }, [run, phase, runMs]);

  const totalMs = (def?.seconds ?? 0) * 1000;
  const elapsed = now - memorizeStart;
  const secondsLeft = Math.max(0, Math.ceil((totalMs - elapsed) / 1000));

  useEffect(() => {
    if (phase === 'memorize' && elapsed >= totalMs) startPlay();
  }, [phase, elapsed, totalMs]);

  let litIndex: number | null = null;
  let flashStep = 0;
  if (round && def?.reveal === 'flash') {
    const count = tileCount(def);
    flashStep = Math.min(count - 1, Math.floor(elapsed / (totalMs / count)));
    litIndex = round.flashOrder[flashStep];
  }

  // ---- Actions ----
  /** Classic boards open by collecting stars on the size before. */
  const tierUnlocked = (size: Size) => {
    const prev = prevTier(size);
    return unlockAll || !prev || tierStars[prev.size] >= prev.goal;
  };
  /** Shapes/Twists: Honeycomb opens after winning a 4 by 4 game; the rest after the previous level. */
  const isUnlocked = (i: number) =>
    unlockAll || (i === 0 ? tierStars[4] >= 1 : (best[LEVELS[i - 1].id] ?? 0) >= 1);

  function startRound(d: LevelDef, r: Run) {
    const rd = createRound(d);
    const t = Date.now();
    setRun(r);
    setRound(rd);
    setTurns(rd.start);
    setLocked([]);
    setHintsLeft(d.hints);
    setResults(null);
    setMemorizeStart(t);
    setNow(t);
    setGameId((g) => g + 1);
    setPhase('memorize');
  }

  const startLevel = (idx: number) => startRound(LEVELS[idx], { kind: 'level', idx });
  const startSurvival = (mode: EndlessMode, n = 1) => {
    if (n === 1) setRunMs(0);
    setEndReason(null);
    startRound(survivalDef(n, mode), { kind: 'survival', mode, round: n });
  };

  function saveRecord(mode: EndlessMode, rounds: number, ms: number) {
    setSurvivalBest((b) => (betterRun({ rounds, ms }, b[mode]) ? { ...b, [mode]: { rounds, ms } } : b));
  }
  const startTier = (size: Size) => startRound(tierDef(tierOf(size), tierPalette[size]), { kind: 'tier', size });

  function startPlay() {
    setPlayStart(Date.now());
    setPhase('play');
  }

  function rotate(i: number) {
    setTurns((t) => t.map((v, j) => (j === i ? v + 1 : v)));
  }

  /** Hint: solve one random tile, preferring a wrong one, and lock it so it can't be undone. */
  function giveHint() {
    if (!round || hintsLeft <= 0) return;
    const sides = sidesOf(round.def);
    const open = turns.map((_, i) => i).filter((i) => !locked.includes(i));
    if (open.length === 0) return;
    const wrong = open.filter((i) => norm(turns[i], sides) !== round.target[i]);
    const pool = wrong.length ? wrong : open;
    const i = pool[Math.floor(Math.random() * pool.length)];
    const steps = norm(round.target[i] - turns[i], sides); // always turn forward (clockwise)
    setTurns((t) => t.map((v, j) => (j === i ? v + steps : v)));
    setLocked((l) => [...l, i]);
    setHintsLeft((h) => h - 1);
  }

  function check() {
    if (!round) return;
    const res = checkBoard(round, turns);
    const correct = res.filter(Boolean).length;
    const time = Math.round((Date.now() - playStart) / 1000);
    setResults(res);
    setPlayTime(time);
    if (run.kind === 'level') {
      const s = scoreStars(round.def, correct, time, round.def.hints - hintsLeft);
      setStars(s);
      setBest((b) => ({ ...b, [round.def.id]: Math.max(b[round.def.id] ?? 0, s) }));
    } else if (run.kind === 'tier') {
      const s = scoreStars(round.def, correct, time, round.def.hints - hintsLeft);
      const tier = tierOf(run.size);
      const before = tierStars[run.size];
      const after = before + s;
      setStars(s);
      setTierStars((t) => ({ ...t, [run.size]: after }));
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
        setEndReason('wrong');
      }
    }
    setPhase('result');
  }

  function goHome() {
    if (run.kind === 'survival' && phase !== 'result') saveRecord(run.mode, run.round - 1, runMs);
    setPhase('home');
  }

  if (!fontsLoaded) return <View style={styles.root} />;

  // ---- Screens ----
  const correctCount = results?.filter(Boolean).length ?? 0;
  const total = def ? tileCount(def) : 0;
  const allCorrect = correctCount === total;
  const hintsUsed = def ? def.hints - hintsLeft : 0;

  return (
    <View style={styles.root}>
      <WoodGrain />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.column}>
        <StatusBar style="dark" />

        {phase === 'home' && (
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
          />
        )}

        {round && def && phase !== 'home' && (
          <View style={{ flex: 1 }}>
            {/* Header */}
            <View style={styles.header}>
              <Pressable onPress={goHome} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Back to home" hitSlop={8}>
                <BackIcon />
              </Pressable>
              <View style={{ alignItems: 'center' }}>
                <Text style={[type.display, { fontSize: 20 }]}>{run.kind === 'survival' ? ENDLESS.find((e) => e.mode === run.mode)!.title : def.title}</Text>
                <Text style={[type.body, { fontSize: 13 }]}>
                  {run.kind === 'survival'
                    ? `Round ${run.round}, total ${formatTime(runMs)}`
                    : run.kind === 'tier'
                      ? `${def.tag}, ${Math.min(tierStars[run.size], tierOf(run.size).goal)} of ${tierOf(run.size).goal} stars`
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
                      {def.reveal === 'flash' ? 'Watch each tile' : 'Remember this'}
                    </Text>
                    <Text style={[type.body, styles.subInstruction]}>
                      {def.transform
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
                <Tray shape={def.shape} rows={def.rows} boardWidth={boardSize}>
                  <Board
                    def={def}
                    tiles={round.pattern.tiles}
                    turns={round.pattern.turns}
                    width={boardSize}
                    keyPrefix={`${gameId}-p`}
                    disabled
                    litIndex={litIndex}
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
                      {def.transform ? `Now build it ${def.transform === 'mirror' ? 'flipped' : 'turned'}` : 'Now build it'}
                    </Text>
                    <Text style={[type.body, styles.subInstruction]}>
                      {run.kind === 'survival' ? 'Tap a tile to turn it. One wrong tile ends the run.' : 'Tap a tile to turn it.'}
                    </Text>
                  </View>
                  {endless && (
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={[type.body, { fontSize: 12 }]}>Total time</Text>
                      <Text style={[type.display, styles.clock]}>{formatTime(runMs + Math.max(0, now - playStart))}</Text>
                    </View>
                  )}
                </View>
                <Tray shape={def.shape} rows={def.rows} boardWidth={boardSize}>
                  <Board
                    def={def}
                    tiles={round.tiles}
                    turns={turns}
                    width={boardSize}
                    keyPrefix={`${gameId}-b`}
                    onRotate={rotate}
                    locked={locked}
                  />
                </Tray>
                <View style={[styles.actionRow, { width: boardSize + 30 }]}>
                  {def.hints > 0 && (
                    <Block
                      paint="yellow"
                      icon={<BulbIcon size={22} />}
                      label={`${hintsLeft}`}
                      disabled={hintsLeft <= 0}
                      onPress={giveHint}
                    />
                  )}
                  <Block paint="red" label="Check" onPress={check} style={{ flex: 1 }} />
                </View>
              </View>
            )}

            {phase === 'result' && (
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.resultBody}>
                {run.kind === 'tier' ? (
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
                        : `${endReason === 'left' ? 'You left the app, so the run ended. ' : ''}You cleared ${run.round - 1} ${run.round - 1 === 1 ? 'round' : 'rounds'} in that time. Best: ${recordText(survivalBest[run.mode])}.`}
                    </Text>
                  </>
                )}

                {endReason !== 'left' && (
                <Tray shape={def.shape} rows={def.rows} boardWidth={boardSize} style={{ marginTop: 16 }}>
                  <Board
                    def={def}
                    tiles={round.tiles}
                    turns={turns}
                    width={boardSize}
                    keyPrefix={`${gameId}-b`}
                    disabled
                    results={results}
                    locked={locked}
                  />
                </Tray>
                )}

                {!allCorrect && !(endless && endReason === 'left') && (
                  <View style={styles.answer}>
                    <Text style={[type.bold, { fontSize: 15 }]}>The answer</Text>
                    <Tray pad={5} shape={def.shape} rows={def.rows} boardWidth={boardSize * 0.42} style={{ marginTop: 6 }}>
                      <Board
                        def={def}
                        tiles={round.tiles}
                        turns={round.target}
                        width={boardSize * 0.42}
                        keyPrefix={`${gameId}-a`}
                        disabled
                      />
                    </Tray>
                  </View>
                )}

                <View style={[styles.actionRow, { width: boardSize + 30 }]}>
                  <Block paint="wood" label="Home" onPress={goHome} />
                  {run.kind === 'tier' ? (
                    justOpened ? (
                      <>
                        <Block paint="wood" label="Again" onPress={() => startTier(run.size)} />
                        <Block paint="red" label={`Play ${tierOf(justOpened).title}`} onPress={() => startTier(justOpened)} style={{ flex: 1 }} />
                      </>
                    ) : (
                      <Block paint="red" label="Play again" onPress={() => startTier(run.size)} style={{ flex: 1 }} />
                    )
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
                  ) : (
                    <Block paint="red" label="Start a new run" onPress={() => startSurvival(run.mode, 1)} style={{ flex: 1 }} />
                  )}
                </View>
              </ScrollView>
            )}
          </View>
        )}
        </View>
      </SafeAreaView>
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
  root: { flex: 1, backgroundColor: WOOD.birch },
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
  clock: { fontSize: 30, lineHeight: 36, color: INK.main, fontVariant: ['tabular-nums'] },
  bigClock: { fontSize: 44, lineHeight: 50, color: INK.main, marginTop: 4, fontVariant: ['tabular-nums'] },
  countdown: { fontSize: 56, lineHeight: 60, color: INK.main, minWidth: 64, textAlign: 'right' },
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
