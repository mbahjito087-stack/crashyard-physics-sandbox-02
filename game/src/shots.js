// The screenshot scenes behind ?shot=collapse|bridge|explosion|castle (with
// &seed=N). Each one plays the real rules forward from a fresh world for a
// fixed number of steps, steered by a small script (spawn here, detonate
// there), so the frame is what a short game really looks like — and the same
// seed always gives the same frame. Node-safe: only the world is used here.

import { MODE_BRIDGE, MODE_CASTLE, MODE_FREE, SCREEN_PLAY, STEP } from './world.js';

function runSteps(world, seconds) {
  const count = Math.round(seconds / STEP);
  for (let i = 0; i < count; i += 1) world.step(STEP);
}

/**
 * Set `world` to the named scene and return the screen to draw over it and
 * the best score to show. Unknown names fall back to the collapse scene.
 */
export function stageShot(name, world) {
  if (name === 'bridge') {
    world.reset(MODE_BRIDGE);
    // Lay a beam across the canyon, then roll a wheel along it: the frame
    // catches the wheel mid-crossing, the flag ahead of it. The wheel starts
    // on the beam with enough speed to beat rolling friction to the far bank.
    world.spawn('plank', 980, 792, { w: 360 });
    const wheel = world.spawn('wheel', 860, 758);
    wheel.vx = 650;
    runSteps(world, 0.55);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'explosion') {
    world.reset(MODE_CASTLE);
    runSteps(world, 0.5);
    // The bomb goes off INSIDE the pyramid: a blast above the castle only
    // shoves the crates down into the ground and the frame shows an intact
    // pyramid. From the middle the impulse throws the pieces outward.
    const bomb = world.spawn('bomb', 600, 700);
    world.detonate(bomb);
    runSteps(world, 1.4);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'castle') {
    world.reset(MODE_CASTLE);
    runSteps(world, 1);
    // One bomb on the left flank: the nearest target goes down, the rest of
    // the pyramid stands. Score 100.
    const bomb = world.spawn('bomb', 350, 780);
    world.detonate(bomb);
    runSteps(world, 1.2);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  // collapse (the default): a wrecker ball arcs into the free-play tower.
  world.reset(MODE_FREE);
  const wrecker = world.spawn('ball', 120, 480);
  wrecker.vx = 420;
  wrecker.vy = 40;
  runSteps(world, 1.6);
  return { screen: SCREEN_PLAY, best: 0 };
}
