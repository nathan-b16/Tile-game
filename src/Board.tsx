import { ComponentRef, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import type { ColorName, LevelDef } from './game';
import { INK, PAINT } from './theme';
import { BulbIcon } from './ui';
import { boardLayout, Pos } from './layout';
import { Badge, Tile } from './Tile';

export const GREEN = PAINT.green.face;
export const RED = PAINT.red.face;
export const GOLD = PAINT.yellow.face;

const Mark = ({ kind, size }: { kind: 'ok' | 'bad'; size: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path
      d={kind === 'ok' ? 'M5 12.5l4.5 4.5L19 7.5' : 'M6.5 6.5l11 11M17.5 6.5l-11 11'}
      stroke="#fff"
      strokeWidth={3.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    />
  </Svg>
);

type Props = {
  def: LevelDef;
  /** Unrotated colors per tile (pattern tiles or play tiles). */
  tiles: ColorName[][];
  turns: number[];
  /** Total board width available. */
  width: number;
  keyPrefix: string;
  disabled?: boolean;
  onRotate?: (i: number) => void;
  /** Per-tile check results (shows ✓ / ✗). */
  results?: boolean[] | null;
  /** Tiles solved by the hint bulb — gold outline, can't be turned. */
  locked?: number[];
  /** Index of the only visible tile (flash reveal); undefined = all visible. */
  litIndex?: number | null;
  /** Echo: only these tiles are in play; the rest show as bare wood and can't be turned. */
  active?: number[];
  /** Spot the Change: tiles the player has marked as changed (blue outline). */
  marked?: number[];
};

/** Lays tiles out row by row: a plain grid for squares, an offset honeycomb for hexagons. */
export function Board({ def, tiles: colors, turns, width, keyPrefix, disabled, onRotate, results, locked = [], litIndex, active, marked }: Props) {
  const { shape } = def;
  const hitLayer = useRef<ComponentRef<typeof View>>(null);
  const { tiles, tileW, boardH } = boardLayout(def, width);

  return (
    <View style={{ width, height: boardH }}>
      {tiles.map((pos, i) => {
        const isLocked = locked.includes(i);
        const inPlay = !active || active.includes(i);
        let outline: string | undefined;
        let badge: Badge | undefined;
        if (results && inPlay) {
          outline = results[i] ? GREEN : RED;
          const s = Math.min(16, tileW * 0.24);
          badge = isLocked
            ? { color: GOLD, content: <BulbIcon size={s + 2} /> }
            : { color: outline, content: <Mark kind={results[i] ? 'ok' : 'bad'} size={s} /> };
        } else if (isLocked) {
          outline = GOLD;
        } else if (marked?.includes(i)) {
          // Dark ink stands out on every tile color; the ring badge makes the mark obvious.
          outline = INK.main;
          const s = Math.min(16, tileW * 0.24);
          badge = {
            color: INK.main,
            content: (
              <Svg width={s} height={s} viewBox="0 0 24 24">
                <Circle cx={12} cy={12} r={7} stroke="#fff" strokeWidth={3.4} fill="none" />
              </Svg>
            ),
          };
        }
        return (
          <Tile
            key={`${keyPrefix}-${i}`}
            shape={shape}
            colors={colors[i]}
            turns={turns[i]}
            width={tileW}
            x={pos.x}
            y={pos.y}
            disabled={disabled || isLocked || !inPlay || shape === 'tri'}
            onPress={() => onRotate?.(i)}
            down={pos.down}
            hidden={!inPlay || (litIndex !== undefined && litIndex !== null && litIndex !== i)}
            outline={outline}
            badge={badge}
          />
        );
      })}

      {/* Triangles interlock, so one layer over the whole board decides which one you tapped:
          the triangle under your finger, or the nearest one if you hit the gap between them. */}
      {shape === 'tri' && !disabled && onRotate && (
        <Pressable
          ref={hitLayer}
          style={StyleSheet.absoluteFill}
          onPress={(e) => {
            // Tap position on the page, minus where this board sits on the page.
            const { pageX, pageY } = e.nativeEvent;
            hitLayer.current?.measure((_x, _y, _w, _h, left, top) => {
              const i = pickTriangle(tiles, tileW, pageX - left, pageY - top);
              if (i >= 0 && !locked.includes(i)) onRotate(i);
            });
          }}
        />
      )}
    </View>
  );
}

/** Index of the triangle containing (x, y), else the one whose middle is closest. */
function pickTriangle(tiles: Pos[], box: number, x: number, y: number) {
  const r = box / 2; // distance from a triangle's middle to its corners
  let best = -1;
  let bestD = Infinity;
  tiles.forEach((t, i) => {
    const cx = t.x + r;
    const cy = t.y + r;
    const a0 = t.down ? 90 : -90;
    const v = [0, 1, 2].map((k) => {
      const a = ((a0 + 120 * k) * Math.PI) / 180;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    });
    const side = (p: number[], q: number[]) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
    const d1 = side(v[0], v[1]);
    const d2 = side(v[1], v[2]);
    const d3 = side(v[2], v[0]);
    const inside = (d1 >= 0 && d2 >= 0 && d3 >= 0) || (d1 <= 0 && d2 <= 0 && d3 <= 0);
    const d = inside ? -1 : Math.hypot(x - cx, y - cy);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return bestD <= r ? best : -1;
}
