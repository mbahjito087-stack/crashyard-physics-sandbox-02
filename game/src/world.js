// The world of CRASHYARD: the bodies, the step that moves them, the tools'
// spawns, the challenges, the particles and the explosions. physics.js knows
// how two bodies touch; this file knows what a CRASHYARD yard holds and
// what happens in it from one tick to the next.
import { makeBody, setPinned, findContact, solveContact, addImpulse, keepInBounds } from './physics.js';
import { mulberry32, pick, floatBetween } from './rng.js';

export const YARD_W = 1280;
export const YARD_H = 720;
export const FLOOR_Y = 660;
export const FIXED_DT = 1 / 120;
export const MAX_PARTS = 260;

// The canyon in the bridge challenge: floor stops here and starts again.
export const GAP_LEFT = 860;
export const GAP_RIGHT = 1100;
export const FLAG_X = 1190;

export const BALL_COLORS = ['#e74c3c', '#f39c12', '#3498db', '#2ecc71', '#9b59b6', '#1abc9c'];
export const CRATE_COLOR = '#c98a3d';
export const PLANK_COLOR = '#a9713a';
export const WHEEL_COLOR = '#2c3e50';
export const TARGET_COLOR = '#d63031';

let nextId = 1;

/** A fresh, empty yard. `seed` drives every random choice inside it. */
export function createWorld(seed = 1) {
  nextId = 1;
  const world = {
    seed,
    rng: mulberry32(seed),
    bodies: [],
    rods: [], // swinging wreckers: { ax, ay, len, body }
    particles: [],
    time: 0,
    gravity: { x: 0, y: 900 },
    gravityName: 'Earth',
    wind: 0,
    windName: 'Calm',
    paused: false,
    shake: 0,
    score: 0,
    challenge: 'castle', // 'castle' | 'star' | 'bridge' | 'free'
    targetsTotal: 0,
    targetsDown: 0,
    challengeWon: false,
    starTouched: false,
    bridgeCrossed: false,
    star: { x: YARD_W - 170, y: 150, r: 26 },
    spawned: 0,
    knocked: 0,
    events: [], // { at, text } — recent moments for the HUD log
    lastImpact: null,
  };
  layGround(world, false);
  return world;
}

/** The floor and the two side walls, all fixed bodies. `gap` opens the canyon. */
export function layGround(world, gap) {
  world.bodies = world.bodies.filter((b) => b.label !== 'ground' && b.label !== 'wall');
  world.gap = gap;
  const floor = (cx, w) => makeBody({
    kind: 'box', x: cx, y: FLOOR_Y + 30, w, h: 60,
    fixed: true, color: '#5d8a4a', label: 'ground', id: nextId++,
  });
  if (gap) {
    world.bodies.push(floor((GAP_LEFT - 100) / 2, GAP_LEFT + 100));
    world.bodies.push(floor((GAP_RIGHT + YARD_W + 100) / 2, YARD_W + 100 - GAP_RIGHT));
  } else {
    world.bodies.push(floor(YARD_W / 2, YARD_W + 200));
  }
  world.bodies.push(makeBody({
    kind: 'box', x: -30, y: YARD_H / 2, w: 60, h: YARD_H * 2,
    fixed: true, color: '#00000000', label: 'wall', id: nextId++,
  }));
  world.bodies.push(makeBody({
    kind: 'box', x: YARD_W + 30, y: YARD_H / 2, w: 60, h: YARD_H * 2,
    fixed: true, color: '#00000000', label: 'wall', id: nextId++,
  }));
}

/** Empty the yard of every loose piece and reset the score. */
export function clearYard(world) {
  world.bodies = world.bodies.filter((b) => b.fixed);
  world.rods = [];
  world.particles = [];
  world.score = 0;
  world.targetsDown = 0;
  world.targetsTotal = 0;
  world.challengeWon = false;
  world.starTouched = false;
  world.bridgeCrossed = false;
  world.spawned = 0;
  world.knocked = 0;
  world.events = [];
}

function note(world, text) {
  world.events.unshift({ at: world.time, text });
  if (world.events.length > 4) world.events.pop();
}

