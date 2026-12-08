import * as THREE from "three";
import { NOISE } from "../core/glsl.js";
import { WORLD, terrainHeight } from "./World.js";
import { makeRng } from "../core/noise.js";

// A broken sailing ship lying on its side in the hollow. It gives the level
// a landmark, a silhouette to swim around, and a scale reference.
export function createWreck(scene) {
  const rand = makeRng(8341);
  const group = new THREE.Group();
  group.name = "wreck";

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x4a4034,
    roughness: 0.95,
    metalness: 0.04,
    flatShading: true,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0x2f2a22,
    roughness: 0.98,
    metalness: 0.02,
    flatShading: true,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x3a3226,
    roughness: 0.72,
    metalness: 0.55,
    flatShading: true,
  });

  // ---------------- Hull ----------------
  // Built as a set of curved ribs + planking rings rather than a solid box,
  // so it reads as skeletal and lets light through.
  const hullLen = 46;
  const ribs = 15;
  const ribGeo = new THREE.TorusGeometry(1, 0.09, 5, 16, Math.PI);
  for (let i = 0; i < ribs; i++) {
    const t = i / (ribs - 1);
    const z = (t - 0.5) * hullLen;
    // Beam tapers toward bow and stern.
    const beam = 3.4 + Math.sin(t * Math.PI) * 3.6;
    const rib = new THREE.Mesh(ribGeo, darkWoodMat);
    // Torus lies in XY; tilt it so the half-ring stands as a hull rib (a U
    // opening upward) and the hull's long axis runs along Z.
    rib.rotation.set(Math.PI / 2, 0, Math.PI);
    rib.scale.set(beam, beam * 0.78, 1);
    rib.position.set(0, 3.6, z);
    group.add(rib);
  }

  // Longitudinal keel + gunwale strakes.
  const strake = (x, y, len, rotZ = 0) => {
    const g = new THREE.BoxGeometry(0.5, 0.34, len);
    const m = new THREE.Mesh(g, woodMat);
    m.position.set(x, y, 0);
    m.rotation.z = rotZ;
    group.add(m);
    return m;
  };
  strake(0, 3.55 - 3.4 * 0.78, hullLen * 0.98);
  strake(3.9, 3.58, hullLen * 0.86, -0.14);
  strake(-3.9, 3.58, hullLen * 0.86, 0.14);

  // Uneven planking: broken boards clinging to the ribs.
  for (let i = 0; i < 70; i++) {
    const t = rand();
    const z = (t - 0.5) * hullLen;
    const side = rand() < 0.5 ? 1 : -1;
    const beam = 3.4 + Math.sin(t * Math.PI) * 3.6;
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.9 + rand() * 1.4, 2.2 + rand() * 4),
      rand() < 0.4 ? darkWoodMat : woodMat
    );
    const ang = -0.5 + rand() * 2.6;
    board.position.set(
      side * Math.cos(ang) * beam,
      3.58 + Math.sin(ang) * beam * 0.78,
      z
    );
    board.rotation.set(rand() * 0.5 - 0.25, rand() * 0.8, ang + (side > 0 ? -1 : 1) * 0.3);
    group.add(board);
  }

  // ---------------- Broken mast ----------------
  const mastGeo = new THREE.CylinderGeometry(0.42, 0.62, 30, 7);
  const mast = new THREE.Mesh(mastGeo, darkWoodMat);
  mast.position.set(0, 14, -4);
  mast.rotation.set(0.16, 0, -0.62);
  group.add(mast);

  // The snapped-off top third, lying on the seabed nearby.
  const mastTip = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 14, 6), darkWoodMat);
  mastTip.position.set(-16, 0.8, 14);
  mastTip.rotation.set(Math.PI / 2 - 0.1, 0.4, 0.9);
  group.add(mastTip);

  // Yard arm, still attached and angled.
  const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 22, 6), woodMat);
  yard.position.set(6, 22, -3);
  yard.rotation.set(0.2, 0.1, 1.28);
  group.add(yard);

  // ---------------- Tattered sails ----------------
  // Ragged planes with noise eaten out of them.
  const sailMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0x8b8266) },
      uLight: { value: new THREE.Color(0xcdeee8) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vN;
      void main(){
        vUv = uv;
        vec3 p = position;
        // Billow and slow flutter; the sail hangs from its top edge.
        float hang = 1.0 - uv.y;
        p.z += sin(uv.x * 3.2 + uTime * 0.7) * hang * 0.9;
        p.z += sin(uv.y * 5.0 - uTime * 0.5) * hang * 0.4;
        p.x += sin(uv.y * 4.0 + uTime * 0.4) * hang * 0.3;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform vec3 uColor;
      uniform vec3 uLight;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vN;
      ${NOISE}
      void main(){
        // Holes: fbm thresholded, animated very slowly as the fabric rots.
        float n = fbm3(vec3(vUv * 5.2, uTime * 0.01));
        float n2 = fbm3(vec3(vUv * 17.0, 3.1));
        float holes = smoothstep(0.52, 0.66, n * 0.75 + n2 * 0.35);
        // Ragged trailing edge.
        float edge = smoothstep(0.0, 0.16, vUv.y + (n2 - 0.5) * 0.2);
        float a = (1.0 - holes) * edge;
        if (a < 0.02) discard;

        vec3 N = normalize(vN);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float trans = pow(max(dot(-N, normalize(vec3(0.3, 1.0, 0.2))), 0.0), 1.2);
        vec3 col = uColor * (0.32 + trans * 0.9);
        col += uLight * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0) * 0.25;
        // Grime and tidal staining.
        col *= 0.7 + n2 * 0.6;
        float dist = length(cameraPosition - vWorldPos);
        col = mix(col, vec3(0.05, 0.14, 0.16), clamp(1.0 - exp(-dist * 0.009), 0.0, 1.0));
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const sails = [];
  const addSail = (w, h, x, y, z, ry, rz) => {
    const g = new THREE.PlaneGeometry(w, h, 10, 10);
    g.translate(0, -h / 2, 0);
    const m = new THREE.Mesh(g, sailMat);
    m.position.set(x, y, z);
    m.rotation.set(0, ry, rz);
    group.add(m);
    sails.push(m);
  };
  addSail(16, 15, 6, 24, -3, 0.1, 0.06);
  addSail(12, 11, 2, 15, -2, 0.22, -0.1);
  addSail(7, 8, -9, 4.5, 8, 1.2, 0.2);

  // ---------------- Cannon + debris ----------------
  const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 3.4, 9), ironMat);
  cannon.position.set(7.5, 1.2, 8);
  cannon.rotation.set(Math.PI / 2, 0, 0.5);
  group.add(cannon);

  for (let i = 0; i < 26; i++) {
    const a = rand() * Math.PI * 2;
    const r = 8 + rand() * 26;
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(
        0.5 + rand() * 1.8,
        0.3 + rand() * 0.7,
        1.5 + rand() * 3.5
      ),
      rand() < 0.5 ? woodMat : darkWoodMat
    );
    box.position.set(Math.cos(a) * r, 0.2 + rand() * 1.2, Math.sin(a) * r + 10);
    box.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    box.userData.drift = rand() * 6.28;
    group.add(box);
  }

  // Anchor lying in the silt.
  const anchorGroup = new THREE.Group();
  const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 6, 6), ironMat);
  shank.position.y = 3;
  anchorGroup.add(shank);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(4, 0.3, 0.3), ironMat);
  stock.position.y = 5.2;
  anchorGroup.add(stock);
  for (const s of [1, -1]) {
    const fluke = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.18, 5, 10, Math.PI), ironMat);
    fluke.position.set(s * 0.9, 0.4, 0);
    fluke.rotation.set(0, 0, s > 0 ? 0 : Math.PI);
    anchorGroup.add(fluke);
  }
  anchorGroup.position.set(-26, -1, 22);
  anchorGroup.rotation.set(0.4, 0.6, 1.15);
  group.add(anchorGroup);

  // ---------------- Placement ----------------
  const cx = -8;
  const cz = -6;
  const gy = terrainHeight(cx, cz);
  group.position.set(cx, gy + 1.2, cz);
  // Heel over onto its port side.
  group.rotation.set(0.1, -0.55, -0.42);

  scene.add(group);

  return {
    group,
    sails,
    update(t) {
      sailMat.uniforms.uTime.value = t;
      // Debris gently rocking in the current.
      for (const c of group.children) {
        if (c.userData && c.userData.drift !== undefined) {
          c.rotation.y += Math.sin(t * 0.3 + c.userData.drift) * 0.0006;
        }
      }
    },
  };
}
