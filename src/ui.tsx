import { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Svg, { Circle, Path, Polygon, Rect } from 'react-native-svg';
import type { LevelDef } from './game';
import { gridLayout, tileHeight } from './layout';
import { FONT, INK, Paint, PAINT, WOOD } from './theme';

/** Faint wood grain drawn behind every screen. */
export function WoodGrain() {
  const lines = [12, 31, 47, 66, 88, 104, 127, 149, 171, 188];
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox="0 0 100 200" preserveAspectRatio="none" pointerEvents="none">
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
}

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
}: {
  children: ReactNode;
  pad?: number;
  style?: ViewStyle;
  shape?: 'square' | 'hex' | 'tri';
  boardWidth?: number;
  /** Hexagon boards: tiles per row, so the tray can follow the honeycomb outline. */
  rows?: number[];
}) {
  if (shape === 'hex' && boardWidth && rows) {
    return (
      <HexTray pad={pad} width={boardWidth} rows={rows} style={style}>
        {children}
      </HexTray>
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
    <View style={[styles.trayOuter, { padding: pad }, style]}>
      <View style={styles.trayGroove}>{children}</View>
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

/** A painted wooden block button: colored face sitting on a darker side that shows when not pressed. */
export function Block({
  label,
  paint = 'red',
  onPress,
  disabled,
  icon,
  size = 'md',
  style,
}: {
  label?: string;
  paint?: Paint;
  onPress: () => void;
  disabled?: boolean;
  icon?: ReactNode;
  size?: 'md' | 'lg';
  style?: ViewStyle;
}) {
  const p = PAINT[paint];
  const onLight = paint === 'yellow' || paint === 'wood';
  const depth = size === 'lg' ? 6 : 4;
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" style={[{ opacity: disabled ? 0.45 : 1 }, style]}>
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
export function BoardGlyph({ shape, rows, size = 34 }: { shape: 'square' | 'hex' | 'tri'; rows: number[]; size?: number }) {
  const R = rows.length;
  const C = Math.max(...rows);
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

export const type = StyleSheet.create({
  display: { fontFamily: FONT.display, color: INK.main },
  bold: { fontFamily: FONT.bold, color: INK.main },
  body: { fontFamily: FONT.body, color: INK.soft },
});

const styles = StyleSheet.create({
  trayOuter: {
    backgroundColor: WOOD.birchLight,
    borderRadius: 12,
    borderBottomWidth: 5,
    borderRightWidth: 2,
    borderColor: WOOD.birchEdge,
  },
  trayGroove: {
    backgroundColor: WOOD.groove,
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
