// Unreal Engine Editor-Style Free-Fly Camera + Interactive Machine Raycaster
// Controls:
//   - Hold Right Mouse Button (RMB) + Mouse Move: Free Look
//   - Left Click on any Robot Arm, Giant Mech, Crane, or Hydraulic Press: Trigger Interactive Action!
//   - Double-Click Canvas (or press L): Toggle Pointer Lock Free-Look
//   - W / A / S / D : Fly Camera  |  E / Space : Up  |  Q / C : Down
//   - Shift : 3x Sprint Boost     |  Mouse Wheel : Adjust Fly Speed

import { vec3, v3Norm, v3Cross, mat4LookAt, mat4Invert, clamp } from './math.js';

export class UnrealCameraController {
  constructor(canvas, onInteractRay = null) {
    this.canvas = canvas;
    this.onInteractRay = onInteractRay;
    this.position = vec3(-16.5, 9.8, 43.5);
    this.yaw = -Math.PI * 0.65;
    this.pitch = -0.18;

    this.baseSpeed = 18.0; // Grounded architectural scale speed (adjustable 3..90 m/s via wheel)
    this.lookSensitivity = 0.0024;
    this.keys = new Set();
    this.isRightMouseDown = false;
    this.isLeftDragLooking = false;
    this.isPointerLocked = false;
    this._downPos = [0, 0];

    this.forward = vec3(0, 0, -1);
    this.right = vec3(1, 0, 0);
    this.up = vec3(0, 1, 0);

    this._bindEvents();
    this._updateVectors();
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      this.keys.add(e.code);
      if (e.code === 'KeyL') {
        if (document.pointerLockElement === this.canvas) document.exitPointerLock();
        else if (this.canvas.requestPointerLock) this.canvas.requestPointerLock();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.isRightMouseDown = false;
      this.isLeftDragLooking = false;
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.canvas.addEventListener('mousedown', (e) => {
      this._downPos = [e.clientX, e.clientY];
      if (e.button === 2) {
        this.isRightMouseDown = true;
        if (this.canvas.requestPointerLock) {
          try { this.canvas.requestPointerLock(); } catch (_) {}
        }
      } else if (e.button === 0) {
        this.isLeftDragLooking = true;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 2) {
        this.isRightMouseDown = false;
        if (document.pointerLockElement === this.canvas) {
          document.exitPointerLock();
        }
      } else if (e.button === 0) {
        const moved = Math.hypot(e.clientX - this._downPos[0], e.clientY - this._downPos[1]);
        this.isLeftDragLooking = false;
        // Clean click (< 6px drag) fires an interactive ray into the 3D factory!
        if (moved < 6 && this.onInteractRay && e.target === this.canvas) {
          if (this.isPointerLocked) {
            this.onInteractRay(this.position, this.forward);
          } else {
            const ray = this.screenToWorldRay(e.clientX, e.clientY);
            this.onInteractRay(this.position, ray);
          }
        }
      }
    });

    document.addEventListener('pointerlockchange', () => {
      this.isPointerLocked = (document.pointerLockElement === this.canvas);
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.isPointerLocked && !this.isRightMouseDown && !this.isLeftDragLooking) return;
      this.yaw += e.movementX * this.lookSensitivity;
      this.pitch -= e.movementY * this.lookSensitivity;
      this.pitch = clamp(this.pitch, -Math.PI * 0.48, Math.PI * 0.48);
      this._updateVectors();
    });

    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.15 : 0.87;
      this.baseSpeed = clamp(this.baseSpeed * factor, 3.0, 95.0);
    }, { passive: false });
  }

  screenToWorldRay(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const ndcX = ((clientX - rect.left) / Math.max(1, rect.width)) * 2.0 - 1.0;
    const ndcY = 1.0 - ((clientY - rect.top) / Math.max(1, rect.height)) * 2.0;
    const aspect = rect.width / Math.max(1, rect.height);
    const tanHalfFov = Math.tan((62 * Math.PI / 180) * 0.5);

    const rx = ndcX * aspect * tanHalfFov;
    const ry = ndcY * tanHalfFov;
    // Camera basis: right, orthoUp, forward
    return v3Norm([
      this.forward[0] + this.right[0] * rx + this.up[0] * ry,
      this.forward[1] + this.right[1] * rx + this.up[1] * ry,
      this.forward[2] + this.right[2] * rx + this.up[2] * ry
    ]);
  }

  _updateVectors() {
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    this.forward[0] = cy * cp;
    this.forward[1] = sp;
    this.forward[2] = sy * cp;
    v3Norm(this.forward, this.forward);

    v3Cross(this.forward, [0, 1, 0], this.right);
    v3Norm(this.right, this.right);
    v3Cross(this.right, this.forward, this.up);
    v3Norm(this.up, this.up);
  }

  teleportTo(pos, target) {
    this.position[0] = pos[0];
    this.position[1] = pos[1];
    this.position[2] = pos[2];
    if (target) {
      const dx = target[0] - pos[0];
      const dy = target[1] - pos[1];
      const dz = target[2] - pos[2];
      const horiz = Math.hypot(dx, dz) || 1e-5;
      this.yaw = Math.atan2(dz, dx);
      this.pitch = clamp(Math.atan2(dy, horiz), -1.42, 1.42);
    }
    this._updateVectors();
  }

  update(dt) {
    const boost = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) ? 2.8 : 1.0;
    const speed = this.baseSpeed * boost * dt;

    let moveX = 0, moveY = 0, moveZ = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) {
      moveX += this.forward[0]; moveY += this.forward[1]; moveZ += this.forward[2];
    }
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) {
      moveX -= this.forward[0]; moveY -= this.forward[1]; moveZ -= this.forward[2];
    }
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) {
      moveX += this.right[0]; moveY += this.right[1]; moveZ += this.right[2];
    }
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) {
      moveX -= this.right[0]; moveY -= this.right[1]; moveZ -= this.right[2];
    }
    if (this.keys.has('KeyE') || this.keys.has('Space')) {
      moveY += 1.0;
    }
    if (this.keys.has('KeyQ') || this.keys.has('KeyC')) {
      moveY -= 1.0;
    }

    const len = Math.hypot(moveX, moveY, moveZ);
    if (len > 1e-5) {
      // Expanded-campus flight envelope: Main halls + Foundry (Z -152) + Storage Vault (X +150)
      // + Bay 003 Hangar (Z +162). Stays inside the outer shells so the free-fly camera never
      // punches through a wall.
      this.position[0] = clamp(this.position[0] + (moveX / len) * speed, -132.0, 252.0);
      this.position[1] = clamp(this.position[1] + (moveY / len) * speed, 1.2, 48.0);
      this.position[2] = clamp(this.position[2] + (moveZ / len) * speed, -260.0, 268.0);
    }
  }

  getViewMatrix(out = new Float32Array(16)) {
    const center = [
      this.position[0] + this.forward[0],
      this.position[1] + this.forward[1],
      this.position[2] + this.forward[2]
    ];
    return mat4LookAt(this.position, center, [0, 1, 0], out);
  }
}
