import * as THREE from 'three';
import { floorHeight, floorNormal, nearestPoi, BOUNDS, WATERLINE } from '../world/terrain.js';
import { clamp, lerp, smoothstep } from '../lib/noise.js';

// ---------------------------------------------------------------------------
// Walker. The air here is thick, so the movement is unhurried: a 2.4 m/s walk,
// a 5.2 m/s run, a low leap, and a little head bob and sway that sells the
// medium. Feet are clamped to the analytic floor height, and large reef
// formations push the player out with circular colliders.
// ---------------------------------------------------------------------------

export class Player {
  constructor(camera, domElement, opts = {}) {
    this.camera = camera;
    this.dom = domElement;
    this.obstacles = opts.obstacles || [];
    this.enabled = true;

    this.pos = new THREE.Vector3(-2, 0, -88);
    this.vel = new THREE.Vector3();
    this.yaw = Math.PI * 0.985;
    this.pitch = -0.02;
    this.eye = 1.72;
    this.radius = 0.55;
    this.onGround = true;
    this.bobT = 0;
    this.speed = 0;
    this.headingLen = 0;

    this.keys = new Set();
    this.look = { dragging: false, lastX: 0, lastY: 0, touchId: null };
    this.sensitivity = 0.0026;

    this._bind();
  }

  _bind() {
    const dom = this.dom;

    dom.addEventListener('mousedown', (e) => {
      if (!this.enabled) return;
      this.look.dragging = true;
      this.look.lastX = e.clientX;
      this.look.lastY = e.clientY;
      dom.classList.add('grabbing');
    });
    addEventListener('mouseup', () => {
      this.look.dragging = false;
      dom.classList.remove('grabbing');
    });
    addEventListener('mousemove', (e) => {
      if (!this.look.dragging || !this.enabled) return;
      const dx = e.clientX - this.look.lastX;
      const dy = e.clientY - this.look.lastY;
      this.look.lastX = e.clientX;
      this.look.lastY = e.clientY;
      this.yaw -= dx * this.sensitivity;
      this.pitch = clamp(this.pitch - dy * this.sensitivity, -1.25, 1.25);
    });

    // touch look
    dom.addEventListener('touchstart', (e) => {
      if (!this.enabled) return;
      const t = e.changedTouches[0];
      this.look.dragging = true;
      this.look.touchId = t.identifier;
      this.look.lastX = t.clientX;
      this.look.lastY = t.clientY;
    }, { passive: true });
    dom.addEventListener('touchmove', (e) => {
      if (!this.look.dragging || !this.enabled) return;
      for (const t of e.changedTouches) {
        if (t.identifier !== this.look.touchId) continue;
        const dx = t.clientX - this.look.lastX;
        const dy = t.clientY - this.look.lastY;
        this.look.lastX = t.clientX;
        this.look.lastY = t.clientY;
        this.yaw -= dx * this.sensitivity * 1.4;
        this.pitch = clamp(this.pitch - dy * this.sensitivity * 1.4, -1.25, 1.25);
      }
    }, { passive: true });
    dom.addEventListener('touchend', () => { this.look.dragging = false; });

    addEventListener('keydown', (e) => {
      const k = e.code;
      this.keys.add(k);
      if (k === 'Space') e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }

  placeOnGround() {
    this.pos.y = floorHeight(this.pos.x, this.pos.z);
  }

  get groundY() { return floorHeight(this.pos.x, this.pos.z); }

  update(dt) {
    if (!this.enabled) return;
    const k = this.keys;
    const fwd = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    const strafe = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const run = k.has('ShiftLeft') || k.has('ShiftRight');

    const targetSpeed = run ? 5.2 : 2.4;
    const dir = new THREE.Vector3(strafe, 0, -fwd);
    if (dir.lengthSq() > 0) dir.normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);

    // thick medium: slow acceleration, slow stop
    const accel = this.onGround ? 12 : 4;
    this.vel.x = lerp(this.vel.x, dir.x * targetSpeed, 1 - Math.exp(-accel * dt));
    this.vel.z = lerp(this.vel.z, dir.z * targetSpeed, 1 - Math.exp(-accel * dt));

    // gravity + jump (low gravity, for a heavy, floaty leap)
    if (this.onGround && k.has('Space')) {
      this.vel.y = 5.6;
      this.onGround = false;
    }
    this.vel.y -= 9.4 * dt;

    const next = this.pos.clone().addScaledVector(this.vel, dt);
    next.x = clamp(next.x, BOUNDS.minX + 8, BOUNDS.maxX - 8);
    next.z = clamp(next.z, BOUNDS.minZ + 8, BOUNDS.maxZ - 8);

    // circular colliders for the big reef formations
    for (const o of this.obstacles) {
      const dx = next.x - o.x, dz = next.z - o.z;
      const d = Math.hypot(dx, dz);
      const minD = o.r + this.radius;
      if (d < minD && d > 1e-4) {
        // only block if we're low enough to hit it
        if (next.y < o.y + o.h) {
          const push = (minD - d) / d;
          next.x += dx * push;
          next.z += dz * push;
        }
      }
    }

    const gy = floorHeight(next.x, next.z);
    if (next.y <= gy) {
      next.y = gy;
      this.vel.y = 0;
      this.onGround = true;
    } else {
      this.onGround = false;
    }
    // keep the walker under the sea
    next.y = Math.min(next.y, WATERLINE - 1.2);

    const moved = Math.hypot(next.x - this.pos.x, next.z - this.pos.z);
    this.pos.copy(next);
    this.speed = moved / Math.max(dt, 1e-4);

    // --- head bob & sway ---------------------------------------------------
    this.bobT += dt * (2.6 + this.speed * 1.35);
    const bobAmp = smoothstep(0.15, 2.6, this.speed) * 0.055;
    const bobY = Math.sin(this.bobT * 2.0) * bobAmp;
    const swayX = Math.cos(this.bobT) * bobAmp * 0.6;
    const roll = Math.cos(this.bobT) * 0.006 * smoothstep(0.15, 3.0, this.speed);

    // --- camera -----------------------------------------------------------
    const eyeY = this.pos.y + this.eye + bobY;
    // the ground under the camera may be higher than under the feet
    const camFloor = floorHeight(this.pos.x + Math.sin(this.yaw) * 0.35, this.pos.z + Math.cos(this.yaw) * 0.35);
    const finalY = Math.max(eyeY, camFloor + 0.55);

    this.camera.position.set(this.pos.x + swayX, finalY, this.pos.z);
    this.camera.rotation.set(0, 0, 0);
    this.camera.rotateY(this.yaw);
    this.camera.rotateX(this.pitch);
    this.camera.rotateZ(roll);
  }

  applyToCamera() { /* handled in update */ }
}

// ---------------------------------------------------------------------------
// Cinematic intro: a slow descent from above the reef into the spawn terrace.
// ---------------------------------------------------------------------------
export class Intro {
  constructor(camera) {
    this.camera = camera;
    this.t = 0;
    this.duration = 9.0;
    this.active = true;
    this.from = new THREE.Vector3(-58, 34, -140);
    this.mid = new THREE.Vector3(-6, 12, -112);
    this.to = new THREE.Vector3(-2, floorHeight(-2, -88) + 1.72, -88);
    this.lookFrom = new THREE.Vector3(24, 30, 52);
    this.lookTo = new THREE.Vector3(4, 7, 24);
  }

