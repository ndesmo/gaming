/**
 * On-screen touch controls (issue #92, part of #88). They write raw touch state into `Input`,
 * which turns it into the same per-tick actions as every other device; the simulation never
 * knows a finger was involved.
 *
 * - Left half of the view: a floating stick, placed where the thumb lands; its base follows the
 *   thumb if it slides past the rim.
 * - Right half of the view: drag to turn the camera.
 * - Buttons for the right thumb: strike, guard (held), roll; pause in the corner.
 * - An action button above Guard, there only while something is in reach, labelled with what it
 *   does ("Talk to …", "Take the lantern"): the same `interact` the E key sends (issue #93).
 * - A short touch on the view that does not move is a tap (advances dialogue). On the title any
 *   touch that lifts (not one the browser cancels) wakes the game: a resting or drifting thumb
 *   must not be ignored at the very first moment.
 *
 * - Held upright, the view is too narrow to play: a hint asks to turn the phone, and the game
 *   pauses (issue #94). Landscape plays.
 *
 * The layout is on from the start on a device whose only pointer is coarse (a phone), so the title
 * says "tap to wake" before the first tap; elsewhere it appears on the first touch. It follows the
 * device used last: a key press or mouse use hides it (`body.touch`, styled in style.css).
 */
import type { Action, Input } from '../engine/input';

/** Stick travel, CSS px: the thumb's distance from the base for full speed. */
export const STICK_RADIUS = 56;
const STICK_DEAD = 0.12;
const TAP_MS = 260;
const TAP_SLOP = 12;

export interface Pt { x: number; y: number }

/**
 * The stick vector for a thumb at `p` over a base at `origin`, screen coordinates (y down).
 * Returns x right and y forward, length <= 1, with a dead zone near the centre, and the base,
 * moved so the thumb is never further than `radius` from it.
 */
export function stickVector(origin: Pt, p: Pt, radius = STICK_RADIUS, dead = STICK_DEAD): { x: number; y: number; origin: Pt } {
  let dx = p.x - origin.x;
  let dy = p.y - origin.y;
  const d = Math.hypot(dx, dy);
  let o = origin;
  if (d > radius) {
    const k = (d - radius) / d;
    o = { x: origin.x + dx * k, y: origin.y + dy * k };
    dx = p.x - o.x;
    dy = p.y - o.y;
  }
  const len = Math.min(1, Math.hypot(dx, dy) / radius);
  if (len < dead) return { x: 0, y: 0, origin: o };
  const s = (len - dead) / (1 - dead) / (len * radius);
  return { x: dx * s, y: -dy * s, origin: o };
}

const BUTTONS: { action: Action; label: string; cls: string }[] = [
  { action: 'attack', label: 'Strike', cls: 'strike' },
  { action: 'guard', label: 'Guard', cls: 'guard' },
  { action: 'dodge', label: 'Roll', cls: 'roll' },
  { action: 'pause', label: 'Pause', cls: 'pause' },
];

interface Finger { id: number; start: Pt; t0: number; moved: boolean; last: Pt; role: 'stick' | 'look' }

/** A phone, not a tablet, held upright. The only definition: the hint's CSS keys on `body.upright`,
 *  which `syncUpright` sets from this query, so the hint and the hold cannot disagree. */
const UPRIGHT = '(orientation: portrait) and (max-width: 600px)';

export class TouchControls {
  readonly root: HTMLElement;
  private base: HTMLElement;
  private knob: HTMLElement;
  private fingers = new Map<number, Finger>();
  private origin: Pt = { x: 0, y: 0 };
  private act: HTMLButtonElement;
  private actLabel: string | null = null;
  private actReady = true;
  private upright: MediaQueryList | null;
  private hint: HTMLElement;
  private wasUpright = false;
  private announce = 0;

