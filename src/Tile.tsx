import { ReactNode, useEffect, useId, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Polygon, Rect, Stop } from 'react-native-svg';
import { ColorName, COLORS, Shape } from './game';
import { tileHeight } from './layout';
import { LOOK } from './theme';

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
  /** Show this finish instead of the equipped one (Workshop previews). */
  finish?: string;
};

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

export function Tile({ shape, colors, turns, width, x, y, onPress, disabled, hidden, outline, badge, down, finish: finishProp }: Props) {
  const finish = finishProp ?? LOOK.finish;
  const gradId = 'gloss' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const [anim] = useState(() => new Animated.Value(turns));
  const [flash] = useState(() => new Animated.Value(hidden ? 0 : 1));
  const sides = colors.length;
  const height = tileHeight(shape, width);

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
  const badgeSize = Math.min(26, width * 0.38);

  // Hexagons and triangles overlap their neighbours' boxes, so only the middle is tappable:
  // a band for hexagons, the inner circle for triangles.
  const hitInset = shape === 'hex' ? height / 8 : 0;
  const hitSide = shape === 'tri' ? width * 0.27 : 0;
  const pts = (inset = 0) => toStr(shapePoints(shape, width, height, inset, down));

  const blank =
    shape === 'square' ? (
      <View style={[StyleSheet.absoluteFill, styles.squareClip, { backgroundColor: HIDDEN }]} />
    ) : (
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Polygon points={pts()} fill={HIDDEN} />
      </Svg>
    );

  return (
    <View style={{ position: 'absolute', left: x, top: y, width, height }}>
      {blank}
      <Animated.View style={{ width, height, opacity: flash, transform: [{ rotate }] }}>
        {shape === 'square' ? (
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
          </Svg>
        )}
      </Animated.View>

      {/* Finish (Workshop cosmetic): a layer over the colors that doesn't turn with the tile */}
      {finish !== 'standard' && (
        <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
          {finish === 'lacquer' && (
            <Defs>
              <LinearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#fff" stopOpacity={0.55} />
                <Stop offset="0.5" stopColor="#fff" stopOpacity={0.08} />
                <Stop offset="1" stopColor="#fff" stopOpacity={0} />
              </LinearGradient>
            </Defs>
          )}
          {(() => {
            const fill =
              finish === 'lacquer'
                ? `url(#${gradId})`
                : finish === 'chalk'
                  ? 'rgba(255,255,255,0.18)'
                  : finish === 'pastel'
                    ? 'rgba(255,255,255,0.4)'
                    : 'none';
            const gold = finish === 'goldEdge';
            const stroke = gold ? '#E8C15A' : 'none';
            return shape === 'square' ? (
              <Rect x={gold ? 1.5 : 0} y={gold ? 1.5 : 0} width={width - (gold ? 3 : 0)} height={height - (gold ? 3 : 0)} rx={4} fill={fill} stroke={stroke} strokeWidth={3} />
            ) : (
              <Polygon points={pts(gold ? 1.5 : 0)} fill={fill} stroke={stroke} strokeWidth={3} strokeLinejoin="round" />
            );
          })()}
        </Svg>
      )}

      {/* Bevel: light always comes from above, so this layer doesn't rotate with the tile */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {shape === 'square' ? (
          <View style={[StyleSheet.absoluteFill, styles.bevel]} />
        ) : (
          <Svg width={width} height={height}>
            <Polygon points={pts(0.75)} fill="none" stroke="rgba(0,0,0,0.22)" strokeWidth={1.5} />
          </Svg>
        )}
      </View>

      {/* Center dot (doesn't need to rotate) */}
      <View
        pointerEvents="none"
        style={[
          styles.dot,
          { width: dot, height: dot, borderRadius: dot / 2, left: width / 2 - dot / 2, top: height / 2 - dot / 2 },
        ]}
      />

      {outline && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {shape === 'square' ? (
            <View style={[StyleSheet.absoluteFill, styles.squareOutline, { borderColor: outline }]} />
          ) : (
            <Svg width={width} height={height}>
              <Polygon points={pts(2)} fill="none" stroke={outline} strokeWidth={4} />
            </Svg>
          )}
        </View>
      )}

      {badge && (
        <View
          pointerEvents="none"
          style={[
            styles.badge,
            {
              width: badgeSize,
              height: badgeSize,
              borderRadius: badgeSize / 2,
              left: width / 2 - badgeSize / 2,
              top: height / 2 - badgeSize / 2,
              backgroundColor: badge.color,
            },
          ]}
        >
          {badge.content}
        </View>
      )}

      <Pressable
        onPress={onPress}
        disabled={disabled}
        style={{ position: 'absolute', left: hitSide, right: hitSide, top: hitInset || hitSide, bottom: hitInset || hitSide }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  squareClip: { overflow: 'hidden', borderRadius: 4 },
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
