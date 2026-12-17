// Orbit camera with damped controls, smooth preset transitions and an
// intro fly-in.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export class CameraRig {
  constructor(camera, dom) {
    this.camera = camera;
    this.controls = new OrbitControls(camera, dom);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.rotateSpeed = 0.55;
    this.controls.panSpeed = 0.7;
    this.controls.zoomSpeed = 0.85;
    this.controls.minDistance = 6;
    this.controls.maxDistance = 1900;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.minPolarAngle = 0.05;
    this.controls.target.set(0, 30, 0);

    this._trans = null;
    this._cancel = () => { this._trans = null; };
    controls_events(this.controls, this._cancel);
  }

  /** Smoothly move to a pose. */
  goto(pos, target, duration = 1.6) {
    this._trans = {
      t: 0, duration,
      fromP: this.camera.position.clone(),
      fromT: this.controls.target.clone(),
      toP: new THREE.Vector3(...pos),
      toT: new THREE.Vector3(...target),
    };
  }

  cancel() { this._trans = null; }

  get distance() {
    return this.camera.position.distanceTo(this.controls.target);
  }

  update(dt) {
    const tr = this._trans;
    if (tr) {
      tr.t += dt;
      const k = easeInOut(Math.min(1, tr.t / tr.duration));
      this.camera.position.lerpVectors(tr.fromP, tr.toP, k);
      this.controls.target.lerpVectors(tr.fromT, tr.toT, k);
      if (tr.t >= tr.duration) this._trans = null;
    }
    this.controls.update();
  }
}

function controls_events(controls, onCancel) {
  controls.addEventListener('start', onCancel);
}
