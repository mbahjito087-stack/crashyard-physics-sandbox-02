// CRASHYARD's boot and game loop. It owns the canvas, the fixed-step loop,
// the toolbar and HUD wiring, and the screenshot mode (?shot=name&seed=n):
// in shot mode it stages one frozen scene and draws it, so a screenshot is
// a real render of the game's own code, the same every time for one seed.
import { createWorld, stepWorld, spawnPart, clearYard, buildCastle, buildStar, buildBridge, setGravity, cycleWind, partCount, FIXED_DT, YARD_W, YARD_H } from './world.js';
import { drawWorld } from './render.js';
import { createInput, setTool } from './input.js';
import { stageShot } from './shots.js';
import { playThud, playChime, playFanfare, playClick, toggleMuted, isMuted } from './audio.js';

const params = new URLSearchParams(window.location.search);
const seed = Number.parseInt(params.get('seed') ?? '7', 10) || 7;
const shotName = params.get('shot');

const world = createWorld(seed);
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

// ---- HUD ---------------------------------------------------------------
const hud = {
  score: document.getElementById('hud-score'),
  parts: document.getElementById('hud-parts'),
  targets: document.getElementById('hud-targets'),
  fps: document.getElementById('hud-fps'),
  gravity: document.getElementById('hud-gravity'),
  wind: document.getElementById('hud-wind'),
  log: document.getElementById('hud-log'),
  banner: document.getElementById('banner'),
  challenge: document.getElementById('hud-challenge'),
};

const GRAVITY_ORDER = ['Earth', 'Moon', 'Zero', 'Flip'];

const CHALLENGE_TEXT = {
  castle: 'Challenge: knock down the castle',
  star: 'Challenge: build up and touch the star',
  bridge: 'Challenge: bridge the canyon, roll to the flag',
  free: 'Free play — build anything',
};

const TOOL_HINTS = {
  grab: 'Grab — drag pieces, fling them',
  ball: 'Ball — click to drop a bouncy ball',
  crate: 'Crate — click to stack a wooden crate',
  plank: 'Plank — click to lay a beam',
  wheel: 'Wheel — click to roll a heavy wheel',
  wrecker: 'Wrecker — click to hang a swinging wrecking ball',
  bomb: 'Bomb — click to blow things up',
  erase: 'Eraser — click or drag to remove pieces',
  pin: 'Pin — click a piece to fix it in place, again to release',
};

let lastChimeAt = -1;
let fanfarePlayed = false;

function refreshHud() {
  hud.score.textContent = `Score ${world.score}`;
  hud.parts.textContent = `Pieces ${partCount(world)}`;
  hud.gravity.textContent = `Gravity ${world.gravityName}`;
  hud.wind.textContent = `Wind ${world.windName}`;
  if (world.challenge === 'castle') {
    hud.targets.textContent = `Targets ${world.targetsDown}/${world.targetsTotal}`;
  } else if (world.challenge === 'star') {
    hud.targets.textContent = world.starTouched ? 'Star touched!' : 'Star: not yet';
  } else if (world.challenge === 'bridge') {
    hud.targets.textContent = world.bridgeCrossed ? 'Flag reached!' : 'Flag: not yet';
  } else {
    hud.targets.textContent = 'Free play';
  }
  hud.challenge.textContent = CHALLENGE_TEXT[world.challenge] ?? CHALLENGE_TEXT.free;
  hud.log.innerHTML = world.events.map((e) => `<div>${e.text}</div>`).join('');
  if (world.challengeWon) {
    hud.banner.hidden = false;
    hud.banner.textContent =
      world.challenge === 'castle' ? '🏰 CASTLE DOWN! +500 — build another, or try the bridge!'
      : world.challenge === 'star' ? '⭐ YOU TOUCHED THE STAR! +500 — try the bridge next!'
      : world.challenge === 'bridge' ? '🏁 YOU CROSSED THE CANYON! +500 — try the castle next!'
      : '🎉 Challenge complete!';
  } else {
    hud.banner.hidden = true;
  }
}

// ---- toolbar -----------------------------------------------------------
const toolButtons = [...document.querySelectorAll('[data-tool]')];
const actionButtons = {
  pause: document.getElementById('btn-pause'),
  clear: document.getElementById('btn-clear'),
  gravity: document.getElementById('btn-gravity'),
  wind: document.getElementById('btn-wind'),
  demo: document.getElementById('btn-demo'),
  sound: document.getElementById('btn-sound'),
  castle: document.getElementById('btn-castle'),
  star: document.getElementById('btn-star'),
  bridge: document.getElementById('btn-bridge'),
  free: document.getElementById('btn-free'),
};

function markTool(tool) {
  for (const button of toolButtons) {
    button.classList.toggle('active', button.dataset.tool === tool);
  }
  document.getElementById('tool-label').textContent = TOOL_HINTS[tool] ?? tool;
}

