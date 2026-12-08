import * as THREE from "three";
import { fbm, ridged, smoothstep, clamp } from "../core/noise.js";
import { CAUSTICS, NOISE } from "../core/glsl.js";

export const WORLD = {
  radius: 165,
  roofY: 46,
  floorY: -34,
  fogColor: new THREE.Color(0x1d6c72),
  fogColorDeep: new THREE.Color(0x03181d),
  fogDensity: 0.0085,
};

// ---------- Terrain height field ----------
// A shallow bowl: flat-ish sandy middle, rising rocky ridges toward the rim.
export function terrainHeight(x, z) {
  const r = Math.hypot(x, z);
  const norm = r / WORLD.radius;

  // Broad rolling dunes.
  const dunes =
    fbm(x * 0.012, 0.4, z * 0.012, 4) * 3.4 +
    fbm(x * 0.045, 1.7, z * 0.045, 3) * 0.85;

  // Rim wall: rises steeply beyond 0.62 radius.
  const rim = smoothstep(0.58, 1.0, norm);
  const wallNoise = ridged(x * 0.018, 0.9, z * 0.018, 4) * 16.0;
  const wall = rim * (10 + 46 * Math.pow(rim, 1.6) + wallNoise * rim);

  // Scattered reef outcrops.
  const reef = ridged(x * 0.032, 2.2, z * 0.032, 3);
  const reefMask = smoothstep(0.55, 0.86, fbm(x * 0.02 + 5.1, 0.2, z * 0.02 - 3.3, 3) * 0.5 + 0.5);
  const reefH = reefMask * reef * 9.5 * (1 - rim * 0.65);

  // Central hollow — slightly sunken bowl at the origin.
  const hollow = -smoothstep(30, 0, r) * 5.5;

  const y = WORLD.floorY + dunes + wall + reefH + hollow;
  return Math.min(y, WORLD.roofY - 4);
}

// Surface normal from finite differences (for placement / slope tests).
export function terrainNormal(x, z, eps = 0.65) {
  const hL = terrainHeight(x - eps, z);
  const hR = terrainHeight(x + eps, z);
  const hD = terrainHeight(x, z - eps);
  const hU = terrainHeight(x, z + eps);
  return new THREE.Vector3(hL - hR, 2 * eps, hD - hU).normalize();
}

export function terrainSlope(x, z) {
  return 1 - terrainNormal(x, z).y;
}

