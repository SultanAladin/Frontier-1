// PBR material library — one shared instance per surface type.
import * as THREE from 'three';
import { buildTextureSet } from './textures.js';

let _mats = null;

export function getMaterials() {
  if (_mats) return _mats;
  const T = buildTextureSet();

  const std = (opts) => new THREE.MeshStandardMaterial(opts);
  const phys = (opts) => new THREE.MeshPhysicalMaterial(opts);

  const repeat = (texPair, rx, ry) => {
    for (const t of Object.values(texPair)) { t.repeat.set(rx, ry); }
    return texPair;
  };

  const M = {
    /* --- structure (hidden inside finished envelope) --- */
    concrete: std({
      map: T.concrete.map, roughnessMap: T.concrete.roughnessMap, normalMap: T.concrete.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9), roughness: 1, metalness: 0.0, color: 0xffffff,
      envMapIntensity: 0.35,
    }),
    concreteFin: std({
      map: T.concreteFin.map, roughnessMap: T.concreteFin.roughnessMap, normalMap: T.concreteFin.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.92, metalness: 0.0, envMapIntensity: 0.4,
    }),

    /* --- facade --- */
    stone: std({
      map: T.stone.map, roughnessMap: T.stone.roughnessMap, normalMap: T.stone.normalMap,
      normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.78, metalness: 0.02, envMapIntensity: 0.55,
    }),
    metalPanel: std({
      map: T.metal.map, roughnessMap: T.metal.roughnessMap, normalMap: T.metal.normalMap,
      normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.5, metalness: 0.72, envMapIntensity: 0.9,
    }),
    mullion: std({ color: 0x2a2e33, roughness: 0.42, metalness: 0.85, envMapIntensity: 1.0 }),
    mullionBronze: std({ color: 0x6a5236, roughness: 0.38, metalness: 0.9, envMapIntensity: 1.0 }),

    glass: phys({
      map: T.glass.map, roughnessMap: T.glass.roughnessMap, normalMap: T.glass.normalMap,
      normalScale: new THREE.Vector2(0.25, 0.25),
      color: 0x9fc4cf, roughness: 0.1, metalness: 0.06,
      transparent: true, opacity: 0.44, side: THREE.DoubleSide, depthWrite: false,
      envMapIntensity: 1.6, clearcoat: 0.6, clearcoatRoughness: 0.12,
    }),
    glassDark: phys({
      map: T.glass.map, roughnessMap: T.glass.roughnessMap,
      color: 0x54707c, roughness: 0.08, metalness: 0.1,
      transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false,
      envMapIntensity: 1.8, clearcoat: 0.7, clearcoatRoughness: 0.1,
    }),
    brokenGlass: std({
      map: T.brokenGlass.map, color: 0xbfd8de, roughness: 0.16, metalness: 0.1,
      transparent: true, alphaTest: 0.12, side: THREE.DoubleSide, depthWrite: false,
      envMapIntensity: 1.4,
    }),

    /* --- roof / mech --- */
    roofMembrane: std({ map: T.roof.map, normalMap: T.roof.normalMap, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.3 }),
    louver: std({ color: 0x565c63, roughness: 0.55, metalness: 0.6, envMapIntensity: 0.7 }),
    hvacUnit: std({ color: 0x8d949b, roughness: 0.6, metalness: 0.5, envMapIntensity: 0.6 }),
    tank: std({ color: 0x7d8890, roughness: 0.55, metalness: 0.55, envMapIntensity: 0.6 }),

    /* --- MEP --- */
    pipeCopper: std({ color: 0xb06a3a, roughness: 0.35, metalness: 0.85, envMapIntensity: 1.0 }),
    pipeSteel: std({ color: 0x9aa2a8, roughness: 0.4, metalness: 0.8, envMapIntensity: 0.9 }),
    pipePvc: std({ color: 0xcfd4d8, roughness: 0.5, metalness: 0.05, envMapIntensity: 0.5 }),
    pipeRed: std({ color: 0xb03a2e, roughness: 0.45, metalness: 0.3, envMapIntensity: 0.6 }),
    duct: std({ color: 0xb4bac0, roughness: 0.5, metalness: 0.65, envMapIntensity: 0.8 }),
    conduit: std({ color: 0x6d7378, roughness: 0.55, metalness: 0.5, envMapIntensity: 0.6 }),

    /* --- rebar --- */
    rebar: std({ color: 0x8a5a3b, roughness: 0.72, metalness: 0.65, envMapIntensity: 0.7 }),
    rebarFresh: std({ color: 0x9c6a45, roughness: 0.6, metalness: 0.7, envMapIntensity: 0.8 }),

    /* --- ground --- */
    asphalt: std({ map: T.asphalt.map, roughnessMap: T.asphalt.roughnessMap, normalMap: T.asphalt.normalMap, normalScale: new THREE.Vector2(1.1, 1.1), roughness: 1, metalness: 0.0, envMapIntensity: 0.3 }),
    sidewalk: std({ map: T.sidewalk.map, roughnessMap: T.sidewalk.roughnessMap, normalMap: T.sidewalk.normalMap, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.95, metalness: 0.0, envMapIntensity: 0.35 }),
    earth: std({ map: T.earth.map, roughnessMap: T.earth.roughnessMap, normalMap: T.earth.normalMap, roughness: 1, metalness: 0, envMapIntensity: 0.3 }),
    scorchedEarth: std({ map: T.scorchedEarth.map, normalMap: T.scorchedEarth.normalMap, roughness: 1, metalness: 0, envMapIntensity: 0.2, color: 0x8a8078 }),
    grass: std({ map: T.grass.map, roughnessMap: T.grass.roughnessMap, normalMap: T.grass.normalMap, roughness: 1, metalness: 0, envMapIntensity: 0.3 }),
    pitWall: std({ map: T.pitWall.map, normalMap: T.pitWall.normalMap, roughness: 1, metalness: 0, envMapIntensity: 0.25, side: THREE.DoubleSide }),
    rubble: std({ map: T.rubble.map, normalMap: T.rubble.normalMap, normalScale: new THREE.Vector2(1.4, 1.4), roughness: 0.98, metalness: 0.02, envMapIntensity: 0.35 }),
    scorchDecal: std({
      map: T.scorch.map, transparent: true, opacity: 0.0, roughness: 1, metalness: 0,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      color: 0x9a938c,
    }),

    /* --- markings / paint --- */
    paintWhite: std({ color: 0xdfe3e6, roughness: 0.65, metalness: 0.0, envMapIntensity: 0.4 }),
    paintYellow: std({ color: 0xd8a93a, roughness: 0.65, metalness: 0.0, envMapIntensity: 0.4 }),

    /* --- interior --- */
    marbleFloor: phys({ map: T.marble.map, normalMap: T.marble.normalMap, roughness: 0.16, metalness: 0.05, envMapIntensity: 1.2, clearcoat: 0.8, clearcoatRoughness: 0.15 }),
    wood: std({ color: 0x6b4a30, roughness: 0.6, metalness: 0.0, envMapIntensity: 0.4 }),
    partWall: std({ color: 0xd9d6cf, roughness: 0.9, metalness: 0.0, envMapIntensity: 0.35 }),
    ceiling: std({ color: 0xcfd2d6, roughness: 0.85, metalness: 0.0, envMapIntensity: 0.3 }),
    deskDark: std({ color: 0x23262b, roughness: 0.5, metalness: 0.3, envMapIntensity: 0.6 }),

    /* --- emissives --- */
    lightStrip: new THREE.MeshStandardMaterial({ color: 0xfff2dd, emissive: 0xffe6bf, emissiveIntensity: 2.4, roughness: 0.4, metalness: 0 }),
    windowLit: new THREE.MeshStandardMaterial({ color: 0x1a1d22, emissive: 0xffd9a0, emissiveIntensity: 0.0, roughness: 0.9, metalness: 0 }),
    beacon: new THREE.MeshStandardMaterial({ color: 0x330505, emissive: 0xff2a1a, emissiveIntensity: 3.5, roughness: 0.4 }),
    lampHead: new THREE.MeshStandardMaterial({ color: 0x3a3d42, emissive: 0xffd9a0, emissiveIntensity: 0.0, roughness: 0.5, metalness: 0.4 }),
    signGlow: new THREE.MeshStandardMaterial({ color: 0x11141a, emissive: 0xffc46b, emissiveIntensity: 0.9, roughness: 0.6, metalness: 0.1 }),

    /* --- foliage / nature --- */
    trunk: std({ color: 0x4d3b2a, roughness: 0.95, metalness: 0, envMapIntensity: 0.3 }),
    foliage: new THREE.MeshStandardMaterial({
      map: T.foliage.map, transparent: true, alphaTest: 0.45, side: THREE.DoubleSide,
      roughness: 0.9, metalness: 0, color: 0xffffff, envMapIntensity: 0.35,
    }),
    deadFoliage: new THREE.MeshStandardMaterial({
      map: T.foliage.map, transparent: true, alphaTest: 0.45, side: THREE.DoubleSide,
      roughness: 1, metalness: 0, color: 0x6b6357, envMapIntensity: 0.2,
    }),

    /* --- vehicles --- */
    carPaint: std({ color: 0xffffff, roughness: 0.3, metalness: 0.55, envMapIntensity: 1.1, vertexColors: false }),
    carGlass: phys({ color: 0x1e2830, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.85, envMapIntensity: 1.4 }),
    tire: std({ color: 0x141517, roughness: 0.95, metalness: 0 }),
    burntCar: std({ color: 0x2b2724, roughness: 0.92, metalness: 0.35, envMapIntensity: 0.35 }),

    /* --- misc --- */
    steel: std({ color: 0x8b9299, roughness: 0.45, metalness: 0.8, envMapIntensity: 0.9 }),
    steelDark: std({ color: 0x3c4147, roughness: 0.5, metalness: 0.75, envMapIntensity: 0.8 }),
    craneYellow: std({ color: 0xe8a41c, roughness: 0.55, metalness: 0.4, envMapIntensity: 0.7 }),
    fence: new THREE.MeshStandardMaterial({ color: 0x9aa0a5, roughness: 0.7, metalness: 0.4, transparent: true, opacity: 0.55, side: THREE.DoubleSide, alphaTest: 0.05 }),
    formwork: std({ color: 0x8a6a42, roughness: 0.9, metalness: 0.02, envMapIntensity: 0.3 }),
    safetyNet: new THREE.MeshStandardMaterial({ color: 0x2e7d4f, roughness: 0.9, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }),
    container: std({ color: 0x2f5f7a, roughness: 0.7, metalness: 0.4, envMapIntensity: 0.5 }),

    /* --- atmosphere --- */
    ash: new THREE.PointsMaterial({
      map: T.particle.map, size: 0.35, transparent: true, opacity: 0.0,
      depthWrite: false, color: 0xcfc8bf, sizeAttenuation: true,
    }),
    smoke: new THREE.MeshBasicMaterial({
      map: T.smoke.map, transparent: true, opacity: 0.0, depthWrite: false,
      color: 0x8a857e, side: THREE.DoubleSide, fog: true,
    }),
  };

  // Per-instance emissive windows: instanceColor multiplies the emissive term
  // so each window can glow at its own warmth / be switched off.
  M.windowLit.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      #ifdef USE_INSTANCING_COLOR
        totalEmissiveRadiance *= vColor;
      #endif`
    );
  };
  M.windowLit.customProgramCacheKey = () => 'windowLitInstanced';

  // repeat scales for tiled surfaces
  repeat({ map: T.concrete.map, roughnessMap: T.concrete.roughnessMap, normalMap: T.concrete.normalMap }, 1, 1);
  repeat({ map: T.asphalt.map, roughnessMap: T.asphalt.roughnessMap, normalMap: T.asphalt.normalMap }, 6, 6);
  repeat({ map: T.sidewalk.map, roughnessMap: T.sidewalk.roughnessMap, normalMap: T.sidewalk.normalMap }, 1, 1);
  repeat({ map: T.earth.map, roughnessMap: T.earth.roughnessMap, normalMap: T.earth.normalMap }, 24, 24);
  repeat({ map: T.grass.map, roughnessMap: T.grass.roughnessMap, normalMap: T.grass.normalMap }, 16, 16);
  repeat({ map: T.roof.map, normalMap: T.roof.normalMap }, 6, 6);
  repeat({ map: T.rubble.map, normalMap: T.rubble.normalMap }, 3, 3);
  repeat({ map: T.marble.map, normalMap: T.marble.normalMap }, 4, 4);
  repeat({ map: T.scorchedEarth.map, normalMap: T.scorchedEarth.normalMap }, 18, 18);

  _mats = M;
  return M;
}

/** Clone a material with per-instance tweaks (never mutate shared ones). */
export function cloneMat(name, patch = {}) {
  const m = getMaterials()[name].clone();
  Object.assign(m, patch);
  return m;
}
