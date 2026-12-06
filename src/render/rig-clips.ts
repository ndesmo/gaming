/**
 * Which clip of the shared rig plays for each player and NPC pose, and how fast (issue #32,
 * sub-issue #146).
 *
 * The rig is the free Standard set of Quaternius' Universal Animation Library (CC0), at
 * assets/models/ual/. The game loads a copy trimmed to the clips named here (tools/trim_rig.py;
 * rerun it after changing a clip name). The mixer that plays this table is player-figure.ts.
 *
 * Timing. The clips are authored slower than the game's states (Sword_Attack is 1.50 s against a
 * 0.38 s first swing), so each one-shot clip says where to start (`startAt`) and when its strike
 * lands (`strikeAt`), and `oneShotRate` scales it so the strike falls in the swing's active
 * window. Loops say the ground speed they were authored at (`nativeSpeed`), and `loopRate` scales
 * them to the player's speed so the feet do not skate. Clip times were measured from the glTF by
 * forward kinematics (peak right-hand speed for strikes; stance-foot travel per cycle for loops).
 *
 * What the free set lacks, and what stands in (`fallback` says so on the entry):
 * - guard: no guard clip; Sword_Idle (sword-ready stance) stands in, legs still while moving.
 * - strafe: no strafe clip; while locked on the chest faces the target and the hips turn toward
 *   the travel direction (up to 75 degrees each way, player-figure.ts), so the jog's legs run where
 *   the body goes; moving away from the target the jog plays backwards.
 * - combo: one sword swing only (Sword_Attack: wind-up high behind the right shoulder at 0.25-0.30 s,
 *   sweep across the front 0.35-0.45 s, follow-through low on the left 0.50 s). Step 1 plays it
 *   forwards. Step 2 is a thrust: Punch_Cross (fist still to 0.15 s, out at 0.20, fully extended at
 *   0.25), with the sword turned to point along the fist while it plays (player-figure.ts). Step 3
 *   plays the swing from its coil with `ease` 2 (the wind-up is held, then released twice as fast as
 *   step 1) as an overhead chop: the blade is raised over the head through the held wind-up and
 *   brought down ahead on the strike (player-figure.ts), while the hips drop and step in and the
 *   chest pitches over the blow.
 * - sprint-stop: the game has no sprint state or stop skid, so nothing needs one yet.
 */
import { TUNING, type PlayerState } from '../game/player';

export const RIG_URL = 'models/ual/UAL_Player.gltf';

/** Poses the game asks for. Movement splits by speed; combat follows PlayerState. */
export type RigPose = 'idle' | 'walk' | 'run' | 'sprint' | 'strafe' | 'guard'
  | 'attack1' | 'attack2' | 'attack3' | 'dodge' | 'hurt' | 'down' | 'talk' | 'interact';

export const RIG_POSES: readonly RigPose[] = ['idle', 'walk', 'run', 'sprint', 'strafe', 'guard',
  'attack1', 'attack2', 'attack3', 'dodge', 'hurt', 'down', 'talk', 'interact'];

export interface ClipSpec {
  /** Clip name in the glTF. */
  clip: string;
  loop: boolean;
  /** Cross-fade into this clip, seconds. */
  blendIn: number;
  /** Loops: ground speed the clip was authored at, m/s, at playback rate 1. */
  nativeSpeed?: number;
  /** One-shots: clip time to start playing from, seconds. */
  startAt?: number;
  /** One-shots with a blow: clip time the blow lands, seconds. */
  strikeAt?: number;
  /** One-shots without a blow: clip time the motion settles, seconds. */
  endAt?: number;
  /** One-shots: clip time follows u^ease of the lead-in (u = 0..1); above 1, a held wind-up. */
  ease?: number;
  /** Set when the free set lacks the real clip and this one stands in. */
  fallback?: string;
}

/**
 * Clip time at which each blow's clip is at its most extended, where the hit should be seen: the
 * blade crossing the front (Sword_Attack, DEF-hand.R scrub) or the fist fully out (Punch_Cross).
 */
export const CLIP_STRIKE = { Sword_Attack: 0.43, Punch_Cross: 0.25 } as const;