function addBody(world, body) {
  if (world.bodies.length >= MAX_PARTS + 3) return null;
  body.id = nextId++;
  world.bodies.push(body);
  world.spawned += 1;
  return body;
}

/** Place a fully-specified body (exact size and position) in the world. */
export function placeBody(world, body) {
  return addBody(world, body);
}

/** Spawn one piece at (x, y) for the named tool. Returns the body or null. */
export function spawnPart(world, tool, x, y) {
  const rng = world.rng;
  if (tool === 'ball') {
    const r = 14 + rng() * 16;
    return addBody(world, makeBody({
      kind: 'circle', x, y, r, density: 0.0009, restitution: 0.55,
      color: pick(rng, BALL_COLORS), label: 'ball',
    }));
  }
  if (tool === 'crate') {
    const s = 34 + rng() * 16;
    return addBody(world, makeBody({
      kind: 'box', x, y, w: s, h: s, density: 0.0011, restitution: 0.12,
      color: CRATE_COLOR, label: 'crate',
    }));
  }
  if (tool === 'plank') {
    const len = 110 + rng() * 60;
    return addBody(world, makeBody({
      kind: 'box', x, y, w: len, h: 14, angle: (rng() - 0.5) * 0.6,
      density: 0.0008, restitution: 0.1, friction: 0.7,
      color: PLANK_COLOR, label: 'plank',
    }));
  }
  if (tool === 'wheel') {
    return addBody(world, makeBody({
      kind: 'circle', x, y, r: 30, density: 0.0016, restitution: 0.3,
      friction: 0.9, color: WHEEL_COLOR, label: 'wheel',
    }));
  }
  if (tool === 'target') {
    const body = addBody(world, makeBody({
      kind: 'box', x, y, w: 36, h: 36, density: 0.001, restitution: 0.1,
      color: TARGET_COLOR, label: 'target',
    }));
    if (body) world.targetsTotal += 1;
    return body;
  }
  if (tool === 'wrecker') {
    // A heavy steel ball hung from a crane arm above the drop point.
    const anchorX = Math.max(120, Math.min(YARD_W - 120, x));
    const anchorY = 40;
    const len = Math.max(120, y - anchorY);
    const ball = addBody(world, makeBody({
      kind: 'circle', x: anchorX, y: anchorY + len, r: 34, density: 0.004,
      restitution: 0.2, friction: 0.4, color: '#3d4451', label: 'wrecker',
    }));
    if (!ball) return null;
    world.rods.push({ ax: anchorX, ay: anchorY, len, body: ball });
    return ball;
  }
  return null;
}

/** The topmost loose body near (x, y), or null. Pinned bodies count too,
 * so the pin tool can release them again. */
export function bodyAt(world, x, y) {
  for (let i = world.bodies.length - 1; i >= 0; i -= 1) {
    const b = world.bodies[i];
    if (b.fixed && !b.pinned) continue;
    if (b.kind === 'circle') {
      if ((b.x - x) ** 2 + (b.y - y) ** 2 <= (b.r + 6) ** 2) return b;
    } else if (Math.abs(b.x - x) <= b.w / 2 + 6 && Math.abs(b.y - y) <= b.h / 2 + 6) {
      return b;
    }
  }
  return null;
}

/** Pin a body in place, or release a pinned one. Returns true when it changed. */
export function pinAt(world, x, y) {
  const body = bodyAt(world, x, y);
  if (!body) return false;
  setPinned(body, !body.pinned);
  burst(world, x, y, body.pinned ? '#ffd93d' : '#bbbbbb', 8, 140);
  note(world, body.pinned ? 'Pinned in place — click again to release.' : 'Pin released.');
  return true;
}

/** Remove the topmost loose body near (x, y). Returns true when one went. */
export function eraseAt(world, x, y) {
  const body = bodyAt(world, x, y);
  if (!body) return false;
  if (body.label === 'target') world.targetsTotal -= 1;
  world.bodies.splice(world.bodies.indexOf(body), 1);
  world.rods = world.rods.filter((rod) => rod.body !== body);
  burst(world, x, y, '#bbbbbb', 10, 160);
  return true;
}

