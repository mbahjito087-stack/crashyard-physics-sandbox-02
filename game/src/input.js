// Keyboard and pointer input. Held keys are read every frame; one-shot
// presses (start, pause, reset, mute) are queued as bit flags and taken once
// by the loop, so a press between two frames is never lost and never counted
// twice. Pointer positions arrive in playfield coordinates via `toField`,
// which the caller supplies.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESET = 4;
export const ACTION_MUTE = 8;

const TOOL_KEYS = new Set(['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESET = new Set(['KeyR']);
const MUTE = new Set(['KeyM']);

export function createInput(canvas, toField, handlers) {
  let actions = 0;
  let pointerDown = false;

  function fieldOf(event) {
    return toField(event.clientX, event.clientY);
  }

  window.addEventListener('keydown', (event) => {
    if (TOOL_KEYS.has(event.code)) {
      handlers.selectTool(Number(event.code.slice(-1)));
      event.preventDefault();
      return;
    }
    if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (RESET.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESET;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else {
      return;
    }
    event.preventDefault();
  });

  // A key released while the tab is hidden never sends keyup: nothing held
  // here needs releasing, but the pointer can stick, so clear it on blur.
  window.addEventListener('blur', () => {
    if (pointerDown) {
      pointerDown = false;
      handlers.release();
    }
  });

  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    pointerDown = true;
    const p = fieldOf(event);
    handlers.press(p.x, p.y, event.button);
  });

  canvas.addEventListener('pointermove', (event) => {
    const p = fieldOf(event);
    handlers.move(p.x, p.y, pointerDown);
  });

  canvas.addEventListener('pointerup', (event) => {
    event.preventDefault();
    if (!pointerDown) return;
    pointerDown = false;
    handlers.release();
  });

  canvas.addEventListener('pointercancel', () => {
    if (!pointerDown) return;
    pointerDown = false;
    handlers.release();
  });

  // Keep the page from scrolling on touch drags over the canvas.
  canvas.addEventListener('touchmove', (event) => event.preventDefault(), { passive: false });

  return {
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
