// WebGL renderer + post-processing stack: GTAO ambient occlusion, bloom,
// tone mapping (OutputPass) and SMAA anti-aliasing.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';

export class RenderSystem {
  constructor(container, scene, camera) {
    this.scene = scene;
    this.camera = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
      stencil: false,
    });
    renderer.setClearColor(0x0b0e12, 1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = true;
    container.appendChild(renderer.domElement);
    this.renderer = renderer;

    this.quality = 'high';
    this._w = 1; this._h = 1;

    this.composer = new EffectComposer(renderer);
    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    this.gtao = new GTAOPass(scene, camera, 1, 1, undefined, {
      radius: 1.6,
      distanceExponent: 1.6,
      thickness: 1.2,
      scale: 1.15,
      samples: 16,
      screenSpaceRadius: false,
    });
    this.gtao.output = GTAOPass.OUTPUT.Default;
    this.gtao.blendIntensity = 0.85;
    this.composer.addPass(this.gtao);

    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.42, 0.62, 1.05);
    this.composer.addPass(this.bloom);

    this.output = new OutputPass();
    this.composer.addPass(this.output);

    this.smaa = new SMAAPass();
    this.composer.addPass(this.smaa);

    this.resize();
  }

  setQuality(q) {
    this.quality = q;
    const dpr = window.devicePixelRatio || 1;
    if (q === 'high') {
      this.gtao.enabled = true;
      this.gtao.updateGtaoMaterial({ samples: 16, radius: 1.6 });
      this.bloom.enabled = true;
      this.smaa.enabled = true;
      this._maxDpr = Math.min(dpr, 2);
    } else if (q === 'medium') {
      this.gtao.enabled = true;
      this.gtao.updateGtaoMaterial({ samples: 8, radius: 1.8 });
      this.bloom.enabled = true;
      this.smaa.enabled = true;
      this._maxDpr = Math.min(dpr, 1.5);
    } else {
      this.gtao.enabled = false;
      this.bloom.enabled = true;
      this.bloom.strength = 0.3;
      this.smaa.enabled = false;
      this._maxDpr = 1;
    }
    this.resize();
  }

  setPost(on) {
    this.gtao.enabled = on && this.quality !== 'low';
    this.bloom.enabled = on;
    this.smaa.enabled = on && this.quality !== 'low';
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    if (w === this._w && h === this._h) return;
    this._w = w; this._h = h;
    const dpr = this._maxDpr || Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    this.gtao.setSize(w * dpr, h * dpr);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  render() {
    if (this.gtao.enabled || this.bloom.enabled || this.smaa.enabled) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  get info() { return this.renderer.info; }
}
