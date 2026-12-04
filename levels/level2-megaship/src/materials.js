// Shared material library (WebGPU node materials; also run on the WebGL2 fallback backend).
import * as THREE from 'three/webgpu';
import { texture, uv, vec2, vec3, float, time, color, sin, mix, positionWorld, normalView, positionViewDirection, dot, abs, pow, oneMinus, uniform } from 'three/tsl';
import * as TX from './textures.js';

export function createMaterials() {
  const M = {};
  const wall = TX.panelSet({ seed: 3, base: [158, 164, 172], accent: 'rgba(40,200,255,0.8)' });
  const wallDark = TX.panelSet({ seed: 8, base: [70, 76, 86], variance: 12, accent: 'rgba(255,120,30,0.7)' });
  const hull = TX.panelSet({ seed: 15, base: [96, 100, 108], variance: 26, grid: 4, grime: 0.6, accent: 'rgba(230,80,40,0.8)' });
  const hullWarm = TX.panelSet({ seed: 16, base: [110, 98, 92], variance: 26, grid: 4, grime: 0.7 });
  const floor = TX.floorSet(11);
  const rib = TX.panelSet({ seed: 22, size: 256, base: [62, 66, 74], variance: 8, grid: 2, decals: false, hazard: true });

  const std = (set, o = {}) => new THREE.MeshStandardMaterial({
    map: set.map, normalMap: set.normalMap, roughnessMap: set.roughnessMap,
    metalness: 0.55, roughness: 0.85, ...o,
  });
  M.wall = std(wall, { metalness: 0.45, roughness: 0.9 });
  M.wallDark = std(wallDark, { metalness: 0.6 });
  M.hull = std(hull, { metalness: 0.65, roughness: 0.8 });
  M.hullWarm = std(hullWarm, { metalness: 0.5, roughness: 0.85 });
  M.floor = std(floor, { metalness: 0.7, roughness: 0.75 });
  M.rib = std(rib, { metalness: 0.7, roughness: 0.6 });
  M.metal = new THREE.MeshStandardMaterial({ color: 0x5c636d, metalness: 0.85, roughness: 0.35 });
  M.darkMetal = new THREE.MeshStandardMaterial({ color: 0x23272d, metalness: 0.8, roughness: 0.5 });
  M.pipe = new THREE.MeshStandardMaterial({ color: 0x8a6f4e, metalness: 0.9, roughness: 0.35 });
  M.pipeBlue = new THREE.MeshStandardMaterial({ color: 0x3d5f7f, metalness: 0.8, roughness: 0.4 });
  M.hazard = new THREE.MeshStandardMaterial({ map: TX.hazardTexture(), metalness: 0.3, roughness: 0.6 });
  M.burnt = new THREE.MeshStandardMaterial({ color: 0x1a1512, metalness: 0.4, roughness: 0.95 });
  M.glowEdge = new THREE.MeshStandardMaterial({ color: 0x220800, emissive: 0xff5a10, emissiveIntensity: 2.5, roughness: 0.9 });

  // glass: thin, reflective, slightly smudged – lets you see Earth / space / the burning hull
  const gtex = TX.glassTexture(4);
  M.glass = new THREE.MeshStandardMaterial({
    color: 0x0c1c26, transparent: true, opacity: 0.2, roughness: 0.04, metalness: 0.0,
    roughnessMap: gtex, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 0.45,
  });
  M.glassFrame = new THREE.MeshStandardMaterial({ color: 0x2b3038, metalness: 0.9, roughness: 0.3 });

  // emissive light materials (HDR values feed the bloom pass)
  const emissive = (hex, k, map = null) => {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), map });
    m.toneMapped = true;
    return m;
  };
  M.stripCyan = emissive(0x6fe8ff, 3.2, TX.stripTexture('#ffffff', 6));
  M.stripWhite = emissive(0xe8f4ff, 2.6, TX.stripTexture('#ffffff', 3));
  M.stripWarm = emissive(0xffb070, 2.6, TX.stripTexture('#ffffff', 4));
  M.stripRed = emissive(0xff2a1a, 3.0, TX.stripTexture('#ffffff', 8));
  M.lightPanel = emissive(0xdff2ff, 2.2);
  M.red = emissive(0xff2010, 4.0);
  M.green = emissive(0x20ff60, 3.0);
  M.amber = emissive(0xffa020, 3.5);
  M.cyan = emissive(0x30e0ff, 3.5);

  // scrolling chevrons on the floor (race direction)
  const chev = TX.chevronTexture('#ffffff');
  M.chevron = new THREE.MeshBasicNodeMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  M.chevron.colorNode = texture(chev, uv().add(vec2(0, time.mul(-1.6)))).rgb.mul(color(0x29d8ff)).mul(2.4);

  // energy barrier (deck railings)
  const plasma = TX.plasmaTexture(7);
  M.barrier = new THREE.MeshBasicNodeMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  {
    const t = texture(plasma, uv().mul(vec2(1, 0.25)).add(vec2(time.mul(0.15), time.mul(-0.4))));
    M.barrier.colorNode = vec3(0.15, 0.7, 1.2).mul(t.r.mul(0.6).add(0.12));
  }
  // re-entry plasma sheath
  M.plasma = new THREE.MeshBasicNodeMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  M.plasmaIntensity = uniform(1.0);
  {
    const t1 = texture(plasma, uv().mul(vec2(2, 1)).add(vec2(0, time.mul(-1.3))));
    const t2 = texture(plasma, uv().mul(vec2(3.3, 0.7)).add(vec2(0.37, time.mul(-2.1))));
    const fres = pow(oneMinus(abs(dot(normalView, positionViewDirection))), 1.5);
    M.plasma.colorNode = t1.rgb.mul(t2.r.add(0.3)).mul(vec3(2.6, 1.3, 0.6)).mul(fres.mul(1.5).add(0.25)).mul(M.plasmaIntensity);
  }
  // force field over the hangar door
  M.forceField = new THREE.MeshBasicNodeMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  {
    const t = texture(plasma, uv().mul(vec2(3, 3)).add(vec2(time.mul(0.05), time.mul(0.11))));
    const scan = sin(uv().y.mul(220).add(time.mul(6))).mul(0.5).add(0.5);
    M.forceField.colorNode = vec3(0.1, 0.45, 1.0).mul(t.b.mul(1.5).add(scan.mul(0.08)).add(0.04));
  }
  // reactor core
  M.core = new THREE.MeshBasicNodeMaterial();
  M.coreFlicker = uniform(1.0);
  {
    const t = texture(plasma, uv().mul(vec2(2, 4)).add(vec2(time.mul(0.2), time.mul(-0.9))));
    M.core.colorNode = mix(vec3(0.3, 1.6, 3.2), vec3(3.2, 1.2, 4.0), t.r).mul(t.g.mul(1.5).add(0.6)).mul(M.coreFlicker);
  }

  M.sign = (lines, opts) => new THREE.MeshBasicMaterial({ map: TX.signTexture(lines, opts), color: new THREE.Color(1.6, 1.6, 1.6), side: THREE.FrontSide });
  M.checker = new THREE.MeshBasicMaterial({ map: TX.checkerTexture(), color: new THREE.Color(1.8, 1.8, 1.8) });

  // cargo containers
  const cc = [['#b5462b', 'NOVA-LOG'], ['#2d6aa8', 'KESTREL'], ['#c99a2e', 'AURUM INC'], ['#3c7f4a', 'VERDANT'], ['#7a7f87', 'ULF-9 MIL'], ['#cfd3d6', 'HELIX MED']];
  M.containers = cc.map(([hex, label], i) => {
    const s = TX.containerSet(hex, 40 + i, label);
    return new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.normalMap, metalness: 0.5, roughness: 0.7 });
  });
  const crate = TX.panelSet({ seed: 61, size: 256, base: [120, 112, 92], variance: 10, grid: 2, decals: true, vents: false, hazard: true });
  M.crate = std(crate, { metalness: 0.3, roughness: 0.8 });
  M.rock = new THREE.MeshStandardMaterial({ color: 0x6b625a, roughness: 0.95, metalness: 0.05, flatShading: true });
  M.debris = new THREE.MeshStandardMaterial({ color: 0x5a6068, roughness: 0.7, metalness: 0.7, flatShading: true });

  // sprite textures
  M.tex = {
    fire: TX.fireSprite(9),
    smoke: TX.smokeSprite(21),
    soft: TX.softSprite('rgba(255,255,255,1)', 'rgba(255,255,255,0)'),
    plasma,
  };
  return M;
}
