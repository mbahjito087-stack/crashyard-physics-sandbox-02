// CRASHYARD world: the rules and state, with no drawing and no browser in it,
// so the same code runs in the page and in Node (for the win-path tests).
// One fixed step advances the physics, the bomb fuses, the spring pads, the
// star and bridge checks, and the castle targets. step() returns what happened
// as bit flags, so the caller can react (sounds, announcements) without the
// world knowing about screens or speakers. Nothing here uses Math.random:
// every scene is built from exact coordinates, so the same steps always give
// the same world.

import { STEP, hashBodies, makeBody, nearestBody, pinBody, pointInBody, stepPhysics, unpinBody } from './physics.js';

export { STEP };

/** The playfield, in logical pixels: the renderer scales it to the window. */
export const FIELD = { width: 1280, height: 860, groundY: 800 };
/** The gap in the ground the bridge challenge must span. */
export const CANYON = { x0: 860, x1: 1100 };
/** Where the checkered flag stands, on the far bank of the canyon. */
export const FLAG = { x: 1180, y: 800 };

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_WIN = 3;

export const MODE_FREE = 'free';
export const MODE_CASTLE = 'castle';
export const MODE_STAR = 'star';
export const MODE_BRIDGE = 'bridge';

export const EVENT_TARGET = 1;
export const EVENT_STAR = 2;
export const EVENT_BRIDGE = 4;
export const EVENT_CASTLE = 8;
export const EVENT_LOST = 16;
export const EVENT_BOOM = 32;
export const EVENT_SPRING = 64;

export const TARGET_POINTS = 100;
export const CASTLE_BONUS = 500;
export const STAR_POINTS = 500;
export const BRIDGE_POINTS = 500;

const BOMB_RADIUS = 300;
const BOMB_TARGET_RADIUS = 230;
const BOMB_POWER = 950;
const TARGET_FALL = 60; // how far a target must move from home to count as down
const STAR_TOUCH = 48; // how close a ball must come to the star
const LOST_Y = 900; // below this, in the canyon, a body is gone for good
const GONE_Y = 1100; // below this, anywhere, a body is gone for good

export const MODES = [
  { id: MODE_FREE, label: 'Free play', hint: 'Build anything. Tools 1-6 spawn, 7 grabs, 8 erases, 9 pins.' },
  { id: MODE_CASTLE, label: 'Castle', hint: 'Knock all 5 red targets down. Bombs work. 100 points each, +500 to clear.' },
  { id: MODE_STAR, label: 'Star', hint: 'Drop a ball on the golden star. +500. A spring pad can help.' },
  { id: MODE_BRIDGE, label: 'Bridge', hint: 'Span the canyon with planks (3), roll a wheel (4) to the flag. +500.' },
];

const KIND_STYLE = {
  ball: { shape: 'circle', r: 26, rest: 0.35, fric: 0.4, color: '#ff7a3d' },
  crate: { shape: 'box', w: 64, h: 64, rest: 0.08, fric: 0.6, color: '#a9743f' },
  plank: { shape: 'box', w: 180, h: 16, rest: 0.08, fric: 0.55, color: '#d9a55c' },
  wheel: { shape: 'circle', r: 30, rest: 0.25, fric: 0.12, color: '#333a45' },
  bomb: { shape: 'circle', r: 26, rest: 0.2, fric: 0.4, fuse: 0.8, color: '#22262e' },
  spring: { shape: 'box', w: 96, h: 24, rest: 0.1, fric: 0.5, fixed: true, color: '#37b6a9' },
  target: { shape: 'box', w: 32, h: 32, rest: 0.1, fric: 0.5, color: '#e33e3e' },
};

