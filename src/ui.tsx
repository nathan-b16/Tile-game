import { memo, ReactNode, useState } from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Svg, { Circle, Path, Polygon, Rect } from 'react-native-svg';
import type { LevelDef } from './game';
import { gridLayout, tileHeight } from './layout';
import { playSound } from './sound';
import { FONT, INK, LOOK, Paint, PAINT, WOOD } from './theme';

/**
 * The background drawing behind every screen: faint wood grain, or weathered painted planks
 * when the equipped wood has `pattern: 'planks'` (see skins.ts). Redrawn only when the equipped
 * wood changes (`look`), not on every re-render of the screen behind it.
 */
export function WoodGrain() {
  return <WoodGrainView look={`${LOOK.pattern}|${LOOK.chip}|${WOOD.birch}|${WOOD.grain}`} />;
}

const WoodGrainView = memo(function WoodGrainView({ look }: { look: string }) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  if (LOOK.pattern === 'planks') {
    return (
      <View
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
        onLayout={(e) => setSize({ w: Math.round(e.nativeEvent.layout.width), h: Math.round(e.nativeEvent.layout.height) })}
      >
        {size.w > 0 && <PaintedPlanks w={size.w} h={size.h} paint={WOOD.birch} chip={LOOK.chip} />}
      </View>
    );
  }
  const lines = [12, 31, 47, 66, 88, 104, 127, 149, 171, 188];
  return (
    // Explicit size: on the web an svg otherwise takes its height from the viewBox shape (twice its
    // width), which made the page taller than the screen and let it scroll.
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 100 200" preserveAspectRatio="none" pointerEvents="none">
      {lines.map((y, i) => (
        <Path
          key={y}
          d={`M-5 ${y} C 20 ${y + (i % 2 ? 4 : -3)}, 45 ${y + (i % 3 ? -5 : 6)}, 70 ${y + 1} S 100 ${y - 4}, 110 ${y + 2}`}
          stroke={WOOD.grain}
          strokeWidth={0.6}
          fill="none"
        />
      ))}
    </Svg>
  );
});

/**
 * Weathered painted planks: vertical boards with dark gaps, slightly different shades per board,
 * grain streaks, and chipped paint showing bare wood. Same pattern every time (seeded), drawn at
 * real pixel size so chips stay round on any screen.
 */
