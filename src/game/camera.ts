/**
 * Third-person camera: orbits the player, eases back behind them when they run, frames the target
 * when locked on, and never ends up inside the ground or behind a wall (it pulls in along a ray
 * from the player). Camera smoothing is in render time; its gameplay-relevant yaw is in ticks.
 */
import * as THREE from 'three';
import type { Physics } from '../engine/physics';
import type { Terrain } from '../world/terrain';

export const CAMERA = {
  distance: 5.4,
  lockDistance: 6.2,
  pivotHeight: 1.45,
  minPitch: -0.35,
  maxPitch: 0.95,
  recenterDelay: 1.6,
  recenterRate: 1.4,
  follow: 10,
  minClearance: 0.45,
} as const;

export class ThirdPersonCamera {
  yaw = 0;          // camera looks along +z rotated by yaw, from behind the player
  pitch = 0.32;
  private idleLook = 0;
  private pos = new THREE.Vector3();
  private look = new THREE.Vector3();
  private dist: number = CAMERA.distance;
  shake = 0;
  private shakePhase = 0;
  /** While a cutscene drives the camera, gameplay does not. */
  scripted = false;

  constructor(private cam: THREE.PerspectiveCamera, private physics: Physics, private terrain: Terrain) {}

  /** Per tick: apply player look input and auto-recentering. */
  tick(dt: number, lookYaw: number, lookPitch: number, playerYaw: number, playerSpeed: number, lockYaw: number | null): void {
    if (lookYaw !== 0 || lookPitch !== 0) this.idleLook = 0; else this.idleLook += dt;
    // Positive look turns right. Yaw grows toward screen-left (the camera looks along (sin, cos)).
    this.yaw -= lookYaw;
    this.pitch = THREE.MathUtils.clamp(this.pitch + lookPitch, CAMERA.minPitch, CAMERA.maxPitch);
    const behind = lockYaw ?? (this.idleLook > CAMERA.recenterDelay && playerSpeed > 1 ? playerYaw : null);
    if (behind !== null) {
      const d = Math.atan2(Math.sin(behind - this.yaw), Math.cos(behind - this.yaw));
      const rate = lockYaw !== null ? 6 : CAMERA.recenterRate;
      this.yaw += d * Math.min(1, rate * dt);
      if (lockYaw !== null) this.pitch += (0.28 - this.pitch) * Math.min(1, 3 * dt);
    }
    this.shake = Math.max(0, this.shake - dt * 3);
  }

  /** Per rendered frame: place the camera smoothly, resolving collisions. */
  frame(frameDt: number, target: THREE.Vector3, focus: THREE.Vector3 | null, snap = false): void {
    if (this.scripted) return;
    const pivot = new THREE.Vector3(target.x, target.y + CAMERA.pivotHeight, target.z);
    const wantDist = focus ? CAMERA.lockDistance : CAMERA.distance;
    const dir = new THREE.Vector3(
      -Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch),
    );
    const hit = this.physics.rayDistance(pivot, dir, wantDist + 0.3);
    const allowed = Math.max(0.8, hit - 0.3);
    // Pull in instantly when blocked, ease back out when clear: never clip, never jitter.
    this.dist = allowed < this.dist ? allowed : this.dist + (Math.min(wantDist, allowed) - this.dist) * Math.min(1, frameDt * 3);
    const desired = pivot.clone().addScaledVector(dir, this.dist);
    const floor = this.terrain.heightAt(desired.x, desired.z) + CAMERA.minClearance;
    if (desired.y < floor) desired.y = floor;

    const lookAt = focus ? pivot.clone().lerp(new THREE.Vector3(focus.x, focus.y + 0.8, focus.z), 0.4) : pivot.clone().add(new THREE.Vector3(0, 0.1, 0));
    const k = snap ? 1 : 1 - Math.exp(-CAMERA.follow * frameDt);
    this.pos.lerp(desired, k);
    this.look.lerp(lookAt, snap ? 1 : 1 - Math.exp(-14 * frameDt));
    if (snap) { this.pos.copy(desired); this.look.copy(lookAt); }
    this.cam.position.copy(this.pos);
    // Deterministic shake (no Math.random), so captures of the same scenario match.
    if (this.shake > 0) { this.shakePhase += frameDt * 60; this.cam.position.add(new THREE.Vector3(Math.sin(this.shakePhase * 2.1) * this.shake * 0.07, Math.cos(this.shakePhase * 2.7) * this.shake * 0.07, 0)); }
    this.cam.lookAt(this.look);
  }
}
