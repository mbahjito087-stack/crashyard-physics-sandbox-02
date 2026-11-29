// A small seeded random number generator: the same seed always gives the same
// sequence, which is what makes the staged scenes repeatable and the simulation
// deterministic. mulberry32: fast, tiny, and good enough for a toybox game.

export function makeRng(seed) {
  let state = seed | 0;
  if (state === 0) state = 0x9e3779b9;
  return function next() {
    state = (state + 0x6d2b79f5) | 0;
    let mix = Math.imul(state ^ (state >>> 15), 1 | state);
    mix = (mix + Math.imul(mix ^ (mix >>> 7), 61 | mix)) ^ mix;
    return ((mix ^ (mix >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random value in [low, high). */
export function range(rng, low, high) {
  return low + rng() * (high - low);
}

/** Pick one element of `items` using `rng`. */
export function pick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}
