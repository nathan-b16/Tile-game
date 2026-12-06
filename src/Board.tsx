import { memo, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import type { ColorName, LevelDef } from './game';
import { INK, LOOK, PAINT, WOOD } from './theme';
import { revealDelay, waveSounds } from './reveal';
import { symbolIndexMap } from './symbols';
import { BulbIcon } from './ui';
import { boardLayout, Pos, RING_HUB, ringBand } from './layout';
import { Badge, ENTER_MS, EnterKind, Tile } from './Tile';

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
  /** Tile animation played as the board appears (see EnterKind). */
  enter?: EnterKind;
  /** Reveal the check results tile by tile, in reading order (not used in Endless). */
  revealCheck?: boolean;
  /** Called when the last tile of the check reveal has finished (for the sounds that follow). */
  onRevealEnd?: () => void;
};

/**
 * When each tile's animation starts, so the tiles go in a wave:
 * flip and spin sweep from the top-left corner, tumble stacks from the bottom row up,
 * gold bursts out from the middle.
 */
export function enterDelay(kind: EnterKind, p: Pos, tileW: number, boardW: number, boardH: number) {
  const col = p.x / tileW;
  const row = p.y / tileW;
  const fromMiddle = Math.hypot(p.x + tileW / 2 - boardW / 2, p.y + tileW / 2 - boardH / 2) / tileW;
  const steps =
    kind === 'flip' ? (col + row) * 70 : kind === 'spin' ? (col + row) * 60 : kind === 'tumble' ? (boardH / tileW - 1 - row) * 120 + col * 35 : fromMiddle * 110;
  return Math.round(steps);
}

/** How long the whole animation takes on this board, so the look timer can start after it. */
export function enterWaveMs(def: LevelDef, kind: EnterKind) {
  const w = 300;
  const { tiles, tileW, boardH } = boardLayout(def, w);
  return Math.max(...tiles.map((p) => enterDelay(kind, p, tileW, w, boardH))) + ENTER_MS[kind];
}

/**
 * Lays tiles out row by row: a plain grid for squares, an offset honeycomb for hexagons.
 * Memoized: the game screen re-renders on every clock tick, and the board only needs to when its
 * own props change (a tap, a lit tile, the check results).
 */
export const Board = memo(function Board({ def, tiles: colors, turns, width, keyPrefix, disabled, onRotate, results, locked = [], litIndex, active, marked, enter, revealCheck, onRevealEnd }: Props) {
  const { shape } = def;
  const { tiles, tileW, boardH } = useMemo(() => boardLayout(def, width), [def, width]);
  // Settings → Tile symbols: a different shape on each color of this board (one object per board,
  // so the tiles can tell nothing changed).
  const symbolsOn = LOOK.symbols;
  const palette = def.palette;
  const symbols = useMemo(() => (symbolsOn ? symbolIndexMap(palette) : undefined), [symbolsOn, palette]);
  // Check reveal order: the tiles in play, one after another; the whole wave stays near a second.
  const checked = results ? tiles.map((_, i) => i).filter((i) => !active || active.includes(i)) : [];

  // The wave's sounds: each right tile plays the next note up the scale, each wrong tile a knock.
  // Each tile plays its own sound the moment its hop or shake starts (see Tile), so they can't drift.
  const wave = revealCheck && results ? waveSounds(results, checked) : [];
  const lastTile = checked[checked.length - 1];
  // Octagons and pentagons overlap their neighbours' boxes, so one layer over the board picks the tile.
  const picked = shape === 'oct' || shape === 'pent';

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
            width={pos.w ?? tileW}
            x={pos.x}
            y={pos.y}
            disabled={disabled || isLocked || !inPlay || shape === 'tri' || shape === 'ring' || picked}
            onPress={() => onRotate?.(i)}
            down={pos.down}
            band={shape === 'ring' ? ringBand(i, tiles.length) : undefined}
            angle={pos.angle}
            reach={pos.reach}
            hidden={!inPlay || (litIndex !== undefined && litIndex !== null && litIndex !== i)}
            outline={outline}
            badge={badge}
            symbols={symbols}
            enterKind={enter}
            enterDelay={enter ? enterDelay(enter, pos, tileW, width, boardH) : undefined}
            check={
              revealCheck && results && checked.includes(i)
                ? {
                    ok: results[i],
                    delay: revealDelay(checked.indexOf(i), checked.length),
                    sound: wave.find((w) => w.tile === i)?.name,
                    onDone: i === lastTile ? onRevealEnd : undefined,
                  }
                : undefined
            }
          />
        );
      })}

      {/* Rings: a wooden hub in the middle (it doesn't turn). */}
      {shape === 'ring' && (
        <Svg width={width} height={boardH} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Circle cx={width / 2} cy={width / 2} r={(width / 2) * (RING_HUB - 0.02)} fill={WOOD.birchLight} stroke="rgba(0,0,0,0.22)" strokeWidth={1.5} />
        </Svg>
      )}

      {/* Rings sit inside each other, so one layer over the board picks the ring by how far from
          the middle you touched. */}
      {shape === 'ring' && !disabled && onRotate && (
        <Pressable
          style={StyleSheet.absoluteFill}
          onPressIn={(e) => {
            const { locationX, locationY } = e.nativeEvent;
            const i = pickRing(tiles.length, width, locationX, locationY);
            if (i >= 0 && !locked.includes(i)) onRotate(i);
          }}
        />
      )}

      {picked && !disabled && onRotate && (
        <Pressable
          style={StyleSheet.absoluteFill}
          onPressIn={(e) => {
            const { locationX, locationY } = e.nativeEvent;
            const i = pickPolygon(tiles, colors, tileW, locationX, locationY);
            if (i >= 0 && !locked.includes(i) && (!active || active.includes(i))) onRotate(i);
          }}
        />
      )}

      {/* Triangles interlock, so one layer over the whole board decides which one you tapped:
          the triangle under your finger, or the nearest one if you hit the gap between them. */}
      {shape === 'tri' && !disabled && onRotate && (
        <Pressable
          style={StyleSheet.absoluteFill}
          // On touch (not release), using the touch position inside this layer: no waiting for
          // a measurement of where the board is on the screen, so the turn and click are instant.
          onPressIn={(e) => {
            const { locationX, locationY } = e.nativeEvent;
            const i = pickTriangle(tiles, tileW, locationX, locationY);
            if (i >= 0 && !locked.includes(i)) onRotate(i);
          }}
        />
      )}
    </View>
  );
});

/**
 * Octagons, diamonds, pentagons: the tile under (x, y). Distance to each middle is measured in
 * that tile's own size (middle to the middle of a side), so on the side two tiles share both count
 * the same, and the smaller diamond still wins its own area.
 */
export function pickPolygon(tiles: Pos[], colors: ColorName[][], tileW: number, x: number, y: number) {
  let best = -1;
  let bestD = Infinity;
  tiles.forEach((t, i) => {
    const w = t.w ?? tileW;
    const apothem = (w / 2) * (t.reach ?? 1) * Math.cos(Math.PI / colors[i].length);
    const d = Math.hypot(x - (t.x + w / 2), y - (t.y + w / 2)) / apothem;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return bestD <= 1.2 ? best : -1;
}

/** Index of the ring under (x, y): the one whose band is nearest, or -1 on the hub or outside. */
export function pickRing(count: number, width: number, x: number, y: number) {
  const d = Math.hypot(x - width / 2, y - width / 2) / (width / 2);
  if (d < RING_HUB || d > 1.04) return -1;
  for (let i = 0; i < count; i++) if (d <= ringBand(i, count).outer + 0.01) return i;
  return count - 1;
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
