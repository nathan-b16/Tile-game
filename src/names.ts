// Suggested display names: a wood and an animal or tile word, plus a number ("OakFox42").
const FIRST = ['Oak', 'Maple', 'Pine', 'Cedar', 'Birch', 'Willow', 'Hazel', 'Elm', 'Ash', 'Alder', 'Rowan', 'Teak', 'Cherry', 'Walnut', 'Juniper', 'Aspen'];
const SECOND = ['Fox', 'Twirl', 'Bee', 'Tile', 'Owl', 'Spin', 'Wren', 'Badger', 'Cub', 'Pip', 'Moss', 'Acorn', 'Finch', 'Otter', 'Knot', 'Sprout'];

function rng(seed: number) {
  let s = seed % 2147483647 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** A suggested wooden display name, e.g. "OakFox42". The same seed gives the same name. */
export function suggestName(seed = Date.now()) {
  const r = rng(seed);
  return `${FIRST[Math.floor(r() * FIRST.length)]}${SECOND[Math.floor(r() * SECOND.length)]}${Math.floor(r() * 90) + 10}`;
}