/** Repeatable pseudo-random numbers in [0, 1): the same seed always gives the same pattern. */
function seededRandom(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const PaintedPlanks = memo(function PaintedPlanks({ w, h, paint, chip }: { w: number; h: number; paint: string; chip: string }) {
  const rnd = seededRandom(1234);
  const plankW = 38;
  const out: ReactNode[] = [];
  let key = 0;
  for (let x = -6; x < w; x += plankW) {
    // board shade
    const shade = rnd();
    out.push(<Rect key={key++} x={x} y={0} width={plankW} height={h} fill={shade > 0.5 ? '#fff' : '#000'} opacity={0.02 + Math.abs(shade - 0.5) * 0.12} />);
    // grain streaks
    for (let g = 0; g < 5; g++) {
      const gx = x + 3 + rnd() * (plankW - 6);
      const gy = rnd() * h;
      out.push(<Rect key={key++} x={gx} y={gy} width={0.8 + rnd()} height={40 + rnd() * h * 0.5} fill={rnd() > 0.5 ? '#fff' : '#000'} opacity={0.06} />);
    }
    // chipped paint: small irregular patches and long thin scratches of bare wood
    const chips = Math.round((h / 100) * (1 + rnd() * 2));
    for (let c = 0; c < chips; c++) {
      const cx = x + 4 + rnd() * (plankW - 8);
      const cy = rnd() * h;
      const rx = 1.5 + rnd() * (rnd() > 0.85 ? 9 : 4);
      const ry = rx * (1.2 + rnd() * 2.5);
      const n = 7;
      const pts = Array.from({ length: n }, (_, k) => {
        const a = (k / n) * Math.PI * 2;
        const j = 0.6 + rnd() * 0.6;
        return `${(cx + Math.cos(a) * rx * j).toFixed(1)},${(cy + Math.sin(a) * ry * j).toFixed(1)}`;
      }).join(' ');
      out.push(<Polygon key={key++} points={pts} fill={chip} opacity={0.55 + rnd() * 0.4} />);
    }
    for (let sct = 0; sct < 3; sct++) {
      const sx = x + 3 + rnd() * (plankW - 6);
      const sy = rnd() * h;
      out.push(<Rect key={key++} x={sx} y={sy} width={1 + rnd() * 1.5} height={8 + rnd() * 34} rx={0.8} fill={chip} opacity={0.5 + rnd() * 0.3} />);
    }
    // the gap between boards, with a light edge on the next board
    out.push(<Rect key={key++} x={x + plankW - 1.5} y={0} width={2} height={h} fill="#000" opacity={0.55} />);
    out.push(<Rect key={key++} x={x + plankW + 0.5} y={0} width={1} height={h} fill="#fff" opacity={0.12} />);
  }
  return (
    <Svg width={w} height={h}>
      <Rect x={0} y={0} width={w} height={h} fill={paint} />
      {out}
    </Svg>
  );
});

/**
 * The wooden tray: a raised birch frame with a dark groove the tiles sit in.
 * Triangle boards get a triangle-shaped tray (pass `shape` and the board's `boardWidth`).
 */
export function Tray({
  children,
  pad = 8,
  style,
  shape,
  boardWidth,
  rows,
  mask,
}: {
  children: ReactNode;
  pad?: number;
  style?: ViewStyle;
  shape?: LevelDef['shape'];
  boardWidth?: number;
  /** Hexagon boards: tiles per row, so the tray can follow the honeycomb outline. */
  rows?: number[];
  /** Square boards with a custom outline (heart): the tray follows it. */
  mask?: string[];
}) {
  if (shape === 'square' && boardWidth && rows && mask) {
    return (
      <MaskTray pad={pad} width={boardWidth} rows={rows} mask={mask} style={style}>
        {children}
      </MaskTray>
    );
  }
  if (shape === 'hex' && boardWidth && rows) {
    return (
      <HexTray pad={pad} width={boardWidth} rows={rows} style={style}>
        {children}
      </HexTray>
    );
  }
  if (shape === 'ring' && boardWidth) {
    return (
      <RingTray pad={pad} width={boardWidth} style={style}>
        {children}
      </RingTray>
    );
  }
  if (shape === 'tri' && boardWidth) {
    return (
      <TriangleTray pad={pad} width={boardWidth} style={style}>
        {children}
      </TriangleTray>
    );
  }
  return (
    <View style={[styles.trayOuter, { padding: pad, backgroundColor: WOOD.birchLight, borderColor: WOOD.birchEdge }, style]}>
      <View style={[styles.trayGroove, { backgroundColor: WOOD.groove }]}>{children}</View>
    </View>
  );
}

const TRI_GROOVE = 6;

/**
 * Triangle tray: the same raised birch frame and dark groove, shaped as a triangle that
 * hugs a pyramid board of side `width`. Corners are rounded with a round-joined stroke.
 */
function TriangleTray({ children, pad, width: S, style }: { children: ReactNode; pad: number; width: number; style?: ViewStyle }) {
  const H = (S * Math.sqrt(3)) / 2;
  const inR = S / (2 * Math.sqrt(3)); // board triangle's inradius
  const frame = TRI_GROOVE + pad + 4;
  const depth = 5;
  const k = 1 + frame / inR;
  const W = S * k;
  const TH = H * k;
  // Board sits so its middle point lines up with the tray's middle point.
  const ox = (W - S) / 2;
  const oy = (2 / 3) * TH - (2 / 3) * H;
  const cx = ox + S / 2;
  const cy = oy + (2 / 3) * H;
  const tri = (offset: number, dy = 0) => {
    const kk = 1 + offset / inR;
    return [
      [S / 2, 0],
      [S, H],
      [0, H],
    ]
      .map(([x, y]) => `${cx + (x - S / 2) * kk},${cy + (y - (2 / 3) * H) * kk + dy}`)
      .join(' ');
  };
  return (
    <View style={[{ width: W, height: TH + depth }, style]}>
      <Svg width={W} height={TH + depth} style={StyleSheet.absoluteFill}>
        <Polygon points={tri(frame - 4, depth)} fill={WOOD.birchEdge} stroke={WOOD.birchEdge} strokeWidth={8} strokeLinejoin="round" />
        <Polygon points={tri(frame - 4)} fill={WOOD.birchLight} stroke={WOOD.birchLight} strokeWidth={8} strokeLinejoin="round" />
        <Polygon points={tri(TRI_GROOVE - 2)} fill={WOOD.groove} stroke={WOOD.groove} strokeWidth={4} strokeLinejoin="round" />
      </Svg>
      <View style={{ position: 'absolute', left: ox, top: oy }}>{children}</View>
    </View>
  );
}

/** Round tray for Rings: the same raised birch frame and dark groove, as a circle around the dial. */
function RingTray({ children, pad, width, style }: { children: ReactNode; pad: number; width: number; style?: ViewStyle }) {
  const frame = pad + 8;
  const depth = 5;
  const W = width + frame * 2;
  const c = W / 2;
  return (
    <View style={[{ width: W, height: W + depth }, style]}>
      <Svg width={W} height={W + depth} style={StyleSheet.absoluteFill}>
        <Circle cx={c} cy={c + depth} r={c} fill={WOOD.birchEdge} />
        <Circle cx={c} cy={c} r={c} fill={WOOD.birchLight} />
        <Circle cx={c} cy={c} r={width / 2 + 4} fill={WOOD.groove} />
      </Svg>
      <View style={{ position: 'absolute', left: frame, top: frame }}>{children}</View>
    </View>
  );
}

/**
 * Honeycomb tray: every hexagon gets a slightly bigger wooden hexagon behind it, so the
 * frame and groove follow the board's outline (Flower, Honeycomb) instead of a rectangle.
 */
function HexTray({ children, pad, width, rows, style }: { children: ReactNode; pad: number; width: number; rows: number[]; style?: ViewStyle }) {
  const { tiles, tileW, boardH } = gridLayout({ shape: 'hex', rows } as LevelDef, width);
  const tileH = tileHeight('hex', tileW);
  const frame = pad + 8;
  const depth = 5;
  const W = width + frame * 2;
  const H = boardH + frame * 2;
  const centers = tiles.map((t) => [t.x + tileW / 2 + frame, t.y + tileH / 2 + frame]);
  const hex = (cx: number, cy: number, r: number) =>
    Array.from({ length: 6 }, (_, k) => {
      const a = ((-90 + 60 * k) * Math.PI) / 180;
      return `${cx + r * Math.cos(a)},${cy + r * Math.sin(a)}`;
    }).join(' ');
  const layer = (grow: number, dy: number, color: string, stroke: number) =>
    centers.map(([cx, cy], i) => (
      <Polygon key={i} points={hex(cx, cy + dy, tileH / 2 + grow)} fill={color} stroke={color} strokeWidth={stroke} strokeLinejoin="round" />
    ));
  return (
    <View style={[{ width: W, height: H + depth }, style]}>
      <Svg width={W} height={H + depth} style={StyleSheet.absoluteFill}>
        {layer(frame - 3, depth, WOOD.birchEdge, 6)}
        {layer(frame - 3, 0, WOOD.birchLight, 6)}
        {layer(3, 0, WOOD.groove, 3)}
      </Svg>
      <View style={{ position: 'absolute', left: frame, top: frame }}>{children}</View>
    </View>
  );
}

/**
 * Tray for square boards with a custom outline (heart): every tile gets a slightly bigger
 * rounded square behind it, so the frame and groove follow the outline.
 */
function MaskTray({ children, pad, width, rows, mask, style }: { children: ReactNode; pad: number; width: number; rows: number[]; mask: string[]; style?: ViewStyle }) {
  const { tiles, tileW, boardH } = gridLayout({ shape: 'square', rows, mask }, width);
  const frame = pad + 8;
  const depth = 5;
  const W = width + frame * 2;
  const H = boardH + frame * 2;
  const layer = (grow: number, dy: number, color: string, radius: number) =>
    tiles.map((t, i) => (
      <Rect
        key={i}
        x={t.x + frame - grow}
        y={t.y + frame - grow + dy}
        width={tileW + grow * 2}
        height={tileW + grow * 2}
        rx={radius}
        fill={color}
      />
    ));
  return (
    <View style={[{ width: W, height: H + depth }, style]}>
      <Svg width={W} height={H + depth} style={StyleSheet.absoluteFill}>
        {layer(frame, depth, WOOD.birchEdge, 12)}
        {layer(frame, 0, WOOD.birchLight, 12)}
        {layer(4, 0, WOOD.groove, 5)}
      </Svg>
      <View style={{ position: 'absolute', left: frame, top: frame }}>{children}</View>
    </View>
  );
}

/** A painted wooden block button: colored face sitting on a darker side that shows when not pressed. */
export function Block({
  label,
  paint = 'red',
  onPress,
  disabled,
  icon,
  size = 'md',
  style,
  quiet,
}: {
  label?: string;
  paint?: Paint;
  onPress: () => void;
  disabled?: boolean;
  icon?: ReactNode;
  size?: 'md' | 'lg';
  style?: ViewStyle;
  /** No button "tap" sound (for buttons that play their own, like Check). */
  quiet?: boolean;
}) {
  const p = PAINT[paint];
  const onLight = paint === 'yellow' || paint === 'wood';
  const depth = size === 'lg' ? 6 : 4;
  return (
    <Pressable
      onPress={() => {
        if (!quiet) playSound('tap');
        onPress();
      }}
      disabled={disabled}
      accessibilityRole="button"
      style={[{ opacity: disabled ? 0.45 : 1 }, style]}
    >
      {({ pressed }) => (
        <View style={[styles.blockSide, { backgroundColor: p.side, paddingBottom: pressed ? 1 : depth, marginTop: pressed ? depth - 1 : 0 }]}>
          <View
            style={[
              styles.blockFace,
              { backgroundColor: p.face, paddingVertical: size === 'lg' ? 16 : 11, paddingHorizontal: size === 'lg' ? 24 : 18 },
            ]}
          >
            {icon}
            {label ? (
              <Text style={[styles.blockText, { fontSize: size === 'lg' ? 22 : 18, color: onLight ? INK.main : '#fff' }]}>
                {label}
              </Text>
            ) : null}
          </View>
        </View>
      )}
    </Pressable>
  );
}

/** A groove carved into the wood that fills with yellow paint (progress, time left). */
export function Groove({ value, height = 10, style }: { value: number; height?: number; style?: ViewStyle }) {
  return (
    <View style={[styles.groove, { height, borderRadius: height / 2 }, style]}>
      <View style={{ height: '100%', width: `${Math.max(0, Math.min(1, value)) * 100}%`, backgroundColor: PAINT.yellow.face }} />
    </View>
  );
}

/** A slot carved into the wood (for counters). */
export function Carved({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.carved, style]}>{children}</View>;
}

