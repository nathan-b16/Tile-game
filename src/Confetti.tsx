import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { PAINT } from './theme';

const useNativeDriver = Platform.OS !== 'web';
const PER_SIDE = 34;
const COLORS = [PAINT.red.face, PAINT.yellow.face, PAINT.green.face, '#2361D3', '#FFFFFF', '#F28C28'];
/** Points along each piece's path. The motion between them is straight, so more = smoother. */
const STEPS = 28;

type Path = {
  w: number;
  h: number;
  round: boolean;
  color: string;
  delay: number;
  ms: number;
  input: number[];
  x: number[];
  y: number[];
  turn: string[];
  flip: number[];
  fade: number[];
};

/**
 * One piece fired from a top corner: it shoots up and inward, air slows it down, then it drifts
 * down at paper speed, swaying and flipping over as it falls.
 */
function firePiece(fromLeft: boolean, i: number, width: number, height: number): Path {
  const r = Math.random;
  const dir = fromLeft ? 1 : -1;
  const angle = ((15 + r() * 45) * Math.PI) / 180; // above the horizontal, toward the middle
  const speed = width * (0.9 + r() * 1.2); // px per second
  const vx0 = dir * speed * Math.cos(angle);
  const vy0 = -speed * Math.sin(angle) * 0.55; // a flatter arc, so the burst stays on screen
  const drag = 1.7 + r() * 0.8; // how fast the air slows it
  const fall = 170 + r() * 130; // paper's falling speed, px per second
  const swayAmp = 10 + r() * 22;
  const swayRate = 2.5 + r() * 3;
  const swayPhase = r() * Math.PI * 2;
  const spin = (r() < 0.5 ? -1 : 1) * (180 + r() * 540); // degrees per second
  const flipRate = 4 + r() * 8;
  const x0 = fromLeft ? -8 : width + 8;
  const y0 = height * 0.12;

  const yAt = (t: number) => y0 + fall * t + ((vy0 - fall) / drag) * (1 - Math.exp(-drag * t));
  // Long enough to leave the bottom of the screen (or 6 seconds at most).
  let total = 1;
  while (yAt(total) < height + 30 && total < 6) total += 0.1;

  const input: number[] = [];
  const x: number[] = [];
  const y: number[] = [];
  const turn: string[] = [];
  const flip: number[] = [];
  const fade: number[] = [];
  for (let k = 0; k <= STEPS; k++) {
    const p = k / STEPS;
    const t = p * total;
    const settle = 1 - Math.exp(-drag * t); // sway grows as the burst slows down
    input.push(p);
    x.push(x0 + (vx0 / drag) * settle + swayAmp * settle * Math.sin(swayRate * t + swayPhase));
    y.push(yAt(t));
    turn.push(`${spin * t}deg`);
    flip.push(Math.cos(flipRate * t));
    fade.push(p < 0.85 ? 1 : 1 - (p - 0.85) / 0.15);
  }
  const strip = r() < 0.35;
  return {
    w: strip ? 4 + r() * 2 : 7 + r() * 5,
    h: strip ? 12 + r() * 6 : 5 + r() * 4,
    round: !strip && r() < 0.2,
    color: COLORS[(i + (fromLeft ? 0 : 3)) % COLORS.length],
    // The two corners fire over about half a second, like a popper, not all at once.
    delay: r() * r() * 550,
    ms: total * 1000,
    input,
    x,
    y,
    turn,
    flip,
    fade,
  };
}

/**
 * Confetti for a perfect round, fired from the top-left and top-right corners. Plays once when it
 * appears (give it a new `key` to play again) and never blocks taps.
 */
export function Confetti() {
  const { width, height } = useWindowDimensions();
  const [pieces] = useState<Path[]>(() =>
    Array.from({ length: PER_SIDE * 2 }, (_, i) => firePiece(i % 2 === 0, i, width, height)),
  );
  const [progress] = useState(() => pieces.map(() => new Animated.Value(0)));

  useEffect(() => {
    const all = Animated.parallel(
      progress.map((v, i) =>
        // Linear: the path's own points already carry the speeding up and slowing down.
        Animated.timing(v, { toValue: 1, duration: pieces[i].ms, delay: pieces[i].delay, easing: Easing.linear, useNativeDriver }),
      ),
    );
    all.start();
    return () => all.stop();
  }, [progress, pieces]);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {pieces.map((p, i) => {
        const v = progress[i];
        const along = <T extends number | string>(out: T[]) => v.interpolate({ inputRange: p.input, outputRange: out as number[] });
        return (
          <Animated.View
            key={i}
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: p.w,
              height: p.h,
              borderRadius: p.round ? p.w / 2 : 1.5,
              backgroundColor: p.color,
              opacity: along(p.fade),
              transform: [
                { translateX: along(p.x) },
                { translateY: along(p.y) },
                { rotate: along(p.turn) },
                // Paper turning over: it gets thin, then shows its other side.
                { scaleY: along(p.flip) },
              ],
            }}
          />
        );
      })}
    </View>
  );
}
