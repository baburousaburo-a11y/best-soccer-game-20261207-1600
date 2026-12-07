// Keyboard and pointer input. Held keys give a steering direction; one-shot presses (start,
// pause, mute, pass) are queued as bit flags and taken once by the loop, so a press between two
// frames is never lost and never counted twice. Space is special: holding it charges a shot and
// releasing it fires, so the charge is tracked here and handed out on release.

import { SHOT_CHARGE_SECONDS, STEP } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_PASS_KEY = 8;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);
const PASS = new Set(['KeyX']);
const SHOOT = new Set(['Space']);

export function createInput(target, toLogical) {
  const held = new Set();
  let actions = 0;
  /** 0..1 while Space is held; null when no shot is being charged. */
  let charge = null;
  /** The charged power handed out on the next takeShot(), or null. */
  let firedShot = null;
  /** Logical pitch point of the last click-pass, or null. */
  let clickPass = null;

  window.addEventListener('keydown', (event) => {
    if (SHOOT.has(event.code)) {
      if (!event.repeat && charge === null) charge = 0;
      event.preventDefault();
      return;
    }
    held.add(event.code);
    if (CONFIRM.has(event.code) && !event.repeat) actions |= ACTION_CONFIRM;
    else if (PAUSE.has(event.code) && !event.repeat) actions |= ACTION_PAUSE;
    else if (MUTE.has(event.code) && !event.repeat) actions |= ACTION_MUTE;
    else if (PASS.has(event.code) && !event.repeat) actions |= ACTION_PASS_KEY;
    if (UP.has(event.code) || DOWN.has(event.code) || LEFT.has(event.code) || RIGHT.has(event.code)
      || SPRINT.has(event.code) || CONFIRM.has(event.code) || PAUSE.has(event.code)
      || MUTE.has(event.code) || PASS.has(event.code)) {
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
    if (SHOOT.has(event.code) && charge !== null) {
      // Releasing Space fires the shot with the power built up while it was held.
      firedShot = Math.max(0.15, Math.min(1, charge));
      charge = null;
    }
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.clear();
    charge = null;
  });
  target.addEventListener('pointerdown', (event) => {
    // A click during play is a pass aimed at that spot; on a panel it confirms instead.
    const point = toLogical(event.clientX, event.clientY);
    clickPass = point;
    actions |= ACTION_CONFIRM;
  });

  function anyHeld(codes) {
    for (const code of codes) if (held.has(code)) return true;
    return false;
  }

  return {
    /** Steering direction, each axis -1, 0 or 1. */
    move() {
      const x = (anyHeld(RIGHT) ? 1 : 0) - (anyHeld(LEFT) ? 1 : 0);
      const y = (anyHeld(DOWN) ? 1 : 0) - (anyHeld(UP) ? 1 : 0);
      return { x, y };
    },
    sprint() {
      return anyHeld(SPRINT);
    },
    /** Current shot charge 0..1 while Space is held, or null. Advances one step per call. */
    chargeStep() {
      if (charge === null) return null;
      charge = Math.min(1, charge + STEP / SHOT_CHARGE_SECONDS);
      return charge;
    },
    /** The power of a shot fired since the last call, or null. */
    takeShot() {
      const shot = firedShot;
      firedShot = null;
      return shot;
    },
    /** Drop any shot being charged (used when a match starts, so the Space that kicked off
        does not also fire a shot from the centre spot). */
    clearShot() {
      charge = null;
      firedShot = null;
    },
    /** The logical point of a click-pass since the last call, or null. */
    takeClickPass() {
      const point = clickPass;
      clickPass = null;
      return point;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
