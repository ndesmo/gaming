/**
 * Static collision and the player's kinematic character controller, on Rapier.
 *
 * Gravity and jumping are game logic, not physics: the controller only resolves a desired move
 * against static geometry (move-and-slide, autostep, snap to ground). Rapier steps at the fixed
 * tick, so movement is deterministic for a given input sequence on a given build.
 */
import RAPIER from '@dimforge/rapier3d-compat';

let ready: Promise<void> | null = null;
export function initPhysics(): Promise<void> {
  ready ??= RAPIER.init();
  return ready;
}

export interface Vec3 { x: number; y: number; z: number }

export class Physics {
  readonly world = new RAPIER.World({ x: 0, y: 0, z: 0 });
  private controller: RAPIER.KinematicCharacterController;
  private body!: RAPIER.RigidBody;
  private collider!: RAPIER.Collider;
  readonly capsule = { halfHeight: 0.45, radius: 0.32 };

  constructor() {
    this.controller = this.world.createCharacterController(0.02);
    this.controller.enableAutostep(0.35, 0.2, false);
    this.controller.enableSnapToGround(0.4);
    this.controller.setMaxSlopeClimbAngle((48 * Math.PI) / 180);
    this.controller.setMinSlopeSlideAngle((55 * Math.PI) / 180);
  }

  addTrimesh(vertices: Float32Array, indices: Uint32Array): void {
    this.world.createCollider(RAPIER.ColliderDesc.trimesh(vertices, indices));
  }

  addCylinder(at: Vec3, halfHeight: number, radius: number): void {
    this.world.createCollider(RAPIER.ColliderDesc.cylinder(halfHeight, radius).setTranslation(at.x, at.y, at.z));
  }

  addBox(at: Vec3, half: Vec3, yaw = 0): void {
    const q = { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z).setTranslation(at.x, at.y, at.z).setRotation(q));
  }

  /** Create the player's capsule with its feet at `feet`. */
  createCharacter(feet: Vec3): void {
    const c = this.capsule;
    this.body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(feet.x, feet.y + c.halfHeight + c.radius, feet.z),
    );
    this.collider = this.world.createCollider(RAPIER.ColliderDesc.capsule(c.halfHeight, c.radius), this.body);
  }

  /** Resolve a desired displacement; returns the new feet position and whether grounded. */
  moveCharacter(delta: Vec3): { feet: Vec3; grounded: boolean } {
    this.controller.computeColliderMovement(this.collider, delta);
    const m = this.controller.computedMovement();
    const p = this.body.translation();
    const next = { x: p.x + m.x, y: p.y + m.y, z: p.z + m.z };
    this.body.setNextKinematicTranslation(next);
    this.world.step();
    const off = this.capsule.halfHeight + this.capsule.radius;
    return { feet: { x: next.x, y: next.y - off, z: next.z }, grounded: this.controller.computedGrounded() };
  }

  /** Put the character somewhere directly (spawn, load, test setup). */
  teleportCharacter(feet: Vec3): void {
    const off = this.capsule.halfHeight + this.capsule.radius;
    this.body.setTranslation({ x: feet.x, y: feet.y + off, z: feet.z }, true);
    this.body.setNextKinematicTranslation({ x: feet.x, y: feet.y + off, z: feet.z });
    this.world.step();
  }

  /** Distance to the first static hit along a ray, ignoring the player; `max` if none. */
  rayDistance(origin: Vec3, dir: Vec3, max: number): number {
    const hit = this.world.castRay(new RAPIER.Ray(origin, dir), max, true, undefined, undefined, this.collider);
    return hit ? hit.timeOfImpact : max;
  }
}
