// The whole app is the wooden toy: the screen is the birch tray, text is printed ink,
// buttons are painted blocks. The four toy colors are the only accents.

export const WOOD = {
  birch: '#E6C089', // screen / tray surface
  birchLight: '#F0D4A4', // top edge highlight of raised wood
  birchEdge: '#C4924F', // side/bottom edge of raised wood
  groove: '#7A4B22', // dark recess the tiles sit in
  drawer: '#CFA064', // the games drawer
  grain: 'rgba(122, 75, 34, 0.09)',
};

export const INK = {
  main: '#3A2313', // printed text
  soft: '#76512F',
  faint: 'rgba(58, 35, 19, 0.45)',
};

/** Painted block colors: face + the darker side you see below it. */
export const PAINT = {
  red: { face: '#E2402F', side: '#A9281B' },
  blue: { face: '#2361D3', side: '#173F8F' },
  yellow: { face: '#F7BD22', side: '#B98A0B' },
  green: { face: '#3F9E46', side: '#286B2D' },
  wood: { face: '#F0D4A4', side: '#C4924F' },
};

export type Paint = keyof typeof PAINT;

/**
 * The equipped home banner and background pattern (see skins.ts). WOOD, INK, PAINT.wood and LOOK are
 * switched in place by applySkin(), so always read them while drawing, never copy them at startup.
 */
export const LOOK: { banner: string; pattern: 'grain' | 'planks'; chip: string; symbols: boolean } = {
  banner: 'none',
  /** Settings → Tile symbols: draw a shape on every color (set by the app each render). */
  symbols: false,
  /** Background drawing: plain wood grain, or weathered painted planks (paint = WOOD.birch). */
  pattern: 'grain',
  /** Bare-wood color showing through chipped paint (planks only). */
  chip: '#C9A66B',
};

export const FONT = {
  display: 'Grandstander_800ExtraBold',
  bold: 'Grandstander_700Bold',
  body: 'Grandstander_500Medium',
};