export const RIG_CLIPS: Record<RigPose, ClipSpec> = {
  idle: { clip: 'Idle_Loop', loop: true, blendIn: 0.25 },
  walk: { clip: 'Walk_Loop', loop: true, blendIn: 0.2, nativeSpeed: 1.0 },
  run: { clip: 'Jog_Fwd_Loop', loop: true, blendIn: 0.15, nativeSpeed: 2.5 },
  sprint: { clip: 'Sprint_Loop', loop: true, blendIn: 0.15, nativeSpeed: 3.2 },
  strafe: { clip: 'Jog_Fwd_Loop', loop: true, blendIn: 0.15, nativeSpeed: 2.5,
    fallback: 'no strafe clip: the hips turn toward the travel direction; backwards, the jog reverses' },
  guard: { clip: 'Sword_Idle', loop: true, blendIn: 0.08,
    fallback: 'no guard clip: the sword-ready stance stands in; legs are still while moving' },
  attack1: { clip: 'Sword_Attack', loop: false, blendIn: 0.06, startAt: 0.2, strikeAt: CLIP_STRIKE.Sword_Attack },
  attack2: { clip: 'Punch_Cross', loop: false, blendIn: 0.06, startAt: 0.1, strikeAt: CLIP_STRIKE.Punch_Cross,
    fallback: 'one sword swing in the free set: step 2 is the cross punch as a thrust, sword along the fist' },
  attack3: { clip: 'Sword_Attack', loop: false, blendIn: 0.06, startAt: 0.17, strikeAt: CLIP_STRIKE.Sword_Attack, ease: 2,
    fallback: 'no finisher: the swing from its coil, wind-up held, the blade raised over the head and brought down, with a lunge' },
  dodge: { clip: 'Roll', loop: false, blendIn: 0.05, startAt: 0.1, endAt: 1.0 },
  hurt: { clip: 'Hit_Chest', loop: false, blendIn: 0.04, startAt: 0, endAt: 0.33 },
  down: { clip: 'Death01', loop: false, blendIn: 0.1 },
  talk: { clip: 'Idle_Talking_Loop', loop: true, blendIn: 0.3 },
  interact: { clip: 'Interact', loop: false, blendIn: 0.15 },
};

/** Movement poses switch where the authored speeds are nearest: walk 1.0, jog 2.5, sprint 3.2+. */
export const MOVE_SPLITS = { idle: 0.2, walk: 1.8, run: 4.2 } as const;

export interface PoseFlags { combo?: number; guarding?: boolean; lockedOn?: boolean }

/** Every PlayerState has a pose; attack picks by combo step (0, 1, 2). */
export function poseFor(state: PlayerState, speed: number, flags: PoseFlags = {}): RigPose {
  switch (state) {
    case 'attack': {
      const c = flags.combo ?? 0;
      return c >= 2 ? 'attack3' : c === 1 ? 'attack2' : 'attack1';
    }
    case 'dodge': return 'dodge';
    case 'hurt': return 'hurt';
    case 'down': return 'down';
    case 'move':
      if (flags.guarding) return 'guard';
      if (speed < MOVE_SPLITS.idle) return 'idle';
      if (flags.lockedOn) return 'strafe';
      return speed < MOVE_SPLITS.walk ? 'walk' : speed < MOVE_SPLITS.run ? 'run' : 'sprint';
  }
}

/** Playback rate for a loop at the given ground speed; 1 for loops without a native speed. */
export function loopRate(pose: RigPose, speed: number): number {
  const n = RIG_CLIPS[pose].nativeSpeed;
  return n ? speed / n : 1;
}

/** Seconds of game state each one-shot pose must fill to its strike or its end. */
export function oneShotLeadIn(pose: RigPose): number | null {
  const a = TUNING.attack;
  switch (pose) {
    case 'attack1': return a[0].windup + a[0].active / 2;
    case 'attack2': return a[1].windup + a[1].active / 2;
    // The finisher's strike lands on the tick the simulation resolves its hit (the window opening),
    // so the contact frame, its cue and the hitstop show the blade down, not still coming.
    case 'attack3': return a[2].windup;
    case 'dodge': return TUNING.dodge.duration;
    case 'hurt': return TUNING.hurt.duration;
    default: return null;
  }
}

/**
 * Clip time of a timed one-shot after `stateTime` seconds in its state, or null when untimed. The
 * mark (strike or end) lands exactly at the lead-in; after it the clip carries on at the speed
 * it arrived with. A mark before `startAt` plays the clip backwards.
 */
export function oneShotTime(pose: RigPose, stateTime: number): number | null {
  const s = RIG_CLIPS[pose];
  const lead = oneShotLeadIn(pose);
  const mark = s.strikeAt ?? s.endAt;
  if (lead === null || mark === undefined) return null;
  const start = s.startAt ?? 0, span = mark - start, e = s.ease ?? 1, u = stateTime / lead;
  return u <= 1 ? start + span * Math.pow(u, e) : mark + span * e * (u - 1);
}

/** Playback rate that lands a one-shot's strike (or end) on its game time; 1 when untimed. */
export function oneShotRate(pose: RigPose): number {
  const s = RIG_CLIPS[pose];
  const lead = oneShotLeadIn(pose);
  const mark = s.strikeAt ?? s.endAt;
  if (lead === null || mark === undefined) return 1;
  return (mark - (s.startAt ?? 0)) / lead;
}

/**
 * Lean into turns. Roll, radians, is `max * tanh(speed * demand / full)`, where `demand` is how far
 * facing still has to turn (the simulation's Player.turnDemand, per tick, so the display's frame
 * rate does not change it): m/s times radians, so a walk barely leans, a run's small correction
 * leans a little and a hard turn at a run leans the most. Facing turns in a few ticks (TUNING.turnRate), so the body leans in fast
 * (`rate`, 1/s) and settles slowly (`settle`), carrying the turn's weight past its last tick.
 */
export const LEAN = { max: 0.2, full: 4, rate: 25, settle: 4 } as const;

/** The roll, radians (toward +x for a positive demand), the figure leans toward at this speed and turn demand. */
export function leanFor(speed: number, turnDemand: number): number {
  return LEAN.max * Math.tanh(speed * turnDemand / LEAN.full);
}