/** A bomb goes off at (x, y): a radial shove, sparks, smoke and a shake. */
export function explode(world, x, y) {
  const radius = 260;
  const power = 900;
  for (const b of world.bodies) {
    if (b.fixed || b.invMass === 0) continue;
    const dx = b.x - x;
    const dy = b.y - y;
    const dist = Math.hypot(dx, dy);
    if (dist > radius + 40) continue;
    const fall = 1 - Math.min(1, dist / (radius + 40));
    // A velocity kick, not a raw impulse: light pieces fly, heavy ones budge.
    const kick = (power * fall + 260) / Math.sqrt(1 + (1 / b.invMass) * 0.15);
    const nx = dist === 0 ? 0 : dx / dist;
    const ny = dist === 0 ? -1 : dy / dist;
    b.vx += nx * kick;
    b.vy += ny * kick - 170 * fall;
    b.av += (world.rng() - 0.5) * 6;
  }
  burst(world, x, y, '#ff9f1c', 26, 420);
  burst(world, x, y, '#ff5a3c', 18, 320);
  burst(world, x, y, '#666666', 12, 180);
  world.shake = 14;
  note(world, 'BOOM! A bomb went off.');
}

/** A spray of short-lived dots, for impacts, bombs and confetti. */
export function burst(world, x, y, color, count, speed) {
  for (let i = 0; i < count; i += 1) {
    const a = world.rng() * Math.PI * 2;
    const v = speed * (0.3 + world.rng() * 0.7);
    world.particles.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 60,
      life: 0.5 + world.rng() * 0.5,
      age: 0,
      size: 2 + world.rng() * 4,
      color,
    });
  }
  if (world.particles.length > 600) world.particles.splice(0, world.particles.length - 600);
}

/** Build the castle challenge: a red-target fort on the right of the yard. */
export function buildCastle(world) {
  clearYard(world);
  layGround(world, false);
  world.challenge = 'castle';
  const gy = FLOOR_Y;
  // Every piece is placed at exact size and height, so the fort stands
  // still until the player knocks it down: 40x40 crates stacked touching,
  // a 200-long beam across both tower tops, targets sitting on top.
  const crateAt = (x, y) => addBody(world, makeBody({
    kind: 'box', x, y, w: 40, h: 40, density: 0.0011, restitution: 0.12,
    color: CRATE_COLOR, label: 'crate',
  }));
  const targetAt = (x, y) => {
    const body = addBody(world, makeBody({
      kind: 'box', x, y, w: 36, h: 36, density: 0.001, restitution: 0.1,
      color: TARGET_COLOR, label: 'target',
    }));
    if (body) world.targetsTotal += 1;
    return body;
  };
  const tower = (cx) => {
    crateAt(cx, gy - 20);
    crateAt(cx, gy - 60);
    crateAt(cx, gy - 100);
    targetAt(cx, gy - 138);
  };
  tower(830);
  tower(990);
  addBody(world, makeBody({
    kind: 'box', x: 910, y: gy - 127, w: 200, h: 14, density: 0.0008,
    restitution: 0.1, friction: 0.7, color: PLANK_COLOR, label: 'plank',
  }));
  targetAt(910, gy - 152);
  targetAt(870, gy - 18);
  targetAt(950, gy - 18);
  crateAt(910, gy - 20);
  note(world, 'Challenge: knock every red target off the castle!');
}

/** Build the star challenge: a gold star floats high; tower up and touch it. */
export function buildStar(world) {
  clearYard(world);
  layGround(world, false);
  world.challenge = 'star';
  // A few starter crates so the player is not starting from bare ground,
  // placed exactly so they sit still: two 40x40 crates and a beam on top.
  addBody(world, makeBody({
    kind: 'box', x: 300, y: FLOOR_Y - 20, w: 40, h: 40, density: 0.0011,
    restitution: 0.12, color: CRATE_COLOR, label: 'crate',
  }));
  addBody(world, makeBody({
    kind: 'box', x: 344, y: FLOOR_Y - 20, w: 40, h: 40, density: 0.0011,
    restitution: 0.12, color: CRATE_COLOR, label: 'crate',
  }));
  addBody(world, makeBody({
    kind: 'box', x: 322, y: FLOOR_Y - 47, w: 120, h: 14, density: 0.0008,
    restitution: 0.1, friction: 0.7, color: PLANK_COLOR, label: 'plank',
  }));
  note(world, 'Challenge: build a tower and touch the gold star!');
}

