import { memo, ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Polygon } from 'react-native-svg';
import { ColorName, COLORS, Shape } from './game';
import { tileHeight } from './layout';
import { CHECK_MS } from './reveal';
import { playSound } from './sound';
import type { SoundName } from './soundNames';
import { SymbolMark } from './SymbolMark';
import { inkFor, polygonSpot, Spot, squareSpots, symbolFor } from './symbols';

export type Badge = { color: string; content: ReactNode };

type Props = {
  shape: Shape;
  colors: ColorName[];
  /** Total turns (keeps increasing so the animation always spins clockwise). */
  turns: number;
  /** Tile width; height is derived from the shape. */
  width: number;
  x: number;
  y: number;
  onPress?: () => void;
  disabled?: boolean;
  /** Draw as a blank grey tile (used by the flash reveal). */
  hidden?: boolean;
  /** Colored outline, e.g. green/red after checking or gold for a hinted tile. */
  outline?: string;
  badge?: Badge;
  /** Triangles only: point-down instead of point-up. */
  down?: boolean;
  /** Tile animation (Workshop) played when the tile first appears. Leave out for none. */
  enterKind?: EnterKind;
  /** Milliseconds before this tile's animation starts (makes the wave across the board). */
  enterDelay?: number;
  /**
   * Check reveal: after this delay the ✓/✗ badge and outline pop in, and the tile hops (right)
   * or shakes (wrong). Leave out to show the result at once (Endless).
   */
  check?: {
    ok: boolean;
    delay: number;
    /** Played the moment this tile's hop or shake starts, so sound and motion stay together. */
    sound?: SoundName;
    /** Called when this tile's reveal has finished (the board uses it on the last tile). */
    onDone?: () => void;
  };
  /** Tile symbols: color name → shape number (symbolIndexMap). Leave out for plain colors. */
  symbols?: Record<string, number>;
  /** Rings only: this ring's inner and outer radius, as parts of the board's radius (ringBand). */
  band?: { inner: number; outer: number };
};

/** Spinning quarters: the space between the two squares of a block, as a part of the block. */
const QUAD_GAP = 0.035;

/** A full ring between radius r1 and r2 around (c, c), for an even-odd filled Path. */
function annulus(c: number, r1: number, r2: number) {
  const circle = (r: number) => `M${c - r},${c} a${r},${r} 0 1,0 ${2 * r},0 a${r},${r} 0 1,0 ${-2 * r},0 Z`;
  return `${circle(r2)} ${circle(r1)}`;
}

/** Slice k of n of a ring, clockwise from the top (slice 0 is centered on the top). */
function ringSlice(c: number, r1: number, r2: number, k: number, n: number) {
  const a0 = ((-90 - 180 / n + (360 / n) * k) * Math.PI) / 180;
  const a1 = a0 + (2 * Math.PI) / n;
  const p = (r: number, a: number) => `${c + r * Math.cos(a)},${c + r * Math.sin(a)}`;
  return `M${p(r2, a0)} A${r2},${r2} 0 0,1 ${p(r2, a1)} L${p(r1, a1)} A${r1},${r1} 0 0,0 ${p(r1, a0)} Z`;
}

export { CHECK_MS }; // how long one tile's check reveal takes (src/reveal.ts)

/**
 * Tile animations, played when the next puzzle's board appears:
 * flip = turns over from a bare-wood back, spin = spins in from nothing,
 * tumble = drops in from above with a bounce, gold = pops up in a gold sparkle.
 */
export type EnterKind = 'flip' | 'spin' | 'tumble' | 'gold';

/** How long one tile's animation takes. */
export const ENTER_MS: Record<EnterKind, number> = { flip: 460, spin: 520, tumble: 650, gold: 620 };

const ENTER_EASING: Record<EnterKind, (t: number) => number> = {
  flip: Easing.inOut(Easing.quad),
  spin: Easing.out(Easing.back(1.3)),
  tumble: Easing.bounce,
  gold: Easing.out(Easing.quad),
};

const GOLD = '#E8B931';

