import * as THREE from "three";
import { terrainHeight, WORLD } from "../world/World.js";

// A drifting, breathing camera. It wanders a slow orbit by itself, and the
// user can nudge it with WASD/mouse whenever they want. Smoothly blends
// between the two so it never fights the viewer.
export class CameraRig {
  constructor(camera, domElement) {
    this.camera = camera;
    this.dom = domElement;

    this.position = new THREE.Vector3(26, 33, 78);
    this.velocity = new THREE.Vector3();
    this.yaw = Math.PI - 0.32; // looking into the bowl, tilted up a touch
    this.pitch = 0.16;
    this.targetYaw = this.yaw;
    this.targetPitch = this.pitch;

    this.keys = new Set();
    this.mouseDown = false;
    this.enabled = false;
    this.cinematic = true;
    this.cinematicTimer = 0;
    this.idleTime = 0;

    this.bobPhase = Math.random() * 100;
    this.roll = 0;
    // Eases the cinematic blend so the opening doesn't jump.
    this.settle = 0;

    this._bind();
  }

  _bind() {
    const onKey = (e, down) => {
      const k = e.key.toLowerCase();
      if (down) this.keys.add(k);
      else this.keys.delete(k);
      if (["w", "a", "s", "d", " ", "z", "shift"].includes(k)) {
        this.idleTime = 0;
        if (this.cinematic) this.cinematic = false;
      }
      if (k === "f" && down) this.cinematic = !this.cinematic;
    };
    window.addEventListener("keydown", (e) => onKey(e, true));
    window.addEventListener("keyup", (e) => onKey(e, false));

    this.dom.addEventListener("mousedown", (e) => {
      if (!this.enabled) return;
      this.mouseDown = true;
      this.idleTime = 0;
    });
    window.addEventListener("mouseup", () => (this.mouseDown = false));
    window.addEventListener("mousemove", (e) => {
      if (!this.enabled) return;
      const dx = e.movementX || 0;
      const dy = e.movementY || 0;
      if (Math.abs(dx) + Math.abs(dy) > 0) this.idleTime = 0;
      this.targetYaw -= dx * 0.0022;
      this.targetPitch -= dy * 0.0022;
      this.targetPitch = THREE.MathUtils.clamp(this.targetPitch, -1.35, 1.35);
      if (this.mouseDown) this.cinematic = false;
    });

    // Touch look
    let lastTouch = null;
    this.dom.addEventListener(
      "touchstart",
      (e) => {
        lastTouch = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        this.enabled && (this.idleTime = 0);
      },
      { passive: true }
    );
    this.dom.addEventListener(
      "touchmove",
      (e) => {
        if (!lastTouch) return;
        const t = e.touches[0];
        this.targetYaw -= (t.clientX - lastTouch.x) * 0.004;
        this.targetPitch -= (t.clientY - lastTouch.y) * 0.004;
        this.targetPitch = THREE.MathUtils.clamp(this.targetPitch, -1.35, 1.35);
        lastTouch = { x: t.clientX, y: t.clientY };
        this.idleTime = 0;
      },
      { passive: true }
    );
    this.dom.addEventListener("touchend", () => (lastTouch = null));
  }

  setEnabled(v) {
    this.enabled = v;
  }