/** Build the bridge challenge: a canyon splits the yard; span it, roll over. */
export function buildBridge(world) {
  clearYard(world);
  layGround(world, true);
  world.challenge = 'bridge';
  // Starter materials on the near edge: two planks stacked flat, a crate
  // and one wheel ready to roll. Placed exactly, so nothing shifts.
  addBody(world, makeBody({
    kind: 'box', x: 700, y: FLOOR_Y - 7, w: 140, h: 14, density: 0.0008,
    restitution: 0.1, friction: 0.7, color: PLANK_COLOR, label: 'plank',
  }));
  addBody(world, makeBody({
    kind: 'box', x: 700, y: FLOOR_Y - 24, w: 140, h: 14, density: 0.0008,
    restitution: 0.1, friction: 0.7, color: PLANK_COLOR, label: 'plank',
  }));
  addBody(world, makeBody({
    kind: 'box', x: 620, y: FLOOR_Y - 20, w: 40, h: 40, density: 0.0011,
    restitution: 0.12, color: CRATE_COLOR, label: 'crate',
  }));
  spawnPart(world, 'wheel', 300, FLOOR_Y - 30);
  note(world, 'Challenge: bridge the canyon and roll a wheel to the flag!');
}

/** Switch the gravity preset. */
export function setGravity(world, name) {
  const presets = {
    Earth: { x: 0, y: 900 },
    Moon: { x: 0, y: 320 },
    Zero: { x: 0, y: 0 },
    Flip: { x: 0, y: -900 },
  };
  world.gravity = presets[name] ?? presets.Earth;
  world.gravityName = name;
  note(world, `Gravity: ${name}.`);
}

/** Cycle the wind: calm, breeze left, gale right. */
export function cycleWind(world) {
  const order = [
    { name: 'Calm', value: 0 },
    { name: 'Breeze ←', value: -120 },
    { name: 'Gale →', value: 260 },
  ];
  const next = order[(order.findIndex((o) => o.name === world.windName) + 1) % order.length];
  world.wind = next.value;
  world.windName = next.name;
  note(world, `Wind: ${next.name}.`);
}

// ---- the tick --------------------------------------------------------------

