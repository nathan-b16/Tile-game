// Draws one tile symbol (see symbols.ts). Shapes are drawn in a unit box and scaled, pointing up.
import { G, Circle, Polygon, Rect } from 'react-native-svg';
import { Spot, SymbolKind } from './symbols';

/** A five-pointed star in the unit box. */
const STAR = Array.from({ length: 10 }, (_, i) => {
  const r = i % 2 === 0 ? 1 : 0.45;
  const a = -Math.PI / 2 + (i * Math.PI) / 5;
  return `${(r * Math.cos(a)).toFixed(3)},${(r * Math.sin(a)).toFixed(3)}`;
}).join(' ');

export function SymbolMark({ kind, spot, r, fill, stroke }: { kind: SymbolKind; spot: Spot; r: number; fill: string; stroke: string }) {
  const line = { fill, stroke, strokeWidth: 0.2, strokeLinejoin: 'round' as const };
  return (
    <G transform={`translate(${spot.x} ${spot.y}) rotate(${spot.angle}) scale(${r})`}>
      {kind === 'circle' && <Circle r={0.85} {...line} />}
      {kind === 'triangle' && <Polygon points="0,-1 0.95,0.8 -0.95,0.8" {...line} />}
      {kind === 'square' && <Rect x={-0.75} y={-0.75} width={1.5} height={1.5} {...line} />}
      {kind === 'cross' && <Polygon points="-0.3,-1 0.3,-1 0.3,-0.3 1,-0.3 1,0.3 0.3,0.3 0.3,1 -0.3,1 -0.3,0.3 -1,0.3 -1,-0.3 -0.3,-0.3" {...line} />}
      {kind === 'star' && <Polygon points={STAR} {...line} />}
      {kind === 'diamond' && <Polygon points="0,-1 0.8,0 0,1 -0.8,0" {...line} />}
    </G>
  );
}