const useNativeDriver = Platform.OS !== 'web';
/** Unpainted wood — what a tile looks like while hidden in the flash reveal. */
const HIDDEN = '#C9995A';

/** Triangles are drawn slightly smaller than their box so the tray groove shows between them. */
export const TRI_SCALE = 0.92;

/** Corners of a regular polygon, clockwise from angle a0 (degrees, 0 = right, 90 = down). */
function polyPoints(n: number, cx: number, cy: number, r: number, a0: number) {
  return Array.from({ length: n }, (_, k) => {
    const a = ((a0 + (360 / n) * k) * Math.PI) / 180;
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  });
}

/** Outline of a hexagon or triangle tile inside its w×h box. */
function shapePoints(shape: Shape, w: number, h: number, inset = 0, down = false) {
  if (shape === 'tri') return polyPoints(3, w / 2, h / 2, (w / 2) * TRI_SCALE - inset, down ? 90 : -90);
  return polyPoints(6, w / 2, h / 2, h / 2 - inset, -90);
}

const toStr = (pts: { x: number; y: number }[]) => pts.map((p) => `${p.x},${p.y}`).join(' ');

function TileView({ shape, colors, turns, width, x, y, onPress, disabled, hidden, outline, badge, down, enterKind, enterDelay = 0, check, symbols, band }: Props) {
  // Rings: the box is the whole board; this ring runs from r1 to r2 around its middle.
  const isRing = shape === 'ring';
  const rc = width / 2;
  const r1 = (band?.inner ?? 0) * rc;
  const r2 = (band?.outer ?? 1) * rc;
  const [anim] = useState(() => new Animated.Value(turns));
  const [flash] = useState(() => new Animated.Value(hidden ? 0 : 1));
  // Entrance animation: 0 = not yet in, 1 = settled. Without one the tile starts settled.
  const [enter] = useState(() => new Animated.Value(enterKind ? 0 : 1));
  // Check reveal: 0 = result not shown yet, 1 = shown.
  const [chk] = useState(() => new Animated.Value(check ? 0 : 1));
  // Spinning quarters: four squares in one block, which turns a quarter at a time.
  const isQuad = shape === 'quad';
  const squareLike = shape === 'square' || isQuad;
  const sides = isQuad ? 4 : colors.length;
  const height = tileHeight(shape, width);
  const q = (width * (1 - QUAD_GAP)) / 2; // one square of a block
  const quadSpot = (k: number) => ({ left: k === 1 || k === 2 ? width - q : 0, top: k >= 2 ? width - q : 0 });
  const checkDelay = check?.delay;
  // The latest sound/callback, read when the reveal starts and ends (re-renders don't restart it).
  const checkRef = useRef(check);
  useEffect(() => {
    checkRef.current = check;
  });

  useEffect(() => {
    if (checkDelay === undefined) return;
    // Wait, then start the sound and the hop/shake in the same moment. (Separate timers for the
    // sounds drifted behind the animation when the phone was busy drawing the result screen.)
    let reveal: Animated.CompositeAnimation | null = null;
    let stopped = false;
    const wait = Animated.delay(checkDelay);
    wait.start(({ finished }) => {
      if (!finished || stopped) return;
      const c = checkRef.current;
      if (c?.sound) playSound(c.sound);
      reveal = Animated.timing(chk, { toValue: 1, duration: CHECK_MS, easing: Easing.linear, useNativeDriver });
      reveal.start((r) => r.finished && !stopped && checkRef.current?.onDone?.());
    });
    return () => {
      stopped = true;
      wait.stop();
      reveal?.stop();
    };
  }, [checkDelay, chk]);

  useEffect(() => {
    if (!enterKind) return;
    const a = Animated.timing(enter, { toValue: 1, duration: ENTER_MS[enterKind], delay: enterDelay, easing: ENTER_EASING[enterKind], useNativeDriver });
    a.start();
    return () => a.stop();
  }, [enterKind, enterDelay, enter]);

  useEffect(() => {
    Animated.timing(anim, {
      toValue: turns,
      duration: 220,
      easing: Easing.out(Easing.back(1.6)),
      useNativeDriver,
    }).start();
  }, [turns, anim]);

  // Fade the colors in/out when a tile is revealed or hidden.
  useEffect(() => {
    Animated.timing(flash, { toValue: hidden ? 0 : 1, duration: 180, useNativeDriver }).start();
  }, [hidden, flash]);

  const rotate = anim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', `${360 / sides}deg`],
    extrapolate: 'extend',
  });

  const dot = width * 0.16;
  // A ring's badge sits on the ring at the top, so it must fit across the ring.
  const badgeSize = isRing ? Math.min(26, (r2 - r1) * 0.9) : Math.min(26, width * 0.38);
  const badgeTop = isRing ? rc - (r1 + r2) / 2 - badgeSize / 2 : height / 2 - badgeSize / 2;

  // Tile symbols: one shape per color wedge, drawn inside the turning part so it turns with the color.
  // Tiny tiles (like the answer board) skip them: they would only be a smudge.
  const symbolMarks =
    symbols && Math.min(width, height) >= 22
      ? (() => {
          const center = { x: width / 2, y: height / 2 };
          let spots: Spot[];
          if (isRing) {
            // The middle of each slice, halfway across the ring.
            const rm = (r1 + r2) / 2;
            spots = colors.map((_, k) => {
              const deg = (360 / colors.length) * k;
              const a = ((deg - 90) * Math.PI) / 180;
              return { x: rc + rm * Math.cos(a), y: rc + rm * Math.sin(a), angle: deg };
            });
            const r = Math.max(3, (r2 - r1) * 0.26);
            return spots.map((spot, k) => {
              const ink = inkFor(COLORS[colors[k]]);
              return <SymbolMark key={k} kind={symbolFor(symbols[colors[k]] ?? k)} spot={spot} r={r} fill={ink.fill} stroke={ink.stroke} />;
            });
          } else if (shape === 'square') spots = squareSpots(width);
          else if (shape === 'hex' && colors.length === 3) {
            // Cube: the middle of each of the three diamond faces
            const v = shapePoints(shape, width, height);
            spots = [0, 1, 2].map((k) => polygonSpot([center, v[(2 * k + 5) % 6], v[2 * k], v[(2 * k + 1) % 6]], center));
          } else {
            const all = shapePoints(shape, width, height, 0, down);
            // A triangle's wedges are narrow near the middle, but 1.5 would put the symbol on the
            // tile's edge, so they sit just a little further out and are smaller.
            spots = all.map((p, k) => polygonSpot([center, p, all[(k + 1) % all.length]], center, shape === 'tri' ? 1.2 : 1.15));
          }
          const r = Math.max(3, Math.min(width, height) * (shape === 'tri' ? 0.058 : 0.1));
          return spots.map((spot, k) => {
            const ink = inkFor(COLORS[colors[k]]);
            return <SymbolMark key={k} kind={symbolFor(symbols[colors[k]] ?? k)} spot={spot} r={r} fill={ink.fill} stroke={ink.stroke} />;
          });
        })()
      : null;

  // Hexagons and triangles overlap their neighbours' boxes, so only the middle is tappable:
  // a band for hexagons, the inner circle for triangles.
  const hitInset = shape === 'hex' ? height / 8 : 0;
  const hitSide = shape === 'tri' ? width * 0.27 : 0;
  const pts = (inset = 0) => toStr(shapePoints(shape, width, height, inset, down));

  const blank = isRing ? (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
      <Path d={annulus(rc, r1, r2)} fill={HIDDEN} fillRule="evenodd" />
    </Svg>
  ) : squareLike ? (
      <View style={[StyleSheet.absoluteFill, styles.squareClip, { backgroundColor: HIDDEN }]} />
    ) : (
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Polygon points={pts()} fill={HIDDEN} />
      </Svg>
    );

  const step = (input: number[], output: number[] | string[]) => enter.interpolate({ inputRange: input, outputRange: output as number[] });
  const enterStyle =
    enterKind === 'flip'
      ? // Card flip: the back turns away (0 → 90°), then the painted side turns in (90° → 0).
        { transform: [{ perspective: 500 }, { rotateY: step([0, 0.5, 1], ['0deg', '90deg', '0deg']) }] }
      : enterKind === 'spin'
        ? { transform: [{ rotate: step([0, 1], ['-270deg', '0deg']) }, { scale: step([0, 1], [0, 1]) }] }
        : enterKind === 'tumble'
          ? { opacity: step([0, 0.12, 1], [0, 1, 1]), transform: [{ translateY: step([0, 1], [-height * 4, 0]) }] }
          : enterKind === 'gold'
            ? { transform: [{ scale: step([0, 0.55, 0.8, 1], [0, 1.18, 0.95, 1]) }] }
            : null;
  // Check reveal: right tiles hop, wrong tiles shake; the mark pops in with a little overshoot.
  const checkStyle = !check
    ? null
    : check.ok
      ? { transform: [{ scale: chk.interpolate({ inputRange: [0, 0.35, 0.7, 1], outputRange: [1, 1.12, 0.97, 1] }) }] }
      : { transform: [{ translateX: chk.interpolate({ inputRange: [0, 0.15, 0.3, 0.45, 0.6, 0.75, 1], outputRange: [0, -6, 6, -5, 4, -2, 0] }) }] };
  const markOpacity = chk.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 1, 1] });
  const markScale = chk.interpolate({ inputRange: [0, 0.4, 0.7, 1], outputRange: [0, 1.3, 0.9, 1] });

  const backOpacity = step([0, 0.5, 0.501, 1], [1, 1, 0, 0]);
  const goldOpacity = step([0, 0.45, 1], [1, 0.85, 0]);
  const sparkle = step([0, 0.4, 0.7, 1], [0, 0, 1, 0]);
  const sparkleScale = step([0.4, 1], [0.3, 1.7]);

  return (
    <Animated.View style={[{ position: 'absolute', left: x, top: y, width, height }, enterStyle, checkStyle]}>
      {blank}
      <Animated.View style={{ width, height, opacity: flash, transform: [{ rotate }] }}>
        {isRing ? (
          <Svg width={width} height={height}>
            {colors.map((c, k) => (
              // A thin dark line between slices, so two slices of the same color can still be counted.
              <Path key={k} d={ringSlice(rc, r1, r2, k, colors.length)} fill={COLORS[c]} stroke="rgba(0,0,0,0.2)" strokeWidth={1} />
            ))}
            {symbolMarks}
          </Svg>
        ) : isQuad ? (
          <View style={{ width, height }}>
            {[0, 1, 2, 3].map((k) => {
              const c = colors.slice(k * 4, k * 4 + 4);
              return (
                <View key={k} style={[styles.squareClip, { position: 'absolute', width: q, height: q }, quadSpot(k)]}>
                  <View
                    style={{
                      width: 0,
                      height: 0,
                      borderTopWidth: q / 2,
                      borderRightWidth: q / 2,
                      borderBottomWidth: q / 2,
                      borderLeftWidth: q / 2,
                      borderTopColor: COLORS[c[0]],
                      borderRightColor: COLORS[c[1]],
                      borderBottomColor: COLORS[c[2]],
                      borderLeftColor: COLORS[c[3]],
                    }}
                  />
                  {symbols && q >= 22 && (
                    <Svg width={q} height={q} style={StyleSheet.absoluteFill} pointerEvents="none">
                      {squareSpots(q).map((spot, j) => {
                        const ink = inkFor(COLORS[c[j]]);
                        return <SymbolMark key={j} kind={symbolFor(symbols[c[j]] ?? j)} spot={spot} r={Math.max(3, q * 0.1)} fill={ink.fill} stroke={ink.stroke} />;
                      })}
                    </Svg>
                  )}
                </View>
              );
            })}
          </View>
        ) : shape === 'square' ? (
          <View style={[styles.squareClip, { width, height }]}>
            <View
              style={{
                width: 0,
                height: 0,
                borderTopWidth: width / 2,
                borderRightWidth: width / 2,
                borderBottomWidth: width / 2,
                borderLeftWidth: width / 2,
                borderTopColor: COLORS[colors[0]],
                borderRightColor: COLORS[colors[1]],
                borderBottomColor: COLORS[colors[2]],
                borderLeftColor: COLORS[colors[3]],
              }}
            />
            {symbolMarks && (
              <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
                {symbolMarks}
              </Svg>
            )}
          </View>
        ) : (
          <Svg width={width} height={height}>
            {shape === 'hex' && colors.length === 3
              ? // Cube: three diamond faces meeting in the middle (top, lower-right, lower-left).
                // Face k spans corners 2k-1, 2k, 2k+1, so a 120° turn moves each face onto the next.
                [0, 1, 2].map((k) => {
                  const v = shapePoints(shape, width, height);
                  return (
                    <Polygon
                      key={k}
                      points={toStr([{ x: width / 2, y: height / 2 }, v[(2 * k + 5) % 6], v[2 * k], v[(2 * k + 1) % 6]])}
                      fill={COLORS[colors[k]]}
                      stroke="rgba(0,0,0,0.22)"
                      strokeWidth={1}
                      strokeLinejoin="round"
                    />
                  );
                })
              : shapePoints(shape, width, height, 0, down).map((p, k, all) => {
              const q = all[(k + 1) % all.length];
              return (
                <Polygon
                  key={k}
                  points={toStr([{ x: width / 2, y: height / 2 }, p, q])}
                  fill={COLORS[colors[k]]}
                  stroke={COLORS[colors[k]]}
                  strokeWidth={0.5}
                />
              );
            })}
            {symbolMarks}
          </Svg>
        )}
      </Animated.View>

      {/* Bevel: light always comes from above, so this layer doesn't rotate with the tile */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {isRing ? (
          <Svg width={width} height={height}>
            <Circle cx={rc} cy={rc} r={r2 - 0.75} fill="none" stroke="rgba(0,0,0,0.22)" strokeWidth={1.5} />
            <Circle cx={rc} cy={rc} r={r1 + 0.75} fill="none" stroke="rgba(0,0,0,0.22)" strokeWidth={1.5} />
          </Svg>
        ) : isQuad ? (
          [0, 1, 2, 3].map((k) => <View key={k} style={[styles.bevel, { position: 'absolute', width: q, height: q }, quadSpot(k)]} />)
        ) : shape === 'square' ? (
          <View style={[StyleSheet.absoluteFill, styles.bevel]} />
        ) : (
          <Svg width={width} height={height}>
            <Polygon points={pts(0.75)} fill="none" stroke="rgba(0,0,0,0.22)" strokeWidth={1.5} />
          </Svg>
        )}
      </View>

      {/* Center dot (doesn't need to rotate). Rings share one wooden hub instead (Board). */}
      {isQuad &&
        [0, 1, 2, 3].map((k) => {
          const d = q * 0.16;
          const s = quadSpot(k);
          return <View key={k} pointerEvents="none" style={[styles.dot, { width: d, height: d, borderRadius: d / 2, left: s.left + q / 2 - d / 2, top: s.top + q / 2 - d / 2 }]} />;
        })}
      {!isRing && !isQuad && (
        <View
          pointerEvents="none"
          style={[
            styles.dot,
            { width: dot, height: dot, borderRadius: dot / 2, left: width / 2 - dot / 2, top: height / 2 - dot / 2 },
          ]}
        />
      )}

      {/* Flip over: the bare-wood back, until the flip passes halfway.
          Gold burst: a gold coat that fades to show the colors. */}
      {(enterKind === 'flip' || enterKind === 'gold') && (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: enterKind === 'flip' ? backOpacity : goldOpacity }]}>
          {isRing ? (
            <Svg width={width} height={height}>
              <Path d={annulus(rc, r1, r2)} fill={enterKind === 'flip' ? HIDDEN : GOLD} fillRule="evenodd" />
            </Svg>
          ) : squareLike ? (
            <View style={[StyleSheet.absoluteFill, styles.bevel, { backgroundColor: enterKind === 'flip' ? HIDDEN : GOLD }]} />
          ) : (
            <Svg width={width} height={height}>
              <Polygon points={pts()} fill={enterKind === 'flip' ? HIDDEN : GOLD} stroke="rgba(0,0,0,0.22)" strokeWidth={1.5} />
            </Svg>
          )}
        </Animated.View>
      )}
      {enterKind === 'gold' && (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center, { opacity: sparkle, transform: [{ scale: sparkleScale }] }]}>
          <Svg width={width} height={width} viewBox="0 0 24 24">
            <Path d="M12 1l2.2 8.8L23 12l-8.8 2.2L12 23l-2.2-8.8L1 12l8.8-2.2z" fill="#FFF4C2" />
          </Svg>
        </Animated.View>
      )}

      {outline && (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: markOpacity }]}>
          {isRing ? (
            <Svg width={width} height={height}>
              <Circle cx={rc} cy={rc} r={r2 - 2} fill="none" stroke={outline} strokeWidth={4} />
              <Circle cx={rc} cy={rc} r={r1 + 2} fill="none" stroke={outline} strokeWidth={4} />
            </Svg>
          ) : squareLike ? (
            <View style={[StyleSheet.absoluteFill, styles.squareOutline, { borderColor: outline }]} />
          ) : (
            <Svg width={width} height={height}>
              <Polygon points={pts(2)} fill="none" stroke={outline} strokeWidth={4} />
            </Svg>
          )}
        </Animated.View>
      )}

      {badge && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.badge,
            {
              width: badgeSize,
              height: badgeSize,
              borderRadius: badgeSize / 2,
              left: width / 2 - badgeSize / 2,
              top: badgeTop,
              backgroundColor: badge.color,
              opacity: markOpacity,
              transform: [{ scale: markScale }],
            },
          ]}
        >
          {badge.content}
        </Animated.View>
      )}

      <Pressable
        // Turn the moment the finger touches the tile (not when it lifts), so the tile, its click
        // and the buzz all happen right under your finger.
        onPressIn={onPress}
        disabled={disabled}
        style={{ position: 'absolute', left: hitSide, right: hitSide, top: hitInset || hitSide, bottom: hitInset || hitSide }}
      />
    </Animated.View>
  );
}