export function createWorld(random) {
  const state = {
    mode: MODE_FREE,
    bodies: [],
    score: 0,
    best: 0,
    targetsTotal: 0,
    targetsDown: 0,
    starTaken: false,
    starPos: null,
    bridgeDone: false,
    castleDone: false,
    won: false,
    time: 0,
    steps: 0,
    explosions: [],
    grab: null,
    pointer: { x: 640, y: 400 },
    message: '',
  };

  function groundBodies() {
    return [
      makeBody('ground', 'box', 430, 830, { w: 860, h: 60, fixed: true, color: '#4a3826' }),
      makeBody('ground', 'box', 1190, 830, { w: 180, h: 60, fixed: true, color: '#4a3826' }),
      makeBody('ground', 'box', -25, 400, { w: 50, h: 820, fixed: true, color: '#4a3826' }),
      makeBody('ground', 'box', 1305, 400, { w: 50, h: 820, fixed: true, color: '#4a3826' }),
    ];
  }

  function spawn(kind, x, y, opts = {}) {
    const style = KIND_STYLE[kind];
    if (!style) return null;
    const body = makeBody(kind, style.shape, x, y, {
      ...style,
      ...opts,
    });
    state.bodies.push(body);
    return body;
  }

  function buildFree() {
    // A starter tower with a ball balanced on top, a spring pad, and a wheel.
    spawn('crate', 300, 768);
    spawn('crate', 300, 704);
    spawn('crate', 300, 640);
    spawn('plank', 300, 600);
    spawn('ball', 300, 566);
    spawn('spring', 700, 788);
    spawn('wheel', 900, 770);
    spawn('crate', 150, 768);
    spawn('crate', 1150, 768);
  }

  function buildCastle() {
    // A pyramid of crates with a plank cap and five red targets on top.
    // Every piece sits exactly on the piece below it: no overlaps, so the
    // castle stands still until the player acts.
    spawn('crate', 520, 768);
    spawn('crate', 600, 768);
    spawn('crate', 680, 768);
    spawn('crate', 560, 704);
    spawn('crate', 640, 704);
    spawn('plank', 600, 664, { w: 120 });
    spawn('target', 560, 640);
    spawn('target', 600, 640);
    spawn('target', 640, 640);
    spawn('target', 505, 720);
    spawn('target', 695, 720);
    state.targetsTotal = 5;
  }

  function buildStar() {
    // A little pedestal with the golden star floating above it.
    spawn('crate', 640, 768);
    spawn('crate', 640, 704);
    spawn('plank', 640, 664, { w: 120 });
    spawn('crate', 480, 768);
    spawn('spring', 900, 788);
    spawn('ball', 200, 774);
    state.starPos = { x: 640, y: 600, r: 36 };
  }

  function buildBridge() {
    // An empty yard: the player builds the crossing. One plank and one wheel
    // are left on the near bank to get started.
    spawn('plank', 300, 792);
    spawn('wheel', 180, 770);
  }

  function modeInfo(mode) {
    return MODES.find((m) => m.id === mode) ?? MODES[0];
  }

  function reset(mode = MODE_FREE) {
    state.mode = mode;
    state.bodies = groundBodies();
    state.score = 0;
    state.targetsTotal = 0;
    state.targetsDown = 0;
    state.starTaken = false;
    state.starPos = null;
    state.bridgeDone = false;
    state.castleDone = false;
    state.won = false;
    state.time = 0;
    state.steps = 0;
    state.explosions = [];
    state.grab = null;
    state.message = modeInfo(mode).hint;
    if (mode === MODE_CASTLE) buildCastle();
    else if (mode === MODE_STAR) buildStar();
    else if (mode === MODE_BRIDGE) buildBridge();
    else buildFree();
  }

  function detonate(bomb) {
    if (!bomb || bomb.dead) return 0;
    bomb.dead = true;
    state.explosions.push({ x: bomb.x, y: bomb.y, age: 0 });
    for (const body of state.bodies) {
      if (body.dead || body.fixed || body.pinned) continue;
      const dx = body.x - bomb.x;
      const dy = body.y - bomb.y;
      const dist = Math.hypot(dx, dy);
      if (dist >= BOMB_RADIUS) continue;
      const strength = (1 - dist / BOMB_RADIUS) * BOMB_POWER;
      const nx = dist > 1 ? dx / dist : 0;
      const ny = dist > 1 ? dy / dist : -1;
      body.vx += nx * strength;
      body.vy += ny * strength - 150;
      body.va += ((body.id * 37) % 10 - 5) * 0.6;
      if (body.kind === 'target' && dist < BOMB_TARGET_RADIUS) body.dead = true;
    }
    return EVENT_BOOM;
  }

  function launchSprings() {
    let events = 0;
    for (const pad of state.bodies) {
      if (pad.dead || pad.kind !== 'spring') continue;
      const top = pad.y - pad.h / 2;
      for (const body of state.bodies) {
        if (body.dead || body.fixed || body.pinned || body.springCd > 0) continue;
        if (body.kind === 'spring') continue;
        const half = body.shape === 'circle' ? body.r : Math.max(body.w, body.h) / 2;
        const bottom = body.y + half;
        const overPad =
          body.x > pad.x - pad.w / 2 - 10 && body.x < pad.x + pad.w / 2 + 10;
        if (overPad && bottom >= top - 6 && bottom <= top + 26 && body.vy > -100) {
          body.vy = -1050;
          body.vx *= 0.6;
          body.springCd = 0.3;
          events |= EVENT_SPRING;
        }
      }
    }
    return events;
  }

  function countTargets() {
    let events = 0;
    for (const body of state.bodies) {
      if (body.kind !== 'target' || body.counted) continue;
      const moved = Math.hypot(body.x - body.homeX, body.y - body.homeY);
      if (body.dead || moved > TARGET_FALL || body.y > LOST_Y) {
        body.counted = true;
        state.targetsDown += 1;
        state.score += TARGET_POINTS;
        events |= EVENT_TARGET;
      }
    }
    if (
      state.mode === MODE_CASTLE &&
      !state.castleDone &&
      state.targetsTotal > 0 &&
      state.targetsDown >= state.targetsTotal
    ) {
      state.castleDone = true;
      state.won = true;
      state.score += CASTLE_BONUS;
      state.message = 'Castle cleared! +500 bonus.';
      events |= EVENT_CASTLE;
    }
    return events;
  }

  function checkStar() {
    if (!state.starPos || state.starTaken) return 0;
    for (const body of state.bodies) {
      if (body.dead || body.kind !== 'ball') continue;
      const dist = Math.hypot(body.x - state.starPos.x, body.y - state.starPos.y);
      if (dist < state.starPos.r + body.r - 6) {
        state.starTaken = true;
        state.won = true;
        state.score += STAR_POINTS;
        state.message = 'Star touched! +500.';
        return EVENT_STAR;
      }
    }
    return 0;
  }

  function checkBridge() {
    if (state.mode !== MODE_BRIDGE || state.bridgeDone) return 0;
    for (const body of state.bodies) {
      if (body.dead || body.kind !== 'wheel') continue;
      if (body.x > FLAG.x - 30 && body.y < FIELD.groundY - 10) {
        state.bridgeDone = true;
        state.won = true;
        state.score += BRIDGE_POINTS;
        state.message = 'The wheel reached the flag! +500.';
        return EVENT_BRIDGE;
      }
    }
    return 0;
  }

  function sweepLost() {
    let events = 0;
    for (const body of state.bodies) {
      if (body.dead || body.fixed || body.pinned) continue;
      const inCanyon = body.x > CANYON.x0 - 20 && body.x < CANYON.x1 + 20;
      if ((inCanyon && body.y > LOST_Y) || body.y > GONE_Y) {
        body.dead = true;
        events |= EVENT_LOST;
      }
    }
    return events;
  }

  /**
   * One fixed step. Returns the EVENT_* flags for what happened, so the
   * caller can play sounds and announce without the world knowing how.
   */
  function step(dt) {
    let events = 0;
    state.time += dt;
    state.steps += 1;
    for (const body of state.bodies) {
      if (body.dead || body.kind !== 'bomb' || body.fuse <= 0) continue;
      body.fuse -= dt;
      if (body.fuse <= 0) events |= detonate(body);
    }
    if (state.grab && !state.grab.body.dead) {
      const held = state.grab.body;
      const ax = (state.grab.tx - held.x) * 90 - held.vx * 16;
      const ay = (state.grab.ty - held.y) * 90 - held.vy * 16;
      const magnitude = Math.hypot(ax, ay);
      const cap = 9000;
      const scale = magnitude > cap ? cap / magnitude : 1;
      held.vx += ax * scale * dt;
      held.vy += ay * scale * dt;
    }
    stepPhysics(state.bodies, dt);
    events |= launchSprings();
    events |= checkStar();
    events |= countTargets();
    events |= checkBridge();
    events |= sweepLost();
    for (const boom of state.explosions) boom.age += dt;
    state.explosions = state.explosions.filter((boom) => boom.age < 1.5);
    if (state.grab && state.grab.body.dead) state.grab = null;
    state.bodies = state.bodies.filter((body) => !body.dead);
    return events;
  }

  function grabAt(x, y) {
    const body = nearestBody(state.bodies, x, y, 70);
    if (!body || body.pinned) return null;
    state.grab = { body, tx: x, ty: y };
    return body;
  }

  function dragTo(x, y) {
    state.pointer.x = x;
    state.pointer.y = y;
    if (state.grab) {
      state.grab.tx = x;
      state.grab.ty = y;
    }
  }

  function releaseGrab() {
    state.grab = null;
  }

  function eraseAt(x, y) {
    const body = nearestBody(state.bodies, x, y, 50);
    if (!body) return false;
    body.dead = true;
    state.bodies = state.bodies.filter((item) => !item.dead);
    return true;
  }

  function togglePinAt(x, y) {
    const body = nearestBody(state.bodies, x, y, 60);
    if (!body) return null;
    if (body.pinned) unpinBody(body);
    else pinBody(body);
    return body;
  }

  function bodyAt(x, y) {
    for (let i = state.bodies.length - 1; i >= 0; i -= 1) {
      const body = state.bodies[i];
      if (!body.dead && body.kind !== 'ground' && pointInBody(body, x, y)) return body;
    }
    return null;
  }

  function worldHash() {
    return `${hashBodies(state.bodies)}|${state.score}|${state.targetsDown}|${state.starTaken ? 1 : 0}|${state.bridgeDone ? 1 : 0}`;
  }

  reset(MODE_FREE);
  return {
    state,
    reset,
    step,
    spawn,
    detonate,
    grabAt,
    dragTo,
    releaseGrab,
    eraseAt,
    togglePinAt,
    bodyAt,
    worldHash,
    modeInfo,
  };
}
