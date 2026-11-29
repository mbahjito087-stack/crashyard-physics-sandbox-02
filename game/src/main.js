// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: title,
// play, paused and win.
//
// ?seed=N fixes the random seed. ?shot=collapse|bridge|explosion|castle
// (with &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for a screenshot.

import { makeRng } from './rng.js';
import {
  EVENT_BOOM,
  EVENT_BRIDGE,
  EVENT_CASTLE,
  EVENT_SPRING,
  EVENT_STAR,
  EVENT_TARGET,
  MODE_BRIDGE,
  MODE_CASTLE,
  MODE_FREE,
  MODE_STAR,
  SCREEN_PAUSED,
  SCREEN_PLAY,
  SCREEN_TITLE,
  SCREEN_WIN,
  STEP,
  createWorld,
} from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESET, createInput } from './input.js';
import { createRenderer } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;
const BEST_KEY = 'crashyard.best';

const TOOLS = [
  { n: 1, label: 'Ball', kind: 'ball' },
  { n: 2, label: 'Crate', kind: 'crate' },
  { n: 3, label: 'Plank', kind: 'plank' },
  { n: 4, label: 'Wheel', kind: 'wheel' },
  { n: 5, label: 'Bomb', kind: 'bomb' },
  { n: 6, label: 'Spring', kind: 'spring' },
  { n: 7, label: 'Grab', kind: 'grab' },
  { n: 8, label: 'Erase', kind: 'erase' },
  { n: 9, label: 'Pin', kind: 'pin' },
];

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const scoreEl = document.getElementById('score');
const world = createWorld(makeRng(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

let screen = SCREEN_TITLE;
let tool = 1;
let best = 0;
try {
  best = Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
} catch {
  best = 0;
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit.
  }
}

function announce(message) {
  status.textContent = message;
}

function refreshScore() {
  scoreEl.textContent = `Score ${world.state.score} · Best ${best}`;
  for (const button of document.querySelectorAll('[data-tool]')) {
    button.classList.toggle('active', Number(button.dataset.tool) === tool);
  }
  for (const button of document.querySelectorAll('[data-mode]')) {
    button.classList.toggle('active', button.dataset.mode === world.state.mode);
  }
}

function setTool(n) {
  if (n < 1 || n > 9) return;
  tool = n;
  audio.click();
  announce(`${TOOLS[n - 1].label} tool.`);
  refreshScore();
}

function setMode(mode) {
  world.reset(mode);
  screen = SCREEN_PLAY;
  announce(`${world.modeInfo(mode).label}. ${world.state.message}`);
  refreshScore();
}

function press(x, y) {
  audio.unlock();
  if (screen === SCREEN_TITLE) {
    screen = SCREEN_PLAY;
    announce('Playing. ' + world.state.message);
    return;
  }
  if (screen !== SCREEN_PLAY) return;
  world.state.pointer.x = x;
  world.state.pointer.y = y;
  const picked = TOOLS[tool - 1];
  if (picked.kind === 'grab') {
    world.grabAt(x, y);
  } else if (picked.kind === 'erase') {
    if (world.eraseAt(x, y)) audio.click();
  } else if (picked.kind === 'pin') {
    if (world.togglePinAt(x, y)) audio.click();
  } else {
    const body = world.spawn(picked.kind, x, y);
    if (body) audio.pop();
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  scoreEl.textContent = `Score ${world.state.score} · Best ${scene.best}`;
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, renderer.toField, {
    selectTool: setTool,
    press,
    move(x, y, down) {
      world.state.pointer.x = x;
      world.state.pointer.y = y;
      if (down) world.dragTo(x, y);
    },
    release() {
      world.releaseGrab();
    },
  });

  for (const button of document.querySelectorAll('[data-tool]')) {
    button.addEventListener('click', () => setTool(Number(button.dataset.tool)));
  }
  for (const button of document.querySelectorAll('[data-mode]')) {
    button.addEventListener('click', () => setMode(button.dataset.mode));
  }
  document.getElementById('reset').addEventListener('click', () => {
    world.reset(world.state.mode);
    screen = SCREEN_PLAY;
    announce('Fresh ' + world.modeInfo(world.state.mode).label + '.');
    refreshScore();
  });
  const muteButton = document.getElementById('mute');
  muteButton.addEventListener('click', () => {
    const muted = audio.toggleMute();
    muteButton.textContent = muted ? 'Sound off' : 'Sound on';
  });

  let accumulator = 0;
  let last = performance.now();
  let fps = 60;
  let shownScore = -1;

  function playSounds(events) {
    if (events & EVENT_BOOM) audio.boom();
    if (events & (EVENT_TARGET | EVENT_STAR | EVENT_BRIDGE | EVENT_CASTLE)) audio.chime();
    if (events & EVENT_SPRING) audio.boing();
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      muteButton.textContent = muted ? 'Sound off' : 'Sound on';
    }
    if (actions & ACTION_RESET) {
      world.reset(world.state.mode);
      screen = SCREEN_PLAY;
      announce('Fresh ' + world.modeInfo(world.state.mode).label + '.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_WIN)) {
      if (screen === SCREEN_WIN) world.reset(world.state.mode);
      screen = SCREEN_PLAY;
      announce('Playing. ' + world.state.message);
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = (now - last) / 1000;
    last = now;
    if (dt > 0) fps = fps * 0.95 + (1 / dt) * 0.05;
    window.__fpsValue = fps;
    accumulator += Math.min(dt, MAX_FRAME);
    handleActions();
    let events = 0;
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_WIN) {
      while (accumulator >= STEP && screen !== SCREEN_PAUSED) {
        events |= world.step(STEP);
        accumulator -= STEP;
        if (world.state.won && screen === SCREEN_PLAY) screen = SCREEN_WIN;
      }
    } else {
      accumulator = 0;
    }
    playSounds(events);
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    if (world.state.score !== shownScore) {
      shownScore = world.state.score;
      refreshScore();
    }
    renderer.draw(world.state, screen, best);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  refreshScore();
  announce('CRASHYARD. Click or press Space to play.');
  requestAnimationFrame(frame);
}

// A handle for the toolbar, the play-test, and the shot script.
window.__crashyard = {
  world,
  get state() {
    return world.state;
  },
  setTool,
  setMode,
  spawnAt(kind, x, y, opts) {
    return world.spawn(kind, x, y, opts);
  },
  hash() {
    return world.worldHash();
  },
  get fps() {
    return Math.round((window.__fpsValue ?? 60) * 10) / 10;
  },
};

if (shot) runShot(shot);
else runGame();
