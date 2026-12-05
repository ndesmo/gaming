/**
 * Input as actions, sampled once per simulation tick.
 *
 * Devices (keyboard, mouse, gamepad, touch) write raw state from DOM events; `sample()` turns it into an
 * `InputFrame` of actions for one tick. Gameplay reads only InputFrames, never devices, so
 * rebinding, accessibility options and recorded input replay all live here. Tests drive the game
 * through real DOM keyboard and mouse events, the same path a player uses.
 */
export type Action =
  | 'attack' | 'dodge' | 'interact' | 'guard' | 'target' | 'pause' | 'skip';

export interface InputFrame {
  /** Movement intent, camera-relative: x right, y forward, length <= 1. */
  move: { x: number; y: number };
  /** Camera orbit this tick, radians: yaw right, pitch up. */
  look: { yaw: number; pitch: number };
  held: Record<Action, boolean>;
  pressed: Record<Action, boolean>;
  /** A short touch on the view itself, not on a control: wakes the title, advances dialogue. */
  tap?: boolean;
}

export interface Bindings {
  keys: Record<string, Action | 'up' | 'down' | 'left' | 'right' | 'camLeft' | 'camRight' | 'camUp' | 'camDown'>;
  mouseButtons: Record<number, Action>;
  /** Standard-mapping gamepad buttons. */
  padButtons: Record<number, Action>;
}

export const DEFAULT_BINDINGS: Bindings = {
  keys: {
    KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
    ArrowLeft: 'camLeft', ArrowRight: 'camRight', ArrowUp: 'camUp', ArrowDown: 'camDown',
    KeyJ: 'attack', Space: 'dodge', KeyE: 'interact', ShiftLeft: 'guard', ShiftRight: 'guard',
    KeyQ: 'target', Tab: 'target', Escape: 'pause', Enter: 'skip',
  },
  mouseButtons: { 0: 'attack', 2: 'guard' },
  padButtons: { 0: 'interact', 1: 'dodge', 2: 'attack', 4: 'guard', 6: 'target', 7: 'guard', 9: 'pause' },
};

const ACTIONS: Action[] = ['attack', 'dodge', 'interact', 'guard', 'target', 'pause', 'skip'];
const KEY_LOOK_SPEED = 2.4; // rad/s
const PAD_LOOK_SPEED = 3.0;
const PAD_DEADZONE = 0.18;
/** Camera turn per CSS pixel of a touch drag, radians. */
const TOUCH_LOOK = 0.007;
/** Mouse events this soon after a touch are the browser's compatibility events for that touch. */
const TOUCH_MOUSE_GRACE_MS = 800;

function emptyActions(): Record<Action, boolean> {
  return Object.fromEntries(ACTIONS.map((a) => [a, false])) as Record<Action, boolean>;
}

export class Input {
  private down = new Set<string>();
  private mouseDown = new Set<number>();
  private mouseDelta = { x: 0, y: 0 };
  /** When the last non-mouse pointer went down (event time, ms). */
  private lastTouch = -Infinity;
  private prevHeld = emptyActions();
  /** Presses that began and ended between two samples still count once. */
  private latched = emptyActions();
  /**
   * Raw touch state, written by the on-screen controls (src/ui/touch.ts): stick vector
   * (x right, y forward), drag distance since the last sample in CSS px, held buttons.
   */
  readonly touch = { move: { x: 0, y: 0 }, drag: { x: 0, y: 0 }, held: new Set<Action>(), tap: false };
  mouseSensitivity = 0.0025;
  invertY = false;
  enabled = true;

