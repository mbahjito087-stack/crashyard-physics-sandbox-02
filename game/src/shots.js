// The screenshot scenes behind ?shot=collapse|bridge|explosion|castle. Each
// one plays the real rules forward from a fresh seeded world for a fixed
// number of steps, steered by scripted spawns only, so the frame is what a
// short game really looks like — and the same seed always gives the same
// frame. The game freezes on the staged frame; nothing after it is random.
import { FIXED_DT, YARD_W, FLOOR_Y, clearYard, buildCastle, buildBridge, spawnPart, explode, stepWorld, placeBody } from './world.js';
import { makeBody, setPinned } from './physics.js';

const SHOTS = [
  { name: '1-collapse.jpg', query: '?shot=collapse&seed=7' },
  { name: '2-bridge.jpg', query: '?shot=bridge&seed=7' },
  { name: '3-explosion.jpg', query: '?shot=explosion&seed=7' },
  { name: '4-castle.jpg', query: '?shot=castle&seed=7' },
];

/** The four screenshots, in cover order. */
export function shotList() {
  return SHOTS;
}

/** Run the world forward `seconds` in fixed steps. */
function runSteps(world, seconds) {
  const steps = Math.round(seconds / FIXED_DT);
  for (let i = 0; i < steps; i += 1) stepWorld(world, FIXED_DT);
}

/**
 * Set `world` to the named scene and freeze it there. Any other name is the
 * collapse scene. Returns the screen the game should draw over it.
 */
export function stageShot(name, world) {
  if (name === 'bridge') return stageBridge(world);
  if (name === 'explosion') return stageExplosion(world);
  if (name === 'castle') return stageCastle(world);
  return stageCollapse(world);
}

function stageCollapse(world) {
  clearYard(world);
  world.challenge = 'free';
  // A tall tower of crates and planks, left of centre this time. Every
  // piece sits exactly on the one below, so the tower stands still until
  // the wrecker arrives — the collapse is the player's doing, not a
  // spawn overlap.
  const tx = 620;
  const crateAt = (x, y) => placeBody(world, makeBody({
    kind: 'box', x, y, w: 40, h: 40, density: 0.0011, restitution: 0.12,
    color: '#c98a3d', label: 'crate',
  }));
  const plankAt = (x, y, w) => placeBody(world, makeBody({
    kind: 'box', x, y, w, h: 14, density: 0.0008, restitution: 0.1,
    friction: 0.7, color: '#a9713a', label: 'plank',
  }));
  crateAt(tx, FLOOR_Y - 20);
  crateAt(tx, FLOOR_Y - 60);
  plankAt(tx, FLOOR_Y - 87, 130);
  crateAt(tx - 28, FLOOR_Y - 114);
  crateAt(tx + 28, FLOOR_Y - 114);
  plankAt(tx, FLOOR_Y - 141, 130);
  crateAt(tx, FLOOR_Y - 168);
  placeBody(world, makeBody({
    kind: 'box', x: tx, y: FLOOR_Y - 206, w: 36, h: 36, density: 0.001,
    restitution: 0.1, color: '#d63031', label: 'target',
  }));
  world.targetsTotal += 1;
  // A second, shorter stack for depth, with a ball on top.
  crateAt(tx + 210, FLOOR_Y - 20);
  crateAt(tx + 210, FLOOR_Y - 60);
  plankAt(tx + 210, FLOOR_Y - 87, 130);
  placeBody(world, makeBody({
    kind: 'circle', x: tx + 210, y: FLOOR_Y - 116, r: 22, density: 0.0009,
    restitution: 0.55, color: '#e74c3c', label: 'ball',
  }));
  // A pinned plank ramp beside the tower: balls roll down it.
  const ramp = plankAt(tx - 220, FLOOR_Y - 90, 130);
  if (ramp) {
    ramp.angle = -0.5;
    setPinned(ramp, true);
  }
  // Loose balls rolling in from the left.
  spawnPart(world, 'ball', 200, FLOOR_Y - 120);
  spawnPart(world, 'ball', 260, FLOOR_Y - 200);
  // The wrecker, pulled back and let go toward the tower.
  const wrecker = spawnPart(world, 'wrecker', 380, 420);
  if (wrecker) {
    wrecker.x = 380 - 260;
    wrecker.y = 40 + 300;
    wrecker.vx = 420;
  }
  // Let the tower settle a breath, then the ball arrives mid-swing and the
  // tower starts coming apart.
  runSteps(world, 2.2);
  return { screen: 'play' };
}

