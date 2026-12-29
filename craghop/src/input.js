/**
 * Input system: named actions, physical key codes (layout-safe for AZERTY/QWERTZ),
 * radial analog deadzone + response curve, game-time ActionBuffer, conflict-checked
 * rebinding, Gamepad polling, and active device tracking (per input-systems skill).
 */

import { DEFAULT_BINDINGS, PHYSICS } from './config.js?v=2';

export const GAME_ACTIONS = Object.freeze(Object.keys(DEFAULT_BINDINGS));

export const UNBINDABLE_ACTIONS = Object.freeze(['pause']);

/** Alternate static keys always accepted alongside primary bindings for convenience. */
const SECONDARY_KEYS = Object.freeze({
  ArrowUp: 'moveForward',
  ArrowDown: 'moveBack',
  ArrowLeft: 'moveLeft',
  ArrowRight: 'moveRight',
  ShiftLeft: 'grapple',
  ShiftRight: 'grapple',
  KeyP: 'pause',
});

/** Radial stick deadzone + curve exponent (never per-axis, avoids square-hole snapping). */
export function applyDeadzone(x, y, dead = 0.2, curve = 1.25) {
  if (!(dead >= 0 && dead < 1 && curve > 0)) {
    throw new RangeError('applyDeadzone requires 0 <= dead < 1 and curve > 0');
  }
  const mag = Math.hypot(x, y);
  if (mag <= dead) return { x: 0, y: 0 };
  const scaled = Math.min((mag - dead) / (1 - dead), 1);
  const curved = Math.pow(scaled, curve);
  return { x: (x / mag) * curved, y: (y / mag) * curved };
}

/** Discrete action press buffer stamped in GAME time so hit-stop/pause don't expire presses. */
export class ActionBuffer {
  constructor(windowSec = PHYSICS.ACTION_BUFFER) {
    this.windowSec = windowSec;
    this._pressedAt = new Map();
  }

  press(action, nowSec) {
    this._pressedAt.set(action, nowSec);
  }

  peek(action, nowSec) {
    const t = this._pressedAt.get(action);
    return t !== undefined && nowSec - t <= this.windowSec;
  }

  consume(action, nowSec) {
    if (!this.peek(action, nowSec)) return false;
    this._pressedAt.delete(action);
    return true;
  }

  clear() {
    this._pressedAt.clear();
  }
}

/** Format a physical KeyboardEvent.code into a short human-readable glyph label. */
export function formatKeyLabel(code) {
  if (!code) return '?';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const map = {
    Space: 'Space',
    Escape: 'Esc',
    ShiftLeft: 'L-Shift',
    ShiftRight: 'R-Shift',
    ArrowUp: 'Up',
    ArrowDown: 'Down',
    ArrowLeft: 'Left',
    ArrowRight: 'Right',
    Enter: 'Enter',
    Tab: 'Tab',
  };
  return map[code] || code;
}

/** Rebind an action to a physical key code, detecting conflicts and optionally swapping. */
export function rebindAction(bindings, action, code, swap = true) {
  if (!GAME_ACTIONS.includes(action)) {
    return { ok: false, reason: 'unknown-action', bindings };
  }
  if (!code || typeof code !== 'string') {
    return { ok: false, reason: 'invalid-code', bindings };
  }
  const next = { ...bindings };
  const conflictAction = GAME_ACTIONS.find((a) => a !== action && next[a] === code);

  if (conflictAction) {
    if (UNBINDABLE_ACTIONS.includes(conflictAction) && !swap) {
      return { ok: false, reason: 'conflict', conflictAction, bindings };
    }
    if (!swap) {
      return { ok: false, reason: 'conflict', conflictAction, bindings };
    }
    next[conflictAction] = next[action];
  }
  next[action] = code;
  return { ok: true, conflictAction: conflictAction || null, bindings: next };
}