/**
 * Redraw a tile only when something it shows changed. The board re-renders on every tap and
 * clock tick; without this every tile on it (SVG and all) would be rebuilt each time.
 * The tap handler and the reveal callbacks are left out: the board's are stable, and the
 * reveal reads its latest callback through a ref.
 */
function sameTile(a: Props, b: Props) {
  return (
    a.shape === b.shape &&
    a.colors === b.colors &&
    a.turns === b.turns &&
    a.width === b.width &&
    a.x === b.x &&
    a.y === b.y &&
    a.disabled === b.disabled &&
    a.hidden === b.hidden &&
    a.outline === b.outline &&
    // A badge's color decides what it shows (✓, ✗, hint bulb or mark ring).
    a.badge?.color === b.badge?.color &&
    a.down === b.down &&
    a.enterKind === b.enterKind &&
    a.enterDelay === b.enterDelay &&
    a.check?.ok === b.check?.ok &&
    a.check?.delay === b.check?.delay &&
    a.check?.sound === b.check?.sound &&
    !!a.check?.onDone === !!b.check?.onDone &&
    a.symbols === b.symbols &&
    a.band?.inner === b.band?.inner &&
    a.band?.outer === b.band?.outer &&
    !!a.onPress === !!b.onPress
  );
}

export const Tile = memo(TileView, sameTile);

const styles = StyleSheet.create({
  squareClip: { overflow: 'hidden', borderRadius: 4 },
  center: { alignItems: 'center', justifyContent: 'center' },
  squareOutline: { borderWidth: 4, borderRadius: 4 },
  bevel: {
    borderRadius: 4,
    borderWidth: 2,
    borderTopColor: 'rgba(255,255,255,0.32)',
    borderLeftColor: 'rgba(255,255,255,0.18)',
    borderBottomColor: 'rgba(0,0,0,0.28)',
    borderRightColor: 'rgba(0,0,0,0.16)',
  },
  dot: {
    position: 'absolute',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.25)',
  },
  badge: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#fff',
  },
});
