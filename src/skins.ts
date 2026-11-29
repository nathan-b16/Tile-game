// Cosmetics sold in the Carpentry Workshop (and the earn-only ones), plus switching the
// app's look when the player equips one. See docs/league-plan.md for prices and rules.
import { INK, LOOK, PAINT, WOOD } from './theme';
import type { EnterKind } from './Tile';
import { BANNER_SCENES, type BannerScene } from './banners';

type WoodColors = typeof WOOD;
type InkColors = typeof INK;

export type WoodId = 'birch' | 'cherry' | 'maple' | 'walnut' | 'ebony' | 'teal' | 'gold' | 'velvet';
export type AnimationId = 'none' | EnterKind;
export type BannerId = 'none' | BannerScene;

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
  /** Premium Plus members only: free to use while the subscription is active. */
  plusOnly?: boolean;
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
  {
    id: 'velvet',
    name: 'Midnight Velvet',
    crowns: null,
    plusOnly: true, // the first Premium Plus extra (decided 2026-11-29)
    wood: { birch: '#3B2F5C', birchLight: '#554579', birchEdge: '#2A2045', groove: '#160F2A', drawer: '#47396C', grain: 'rgba(255, 255, 255, 0.05)' },
    ink: { main: '#F1EAFB', soft: '#C9BCE6', faint: 'rgba(241, 234, 251, 0.5)' },
  },
];

/** Tile animations: how the board moves when you go on to the next puzzle. Price in stars. */
export const ANIMATIONS: { id: AnimationId; name: string; stars: number | null; earnOnly?: boolean; line: string }[] = [
  { id: 'none', name: 'Plain', stars: null, line: 'The next board just appears' },
  { id: 'flip', name: 'Flip over', stars: 50, line: 'Every tile flips like a card, in a wave' },
  { id: 'spin', name: 'Spin out', stars: 50, line: 'Tiles spin in from nothing' },
  { id: 'tumble', name: 'Tumble down', stars: 50, line: 'Tiles drop into the tray and bounce' },
  { id: 'gold', name: 'Gold burst', stars: null, earnOnly: true, line: 'Tiles pop up in a gold sparkle. For League winners' },
];

/**
 * Banners: an illustrated picture at the top of your profile, on Home, and on your League
 * player card. Price in stars. Scenes are drawn in banners.tsx.
 */
export const BANNERS: { id: BannerId; name: string; stars: number | null; line: string }[] = [
  { id: 'none', name: 'No banner', stars: null, line: '' },
  ...BANNER_SCENES.map((b) => ({ id: b.id, name: b.name, line: b.line, stars: 100 })),
];

/** Daily clue budget per tier, and free Endless runs per day (see docs/pricing-plan.md). */
export const CLUES_PER_DAY = { free: 1, premium: 5, plus: 8 };
export const FREE_ENDLESS_RUNS = 3;

export const SHIELD_STARS = 10;
export const MAX_SHIELDS = 2;

export type Owned = { woods: WoodId[]; animations: AnimationId[]; banners: BannerId[] };
export type Equipped = { wood: WoodId; animation: AnimationId; banner: BannerId };

export const DEFAULT_OWNED: Owned = { woods: ['birch'], animations: ['none'], banners: ['none'] };
export const DEFAULT_EQUIPPED: Equipped = { wood: 'birch', animation: 'none', banner: 'none' };

/**
 * Switch the app's look. The theme objects are shared and every component reads them while
 * drawing, so calling this before a render is enough for the whole screen to follow.
 */
export function applySkin(e: Equipped, plusActive = false) {
  const found = WOODS.find((w) => w.id === e.wood) ?? WOODS[0];
  // A members-only wood goes back to Birch when Premium Plus ends (it stays selected for when they return).
  const wood = found.plusOnly && !plusActive ? WOODS[0] : found;
  Object.assign(WOOD, wood.wood);
  Object.assign(INK, wood.ink);
  PAINT.wood = { face: wood.wood.birchLight, side: wood.wood.birchEdge };
  LOOK.banner = e.banner;
  LOOK.pattern = wood.pattern ?? 'grain';
  LOOK.chip = wood.chip ?? LOOK.chip;
}
