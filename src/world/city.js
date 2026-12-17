// City orchestrator: layout → ground/roads → buildings → props → debris.
// Owns the per-frame update fan-out and regeneration lifecycle.

import * as THREE from 'three';
import { generateLayout } from './layout.js';
import { buildGround } from './city/ground.js';
import { buildProps } from './city/props.js';
import { buildDebris } from './city/debris.js';
import { Building } from './building/index.js';
import { getMaterials } from './materials.js';
import { state } from '../state.js';
import { G } from './parts.js';
import { clearRebarCache } from './building/rebar.js';

const KIT_GEOS = new Set(Object.values(G));

export class City {
  constructor(scene, seed) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = 'city';
    scene.add(this.root);
    this.buildings = [];
    this.build(seed);
  }

  build(seed) {
    this.seed = seed;
    this.layout = generateLayout(seed);

    const ctx = {
      state, dt: 0.016, camera: null,
      gz: this.layout.groundZero,
      extent: this.layout.extent,
    };
    this.ctx = ctx;

    this.ground = buildGround(this.layout, this.root);

    for (const def of this.layout.buildings) {
      const b = new Building(def, { gz: this.layout.groundZero, extent: this.layout.extent });
      this.root.add(b.group);
      const rec = this.ground.interiors.get(def.cell.id);
      if (rec) rec.building = b;
      this.buildings.push(b);
    }

    this.props = buildProps(this.layout, this.root, ctx);
    this.debris = buildDebris(this.layout, this.root, ctx);

    this.stats = {
      buildings: this.buildings.length,
      parks: this.layout.parks.length,
      lots: this.layout.cells.length,
    };
  }

  /**
   * @param {number} stage   global construction progress 0..1
   * @param {number} damage  global fallout severity 0..1
   * @param {number} time    seconds
   * @param {number} dt      frame delta
   */
  update(stage, damage, time, dt, camera, xray) {
    this.ctx.dt = dt;
    this.ctx.camera = camera;
    for (const b of this.buildings) {
      b.update(stage, damage, { xray, camera });
      b.animate(time);
    }
    this.ground.update(stage, damage);
    this.props.update(stage, damage);
    this.debris.update(stage, damage, time);
  }

  dispose() {
    const sharedMats = new Set(Object.values(getMaterials()));
    const seenGeo = new Set();
    const seenMat = new Set();
    const seenTex = new Set();

    this.root.traverse((o) => {
      if (o.isMesh || o.isPoints) {
        const g = o.geometry;
        if (g && !KIT_GEOS.has(g) && !seenGeo.has(g)) {
          seenGeo.add(g);
          g.dispose();
        }
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (!m || seenMat.has(m)) continue;
          seenMat.add(m);
          if (!sharedMats.has(m)) {
            for (const slot of ['map', 'normalMap', 'roughnessMap', 'emissiveMap', 'alphaMap']) {
              if (m[slot] && !seenTex.has(m[slot])) {
                seenTex.add(m[slot]);
                m[slot].dispose();
              }
            }
            m.dispose();
          }
        }
      }
    });
    clearRebarCache();
    this.scene.remove(this.root);
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.buildings = [];
  }
}