  skip() { this.active = false; }

  update(dt) {
    if (!this.active) return false;
    this.t += dt;
    const t = clamp(this.t / this.duration, 0, 1);
    // ease in-out, with a long settle at the end
    const e = t * t * t * (t * (t * 6 - 15) + 10);
    const p = new THREE.Vector3()
      .copy(this.from)
      .lerp(this.mid, Math.min(1, e * 1.6))
      .lerp(this.to, Math.max(0, e * 1.6 - 0.6));
    const l = new THREE.Vector3().copy(this.lookFrom).lerp(this.lookTo, e);
    this.camera.position.copy(p);
    this.camera.lookAt(l);
    if (t >= 1) this.active = false;
    return this.active;
  }
}

// ---------------------------------------------------------------------------
// Free orbit camera (OrbitControls) for surveying the level.
// ---------------------------------------------------------------------------
export async function createOrbit(camera, dom) {
  const { OrbitControls } = await import('three/addons/controls/OrbitControls.js');
  const c = new OrbitControls(camera, dom);
  c.enableDamping = true;
  c.dampingFactor = 0.06;
  c.minDistance = 4;
  c.maxDistance = 260;
  c.maxPolarAngle = Math.PI * 0.92;
  c.target.set(6, 6, 18);
  c.enabled = false;
  c.autoRotate = true;
  c.autoRotateSpeed = 0.22;
  return c;
}
