// Spring-damped chase camera with speed FOV, terrain clearance, body roll and
// impact shake. Optional bonnet view for testing.

import * as THREE from 'three';
import { clamp, damp } from './util.js';

const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _desired = new THREE.Vector3();
const _look = new THREE.Vector3();
const _tmp = new THREE.Vector3();

export class ChaseCamera {
  constructor(camera, path) {
    this.camera = camera;
    this.path = path;
    this.position = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.fov = 60;
    this.roll = 0;
    this.mode = 0; // 0 chase, 1 bonnet
    this.initialized = false;
    this.time = 0;
  }

  snap(carPos, quat) {
    _fwd.set(1, 0, 0).applyQuaternion(quat);
    this.position.copy(carPos).addScaledVector(_fwd, -7.2);
    this.position.y += 2.6;
    this.look.copy(carPos).addScaledVector(_fwd, 8).add(_tmp.set(0, 1, 0));
    this.initialized = true;
  }

  update(dt, carPos, quat, speed, shake, angularVelY, horizontalSpeed) {
    this.time += dt;
    _fwd.set(1, 0, 0).applyQuaternion(quat);
    _right.set(0, 0, 1).applyQuaternion(quat);

    if (!this.initialized) this.snap(carPos, quat);

    if (this.mode === 1) {
      // bonnet view
      _desired.copy(carPos).addScaledVector(_fwd, 0.55).addScaledVector(_up.set(0, 1, 0), 0.72);
      this.position.lerp(_desired, 1 - Math.exp(-30 * dt));
      // follow the chassis directly with a touch of lag
      _look.copy(carPos).addScaledVector(_fwd, 24).addScaledVector(_up.set(0, 1, 0), 1.2);
      this.look.lerp(_look, 1 - Math.exp(-22 * dt));
      this.camera.position.copy(this.position);
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(this.look);
      this.camera.fov = damp(this.camera.fov, 68 + 14 * clamp(speed / 48, 0, 1), 3, dt);
      this.camera.updateProjectionMatrix();
      this.applyShake(shake, speed);
      return;
    }

    const spd = clamp(speed / 44, 0, 1.2);
    _desired.copy(carPos).addScaledVector(_fwd, -(5.9 + spd * 1.5));
    _desired.y += 2.0 + spd * 0.28;
    // trail behind in the direction of travel a little when sliding
    _tmp.copy(_right).multiplyScalar(0).set(0, 0, 0);
    // terrain clearance
    const gy = this.path.groundY(_desired.x, _desired.z);
    if (_desired.y < gy + 0.65) _desired.y = gy + 0.65;

    const stiff = 7.5;
    this.position.x = damp(this.position.x, _desired.x, stiff, dt);
    this.position.y = damp(this.position.y, _desired.y, stiff * 0.8, dt);
    this.position.z = damp(this.position.z, _desired.z, stiff, dt);

    // never let the camera dip into the ground after damping
    const gy2 = this.path.groundY(this.position.x, this.position.z);
    if (this.position.y < gy2 + 0.55) this.position.y = gy2 + 0.55;

    // aim ahead of the car along its heading + a velocity lead
    _look.copy(carPos).addScaledVector(_fwd, 8.5 + spd * 4);
    _look.y += 1.35;

    this.look.x = damp(this.look.x, _look.x, 9, dt);
    this.look.y = damp(this.look.y, _look.y, 8, dt);
    this.look.z = damp(this.look.z, _look.z, 9, dt);

    // body-roll inspired camera cant
    const targetRoll = clamp(-angularVelY * Math.abs(horizontalSpeed) * 0.0035, -0.055, 0.055);
    this.roll = damp(this.roll, targetRoll, 4, dt);
    const up = new THREE.Vector3(0, 1, 0).applyAxisAngle(_fwd, this.roll);
    this.camera.up.copy(up);
    this.camera.position.copy(this.position);
    this.camera.lookAt(this.look);
    this.camera.fov = damp(this.camera.fov, 58 + 20 * clamp(speed / 46, 0, 1), 2.6, dt);
    this.camera.updateProjectionMatrix();
    this.applyShake(shake, speed);
  }

  applyShake(shake, speed) {
    const amp = shake * 0.11 + clamp(speed / 44, 0, 1) * 0.006;
    if (amp <= 0.0001) return;
    const t = this.time * 24;
    this.camera.position.x += Math.sin(t * 1.7) * amp;
    this.camera.position.y += Math.sin(t * 2.3 + 1.3) * amp * 0.7;
    this.camera.position.z += Math.cos(t * 1.9 + 0.7) * amp;
  }
}