  constructor(private target: HTMLElement, public bindings: Bindings = DEFAULT_BINDINGS) {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', () => this.down.clear());
    // Mouse events, not pointer events: pointerdown/pointerup fire only for the first button down
    // and the last one up, so a second button (attack while guarding) would be missed and stick.
    // A finger is the touch controls' business: it must neither swing the sword nor ask for
    // pointer lock, so mouse events that a touch generates (shortly after it) are ignored.
    window.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') this.lastTouch = e.timeStamp; }, true);
    target.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', (e) => this.mouseDown.delete(e.button));
    window.addEventListener('mousemove', this.onMouseMove);
    target.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const b = this.bindings.keys[e.code];
    if (b) e.preventDefault();
    if (!this.down.has(e.code) && b && (ACTIONS as string[]).includes(b)) this.latched[b as Action] = true;
    this.down.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => this.down.delete(e.code);

  private onMouseDown = (e: MouseEvent) => {
    if (e.timeStamp - this.lastTouch < TOUCH_MOUSE_GRACE_MS) return;
    this.mouseDown.add(e.button);
    const a = this.bindings.mouseButtons[e.button];
    if (a) this.latched[a] = true;
    if (e.button === 0 && document.pointerLockElement !== this.target && this.target.requestPointerLock) {
      // Pointer lock is optional: without it, camera still turns with the arrow keys or a gamepad.
      try { this.target.requestPointerLock(); } catch { /* not allowed here */ }
    }
  };

  private onMouseMove = (e: MouseEvent) => {
    if (document.pointerLockElement === this.target) {
      this.mouseDelta.x += e.movementX;
      this.mouseDelta.y += e.movementY;
    }
  };

  /** A touch button went down or up. A press shorter than one tick still counts once. */
  touchButton(a: Action, down: boolean): void {
    if (down) {
      if (!this.touch.held.has(a)) this.latched[a] = true;
      this.touch.held.add(a);
    } else this.touch.held.delete(a);
  }

  private key(name: string): boolean {
    for (const [code, b] of Object.entries(this.bindings.keys)) if (b === name && this.down.has(code)) return true;
    return false;
  }

  sample(dt: number): InputFrame {
    const held = emptyActions();
    for (const [code, b] of Object.entries(this.bindings.keys)) {
      if (this.down.has(code) && (ACTIONS as string[]).includes(b)) held[b as Action] = true;
    }
    for (const [btn, a] of Object.entries(this.bindings.mouseButtons)) if (this.mouseDown.has(+btn)) held[a] = true;

    let mx = (this.key('right') ? 1 : 0) - (this.key('left') ? 1 : 0);
    let my = (this.key('up') ? 1 : 0) - (this.key('down') ? 1 : 0);
    let yaw = ((this.key('camRight') ? 1 : 0) - (this.key('camLeft') ? 1 : 0)) * KEY_LOOK_SPEED * dt;
    let pitch = ((this.key('camUp') ? 1 : 0) - (this.key('camDown') ? 1 : 0)) * KEY_LOOK_SPEED * dt;
    yaw += this.mouseDelta.x * this.mouseSensitivity;
    pitch -= this.mouseDelta.y * this.mouseSensitivity * (this.invertY ? -1 : 1);
    this.mouseDelta.x = this.mouseDelta.y = 0;

    const t = this.touch;
    for (const a of t.held) held[a] = true;
    mx += t.move.x;
    my += t.move.y;
    yaw += t.drag.x * TOUCH_LOOK;
    pitch -= t.drag.y * TOUCH_LOOK * (this.invertY ? -1 : 1);
    t.drag.x = t.drag.y = 0;
    const tap = t.tap;
    t.tap = false;

    const pad = navigator.getGamepads?.().find((p) => p && p.connected);
    if (pad) {
      const dz = (v: number) => (Math.abs(v) < PAD_DEADZONE ? 0 : v);
      mx += dz(pad.axes[0] ?? 0);
      my -= dz(pad.axes[1] ?? 0);
      yaw += dz(pad.axes[2] ?? 0) * PAD_LOOK_SPEED * dt;
      pitch -= dz(pad.axes[3] ?? 0) * PAD_LOOK_SPEED * dt * (this.invertY ? -1 : 1);
      for (const [btn, a] of Object.entries(this.bindings.padButtons)) if (pad.buttons[+btn]?.pressed) held[a] = true;
    }

    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }

    const pressed = emptyActions();
    for (const a of ACTIONS) {
      pressed[a] = (held[a] && !this.prevHeld[a]) || this.latched[a];
      this.latched[a] = false;
    }
    this.prevHeld = held;
    if (!this.enabled) return { move: { x: 0, y: 0 }, look: { yaw: 0, pitch: 0 }, held: emptyActions(), pressed: emptyActions(), tap: false };
    return { move: { x: mx, y: my }, look: { yaw, pitch }, held, pressed, tap };
  }
}
