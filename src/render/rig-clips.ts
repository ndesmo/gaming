/**
 * Which clip of the shared rig plays for each player and NPC pose (issue #32, sub-issue #146).
 *
 * The rig is the free Standard set of Quaternius' Universal Animation Library (CC0), at
 * assets/models/ual/. This table is data only: the mixer that plays it comes with #147.
 * The free set has no guard, sprint-stop or three-hit combo; `fallback` says what stands in.
 */
import type { PlayerState } from '../game/player';

export const RIG_URL = 'models/ual/AnimationLibrary_Godot_Standard.gltf';

/** Poses the game asks for. Movement splits by speed; combat follows PlayerState. */
export type RigPose = 'idle' | 'walk' | 'run' | 'sprint' | 'attack1' | 'attack2' | 'attack3'
  | 'dodge' | 'hurt' | 'down' | 'talk' | 'interact';

export interface ClipSpec {
  /** Clip name in the glTF. */
  clip: string;
  loop: boolean;
  /** Cross-fade into this clip, seconds. */
  blendIn: number;
  /** Set when the free set lacks the real clip and this one stands in. */
  fallback?: string;
}

export const RIG_CLIPS: Record<RigPose, ClipSpec> = {
  idle: { clip: 'Idle_Loop', loop: true, blendIn: 0.25 },
  walk: { clip: 'Walk_Loop', loop: true, blendIn: 0.2 },
  run: { clip: 'Jog_Fwd_Loop', loop: true, blendIn: 0.15 },
  sprint: { clip: 'Sprint_Loop', loop: true, blendIn: 0.15 },
  attack1: { clip: 'Sword_Attack', loop: false, blendIn: 0.06 },
  attack2: { clip: 'Punch_Cross', loop: false, blendIn: 0.06, fallback: 'no second sword swing in the free set' },
  attack3: { clip: 'Sword_Attack', loop: false, blendIn: 0.06, fallback: 'no combo finisher in the free set' },
  dodge: { clip: 'Roll', loop: false, blendIn: 0.05 },
  hurt: { clip: 'Hit_Chest', loop: false, blendIn: 0.04 },
  down: { clip: 'Death01', loop: false, blendIn: 0.1 },
  talk: { clip: 'Idle_Talking_Loop', loop: true, blendIn: 0.3 },
  interact: { clip: 'Interact', loop: false, blendIn: 0.15 },
};

/** Every PlayerState has at least one pose; attack picks by combo step (0, 1, 2). */
export function poseFor(state: PlayerState, speed: number, combo = 0): RigPose {
  switch (state) {
    case 'attack': return combo >= 2 ? 'attack3' : combo === 1 ? 'attack2' : 'attack1';
    case 'dodge': return 'dodge';
    case 'hurt': return 'hurt';
    case 'down': return 'down';
    case 'move': return speed < 0.2 ? 'idle' : speed < 3.5 ? 'walk' : 'run';
  }
}
