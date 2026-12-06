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
 * - strafe: no strafe clip; while locked on the body faces the target and plays the forward jog,
 *   so the legs run forward as the body slides sideways.
 * - combo: one sword swing only; step 2 is Punch_Cross (an off-hand blow) so the three steps read
 *   as three beats, and step 3 replays Sword_Attack from earlier in its wind-up: a longer visible wind-up.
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
  /** Set when the free set lacks the real clip and this one stands in. */
  fallback?: string;
}

export const RIG_CLIPS: Record<RigPose, ClipSpec> = {
  idle: { clip: 'Idle_Loop', loop: true, blendIn: 0.25 },
  walk: { clip: 'Walk_Loop', loop: true, blendIn: 0.2, nativeSpeed: 1.0 },
  run: { clip: 'Jog_Fwd_Loop', loop: true, blendIn: 0.15, nativeSpeed: 2.5 },
  sprint: { clip: 'Sprint_Loop', loop: true, blendIn: 0.15, nativeSpeed: 3.2 },
  strafe: { clip: 'Jog_Fwd_Loop', loop: true, blendIn: 0.15, nativeSpeed: 2.5,
    fallback: 'no strafe clip: legs jog forward while the body slides sideways' },
  guard: { clip: 'Sword_Idle', loop: true, blendIn: 0.08,
    fallback: 'no guard clip: the sword-ready stance stands in; legs are still while moving' },
  attack1: { clip: 'Sword_Attack', loop: false, blendIn: 0.06, startAt: 0.2, strikeAt: 0.38 },
  attack2: { clip: 'Punch_Cross', loop: false, blendIn: 0.06, startAt: 0, strikeAt: 0.17,
    fallback: 'one sword swing in the free set: an off-hand blow makes step 2 a different beat' },
  attack3: { clip: 'Sword_Attack', loop: false, blendIn: 0.06, startAt: 0.1, strikeAt: 0.38,
    fallback: 'no finisher: the swing again, from earlier in its wind-up: a longer visible wind-up' },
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
    case 'attack3': return a[2].windup + a[2].active / 2;
    case 'dodge': return TUNING.dodge.duration;
    case 'hurt': return TUNING.hurt.duration;
    default: return null;
  }
}

/** Playback rate that lands a one-shot's strike (or end) on its game time; 1 when untimed. */
export function oneShotRate(pose: RigPose): number {
  const s = RIG_CLIPS[pose];
  const lead = oneShotLeadIn(pose);
  const mark = s.strikeAt ?? s.endAt;
  if (lead === null || mark === undefined) return 1;
  return (mark - (s.startAt ?? 0)) / lead;
}
