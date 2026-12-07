/**
 * PLACEHOLDER audio, synthesised with WebAudio so the slice is never silent while real music and
 * sound are requested (design/AUDIO_DIRECTION.md, asset-request issues). Every cue has a stable id;
 * a recorded or composed asset replaces a synthesised cue by registering a file under the same id,
 * without touching gameplay code.
 *
 * Audio is presentation only: it never affects simulation, so tests run silent and identical.
 */
export type Cue =
  | 'swing' | 'hit' | 'kill' | 'telegraph' | 'lunge' | 'hurt' | 'block' | 'block-early' | 'parry'
  | 'dodge' | 'pickup' | 'place' | 'seal-stir' | 'seal-open' | 'blip' | 'secret';

export class Audio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  volume = 0.8;
  musicVolume = 0.5;

  /** Must be called from a user gesture (browsers block audio before one). */
  unlock(): void {
    if (this.ctx) { void this.ctx.resume(); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.hushed ? 0 : this.volume;
    this.master.connect(ctx.destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let s = 12345;
    for (let i = 0; i < d.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; d[i] = (s / 0x7fffffff) * 2 - 1; }
    this.startAmbience();
  }

  private hushed = false;
  get isHushed(): boolean { return this.hushed; }

  /** The master gain right now, or null before the first gesture. For tests. */
  get gain(): number | null { return this.master ? this.master.gain.value : null; }

  setVolume(v: number): void {
    this.volume = v;
    if (!this.master || !this.ctx || this.hushed) return;
    // A fade back from `hush` may still be scheduled: cancel it, or it ends on the old volume.
    const g = this.master.gain;
    g.cancelScheduledValues(this.ctx.currentTime);
    g.setValueAtTime(v, this.ctx.currentTime);
  }

  /** Fade everything out (or back) while the game is held, e.g. a phone turned upright. */
  hush(on: boolean): void {
    if (on === this.hushed) return;
    this.hushed = on;
    if (!this.ctx || !this.master) return;
    const g = this.master.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(on ? 0 : this.volume, t + 0.3);
  }

  private startAmbience(): void {
    const ctx = this.ctx!, out = this.master!;
    // Wind: slow filtered noise.
    const wind = ctx.createBufferSource();
    wind.buffer = this.noise; wind.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
    const wg = ctx.createGain(); wg.gain.value = 0.05;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 180;
    lfo.connect(lfoGain).connect(lp.frequency);
    wind.connect(lp).connect(wg).connect(out);
    wind.start(); lfo.start();

    // Music placeholder: a soft modal pad (D dorian) that drifts between two chords. It stands in
    // for the main theme requested from a human composer (issue #3); see AUDIO_DIRECTION.md.
    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = 0.0;
    this.musicGain.gain.linearRampToValueAtTime(0.05 * this.musicVolume * 2, ctx.currentTime + 6);
    const verb = ctx.createDelay(1.0); verb.delayTime.value = 0.37;
    const fb = ctx.createGain(); fb.gain.value = 0.42;
    verb.connect(fb).connect(verb);
    this.musicGain.connect(out);
    this.musicGain.connect(verb).connect(out);
    const chords = [[146.83, 220.0, 261.63, 329.63], [130.81, 196.0, 246.94, 329.63], [146.83, 220.0, 293.66, 349.23], [116.54, 174.61, 233.08, 293.66]];
    const voices = chords[0].map((f) => {
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
      const g = ctx.createGain(); g.gain.value = 0.25;
      o.connect(g).connect(this.musicGain!); o.start();
      return o;
    });
    let c = 0;
    const change = () => {
      if (!this.ctx) return;
      c = (c + 1) % chords.length;
      voices.forEach((o, i) => o.frequency.setTargetAtTime(chords[c][i], ctx.currentTime, 1.6));
      setTimeout(change, 9000);
    };
    setTimeout(change, 9000);

    // Birds: sparse two-note calls.
    const bird = () => {
      if (!this.ctx) return;
      const t = ctx.currentTime;
      const o = ctx.createOscillator(); o.type = 'sine';
      const g = ctx.createGain(); g.gain.value = 0;
      const base = 2200 + ((t * 977) % 1400);
      o.frequency.setValueAtTime(base, t);
      o.frequency.exponentialRampToValueAtTime(base * 1.35, t + 0.08);
      o.frequency.setValueAtTime(base * 0.9, t + 0.14);
      o.frequency.exponentialRampToValueAtTime(base * 1.2, t + 0.22);
      g.gain.linearRampToValueAtTime(0.03, t + 0.02);
      g.gain.linearRampToValueAtTime(0, t + 0.26);
      o.connect(g).connect(out); o.start(t); o.stop(t + 0.3);
      setTimeout(bird, 2500 + ((t * 7919) % 6000));
    };
    setTimeout(bird, 3000);
  }

  play(cue: Cue): void {
    const ctx = this.ctx, out = this.master;
    if (!ctx || !out || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const tone = (type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0) => {
      const o = ctx.createOscillator(); o.type = type;
      const g = ctx.createGain();
      o.frequency.setValueAtTime(f0, t + delay);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + delay + dur);
      g.gain.setValueAtTime(vol, t + delay);
      g.gain.exponentialRampToValueAtTime(0.0001, t + delay + dur);
      o.connect(g).connect(out); o.start(t + delay); o.stop(t + delay + dur + 0.02);
    };
    const noise = (freq: number, q: number, dur: number, vol: number, type: BiquadFilterType = 'bandpass', delay = 0) => {
      const src = ctx.createBufferSource(); src.buffer = this.noise;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, t + delay);
      g.gain.exponentialRampToValueAtTime(0.0001, t + delay + dur);
      src.connect(f).connect(g).connect(out); src.start(t + delay, Math.random()); src.stop(t + delay + dur);
    };
    switch (cue) {
      case 'swing': noise(1800, 0.8, 0.16, 0.25); break;
      case 'hit': tone('square', 180, 60, 0.12, 0.25); noise(900, 1.2, 0.1, 0.35); break;
      case 'kill': tone('sawtooth', 220, 40, 0.35, 0.18); noise(500, 0.6, 0.4, 0.3); break;
      case 'telegraph': noise(3200, 2, 0.45, 0.12, 'highpass'); tone('sawtooth', 90, 140, 0.45, 0.05); break;
      case 'lunge': noise(700, 1, 0.22, 0.25); break;
      case 'hurt': tone('square', 300, 90, 0.25, 0.2); break;
      case 'block': tone('triangle', 520, 480, 0.12, 0.2); noise(2500, 3, 0.08, 0.2); break;
      // A press too soon after a release: the block's thud with the ring dulled and dropped, so it
      // reads as "guard not ready", distinct from a late press's clean block.
      case 'block-early': tone('triangle', 300, 220, 0.14, 0.2); noise(900, 1.5, 0.1, 0.2, 'lowpass'); break;
      case 'parry': tone('sine', 1320, 1300, 0.6, 0.18); tone('sine', 1980, 1970, 0.5, 0.08); break;
      case 'dodge': noise(1100, 0.7, 0.2, 0.15); break;
      case 'pickup': tone('sine', 660, 660, 0.12, 0.12); tone('sine', 990, 990, 0.2, 0.1, 0.08); break;
      case 'place': tone('triangle', 330, 300, 0.2, 0.15); break;
      case 'seal-stir': tone('sine', 110, 108, 1.2, 0.12); break;
      case 'seal-open': tone('sine', 55, 40, 2.5, 0.35); noise(200, 0.5, 2.0, 0.25, 'lowpass'); [523, 659, 784, 988].forEach((f, i) => tone('sine', f, f, 1.6, 0.07, 0.6 + i * 0.18)); break;
      case 'blip': tone('triangle', 740 + Math.random() * 60, 700, 0.04, 0.04); break;
      case 'secret': [392, 494, 587, 784].forEach((f, i) => tone('sine', f, f, 1.2, 0.08, i * 0.22)); break;
    }
  }
}