/** Advance the world by `dt` seconds (one fixed step of FIXED_DT in practice). */
export function stepWorld(world, dt) {
  world.time += dt;
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 26);
  const bodies = world.bodies;
  for (const b of bodies) {
    if (b.fixed) continue;
    b.vy += world.gravity.y * dt;
    b.vx += (world.gravity.x + world.wind) * dt;
    // A whisper of air drag keeps fast spins from running away.
    b.vx *= 0.9995;
    b.vy *= 0.9995;
    b.av *= 0.999;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.angle += b.av * dt;
  }
  // Wrecker rods: pin each ball to its anchor at a fixed distance.
  for (const rod of world.rods) {
    const b = rod.body;
    const dx = b.x - rod.ax;
    const dy = b.y - rod.ay;
    const dist = Math.hypot(dx, dy);
    if (dist === 0) continue;
    const diff = (dist - rod.len) / dist;
    b.x -= dx * diff;
    b.y -= dy * diff;
    const nx = dx / dist;
    const ny = dy / dist;
    const radial = b.vx * nx + b.vy * ny;
    b.vx -= nx * radial;
    b.vy -= ny * radial;
  }
  // Collisions, three passes so stacks settle instead of jittering. The
  // first pass also records the hardest hit, for the thud sound and dust.
  world.lastImpact = null;
  for (let pass = 0; pass < 3; pass += 1) {
    for (let i = 0; i < bodies.length; i += 1) {
      for (let j = i + 1; j < bodies.length; j += 1) {
        const a = bodies[i];
        const c = bodies[j];
        if (a.invMass === 0 && c.invMass === 0) continue;
        // Cheap reject for two circles far apart on the x axis.
        if (a.kind === 'circle' && c.kind === 'circle' && Math.abs(a.x - c.x) > a.r + c.r + 4) continue;
        const contact = findContact(a, c);
        if (!contact) continue;
        if (pass === 0) {
          const speed = Math.hypot(a.vx - c.vx, a.vy - c.vy);
          if (speed > 260 && (!world.lastImpact || speed > world.lastImpact.speed)) {
            world.lastImpact = { speed, x: contact.px, y: contact.py };
          }
        }
        solveContact(a, c, contact);
      }
    }
  }
  if (world.lastImpact && world.rng() < 0.5) {
    burst(world, world.lastImpact.x, world.lastImpact.y, '#d8cfc0', 3, 90);
  }
  // Targets: a red block counts as down once it has fallen off its perch.
  for (const b of bodies) {
    if (b.label !== 'target' || b.countedDown) continue;
    if (b.y > FLOOR_Y - 10 || Math.abs(b.angle) > 0.9) {
      b.countedDown = true;
      world.targetsDown += 1;
      world.score += 100;
      world.knocked += 1;
      burst(world, b.x, b.y, '#ff5a5a', 14, 240);
      note(world, `Target down! ${world.targetsDown}/${world.targetsTotal}`);
      if (world.challenge === 'castle' && world.targetsDown >= world.targetsTotal && world.targetsTotal > 0) {
        world.challengeWon = true;
        world.score += 500;
        burst(world, YARD_W / 2, 240, '#ffd93d', 60, 420);
        burst(world, YARD_W / 2, 240, '#6bcbef', 40, 360);
        note(world, 'CASTLE DOWN! +500 bonus.');
      }
    }
  }
  // The star: touching it wins the tower challenge.
  if (world.challenge === 'star' && !world.starTouched) {
    for (const b of bodies) {
      if (b.fixed) continue;
      const d = Math.hypot(b.x - world.star.x, b.y - world.star.y);
      const reach = (b.kind === 'circle' ? b.r : 30) + world.star.r;
      if (d < reach) {
        world.starTouched = true;
        world.challengeWon = true;
        world.score += 500;
        burst(world, world.star.x, world.star.y, '#ffd93d', 60, 420);
        note(world, 'You touched the star! +500 bonus.');
        break;
      }
    }
  }
  // The bridge: a wheel that makes it to the far side wins.
  if (world.challenge === 'bridge' && !world.bridgeCrossed) {
    for (const b of bodies) {
      if (b.label !== 'wheel' || b.fixed) continue;
      if (b.x > GAP_RIGHT + 30 && b.y < FLOOR_Y - 5) {
        world.bridgeCrossed = true;
        world.challengeWon = true;
        world.score += 500;
        burst(world, FLAG_X, FLOOR_Y - 60, '#ffd93d', 60, 420);
        note(world, 'You crossed the canyon! +500 bonus.');
        break;
      }
    }
  }
  // Sweep up bodies that fell out of the world — off the bottom, or down
  // into the canyon when the bridge challenge has one.
  for (let i = bodies.length - 1; i >= 0; i -= 1) {
    const b = bodies[i];
    if (b.fixed) continue;
    const inPit = world.gap && b.x > GAP_LEFT && b.x < GAP_RIGHT && b.y > FLOOR_Y + 40;
    if (inPit) {
      if (b.label === 'target' && !b.countedDown) {
        b.countedDown = true;
        world.targetsDown += 1;
        world.score += 100;
      }
      bodies.splice(i, 1);
      world.rods = world.rods.filter((rod) => rod.body !== b);
      continue;
    }
    if (keepInBounds(b, YARD_W, YARD_H)) {
      if (b.label === 'target' && !b.countedDown) {
        b.countedDown = true;
        world.targetsDown += 1;
        world.score += 100;
      }
      bodies.splice(i, 1);
      world.rods = world.rods.filter((rod) => rod.body !== b);
    }
  }
  // Age the particles.
  for (let i = world.particles.length - 1; i >= 0; i -= 1) {
    const p = world.particles[i];
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 500 * dt;
    if (p.age >= p.life) world.particles.splice(i, 1);
  }
}

/** How many movable pieces are in the yard right now. */
export function partCount(world) {
  return world.bodies.filter((b) => !b.fixed).length;
}
