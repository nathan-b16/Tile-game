// The Champions' Cup trophy (docs/tournament-plan.md): a gold cup with the game's four-color
// tile as its emblem, on a two-step wooden base with a gold name plate. Drawn here, original to
// Twirly Tiles, so it stays sharp at any size and needs no image file.
import { useId } from 'react';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Polygon, Rect, Stop } from 'react-native-svg';

const OUTLINE = '#5A3A12';

export function ChampionsCupTrophy({ size = 64 }: { size?: number }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const gold = `gold${id}`;
  const goldDark = `goldDark${id}`;
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Defs>
        <LinearGradient id={gold} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#FFE9A0" />
          <Stop offset="0.45" stopColor="#F5C842" />
          <Stop offset="1" stopColor="#C98E1A" />
        </LinearGradient>
        <LinearGradient id={goldDark} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#F2CC5A" />
          <Stop offset="1" stopColor="#B07812" />
        </LinearGradient>
      </Defs>

      {/* Sparkles */}
      <Path d="M8 10l1.2 2.8L12 14l-2.8 1.2L8 18l-1.2-2.8L4 14l2.8-1.2z" fill="#FFE28A" />
      <Path d="M56 4l.9 2.1 2.1.9-2.1.9L56 10l-.9-2.1L53 7l2.1-.9z" fill="#FFE28A" />

      {/* Handles: wooden-toy loops on each side of the cup */}
      <Path d="M15 13c-7 0-9.5 4-8.5 8 1 4 5 6 9.5 6.5" fill="none" stroke={OUTLINE} strokeWidth={5.5} strokeLinecap="round" />
      <Path d="M15 13c-7 0-9.5 4-8.5 8 1 4 5 6 9.5 6.5" fill="none" stroke={`url(#${goldDark})`} strokeWidth={3} strokeLinecap="round" />
      <Path d="M49 13c7 0 9.5 4 8.5 8-1 4-5 6-9.5 6.5" fill="none" stroke={OUTLINE} strokeWidth={5.5} strokeLinecap="round" />
      <Path d="M49 13c7 0 9.5 4 8.5 8-1 4-5 6-9.5 6.5" fill="none" stroke={`url(#${goldDark})`} strokeWidth={3} strokeLinecap="round" />

      {/* Stem and knob */}
      <Path d="M28.5 33h7l1.5 11h-10z" fill={`url(#${goldDark})`} stroke={OUTLINE} strokeWidth={1.5} strokeLinejoin="round" />
      <Ellipse cx={32} cy={38} rx={5} ry={2.4} fill={`url(#${gold})`} stroke={OUTLINE} strokeWidth={1.5} />

      {/* Bowl */}
      <Path d="M13.5 9h37v5.5c0 11.5-8.2 19.5-18.5 19.5S13.5 26 13.5 14.5z" fill={`url(#${gold})`} stroke={OUTLINE} strokeWidth={1.8} strokeLinejoin="round" />
      {/* Rim */}
      <Rect x={11.5} y={5.5} width={41} height={5.5} rx={2.75} fill="#FBDA6E" stroke={OUTLINE} strokeWidth={1.8} />
      {/* Shine */}
      <Path d="M18.5 14c0 6 2.5 11 6.5 14" fill="none" stroke="#FFFFFF" strokeOpacity={0.55} strokeWidth={2.2} strokeLinecap="round" />

      {/* Emblem: the Twirly Tiles four-color tile, turned like a diamond */}
      <G transform="rotate(45 32 19)">
        <Rect x={26} y={13} width={12} height={12} rx={1.6} fill="#FFFFFF" stroke={OUTLINE} strokeWidth={1.4} />
        <Polygon points="32,19 27,14 37,14" fill="#E2402F" />
        <Polygon points="32,19 37,14 37,24" fill="#2361D3" />
        <Polygon points="32,19 37,24 27,24" fill="#F7BD22" />
        <Polygon points="32,19 27,24 27,14" fill="#3F9E46" />
      </G>
      <Circle cx={32} cy={19} r={1.6} fill="#FFFFFF" stroke={OUTLINE} strokeWidth={0.8} />

      {/* Wooden base: upper block with a gold name plate, wider plank below */}
      <Rect x={16} y={44} width={32} height={10.5} rx={2} fill="#B8773F" stroke={OUTLINE} strokeWidth={1.8} />
      <Rect x={16.9} y={44.9} width={30.2} height={2} rx={1} fill="#D99A5B" />
      <Rect x={23} y={47.5} width={18} height={4.5} rx={1.2} fill="#F5C842" stroke={OUTLINE} strokeWidth={1.2} />
      <Path d="M26 49.7h12" stroke="#B07812" strokeWidth={1} strokeLinecap="round" />
      <Rect x={10} y={54} width={44} height={7} rx={2.2} fill="#7A4B22" stroke={OUTLINE} strokeWidth={1.8} />
      <Path d="M13 57.5h38" stroke="#5E3818" strokeWidth={0.8} strokeLinecap="round" strokeOpacity={0.6} />
    </Svg>
  );
}
