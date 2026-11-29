// Mouse and keyboard for CRASHYARD. One job: turn pointer and key presses
// into game actions — pick a tool, spawn a piece, grab and fling a body,
// pin a body in place, detonate a bomb, erase a piece — and tell main.js
// what the pointer is doing so it can draw the ghost and the drag line.
import { spawnPart, explode, eraseAt, pinAt } from './world.js';
import { pointInsideBox } from './physics.js';
import { playPop, playBoom } from './audio.js';

export const TOOLS = ['grab', 'ball', 'crate', 'plank', 'wheel', 'wrecker', 'bomb', 'erase', 'pin'];

export const TOOL_KEYS = {
  1: 'grab',
  2: 'ball',
  3: 'crate',
  4: 'plank',
  5: 'wheel',
  6: 'wrecker',
  7: 'bomb',
  8: 'erase',
  9: 'pin',
};

/**
 * Wire the canvas up. `hooks` is what the game does with each action:
 * onTool(tool), onSpawn(body), onGrab(body|null), onPause(), onClear(),
 * onGravity(), onWind(), onChallenge(name), onDemo(), onToggleSound().
 * Returns the live input state main.js reads every frame.
 */
export function createInput(canvas, world, hooks) {
  const state = {
    tool: 'ball',
    hover: null, // { x, y } in world units, or null
    pointer: null, // { x, y } while a button is held
    grab: null, // the body being dragged, or null
    dragLine: null, // { fromX, fromY, toX, toY } while grabbing
  };

  function toWorld(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  }

  function bodyUnder(x, y) {
    for (let i = world.bodies.length - 1; i >= 0; i -= 1) {
      const b = world.bodies[i];
      if (b.fixed && !b.pinned) continue;
      if (b.kind === 'circle') {
        if ((b.x - x) ** 2 + (b.y - y) ** 2 <= b.r * b.r) return b;
      } else if (pointInsideBox(b, x, y)) {
        return b;
      }
    }
    return null;
  }

  canvas.addEventListener('pointerdown', (event) => {
    const p = toWorld(event);
    state.pointer = p;
    canvas.setPointerCapture(event.pointerId);
    if (state.tool === 'grab') {
      const body = bodyUnder(p.x, p.y);
      if (body && !body.pinned) {
        state.grab = body;
        state.dragLine = { fromX: body.x, fromY: body.y, toX: p.x, toY: p.y };
        hooks.onGrab(body);
      }
      return;
    }
    if (state.tool === 'bomb') {
      explode(world, p.x, p.y);
      playBoom();
      return;
    }
    if (state.tool === 'erase') {
      eraseAt(world, p.x, p.y);
      return;
    }
    if (state.tool === 'pin') {
      if (pinAt(world, p.x, p.y)) playPop();
      return;
    }
    const body = spawnPart(world, state.tool, p.x, Math.min(p.y, 640));
    if (body) {
      playPop();
      hooks.onSpawn(body);
    }
  });

  canvas.addEventListener('pointermove', (event) => {
    const p = toWorld(event);
    state.hover = p;
    if (state.pointer) state.pointer = p;
    if (state.pointer && state.tool === 'erase') {
      eraseAt(world, p.x, p.y);
    }
    if (state.grab) {
      state.dragLine = { fromX: state.grab.x, fromY: state.grab.y, toX: p.x, toY: p.y };
    }
  });

  canvas.addEventListener('pointerup', () => {
    if (state.grab) hooks.onGrab(null);
    state.grab = null;
    state.dragLine = null;
    state.pointer = null;
  });

  canvas.addEventListener('pointerleave', () => {
    state.hover = null;
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  window.addEventListener('keydown', (event) => {
    if (event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA')) return;
    const tool = TOOL_KEYS[event.key];
    if (tool) {
      state.tool = tool;
      hooks.onTool(tool);
      return;
    }
    if (event.key === ' ' || event.key.toLowerCase() === 'p') {
      event.preventDefault();
      hooks.onPause();
    } else if (event.key.toLowerCase() === 'c') {
      hooks.onClear();
    } else if (event.key.toLowerCase() === 'g') {
      hooks.onGravity();
    } else if (event.key.toLowerCase() === 'w') {
      hooks.onWind();
    } else if (event.key.toLowerCase() === 'd') {
      hooks.onDemo();
    } else if (event.key.toLowerCase() === 'm') {
      hooks.onToggleSound();
    }
  });

  return state;
}

/** Switch the active tool (from the toolbar buttons). */
export function setTool(state, tool, hooks) {
  if (!TOOLS.includes(tool)) return;
  state.tool = tool;
  hooks.onTool(tool);
}
