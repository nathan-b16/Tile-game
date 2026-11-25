// Cosmetics sold in the Carpentry Workshop (and the earn-only ones), plus switching the
// app's look when the player equips one. See docs/league-plan.md for prices and rules.
import { INK, LOOK, PAINT, WOOD } from './theme';

type WoodColors = typeof WOOD;
type InkColors = typeof INK;

export type WoodId = 'birch' | 'cherry' | 'maple' | 'walnut' | 'ebony' | 'teal' | 'gold';
export type FinishId = 'standard' | 'lacquer' | 'chalk' | 'pastel' | 'goldEdge';
export type BannerId = 'none' | 'pinwheels' | 'stripes' | 'checker' | 'confetti';

const DARK_INK: InkColors = { main: '#3A2313', soft: '#76512F', faint: 'rgba(58, 35, 19, 0.45)' };
const LIGHT_INK: InkColors = { main: '#F6E9D6', soft: '#D8C1A2', faint: 'rgba(246, 233, 214, 0.5)' };

/**
 * Wood backgrounds (= tray woods): change the screen, trays and drawer together.
 * Price in crowns; `earnOnly` items are never sold (league rewards).
 */
export const WOODS: {
  id: WoodId;
  name: string;
  crowns: number | null;
  earnOnly?: boolean;
  wood: WoodColors;
  ink: InkColors;
  /** 'planks' = weathered painted planks; WOOD.birch is the paint, `chip` the bare wood beneath. */
  pattern?: 'planks';
  chip?: string;
}[] = [
  {
    id: 'birch',
    name: 'Birch',
    crowns: null, // everyone starts with it
    wood: { birch: '#E6C089', birchLight: '#F0D4A4', birchEdge: '#C4924F', groove: '#7A4B22', drawer: '#CFA064', grain: 'rgba(122, 75, 34, 0.09)' },
    ink: DARK_INK,
  },
  {
    id: 'cherry',
    name: 'Cherry',
    crowns: 50,
    wood: { birch: '#D49A6E', birchLight: '#E6B48C', birchEdge: '#A9653F', groove: '#5C2C16', drawer: '#C4855A', grain: 'rgba(92, 44, 22, 0.10)' },
    ink: { main: '#3A1A0C', soft: '#6E3B22', faint: 'rgba(58, 26, 12, 0.45)' },
  },
  {
    id: 'maple',
    name: 'Maple',
    crowns: 50,
    wood: { birch: '#F0DDB4', birchLight: '#F8EBCF', birchEdge: '#D3B27A', groove: '#8E6430', drawer: '#E4CC98', grain: 'rgba(142, 100, 48, 0.08)' },
    ink: { main: '#3E2A14', soft: '#7A5A34', faint: 'rgba(62, 42, 20, 0.45)' },
  },
  {
    id: 'walnut',
    name: 'Dark Walnut',
    crowns: 50,
    wood: { birch: '#6E4B33', birchLight: '#87603F', birchEdge: '#4E3322', groove: '#2E1D12', drawer: '#5F4029', grain: 'rgba(20, 10, 4, 0.18)' },
    ink: LIGHT_INK,
  },
  {
    id: 'ebony',
    name: 'Ebony',
    crowns: 50,
    wood: { birch: '#2F2926', birchLight: '#463D38', birchEdge: '#1E1916', groove: '#141010', drawer: '#3A322E', grain: 'rgba(255, 255, 255, 0.04)' },
    ink: { main: '#F2E9DF', soft: '#C8B9A8', faint: 'rgba(242, 233, 223, 0.5)' },
  },
  {
    id: 'teal',
    name: 'Weathered Teal',
    crowns: 50,
    pattern: 'planks',
    chip: '#C8A675',
    wood: { birch: '#1E9FB0', birchLight: '#5CC3CF', birchEdge: '#137784', groove: '#0B4550', drawer: '#1B8E9D', grain: 'rgba(0, 40, 48, 0.10)' },
    ink: { main: '#062A30', soft: '#0D4A53', faint: 'rgba(6, 42, 48, 0.45)' },
  },
  {
    id: 'gold',
    name: 'Gold-inlaid',
    crowns: null,
    earnOnly: true, // top league finishers only
    wood: { birch: '#E3C26E', birchLight: '#F0D68F', birchEdge: '#B8902F', groove: '#5E4310', drawer: '#D6B15A', grain: 'rgba(94, 67, 16, 0.10)' },
    ink: DARK_INK,
  },
];

/** Tile finishes: a layer over every tile. Price in stars. */
export const FINISHES: { id: FinishId; name: string; stars: number | null; line: string }[] = [
  { id: 'standard', name: 'Painted', stars: null, line: 'The original painted blocks' },
  { id: 'lacquer', name: 'Glossy lacquer', stars: 50, line: 'A shiny coat that catches the light' },
  { id: 'chalk', name: 'Chalk paint', stars: 50, line: 'Soft and matte' },
  { id: 'pastel', name: 'Pastel', stars: 50, line: 'Light, gentle colors' },
  { id: 'goldEdge', name: 'Gold edge', stars: 50, line: 'A gold rim on every tile' },
];

/** Banners: a strip behind the name on the home screen. Price in stars. */
export const BANNERS: { id: BannerId; name: string; stars: number | null }[] = [
  { id: 'none', name: 'Plain', stars: null },
  { id: 'pinwheels', name: 'Pinwheels', stars: 100 },
  { id: 'stripes', name: 'Toy stripes', stars: 100 },
  { id: 'checker', name: 'Checkerboard', stars: 100 },
  { id: 'confetti', name: 'Confetti', stars: 100 },
];

/** Daily clue budget per tier, and free Endless runs per day (see docs/pricing-plan.md). */
export const CLUES_PER_DAY = { free: 1, premium: 5 };
export const FREE_ENDLESS_RUNS = 3;

export const SHIELD_STARS = 10;
export const MAX_SHIELDS = 2;

export type Owned = { woods: WoodId[]; finishes: FinishId[]; banners: BannerId[] };
export type Equipped = { wood: WoodId; finish: FinishId; banner: BannerId };

export const DEFAULT_OWNED: Owned = { woods: ['birch'], finishes: ['standard'], banners: ['none'] };
export const DEFAULT_EQUIPPED: Equipped = { wood: 'birch', finish: 'standard', banner: 'none' };

/**
 * Switch the app's look. The theme objects are shared and every component reads them while
 * drawing, so calling this before a render is enough for the whole screen to follow.
 */
export function applySkin(e: Equipped) {
  const wood = WOODS.find((w) => w.id === e.wood) ?? WOODS[0];
  Object.assign(WOOD, wood.wood);
  Object.assign(INK, wood.ink);
  PAINT.wood = { face: wood.wood.birchLight, side: wood.wood.birchEdge };
  LOOK.finish = e.finish;
  LOOK.banner = e.banner;
  LOOK.pattern = wood.pattern ?? 'grain';
  LOOK.chip = wood.chip ?? LOOK.chip;
}