function stageBridge(world) {
  buildBridge(world);
  // One long beam across the whole canyon, resting on both banks.
  const beam = makeBody({
    kind: 'box', x: 980, y: FLOOR_Y - 7, w: 320, h: 14,
    density: 0.0008, restitution: 0.1, friction: 0.7, color: '#a9713a', label: 'plank', id: 100001,
  });
  world.bodies.push(beam);
  // A wheel rolling across the beams toward the flag — still mid-crossing
  // when the frame freezes, so the bridge itself stays visible.
  const wheel = spawnPart(world, 'wheel', 840, FLOOR_Y - 90);
  if (wheel) {
    wheel.vx = 190;
    wheel.av = 4;
  }
  const b1 = spawnPart(world, 'ball', 500, 120);
  if (b1) b1.vx = 60;
  const b2 = spawnPart(world, 'ball', 700, 60);
  if (b2) b2.vx = -40;
  spawnPart(world, 'ball', 180, FLOOR_Y - 160);
  spawnPart(world, 'crate', 1150, FLOOR_Y - 21);
  runSteps(world, 1.5);
  return { screen: 'play' };
}

function stageExplosion(world) {
  clearYard(world);
  world.challenge = 'free';
  // A wide pyramid of balls and crates, packed tight but never overlapping:
  // each row sits exactly on the row below, so it stands still until the bomb.
  const cx = YARD_W / 2;
  const gy = FLOOR_Y;
  const ballAt = (x, y) => placeBody(world, makeBody({
    kind: 'circle', x, y, r: 20, density: 0.0009, restitution: 0.55,
    color: '#e74c3c', label: 'ball',
  }));
  const crateAt = (x, y) => placeBody(world, makeBody({
    kind: 'box', x, y, w: 40, h: 40, density: 0.0011, restitution: 0.12,
    color: '#c98a3d', label: 'crate',
  }));
  for (let i = 0; i < 6; i += 1) ballAt(cx - 110 + i * 44, gy - 20);
  for (let i = 0; i < 5; i += 1) crateAt(cx - 88 + i * 44, gy - 60);
  for (let i = 0; i < 4; i += 1) ballAt(cx - 66 + i * 44, gy - 100);
  for (let i = 0; i < 3; i += 1) crateAt(cx - 44 + i * 44, gy - 140);
  placeBody(world, makeBody({
    kind: 'box', x: cx, y: gy - 178, w: 36, h: 36, density: 0.001,
    restitution: 0.1, color: '#d63031', label: 'target',
  }));
  world.targetsTotal += 1;
  // A couple of bystanders off to the sides.
  spawnPart(world, 'wheel', 240, gy - 30);
  spawnPart(world, 'wheel', 1040, gy - 30);
  spawnPart(world, 'ball', 180, gy - 140);
  // Settle, then blow the middle of the pyramid apart.
  runSteps(world, 0.6);
  explode(world, cx, gy - 110);
  runSteps(world, 0.42);
  return { screen: 'play' };
}

function stageCastle(world) {
  buildCastle(world);
  // One target already knocked loose, lying on the grass — tipped far
  // enough that it counts as down (score 100, 1/5 on the HUD).
  const targets = world.bodies.filter((b) => b.label === 'target');
  const fallen = targets[targets.length - 1];
  if (fallen) {
    fallen.x = 640;
    fallen.y = FLOOR_Y - 18;
    fallen.angle = 1.0;
    fallen.vx = -60;
  }
  // The wrecker, mid-swing into the castle's left tower.
  const wrecker = spawnPart(world, 'wrecker', 560, 430);
  if (wrecker) {
    wrecker.x = 560 - 250;
    wrecker.y = 40 + 320;
    wrecker.vx = 460;
  }
  runSteps(world, 1.35);
  return { screen: 'play' };
}