/** Audit bindings table for missing actions or duplicate physical codes. */
export function auditBindings(bindings) {
  const problems = [];
  const seen = new Map();
  for (const action of GAME_ACTIONS) {
    const code = bindings[action];
    if (!code) {
      problems.push(`${action}: missing binding`);
      continue;
    }
    if (seen.has(code)) {
      problems.push(`${action} and ${seen.get(code)} share ${code}`);
    } else {
      seen.set(code, action);
    }
  }
  return problems;
}

/** Runtime input hub managing keyboard, pointer orbit, gamepad, and touch actions. */
export class InputManager {
  constructor(initialBindings = DEFAULT_BINDINGS, onDeviceChange = null) {
    this.bindings = { ...DEFAULT_BINDINGS, ...initialBindings };
    this._codeToAction = new Map();
    this._rebuildLookup();

    this.onDeviceChange = onDeviceChange;
    this.activeDevice = 'keyboard';
    this.held = new Set();
    this.edgeQueue = new Set();
    this.releasedQueue = new Set();
    this.buffer = new ActionBuffer(PHYSICS.ACTION_BUFFER);

    // Touch / virtual controls
    this.touchMove = { x: 0, y: 0 };
    this.touchHeld = new Set();

    // Orbit delta accumulator (radians, consumed per frame)
    this.orbitDeltaYaw = 0;
    this.orbitDeltaPitch = 0;

    // Gamepad edge tracking
    this._padPrevButtons = new Map();
    this._padConnected = false;

    this._rebindingCallback = null;
    this._dragging = false;
    this._orbitPointerId = null;
    this._lastPointer = { x: 0, y: 0 };
    this._domTarget = null;
    this._listeners = [];
  }

  _rebuildLookup() {
    this._codeToAction.clear();
    for (const [action, code] of Object.entries(this.bindings)) {
      this._codeToAction.set(code, action);
    }
  }

  setBindings(bindings) {
    this.bindings = { ...DEFAULT_BINDINGS, ...bindings };
    this._rebuildLookup();
  }

  setDevice(device) {
    if (device !== this.activeDevice) {
      this.activeDevice = device;
      if (this.onDeviceChange) this.onDeviceChange(device);
    }
  }

  /** Capture the next physical keypress for interactive rebinding. */
  listenForRebind(cb) {
    this._rebindingCallback = cb;
  }

  cancelRebind() {
    this._rebindingCallback = null;
  }