  update(dt, t) {
    this.settle = Math.min(1, this.settle + dt * 0.35);
    this.idleTime += dt;
    this.cinematicTimer += dt;

    // Return to cinematic drift after a while of no input.
    if (!this.cinematic && this.idleTime > 14) this.cinematic = true;

    const speedMult = this.keys.has("shift") ? 2.4 : 1;
    const accel = 34 * speedMult;

    const forward = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch)
    );
    // Camera looks down -Z in three.js; our yaw is measured so forward is
    // the direction we look at. We compute camera lookAt from yaw directly below.

    const right = new THREE.Vector3(forward.z, 0, -forward.x).normalize();

    const wish = new THREE.Vector3();
    if (this.enabled) {
      if (this.keys.has("w")) wish.add(forward);
      if (this.keys.has("s")) wish.sub(forward);
      if (this.keys.has("d")) wish.add(right);
      if (this.keys.has("a")) wish.sub(right);
      if (this.keys.has(" ")) wish.y += 1;
      if (this.keys.has("z") || this.keys.has("control")) wish.y -= 1;
    }

    // --- Cinematic drift ---
    if (this.cinematic) {
      // Slow orbit + figure-eight bob.
      const ct = t * 0.045;
      const targetPos = new THREE.Vector3(
        Math.sin(ct) * 74 + Math.sin(t * 0.11) * 12,
        4 + Math.sin(t * 0.17) * 9 + Math.sin(t * 0.061) * 5,
        Math.cos(ct) * 68 + Math.cos(t * 0.09) * 14
      );
      // Look at a slowly wandering point in the basin.
      const lookAt = new THREE.Vector3(
        Math.sin(t * 0.06) * 22,
        2 + Math.sin(t * 0.13) * 8,
        Math.cos(t * 0.05) * 20
      );
      const desired = lookAt.clone().sub(targetPos);
      const dyaw = Math.atan2(desired.x, desired.z);
      const dpitch = Math.asin(THREE.MathUtils.clamp(desired.y / desired.length(), -1, 1));

      // Blend toward the cinematic target.
      this.position.lerp(targetPos, Math.min(dt * 0.9, 1) * this.settle);
      this.velocity.multiplyScalar(0.9);
      this.targetYaw = this._lerpAngle(this.targetYaw, dyaw, Math.min(dt * 0.65, 1));
      this.targetPitch += (dpitch - this.targetPitch) * Math.min(dt * 0.65, 1);
    } else {
      // Manual flight with inertia.
      if (wish.lengthSq() > 0) {
        wish.normalize();
        this.velocity.addScaledVector(wish, accel * dt);
      }
      this.velocity.multiplyScalar(1 - Math.min(dt * 1.9, 0.95));
      this.velocity.clampLength(0, 46);
      this.position.addScaledVector(this.velocity, dt);
    }

    // Smooth yaw/pitch.
    this.yaw = this._lerpAngle(this.yaw, this.targetYaw, Math.min(dt * 3.4, 1));
    this.pitch += (this.targetPitch - this.pitch) * Math.min(dt * 3.4, 1);

    // --- Constraints: keep inside the basin, above the floor, below the sea ---
    const r = Math.hypot(this.position.x, this.position.z);
    const maxR = WORLD.radius * 0.94;
    if (r > maxR) {
      const k = maxR / r;
      this.position.x *= k;
      this.position.z *= k;
      this.velocity.multiplyScalar(0.85);
    }
    const floor = terrainHeight(this.position.x, this.position.z) + 1.4;
    if (this.position.y < floor) {
      this.position.y += (floor - this.position.y) * Math.min(dt * 6, 1);
      this.velocity.y = Math.max(this.velocity.y, 0);
    }
    const ceiling = WORLD.roofY - 1.0;
    if (this.position.y > ceiling) {
      this.position.y += (ceiling - this.position.y) * Math.min(dt * 6, 1);
      this.velocity.y = Math.min(this.velocity.y, 0);
    }

    // --- Floating-in-water micro-motion (always on) ---
    this.bobPhase += dt;
    const bob = new THREE.Vector3(
      Math.sin(this.bobPhase * 0.7) * 0.16,
      Math.sin(this.bobPhase * 0.52 + 1.3) * 0.22,
      Math.cos(this.bobPhase * 0.61) * 0.14
    );

    const camPos = this.position.clone().add(bob);
    this.camera.position.copy(camPos);

    const look = new THREE.Vector3(
      camPos.x + Math.sin(this.yaw) * Math.cos(this.pitch),
      camPos.y + Math.sin(this.pitch),
      camPos.z + Math.cos(this.yaw) * Math.cos(this.pitch)
    );
    this.camera.lookAt(look);

    // Slight roll for organic motion.
    const rollTarget = Math.sin(this.bobPhase * 0.33) * 0.02 - this.velocity.x * 0.0016;
    this.roll += (rollTarget - this.roll) * Math.min(dt * 2, 1);
    this.camera.rotateZ(this.roll);
  }

  _lerpAngle(a, b, t) {
    let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (d < -Math.PI) d += Math.PI * 2;
    return a + d * t;
  }
}
