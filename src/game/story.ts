/**
 * Narrative runtime: world flags, dialogue branch selection, and cutscene playback.
 *
 * Flags are the single source of progression state: content conditions read them, dialogue and
 * cutscenes set them, saves store them. A missing flag is false.
 */
import type { CutsceneDef, CutsceneStepDef, DialogueDef } from '../content/schema';

export class Flags {
  private set = new Set<string>();
  constructor(initial: Iterable<string> = []) { for (const f of initial) this.set.add(f); }
  has(f: string): boolean { return this.set.has(f); }
  add(f: string): boolean { const fresh = !this.set.has(f); this.set.add(f); return fresh; }
  list(): string[] { return [...this.set].sort(); }
  matches(cond: Record<string, boolean>): boolean {
    return Object.entries(cond).every(([f, v]) => this.has(f) === v);
  }
}

/** The branch to play: the first whose conditions hold, skipping heard `once` branches if another matches. */
export function chooseBranch(def: DialogueDef, flags: Flags, heard: ReadonlySet<string>) {
  const matching = def.branches.filter((b) => flags.matches(b.when));
  return matching.find((b) => !(b.once && heard.has(b.id))) ?? matching[0] ?? null;
}

export interface Line { speaker: string; text: string }

/** A conversation in progress: line by line, with a typewriter reveal the player can complete. */
export class Conversation {
  index = 0;
  revealed = 0;
  static readonly CHARS_PER_SECOND = 55;
  constructor(readonly lines: Line[], readonly onEnd: () => void) {}
  get line(): Line { return this.lines[this.index]; }
  get fullyShown(): boolean { return this.revealed >= this.line.text.length; }
  tick(dt: number): void { this.revealed = Math.min(this.line.text.length, this.revealed + dt * Conversation.CHARS_PER_SECOND); }
  /** Advance: complete the reveal, or go to the next line. Returns false when finished. */
  advance(): boolean {
    if (!this.fullyShown) { this.revealed = this.line.text.length; return true; }
    if (this.index + 1 < this.lines.length) { this.index++; this.revealed = 0; return true; }
    this.onEnd();
    return false;
  }
}

export interface CutsceneSink {
  camera(from: [number, number, number], to: [number, number, number], look: [number, number, number], t: number): void;
  say(speaker: string | null, text: string): void;
  fade(alpha: number): void;
  title(text: string | null): void;
  flag(f: string): void;
}

/**
 * Plays a cutscene in simulation time. Skipping applies every remaining step's lasting effects
 * (flags, the final fade and title) at once, so progression after a skip or an interruption is the
 * same as after watching.
 */
export class CutscenePlayer {
  private i = 0;
  private t = 0;
  private fadeFrom = 0;
  private fadeLevel = 0;
  done = false;

  constructor(readonly def: CutsceneDef, private sink: CutsceneSink) { this.begin(); }

  private get step(): CutsceneStepDef | undefined { return this.def.steps[this.i]; }

  private begin(): void {
    const s = this.step;
    this.t = 0;
    if (!s) { this.finish(); return; }
    if (s.do === 'say') this.sink.say(s.speaker, s.text);
    if (s.do === 'title') this.sink.title(s.text);
    if (s.do === 'fade') this.fadeFrom = this.fadeLevel;
    if (s.do === 'flag') { this.sink.flag(s.set); this.next(); }
  }

  private next(): void { this.i++; this.begin(); }

  private finish(): void {
    this.done = true;
    this.sink.say(null, '');
    this.sink.flag(this.def.endsWith);
  }

  tick(dt: number): void {
    const s = this.step;
    if (this.done || !s) return;
    this.t += dt;
    const k = 'seconds' in s ? Math.min(1, this.t / s.seconds) : 1;
    if (s.do === 'camera') this.sink.camera(s.from, s.to, s.look, k * k * (3 - 2 * k));
    if (s.do === 'fade') { this.fadeLevel = this.fadeFrom + (s.to - this.fadeFrom) * k; this.sink.fade(this.fadeLevel); }
    if (k >= 1) {
      if (s.do === 'say') this.sink.say(null, '');
      this.next();
    }
  }

  skip(): void {
    if (this.done || !this.def.skippable) return;
    for (; this.i < this.def.steps.length; this.i++) {
      const s = this.def.steps[this.i];
      if (s.do === 'flag') this.sink.flag(s.set);
      if (s.do === 'fade') { this.fadeLevel = s.to; this.sink.fade(s.to); }
      if (s.do === 'title') this.sink.title(s.text);
    }
    this.finish();
  }
}
