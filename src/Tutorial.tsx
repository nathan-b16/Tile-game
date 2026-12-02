import { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { Board } from './Board';
import { checkBoard, createRound, LevelDef } from './game';
import { MAX_WIDTH } from './layout';
import { PAINT, WOOD } from './theme';
import { Block, Tray, type, WoodGrain } from './ui';

const DEF: LevelDef = {
  id: -1,
  title: 'Tutorial',
  shape: 'square',
  rows: [2, 2],
  palette: ['red', 'blue', 'yellow', 'green'],
  seconds: 5,
  reveal: 'all',
  pattern: 'random',
  hints: 0,
  parSeconds: 0,
};

type Step = 'hello' | 'look' | 'build' | 'done';

/** First-launch tutorial (about 30 seconds): look at a 2×2 board, rebuild it, check. */
export function Tutorial({ visible, onDone }: { visible: boolean; onDone: () => void }) {
  const [step, setStep] = useState<Step>('hello');
  const [round, setRound] = useState(() => createRound(DEF));
  const [turns, setTurns] = useState<number[]>(round.start);
  const [left, setLeft] = useState(5);
  const [wrong, setWrong] = useState(false);
  const [id, setId] = useState(0);

  useEffect(() => {
    if (step !== 'look') return;
    // Count down once a second; after the last second, move on to building.
    const t = setTimeout(() => (left <= 1 ? setStep('build') : setLeft((l) => l - 1)), 1000);
    return () => clearTimeout(t);
  }, [step, left]);

  const again = () => {
    const r = createRound(DEF);
    setRound(r);
    setTurns(r.start);
    setLeft(5);
    setWrong(false);
    setId((n) => n + 1);
    setStep('look');
  };

  return (
    <Modal visible={visible} animationType="fade" statusBarTranslucent onRequestClose={onDone}>
      <View style={[styles.root, { backgroundColor: WOOD.birch }]}>
        <WoodGrain />
        <View style={styles.body}>
          {step === 'hello' && (
            <>
              <Text style={[type.display, styles.big]}>Welcome to Twirly Tiles</Text>
              <Text style={[type.body, styles.line]}>A pattern shows for a few seconds. Then you turn the tiles to build it again from memory.</Text>
              <Block paint="red" size="lg" label="Show me" onPress={again} style={styles.btn} />
            </>
          )}

          {step === 'look' && (
            <>
              <Text style={[type.display, styles.big]}>Remember this</Text>
              <Text style={[type.display, styles.count]}>{left}</Text>
              <Tray>
                <Board def={DEF} tiles={round.pattern.tiles} turns={round.pattern.turns} width={180} keyPrefix={`t${id}p`} disabled />
              </Tray>
            </>
          )}

          {step === 'build' && (
            <>
              <Text style={[type.display, styles.big]}>Now build it</Text>
              <Text style={[type.body, styles.line]}>
                {wrong ? "Not quite. Look at the pattern again, or skip and start playing." : 'Tap a tile to turn it a quarter. Then tap Check.'}
              </Text>
              <Tray style={{ marginTop: 14 }}>
                <Board
                  def={DEF}
                  tiles={round.tiles}
                  turns={turns}
                  width={180}
                  keyPrefix={`t${id}b`}
                  disabled={wrong}
                  onRotate={(i) => setTurns((t) => t.map((v, j) => (j === i ? v + 1 : v)))}
                />
              </Tray>
              {/* After a wrong check the red button becomes Skip, straight to the home screen. */}
              <Block
                paint="red"
                size="lg"
                label={wrong ? 'Skip' : 'Check'}
                onPress={wrong ? onDone : () => (checkBoard(round, turns).every(Boolean) ? setStep('done') : setWrong(true))}
                style={styles.btn}
              />
              {wrong && <Block paint="wood" label="Show the pattern again" onPress={again} style={{ marginTop: 10, alignSelf: 'stretch' }} />}
            </>
          )}

          {step === 'done' && (
            <>
              <Text style={[type.display, styles.big, { color: PAINT.green.side }]}>You got it!</Text>
              <Text style={[type.body, styles.line]}>{"That's the whole game. Boards get bigger, shapes get stranger, and time gets shorter. Have fun!"}</Text>
              <Block paint="red" size="lg" label="Start playing" onPress={onDone} style={styles.btn} />
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  body: { flex: 1, padding: 28, alignItems: 'center', justifyContent: 'center', width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
  big: { fontSize: 30, lineHeight: 36, textAlign: 'center' },
  line: { fontSize: 16, lineHeight: 23, textAlign: 'center', marginTop: 10 },
  count: { fontSize: 48, marginVertical: 10 },
  btn: { marginTop: 24, alignSelf: 'stretch' },
});