const input = createInput(canvas, world, {
  onTool: (tool) => {
    markTool(tool);
    playClick();
  },
  onSpawn: () => {},
  onGrab: () => {},
  onPause: () => togglePause(),
  onClear: () => doClear(),
  onGravity: () => doGravity(),
  onWind: () => doWind(),
  onChallenge: () => {},
  onDemo: () => doDemo(),
  onToggleSound: () => doSound(),
});

for (const button of toolButtons) {
  button.addEventListener('click', () => {
    setTool(input, button.dataset.tool, {
      onTool: (tool) => {
        markTool(tool);
        playClick();
      },
    });
  });
}

function togglePause() {
  world.paused = !world.paused;
  actionButtons.pause.textContent = world.paused ? '▶ Resume' : '⏸ Pause';
  playClick();
}

function doClear() {
  clearYard(world);
  playClick();
  refreshHud();
}

function doGravity() {
  const next = GRAVITY_ORDER[(GRAVITY_ORDER.indexOf(world.gravityName) + 1) % GRAVITY_ORDER.length];
  setGravity(world, next);
  playClick();
  refreshHud();
}

function doWind() {
  cycleWind(world);
  playClick();
  refreshHud();
}

function doDemo() {
  // One click builds a lively yard: a tower, a bridge and a wrecker.
  clearYard(world);
  world.challenge = 'free';
  buildCastle(world);
  world.challenge = 'free';
  const wrecker = spawnPart(world, 'wrecker', 420, 430);
  if (wrecker) {
    wrecker.x = 200;
    wrecker.y = 360;
    wrecker.vx = 380;
  }
  spawnPart(world, 'ball', 300, 200);
  spawnPart(world, 'ball', 340, 120);
  playClick();
  refreshHud();
}

function doSound() {
  const muted = toggleMuted();
  actionButtons.sound.textContent = muted ? '🔇 Sound off' : '🔊 Sound on';
  if (!muted) playClick();
}

actionButtons.pause.addEventListener('click', togglePause);
actionButtons.clear.addEventListener('click', doClear);
actionButtons.gravity.addEventListener('click', doGravity);
actionButtons.wind.addEventListener('click', doWind);
actionButtons.demo.addEventListener('click', doDemo);
actionButtons.sound.addEventListener('click', doSound);
actionButtons.castle.addEventListener('click', () => { buildCastle(world); playClick(); refreshHud(); });
actionButtons.star.addEventListener('click', () => { buildStar(world); playClick(); refreshHud(); });
actionButtons.bridge.addEventListener('click', () => { buildBridge(world); playClick(); refreshHud(); });
actionButtons.free.addEventListener('click', () => { clearYard(world); world.challenge = 'free'; playClick(); refreshHud(); });

// ---- shot mode -----------------------------------------------------------
let frozen = false;
if (shotName) {
  document.body.classList.add('shot');
  stageShot(shotName, world);
  frozen = true;
  refreshHud();
  drawWorld(ctx, world, { tool: input.tool, hover: null, dragLine: null });
  // Keep drawing the frozen frame so resizes and repaints stay identical.
  document.title = `CRASHYARD — shot ${shotName}`;
} else {
  // A fresh player gets the castle challenge already built: something to
  // smash within the first seconds, and a goal beyond free play.
  buildCastle(world);
  markTool(input.tool);
  refreshHud();
}

// ---- the loop ------------------------------------------------------------
let last = performance.now();
let accumulator = 0;
let frames = 0;
let fpsTimer = 0;

function frame(now) {
  const elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  frames += 1;
  fpsTimer += elapsed;
  if (fpsTimer >= 0.5) {
    hud.fps.textContent = `FPS ${Math.round(frames / fpsTimer)}`;
    frames = 0;
    fpsTimer = 0;
  }
  if (!frozen && !world.paused) {
    // The grab spring: pull the held body toward the pointer.
    if (input.grab && input.pointer) {
      const body = input.grab;
      const k = 60;
      const damp = 8;
      body.vx += ((input.pointer.x - body.x) * k - body.vx * damp) * FIXED_DT;
      body.vy += ((input.pointer.y - body.y) * k - body.vy * damp) * FIXED_DT;
    }
    accumulator += elapsed;
    let guard = 0;
    while (accumulator >= FIXED_DT && guard < 12) {
      stepWorld(world, FIXED_DT);
      accumulator -= FIXED_DT;
      guard += 1;
    }
    if (guard >= 12) accumulator = 0;
    // Sounds for what just happened in the world.
    if (world.lastImpact) {
      playThud(world.lastImpact.speed / 900);
    }
    if (world.targetsDown !== lastChimeAt && world.targetsDown > 0) {
      lastChimeAt = world.targetsDown;
      playChime();
    }
    if (world.challengeWon && !fanfarePlayed) {
      fanfarePlayed = true;
      playFanfare();
    }
    if (!world.challengeWon) fanfarePlayed = false;
    refreshHud();
  }
  drawWorld(ctx, world, {
    tool: input.tool,
    hover: input.hover,
    dragLine: input.dragLine,
  });
  requestAnimationFrame(frame);
}

if (!frozen) requestAnimationFrame(frame);

// Exposed for the play-test harness: the live state, read-only-ish.
window.__crashyard = { world, input, canvas };