  attach(domElement = window, canvasElement = null) {
    this.detach();
    this._domTarget = domElement;

    const onKeyDown = (e) => {
      if (this._rebindingCallback) {
        if (!e.repeat) {
          e.preventDefault();
          const cb = this._rebindingCallback;
          this._rebindingCallback = null;
          cb(e.code);
        }
        return;
      }

      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const action = this._codeToAction.get(e.code) || SECONDARY_KEYS[e.code];
      if (!action) return;

      if (action === 'jump' || e.code.startsWith('Arrow')) {
        e.preventDefault();
      }
      this.setDevice('keyboard');

      if (!e.repeat && !this.held.has(action)) {
        this.edgeQueue.add(action);
      }
      this.held.add(action);
    };

    const onKeyUp = (e) => {
      const action = this._codeToAction.get(e.code) || SECONDARY_KEYS[e.code];
      if (!action) return;
      this.held.delete(action);
      this.releasedQueue.add(action);
    };

    const onBlur = () => this.clearAll();

    const onGamepadConnected = () => {
      this._padConnected = true;
      this.setDevice('gamepad');
    };
    const onGamepadDisconnected = () => {
      this._padConnected = false;
      this._padPrevButtons.clear();
    };

    domElement.addEventListener('keydown', onKeyDown, { passive: false });
    domElement.addEventListener('keyup', onKeyUp);
    domElement.addEventListener('blur', onBlur);
    domElement.addEventListener('gamepadconnected', onGamepadConnected);
    domElement.addEventListener('gamepaddisconnected', onGamepadDisconnected);

    this._listeners.push(
      [domElement, 'keydown', onKeyDown],
      [domElement, 'keyup', onKeyUp],
      [domElement, 'blur', onBlur],
      [domElement, 'gamepadconnected', onGamepadConnected],
      [domElement, 'gamepaddisconnected', onGamepadDisconnected]
    );

    if (canvasElement) {
      const onPointerDown = (e) => {
        if (e.pointerType === 'touch') {
          this.setDevice('touch');
        }
        if (this._orbitPointerId === null && (e.button === 0 || e.button === 2)) {
          this._orbitPointerId = e.pointerId;
          this._dragging = true;
          this._lastPointer.x = e.clientX;
          this._lastPointer.y = e.clientY;
        }
      };
      const onPointerMove = (e) => {
        if (document.pointerLockElement === canvasElement) {
          this.orbitDeltaYaw -= e.movementX;
          this.orbitDeltaPitch += e.movementY;
          return;
        }
        if (!this._dragging || e.pointerId !== this._orbitPointerId) return;
        const dx = e.clientX - this._lastPointer.x;
        const dy = e.clientY - this._lastPointer.y;
        this._lastPointer.x = e.clientX;
        this._lastPointer.y = e.clientY;
        this.orbitDeltaYaw -= dx;
        this.orbitDeltaPitch += dy;
      };
      const onPointerUp = (e) => {
        if (e.pointerId !== this._orbitPointerId) return;
        this._orbitPointerId = null;
        this._dragging = false;
      };
      const onContextMenu = (e) => e.preventDefault();

      canvasElement.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerUp);
      canvasElement.addEventListener('contextmenu', onContextMenu);

      this._listeners.push(
        [canvasElement, 'pointerdown', onPointerDown],
        [window, 'pointermove', onPointerMove],
        [window, 'pointerup', onPointerUp],
        [window, 'pointercancel', onPointerUp],
        [canvasElement, 'contextmenu', onContextMenu]
      );
    }
  }

  detach() {
    for (const [el, type, fn] of this._listeners) {
      el.removeEventListener(type, fn);
    }
    this._listeners.length = 0;
  }

  /** Trigger a virtual touch or UI button action. */
  setVirtualAction(action, pressed) {
    this.setDevice('touch');
    if (pressed) {
      if (!this.touchHeld.has(action)) this.edgeQueue.add(action);
      this.touchHeld.add(action);
    } else {
      this.touchHeld.delete(action);
      this.releasedQueue.add(action);
    }
  }

  setVirtualMove(x, y) {
    this.touchMove.x = Math.max(-1, Math.min(1, x));
    this.touchMove.y = Math.max(-1, Math.min(1, y));
    if (Math.hypot(x, y) > 0.1) this.setDevice('touch');
  }

  /** Poll active gamepad + synthesize a single tick snapshot for simulation. */
  sampleGamepad(dt, orbitSpeed) {
    let moveX = 0;
    let moveY = 0;
    let camYaw = 0;
    let camPitch = 0;
    const pressed = new Set();
    const held = new Set();
    const released = new Set();

    if (typeof navigator === 'undefined' || !navigator.getGamepads) {
      return { moveX, moveY, camYaw, camPitch, pressed, held, released };
    }
    const pads = navigator.getGamepads();
    const pad = pads && Array.from(pads).find((p) => p && p.connected);
    if (!pad) return { moveX, moveY, camYaw, camPitch, pressed, held, released };

    const left = applyDeadzone(pad.axes[0] || 0, pad.axes[1] || 0, 0.2, 1.25);
    const right = applyDeadzone(pad.axes[2] || 0, pad.axes[3] || 0, 0.2, 1.15);
    moveX = left.x;
    moveY = left.y;
    camYaw = -right.x * orbitSpeed * dt;
    camPitch = right.y * orbitSpeed * 0.7 * dt;

    if (Math.hypot(left.x, left.y) > 0.15 || Math.hypot(right.x, right.y) > 0.15) {
      this.setDevice('gamepad');
    }

    const buttonMap = [
      [0, 'jump'],     // A / Cross
      [2, 'grapple'],  // X / Square
      [5, 'grapple'],  // RB / R1
      [1, 'croak'],    // B / Circle
      [3, 'croak'],    // Y / Triangle
      [9, 'pause'],    // Start / Options
      [8, 'respawn'],  // Select / Back
    ];

    for (const [idx, action] of buttonMap) {
      const isDown = Boolean(pad.buttons[idx] && pad.buttons[idx].pressed);
      const wasDown = Boolean(this._padPrevButtons.get(idx));
      this._padPrevButtons.set(idx, isDown);
      if (isDown) {
        held.add(action);
        this.setDevice('gamepad');
        if (!wasDown) pressed.add(action);
      } else if (wasDown) {
        released.add(action);
      }
    }

    return { moveX, moveY, camYaw, camPitch, pressed, held, released };
  }

  /** Build the normalized per-frame input command (consumes edge queues). */
  consumeSnapshot(dt = 1 / 60, orbitSpeed = 2.1, sensitivity = 1.0, invertY = false) {
    const pad = this.sampleGamepad(dt, orbitSpeed * 1.2);

    let mx = 0;
    let my = 0;
    if (this.held.has('moveRight')) mx += 1;
    if (this.held.has('moveLeft')) mx -= 1;
    if (this.held.has('moveBack')) my += 1;
    if (this.held.has('moveForward')) my -= 1;
    if (Math.hypot(mx, my) > 1) {
      const inv = 1 / Math.hypot(mx, my);
      mx *= inv;
      my *= inv;
    }

    // Combine keyboard, touch, and gamepad cleanly without exceeding unit circle
    mx += this.touchMove.x + pad.moveX;
    my += this.touchMove.y + pad.moveY;
    const mag = Math.hypot(mx, my);
    if (mag > 1) {
      mx /= mag;
      my /= mag;
    }

    const keyYaw = ((this.held.has('camLeft') ? 1 : 0) - (this.held.has('camRight') ? 1 : 0)) * orbitSpeed * dt;
    const yawDelta = this.orbitDeltaYaw * 0.0046 * sensitivity + keyYaw + pad.camYaw;
    const pitchDelta = (this.orbitDeltaPitch * 0.0046 * sensitivity + pad.camPitch) * (invertY ? -1 : 1);
    this.orbitDeltaYaw = 0;
    this.orbitDeltaPitch = 0;

    const isPressed = (a) => this.edgeQueue.has(a) || pad.pressed.has(a);
    const isHeld = (a) => this.held.has(a) || this.touchHeld.has(a) || pad.held.has(a);
    const isReleased = (a) => this.releasedQueue.has(a) || pad.released.has(a);

    const snapshot = {
      moveX: mx,
      moveY: my,
      yawDelta,
      pitchDelta,
      orbitActive: this._dragging || this.held.has('camLeft') || this.held.has('camRight'),
      jumpPressed: isPressed('jump'),
      jumpHeld: isHeld('jump'),
      jumpReleased: isReleased('jump'),
      grapplePressed: isPressed('grapple'),
      grappleHeld: isHeld('grapple'),
      grappleReleased: isReleased('grapple'),
      croakPressed: isPressed('croak'),
      respawnPressed: isPressed('respawn'),
      pausePressed: isPressed('pause'),
    };

    this.edgeQueue.clear();
    this.releasedQueue.clear();
    return snapshot;
  }

  /** Release held input and incomplete gestures when play is interrupted. */
  clearAll() {
    this.held.clear();
    this.touchHeld.clear();
    this.touchMove.x = this.touchMove.y = 0;
    this.orbitDeltaYaw = this.orbitDeltaPitch = 0;
    this._dragging = false;
    this._orbitPointerId = null;
    this.clearEdges();
  }

  /** Clear queued edges on pause/respawn/state transition. */
  clearEdges() {
    this.edgeQueue.clear();
    this.releasedQueue.clear();
    this.buffer.clear();
  }
}