  /**
   * `onGesture` runs synchronously inside the lift and button-press handlers: WebKit on iOS starts
   * or resumes an AudioContext only from inside such a handler, not from a later tick.
   */
  constructor(
    parent: HTMLElement, view: HTMLElement, private input: Input,
    private anyLiftIsTap: () => boolean = () => false, private onGesture: () => void = () => {},
  ) {
    this.root = document.createElement('div');
    this.root.className = 'touch-controls';
    parent.appendChild(this.root);
    this.base = document.createElement('div');
    this.base.className = 'stick';
    this.knob = document.createElement('div');
    this.knob.className = 'knob';
    this.base.appendChild(this.knob);
    this.root.appendChild(this.base);
    for (const b of BUTTONS) this.button(b.action, b.label, b.cls);
    this.act = this.button('interact', '', 'act');
    this.hint = document.createElement('div');
    this.hint.className = 'turn-hint';
    this.hint.setAttribute('role', 'status');
    parent.appendChild(this.hint);
    this.upright = window.matchMedia?.(UPRIGHT) ?? null;
    this.upright?.addEventListener?.('change', () => this.syncUpright());

    if (window.matchMedia?.('(pointer: coarse)').matches && !window.matchMedia('(any-pointer: fine)').matches) this.show(true);
    // Which layout: the device that was used last. A pen counts as touch: it has no keys, and a
    // tablet pen user is better served by the on-screen buttons than by nothing.
    window.addEventListener('pointerdown', (e) => this.show(e.pointerType === 'touch' || e.pointerType === 'pen'), true);
    window.addEventListener('keydown', () => this.show(false), true);
    window.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) this.show(false); }, true);

    view.addEventListener('pointerdown', this.down);
    view.addEventListener('pointermove', this.move);
    view.addEventListener('pointerup', this.up);
    view.addEventListener('pointercancel', this.cancel);
    // No double-tap zoom, long-press menu or text selection while playing by touch.
    view.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    // Losing focus may not send pointercancel: let go of everything so nothing stays held.
    window.addEventListener('blur', this.reset);
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.reset(); });
  }

  /** Drop every finger and held control, as if all were lifted without a tap. */
  reset = (): void => {
    this.fingers.clear();
    this.base.classList.remove('on');
    for (const b of this.root.querySelectorAll('.tbtn.held')) b.classList.remove('held');
    this.input.clearTouch();
  };

  /** A phone held upright while the touch layout is on: the hint shows, play pauses, and a
   *  cutscene or conversation is held where it is. A tablet upright has room to play. */
  isUpright(): boolean {
    return this.syncUpright();
  }

  /** Set `body.upright` (which shows the hint) from the one query. A live region announces a
   *  change of text, not of visibility: the text is written a beat after the hint appears. */
  private syncUpright(): boolean {
    const on = !!this.upright?.matches && document.body.classList.contains('touch');
    if (on !== this.wasUpright) {
      this.wasUpright = on;
      // Turning the phone means letting go: drop the stick and any held button now, rather than
      // trust every browser to deliver the lift to a canvas the hint now covers.
      if (on) this.reset();
      document.body.classList.toggle('upright', on);
      clearTimeout(this.announce);
      this.hint.textContent = '';
      if (on) this.announce = window.setTimeout(() => { this.hint.textContent = 'Turn your phone on its side to play'; }, 50);
    }
    return on;
  }

  private show(on: boolean): void {
    document.body.classList.toggle('touch', on);
    this.syncUpright();
  }

  /**
   * What the action button says, or null to hide it; `ready` false dims it while the player is
   * busy (a press then does nothing: the game gates `interact` the same way). Called every frame;
   * touches the DOM only when something changes.
   */
  setAction(label: string | null, ready = true): void {
    if (ready !== this.actReady) {
      this.actReady = ready;
      this.act.classList.toggle('busy', !ready);
    }
    if (label === this.actLabel) return;
    this.actLabel = label;
    this.act.textContent = label ?? '';
    this.act.classList.toggle('on', !!label);
  }

  private button(action: Action, label: string, cls: string): HTMLButtonElement {
    const b = document.createElement('button');
    b.className = `tbtn ${cls}`;
    b.type = 'button';
    b.textContent = label;
    b.setAttribute('aria-label', label);
    b.tabIndex = -1;
    const release = () => { b.classList.remove('held'); this.input.touchButton(action, false); };
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      b.setPointerCapture?.(e.pointerId);
      b.classList.add('held');
      this.input.touchButton(action, true);
      this.onGesture();
    });
    b.addEventListener('pointerup', release);
    b.addEventListener('pointercancel', release);
    b.addEventListener('lostpointercapture', release);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    this.root.appendChild(b);
    return b;
  }

  private down = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse') return;
    e.preventDefault();
    const p = { x: e.clientX, y: e.clientY };
    const stickTaken = [...this.fingers.values()].some((f) => f.role === 'stick');
    const role = p.x < window.innerWidth / 2 && !stickTaken ? 'stick' : 'look';
    this.fingers.set(e.pointerId, { id: e.pointerId, start: p, t0: e.timeStamp, moved: false, last: p, role });
    if (role === 'stick') {
      this.origin = p;
      this.base.classList.add('on');
      this.place(p, p);
    }
  };

  private move = (e: PointerEvent): void => {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    const p = { x: e.clientX, y: e.clientY };
    if (Math.hypot(p.x - f.start.x, p.y - f.start.y) > TAP_SLOP) f.moved = true;
    if (f.role === 'stick') {
      const v = stickVector(this.origin, p);
      this.origin = v.origin;
      this.input.touch.move.x = v.x;
      this.input.touch.move.y = v.y;
      this.place(this.origin, p);
    } else {
      this.input.touch.drag.x += p.x - f.last.x;
      this.input.touch.drag.y += p.y - f.last.y;
    }
    f.last = p;
  };

  private up = (e: PointerEvent): void => this.release(e, true);

  /** A system gesture or palm rejection took the finger: let go, but it was never a tap. */
  private cancel = (e: PointerEvent): void => this.release(e, false);

  private release(e: PointerEvent, canTap: boolean): void {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    this.fingers.delete(e.pointerId);
    if (canTap) this.onGesture();
    if (canTap && (this.anyLiftIsTap() || (!f.moved && e.timeStamp - f.t0 < TAP_MS))) this.input.touch.tap = true;
    if (f.role === 'stick') {
      this.input.touch.move.x = this.input.touch.move.y = 0;
      this.base.classList.remove('on');
    }
  }

  private place(origin: Pt, thumb: Pt): void {
    this.base.style.transform = `translate(${origin.x}px, ${origin.y}px)`;
    const dx = thumb.x - origin.x;
    const dy = thumb.y - origin.y;
    this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }
}