// ---------- Drawn icons (no emoji) ----------

export function StarIcon({ size = 18, filled = true }: { size?: number; filled?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6L2.5 9.4l6.6-.8z"
        fill={filled ? PAINT.yellow.face : 'rgba(58,35,19,0.15)'}
        stroke={filled ? PAINT.yellow.side : 'none'}
        strokeWidth={1.2}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function Stars({ count, size = 18 }: { count: number; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: size * 0.12 }} accessibilityLabel={`${count} of 3 stars`}>
      {[0, 1, 2].map((i) => (
        <StarIcon key={i} size={size} filled={i < count} />
      ))}
    </View>
  );
}

export function LockIcon({ size = 18, color = INK.soft }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M7.5 10.5V8a4.5 4.5 0 0 1 9 0v2.5" stroke={color} strokeWidth={2.4} fill="none" strokeLinecap="round" />
      <Rect x={4.5} y={10.5} width={15} height={11} rx={2.5} fill={color} />
    </Svg>
  );
}

export function BulbIcon({ size = 22, color = INK.main }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M12 2.5a6.5 6.5 0 0 0-3.9 11.7c.6.5 1 1.2 1 2V17h5.8v-.8c0-.8.4-1.5 1-2A6.5 6.5 0 0 0 12 2.5z"
        fill="#FFF6D6"
        stroke={color}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <Path d="M9.3 19.5h5.4M10.2 22h3.6" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

export function CrownIcon({ size = 20 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"
        fill={PAINT.red.face}
        stroke={PAINT.red.side}
        strokeWidth={1.2}
        strokeLinejoin="round"
      />
      <Circle cx={12} cy={15} r={1.6} fill={PAINT.yellow.face} />
    </Svg>
  );
}

export function BackIcon({ size = 22, color = INK.main }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M15 5l-7 7 7 7" stroke={color} strokeWidth={2.8} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** Tiny picture of a board's shape, used in the games drawer instead of "3×3" text chips. */
export function BoardGlyph({
  shape,
  rows,
  mask,
  cubes,
  size = 34,
}: {
  shape: LevelDef['shape'];
  rows: number[];
  mask?: string[];
  /** Cubes (three-color hexagons): a little stack of 3D cubes instead of a honeycomb. */
  cubes?: boolean;
  size?: number;
}) {
  const R = rows.length;
  const C = Math.max(...rows);
  if (shape === 'hex' && cubes) {
    const r = 8;
    const w = r * Math.sqrt(3);
    // Two cubes at the bottom and one on top between them (drawn first, it's behind).
    const centers = [
      [w + 1, r + 1],
      [w / 2 + 1, 2.5 * r + 1],
      [1.5 * w + 1, 2.5 * r + 1],
    ];
    const v = (cx: number, cy: number, k: number) => {
      const a = ((-90 + 60 * k) * Math.PI) / 180;
      return `${cx + r * 0.94 * Math.cos(a)},${cy + r * 0.94 * Math.sin(a)}`;
    };
    // Corners go clockwise from the top: 0 top, 1 upper right, 2 lower right, 3 bottom, 4 lower left, 5 upper left.
    const faces: [number[], number][] = [
      [[5, 0, 1], 0.35], // top: light
      [[1, 2, 3], 0.65], // right side: medium
      [[3, 4, 5], 1], // left side: dark
    ];
    const vw = 2 * w + 2;
    const vh = 3.5 * r + 2;
    return (
      <Svg width={size} height={size} viewBox={`0 ${-(vw - vh) / 2} ${vw} ${vw}`}>
        {centers.map(([cx, cy], i) =>
          faces.map(([ks, opacity], f) => (
            <Polygon key={`${i}-${f}`} points={[`${cx},${cy}`, ...ks.map((k) => v(cx, cy, k))].join(' ')} fill={INK.soft} opacity={opacity} />
          )),
        )}
      </Svg>
    );
  }
  if (shape === 'ring') {
    // Rings: a little dial, one circle per ring around a hub.
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24">
        {rows.map((_, i) => (
          <Circle key={i} cx={12} cy={12} r={4 + ((i + 1) * 7.5) / rows.length} fill="none" stroke={INK.soft} strokeWidth={2.2} />
        ))}
        <Circle cx={12} cy={12} r={2.4} fill={INK.soft} />
      </Svg>
    );
  }
  if (shape === 'tri') {
    const s = 8;
    const h = (s * Math.sqrt(3)) / 2;
    const W = ((C + 1) / 2) * s;
    const cells: string[] = [];
    rows.forEach((n, r) => {
      const x0 = (W - ((n + 1) / 2) * s) / 2;
      for (let c = 0; c < n; c++) {
        const left = x0 + (c * s) / 2;
        const top = r * h;
        const k = 0.8; // shrink each triangle a little so they read as separate pieces
        const cx = left + s / 2;
        const cy = top + (c % 2 ? h / 3 : (2 * h) / 3);
        const pts =
          c % 2
            ? [[left, top], [left + s, top], [left + s / 2, top + h]]
            : [[left + s / 2, top], [left + s, top + h], [left, top + h]];
        cells.push(pts.map(([x, y]) => `${cx + (x - cx) * k},${cy + (y - cy) * k}`).join(' '));
      }
    });
    return (
      <Svg width={size} height={size} viewBox={`0 ${-(W - R * h) / 2} ${W} ${W}`}>
        {cells.map((pts, i) => (
          <Polygon key={i} points={pts} fill={INK.soft} />
        ))}
      </Svg>
    );
  }
  if (shape === 'hex') {
    const r = 3.6;
    const w = r * Math.sqrt(3);
    const cells: string[] = [];
    rows.forEach((n, ri) => {
      for (let c = 0; c < n; c++) {
        const cx = ((C - n) / 2 + c) * w + w / 2 + 1;
        const cy = ri * r * 1.5 + r + 1;
        cells.push(
          Array.from({ length: 6 }, (_, k) => {
            const a = ((-90 + 60 * k) * Math.PI) / 180;
            return `${cx + r * 0.88 * Math.cos(a)},${cy + r * 0.88 * Math.sin(a)}`;
          }).join(' '),
        );
      }
    });
    const vw = C * w + 2;
    const vh = (R - 1) * r * 1.5 + 2 * r + 2;
    return (
      <Svg width={size} height={size} viewBox={`0 0 ${vw} ${vh}`}>
        {cells.map((pts, i) => (
          <Polygon key={i} points={pts} fill={INK.soft} />
        ))}
      </Svg>
    );
  }
  const cell = 6;
  if (mask) {
    const MC = mask[0].length;
    const off = ((MC - mask.length) * cell) / 2;
    return (
      <Svg width={size} height={size} viewBox={`0 0 ${MC * cell} ${MC * cell}`}>
        {mask.flatMap((line, r) =>
          [...line].map((ch, c) =>
            ch === 'X' ? (
              <Rect key={`${r}-${c}`} x={c * cell + 0.7} y={r * cell + 0.7 + off} width={cell - 1.4} height={cell - 1.4} rx={1} fill={INK.soft} />
            ) : null,
          ),
        )}
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${C * cell} ${C * cell}`}>
      {Array.from({ length: R * C }, (_, i) => (
        <Rect
          key={i}
          x={(i % C) * cell + 0.7}
          y={Math.floor(i / C) * cell + 0.7 + ((C - R) * cell) / 2}
          width={cell - 1.4}
          height={cell - 1.4}
          rx={1}
          fill={INK.soft}
        />
      ))}
    </Svg>
  );
}

// ---------- Workshop cosmetics and icons ----------

export function HammerIcon({ size = 20, color = INK.main }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x={10.5} y={9} width={3} height={13} rx={1.2} fill={PAINT.wood.side} />
      <Path d="M5 4.5h11l3 2.5-3 2.5H5z" fill={color} />
    </Svg>
  );
}

export function ShieldIcon({ size = 20, filled = true }: { size?: number; filled?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M12 2.5l8 3v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10v-6z"
        fill={filled ? PAINT.blue.face : 'none'}
        stroke={filled ? PAINT.blue.side : INK.soft}
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function TrophyIcon({ size = 28, color = INK.soft }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M7 3h10v4a5 5 0 0 1-10 0zM7 5H4a3 3 0 0 0 3 4M17 5h3a3 3 0 0 1-3 4M12 12v4M8 21h8l-1-5H9z"
        fill="none"
        stroke={color}
        strokeWidth={1.8}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </Svg>
  );
}

/** Text styles. Getters, so the ink color follows the equipped wood (see skins.ts). */
export const type = {
  get display() {
    return { fontFamily: FONT.display, color: INK.main };
  },
  get bold() {
    return { fontFamily: FONT.bold, color: INK.main };
  },
  get body() {
    return { fontFamily: FONT.body, color: INK.soft };
  },
};

const styles = StyleSheet.create({
  trayOuter: {
    borderRadius: 12,
    borderBottomWidth: 5,
    borderRightWidth: 2,
  },
  trayGroove: {
    borderRadius: 5,
    padding: 4,
    borderTopWidth: 3,
    borderLeftWidth: 2,
    borderColor: '#5A3415',
  },
  blockSide: { borderRadius: 14 },
  blockFace: {
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  blockText: { fontFamily: FONT.display },
  groove: {
    backgroundColor: 'rgba(122,75,34,0.2)',
    overflow: 'hidden',
    borderTopWidth: 2,
    borderColor: 'rgba(90,52,21,0.25)',
  },
  carved: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(122, 75, 34, 0.16)',
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderTopWidth: 2,
    borderColor: 'rgba(90, 52, 21, 0.25)',
  },
});
