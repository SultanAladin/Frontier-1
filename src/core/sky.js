// Atmospheric sky, sun/moon rig, image-based lighting and fog — with a
// fallout mode that turns the air into dust.

import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';

const _v = new THREE.Vector3();

export class SkySystem {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;

    this.sky = new Sky();
    this.sky.scale.setScalar(45000);
    this.sky.name = 'sky';
    scene.add(this.sky);

    // separate copy for PMREM environment capture (sky only — cheap)
    this.envScene = new THREE.Scene();
    this.envSky = new Sky();
    this.envSky.scale.setScalar(45000);
    this.envScene.add(this.envSky);

    /* sun */
    this.sun = new THREE.DirectionalLight(0xffffff, 3.0);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    const sc = this.sun.shadow.camera;
    sc.near = 50; sc.far = 1400;
    sc.left = -360; sc.right = 360; sc.top = 360; sc.bottom = -360;
    this.sun.shadow.camera.updateProjectionMatrix();
    this.sunTarget = new THREE.Object3D();
    scene.add(this.sunTarget);
    this.sun.target = this.sunTarget;
    scene.add(this.sun);

    /* fill */
    this.hemi = new THREE.HemisphereLight(0xbcd2e8, 0x3a352e, 0.55);
    scene.add(this.hemi);

    /* fog */
    this.fog = new THREE.Fog(0xc9d6df, 320, 2600);
    scene.fog = this.fog;

    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileCubemapShader?.();
    this.envRT = null;

    this._t = -1; this._d = -1;
    this._envT = -1;
    this.night = 0;
    this.daylight = 1;

    this.setTime(0.34, 0, true);
  }

  /** Solar position for a0..1 time-of-day. Returns { elev, az, daylight }. */
  static sunAngles(t) {
    const raw = Math.sin((Math.PI * (t - 0.22)) / 0.56);
    const elev = Math.max(raw * 64, -16);
    const az = 90 + (t - 0.25) * 360;
    return { elev, az, daylight: THREE.MathUtils.clamp((elev + 3) / 14, 0, 1) };
  }

  setTime(t, damage = 0, force = false) {
    if (!force && Math.abs(t - this._t) < 0.0012 && Math.abs(damage - this._d) < 0.01) return false;
    const timeChanged = Math.abs(t - this._t) >= 0.0012;
    this._t = t; this._d = damage;

    const { elev, az, daylight } = SkySystem.sunAngles(t);
    this.daylight = daylight;
    this.night = 1 - daylight;

    const phi = THREE.MathUtils.degToRad(90 - elev);
    const theta = THREE.MathUtils.degToRad(az);
    _v.setFromSphericalCoords(1, phi, theta);

    const setU = (sky) => {
      const u = sky.material.uniforms;
      u.sunPosition.value.copy(_v);
      u.turbidity.value = 4.5 + damage * 17 + this.night * 2;
      u.rayleigh.value = Math.max(0.35, 2.1 * daylight - damage * 1.15 + 0.25);
      u.mieCoefficient.value = 0.005 + damage * 0.022;
      u.mieDirectionalG.value = 0.8 - damage * 0.1;
    };
    setU(this.sky);
    setU(this.envSky);

    /* --- sun / moon light --- */
    let dir, color, intensity;
    if (elev > -2) {
      dir = _v.clone();
      const warm = THREE.MathUtils.clamp(elev / 20, 0, 1);
      color = new THREE.Color(0xff8a3d).lerp(new THREE.Color(0xfff3e0), warm);
      intensity = (0.35 + Math.pow(THREE.MathUtils.clamp(Math.sin(THREE.MathUtils.degToRad(elev)), 0, 1), 0.5) * 3.3)
        * (1 - 0.42 * damage);
    } else {
      // moonlight from a fixed high angle opposite the sun's azimuth
      const mPhi = THREE.MathUtils.degToRad(90 - 42);
      const mTheta = THREE.MathUtils.degToRad(az + 180);
      dir = new THREE.Vector3().setFromSphericalCoords(1, mPhi, mTheta);
      color = new THREE.Color(0x8fa6d8);
      intensity = 0.32 * (1 - 0.3 * damage);
    }
    this.sun.color.copy(color);
    this.sun.intensity = intensity;
    this._sunDir = dir.clone();

    /* --- hemisphere fill --- */
    const skyCol = new THREE.Color(0x9fc0e8).lerp(new THREE.Color(0x141c2c), this.night)
      .lerp(new THREE.Color(0xb8a289), damage * 0.75);
    const grndCol = new THREE.Color(0x4a443a).lerp(new THREE.Color(0x0c0d10), this.night)
      .lerp(new THREE.Color(0x6b5c4c), damage * 0.6);
    this.hemi.color.copy(skyCol);
    this.hemi.groundColor.copy(grndCol);
    this.hemi.intensity = 0.5 + daylight * 0.35 - damage * 0.15;

    /* --- fog --- */
    const dayFog = new THREE.Color(0xc4d2dd);
    const duskFog = new THREE.Color(0xe0a377);
    const nightFog = new THREE.Color(0x0b1018);
    const dustFog = new THREE.Color(0xb0a08c);
    const duskAmt = THREE.MathUtils.clamp(1 - Math.abs(elev - 6) / 14, 0, 1) * daylight;
    const fogCol = nightFog.clone().lerp(dayFog, daylight).lerp(duskFog, duskAmt * 0.7)
      .lerp(dustFog, damage * 0.85);
    this.fog.color.copy(fogCol);
    this.fog.near = 300 - damage * 190 - this.night * 60;
    this.fog.far = 2700 - damage * 1750 - this.night * 500;

    /* --- exposure --- */
    this.renderer.toneMappingExposure =
      (1.02 + this.night * 0.35 + duskAmt * 0.1) * (1 - damage * 0.18);

    /* --- environment map (throttled) --- */
    if (force || Math.abs(t - this._envT) > 0.004 || damage === 0 !== (this._envD === 0)) {
      this._envT = t; this._envD = damage;
      const rt = this.pmrem.fromScene(this.envScene, 0, 0.1, 1000);
      const old = this.envRT;
      this.envRT = rt;
      this.scene.environment = rt.texture;
      this.scene.environmentIntensity = 0.9 + this.night * 0.15;
      if (old) old.dispose();
    }
    return true;
  }

  /** Follow the camera target so shadows stay crisp wherever you look. */
  followTarget(target, camDist) {
    const extent = THREE.MathUtils.clamp(camDist * 0.62 + 70, 170, 560);
    if (Math.abs(extent - (this._extent || 0)) > 12 || !this._extent) {
      this._extent = extent;
      const sc = this.sun.shadow.camera;
      sc.left = -extent; sc.right = extent; sc.top = extent; sc.bottom = -extent;
      sc.near = 40;
      sc.far = extent * 2 + 500;
      sc.updateProjectionMatrix();
    }
    if (this._sunDir) {
      this.sunTarget.position.copy(target);
      this.sun.position.copy(target).addScaledVector(this._sunDir, extent + 260);
    }
  }

  setShadowQuality(size) {
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
  }

  dispose() {
    this.envRT?.dispose();
    this.pmrem.dispose();
    this.scene.remove(this.sky, this.sun, this.hemi, this.sunTarget);
    this.sky.geometry.dispose();
    this.sky.material.dispose();
    this.envSky.geometry.dispose();
    this.envSky.material.dispose();
  }
}
