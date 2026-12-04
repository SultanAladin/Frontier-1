// World-space environment: Earth (procedural), clouds, atmosphere rim, stars, sun.
// Plus the ship-local re-entry plasma sheath that always faces the relative wind.
import * as THREE from 'three/webgpu';
import { normalView, positionViewDirection, dot, pow, oneMinus, abs, vec3, float, clamp, uniform, mix, texture, uv, vec2, time } from 'three/tsl';
import { earthTextures } from './textures.js';

export const EARTH_R = 30000;

export class Environment {
  constructor(scene, shipRoot, M) {
    this.scene = scene;
    this.shipRoot = shipRoot;
    this.altitude = 9000;
    const { map, clouds } = earthTextures();

    // Earth
    this.earth = new THREE.Group();
    const earthMat = new THREE.MeshStandardMaterial({ map, roughness: 0.75, metalness: 0.0 });
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R, 128, 64), earthMat);
    this.earth.add(sphere);
    const cloudMat = new THREE.MeshStandardMaterial({ map: clouds, transparent: true, depthWrite: false, roughness: 1 });
    cloudMat.alphaMap = clouds;
    this.clouds = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R * 1.004, 128, 64), cloudMat);
    this.earth.add(this.clouds);
    // atmosphere rim (fresnel)
    const atm = new THREE.MeshBasicNodeMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide });
    const rim = pow(oneMinus(abs(dot(normalView, positionViewDirection))), 2.5);
    atm.colorNode = vec3(0.25, 0.55, 1.4).mul(rim.mul(2.2));
    this.atmo = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R * 1.035, 96, 48), atm);
    this.earth.add(this.atmo);
    const atm2 = new THREE.MeshBasicNodeMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide });
    const rim2 = pow(oneMinus(abs(dot(normalView, positionViewDirection))), 3.0);
    atm2.colorNode = vec3(0.3, 0.6, 1.3).mul(rim2.mul(1.2));
    this.earth.add(new THREE.Mesh(new THREE.SphereGeometry(EARTH_R * 1.008, 96, 48), atm2));
    this.earth.rotation.z = 0.35;
    scene.add(this.earth);

    // stars (1px points are fine for stars)
    const N = 7000;
    const pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      const R = 120000;
      pos[i * 3] = Math.cos(a) * r * R; pos[i * 3 + 1] = u * R; pos[i * 3 + 2] = Math.sin(a) * r * R;
      const b = 0.4 + Math.pow(Math.random(), 4) * 2.5;
      const t = Math.random();
      col[i * 3] = b * (0.8 + t * 0.2); col[i * 3 + 1] = b * 0.9; col[i * 3 + 2] = b * (1.1 - t * 0.2);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ vertexColors: true, size: 1, sizeAttenuation: false, depthWrite: false }));
    this.stars.frustumCulled = false;
    scene.add(this.stars);

    // sun
    this.sunDir = new THREE.Vector3(0.55, 0.42, -0.72).normalize();
    this.sun = new THREE.DirectionalLight(0xfff1dc, 2.2);
    this.sun.position.copy(this.sunDir).multiplyScalar(1000);
    scene.add(this.sun);
    scene.add(this.sun.target);
    const sunSprite = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshBasicMaterial({ map: M.tex.soft, color: new THREE.Color(6, 5.2, 4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    sunSprite.position.copy(this.sunDir).multiplyScalar(100000);
    sunSprite.lookAt(0, 0, 0);
    scene.add(sunSprite);
    this.hemi = new THREE.HemisphereLight(0x8fb4ff, 0x3a2a20, 0.55);
    scene.add(this.hemi);

    // re-entry plasma sheath around the front half (ship local, rotated toward the wind each frame)
    this.plasmaGroup = new THREE.Group();
    this.plasmaGroup.position.set(10, -40, 370);
    const shell = new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55);
    for (const [sc, k] of [[[230, 170, 560], 1.0], [[260, 200, 620], 0.6]]) {
      const m = new THREE.Mesh(shell, M.plasma);
      m.scale.set(...sc);
      m.renderOrder = 3;
      this.plasmaGroup.add(m);
    }
    shipRoot.add(this.plasmaGroup);

    this.bgSpace = new THREE.Color(0x000002);
    this.bgAtmo = new THREE.Color(0x1a0802);
    scene.background = new THREE.Color(0x000002);
    scene.fog = new THREE.Fog(0x000002, 1400, 9000);
    this._q = new THREE.Quaternion();
    this._down = new THREE.Vector3();
  }

  // envFactor: 0 = deep space (stern), 1 = re-entry (bow) – driven by camera position
  update(dt, t, envFactor) {
    this.altitude = Math.max(2200, this.altitude - dt * 12);
    this.earth.position.set(0, -(EARTH_R + this.altitude), 0);
    this.earth.rotation.y += dt * 0.004;
    this.clouds.rotation.y += dt * 0.002;
    this.scene.background.copy(this.bgSpace).lerp(this.bgAtmo, envFactor * 0.8);
    this.scene.fog.color.copy(this.scene.background);
    this.scene.fog.near = THREE.MathUtils.lerp(2600, 1500, envFactor);
    this.scene.fog.far = THREE.MathUtils.lerp(12000, 8000, envFactor);
    // wind comes from world-down (we are falling) -> in ship local
    this._q.copy(this.shipRoot.quaternion).invert();
    this._down.set(0, -1, 0).applyQuaternion(this._q);
    // plasma shell opening faces +Y in its geometry (theta from 0.45π..π = lower cap) -> point cap toward local down
    const from = new THREE.Vector3(0, -1, 0);
    this.plasmaGroup.quaternion.setFromUnitVectors(from, this._down);
  }

  get windLocal() { return this._down.clone().negate(); }
}