function buildTerrain() {
  const SEG = 220;
  const size = WORLD.radius * 2.25;
  const geo = new THREE.PlaneGeometry(size, size, SEG, SEG);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const sand = new THREE.Color(0xb9a882);
  const silt = new THREE.Color(0x6f6a55);
  const rock = new THREE.Color(0x3d4548);
  const algae = new THREE.Color(0x25534a);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = terrainHeight(x, z);
    pos.setY(i, y);

    const n = terrainNormal(x, z, 1.1);
    const slope = 1 - n.y;
    const r = Math.hypot(x, z) / WORLD.radius;

    // Sand in flats, rock on slopes, algae film in the damp hollows.
    tmp.copy(sand);
    tmp.lerp(silt, smoothstep(0.06, 0.5, slope));
    tmp.lerp(rock, smoothstep(0.22, 0.75, slope));
    const algaeMask = smoothstep(0.4, 0.9, fbm(x * 0.03, 5.0, z * 0.03, 3) * 0.5 + 0.5);
    tmp.lerp(algae, algaeMask * 0.42 * (1 - smoothstep(0.5, 1.0, slope)));
    // Darken with depth and toward the rim.
    tmp.multiplyScalar(0.55 + 0.45 * clamp((y - WORLD.floorY + 14) / 44, 0, 1));
    tmp.multiplyScalar(1 - smoothstep(0.55, 1.15, r) * 0.45);

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
  });

  // Caustics projected from the water roof + subtle silt sparkle.
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = { value: 0 };
    shader.uniforms.uCausticStrength = { value: 1.0 };
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
         varying vec3 vWPos; varying vec3 vWNormal;`
      )
      .replace(
        "#include <worldpos_vertex>",
        `#include <worldpos_vertex>
         vWPos = (modelMatrix * vec4(position, 1.0)).xyz;
         vWNormal = normalize(mat3(modelMatrix) * normal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
         uniform float uTime; uniform float uCausticStrength;
         varying vec3 vWPos; varying vec3 vWNormal;
         ${NOISE}
         ${CAUSTICS}`
      )
      .replace(
        "#include <tonemapping_fragment>",
        `#include <tonemapping_fragment>
         // Caustics fade with distance from the roof and on steep faces.
         float roofFall = clamp(vWPos.y / 50.0, 0.0, 1.0);
         float upFace = clamp(vWNormal.y, 0.0, 1.0);
         vec2 cuv = vWPos.xz * 0.021 + vec2(vWPos.y * 0.002);
         float c = caustics(cuv, uTime * 0.36);
         float c2 = caustics(cuv * 0.62 + 4.7, uTime * 0.22);
         float caust = (c * 0.7 + c2 * 0.5) * uCausticStrength;
         caust *= mix(0.18, 1.0, roofFall) * mix(0.25, 1.0, upFace);
         vec3 caustColor = vec3(0.55, 0.92, 0.95);
         gl_FragColor.rgb += caustColor * caust * 0.85;
         // Silt sparkle
         float sp = vnoise(vWPos * 6.0 + vec3(uTime * 0.05));
         gl_FragColor.rgb += vec3(0.5, 0.6, 0.55) * smoothstep(0.93, 1.0, sp) * 0.05;`
      );
    mat.userData.shader = shader;
  };

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = "seabed";
  return mesh;
}

// ---------- Rim arches / rock pillars framing the arena ----------
function buildRimRocks() {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0x3b4448,
    roughness: 0.96,
    metalness: 0.03,
    flatShading: true,
  });

  const rockGeo = new THREE.IcosahedronGeometry(1, 3);
  // Deform the sphere into a craggy boulder.
  const p = rockGeo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const d =
      1 +
      fbm(x * 1.7 + 4, y * 1.7, z * 1.7 - 2, 4) * 0.42 +
      ridged(x * 3.1, y * 3.1, z * 3.1, 3) * 0.16;
    p.setXYZ(i, x * d, y * d * 0.82, z * d);
  }
  rockGeo.computeVertexNormals();

  const count = 46;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.sin(i * 3.3) * 0.22;
    const radius = WORLD.radius * (0.92 + Math.sin(i * 1.7) * 0.12);
    const x = Math.cos(a) * radius;
    const z = Math.sin(a) * radius;
    const baseY = terrainHeight(x, z) - 6;
    const h = 10 + ((i * 37) % 11) * 2.4;
    const rock = new THREE.Mesh(rockGeo, mat);
    rock.position.set(x, baseY + h * 0.35, z);
    rock.scale.set(9 + ((i * 13) % 7) * 2.2, h, 9 + ((i * 19) % 9) * 1.9);
    rock.rotation.set(i * 0.7, i * 1.31, Math.sin(i) * 0.35);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  // A couple of tall natural spires climbing toward the roof for scale.
  const spires = [
    [40, -70, 46],
    [-84, 46, 38],
    [96, 62, 52],
  ];
  for (const [x, z, h] of spires) {
    const baseY = terrainHeight(x, z) - 4;
    const spire = new THREE.Mesh(rockGeo, mat);
    spire.position.set(x, baseY + h * 0.5, z);
    spire.scale.set(6.5, h * 0.6, 6.5);
    spire.rotation.set(0.2, x, 0.1);
    spire.castShadow = true;
    spire.receiveShadow = true;
    group.add(spire);
  }

  group.name = "rim-rocks";
  return group;
}

export function createWorld(scene) {
  const terrain = buildTerrain();
  scene.add(terrain);
  const rocks = buildRimRocks();
  scene.add(rocks);

  const materials = [terrain.material];

  return {
    terrain,
    rocks,
    materials,
    update(t) {
      for (const m of materials) {
        const sh = m.userData?.shader;
        if (sh) sh.uniforms.uTime.value = t;
      }
    },
  };
}
