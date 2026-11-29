// Seeded randomness for CRASHYARD.
// One small job: hand the game a repeatable stream of numbers from a single
// integer seed, so one seed always builds the same yard and the same
// screenshot. Nothing in the game rolls dice except through here.
export function mulberry32(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  return function next() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick one element of `items` using the stream. */
export function pick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}

/** A float in [min, max) from the stream. */
export function floatBetween(rng, min, max) {
  return min + rng() * (max - min);
}

/** A whole number in [min, max] from the stream. */
export function intBetween(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}
