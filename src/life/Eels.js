import * as THREE from "three";
import { terrainHeight, WORLD } from "../world/World.js";
import { makeRng } from "../core/noise.js";
import { makeFishGeometry } from "./GeometryFactory.js";
import { NOISE } from "../core/glsl.js";

const FOG = {
  color: new THREE.Color(0x1d6c72),
  colorDeep: new THREE.Color(0x03181d),
  density: 0.0085,
};
const LIGHT = new THREE.Vector3(0.28, 1.0, 0.12).normalize();

// An electric eel: long ribbon body, bioluminescent dorsal line, and arcs
// of electricity that crackle between points along its body.
function makeEelMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uLightDir: { value: LIGHT.clone() },
      uBody: { value: new THREE.Color(0x1a2630) },
      uBelly: { value: new THREE.Color(0x5e7a78) },
      uGlow: { value: new THREE.Color(0x74e8ff) },
      uCharge: { value: 0.5 },
      uFogColor: { value: FOG.color },
      uFogColorDeep: { value: FOG.colorDeep },
      uFogDensity: { value: FOG.density },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      attribute float bodyT;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying float vBodyT;
      varying float vDepth;

      void main(){
        // Serpentine undulation: vertical sine down the body.
        float w = sin(uTime * 2.1 - bodyT * 11.0);
        float w2 = sin(uTime * 1.3 - bodyT * 7.0 + 1.7);
        vec3 p = position;
        float tailW = pow(1.0 - clamp(bodyT, 0.0, 1.0), 1.6);
        p.y += w * 0.42 * tailW;
        p.x += w2 * 0.2 * tailW;

        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vBodyT = bodyT;
        vDepth = clamp((wp.y + 40.0) / 90.0, 0.0, 1.0);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform vec3 uBody;
      uniform vec3 uBelly;
      uniform vec3 uGlow;
      uniform float uCharge;
      uniform vec3 uLightDir;
      uniform vec3 uFogColor;
      uniform vec3 uFogColorDeep;
      uniform float uFogDensity;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying float vBodyT;
      varying float vDepth;
      ${NOISE}

      void main(){
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uLightDir);
        float up = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);

        vec3 col = mix(uBody, uBelly, smoothstep(0.55, 0.9, up) * 0.35);
        col *= 0.35 + clamp(dot(N, L) * 0.6 + 0.5, 0.0, 1.0) * 0.7;
        col *= 0.9 + vnoise(vWorldPos * 6.0) * 0.25;

        // Lateral glowing stripe running the length of the body.
        float side = smoothstep(0.62, 0.9, abs(N.x)) * smoothstep(0.15, 0.85, vBodyT);
        // Pulsing bioluminescent bands (ladder pattern).
        float bands = sin(vBodyT * 70.0 - uTime * 6.0) * 0.5 + 0.5;
        bands = smoothstep(0.4, 0.95, bands);
        float glow = side * (0.35 + bands * 0.9) * uCharge;

        // Charge crawling along the spine.
        float pulse = smoothstep(0.85, 1.0, sin(vBodyT * 5.0 - uTime * 2.2) * 0.5 + 0.5);
        glow += pulse * 0.5 * uCharge;

        col += uGlow * glow * 2.2;
        col += uGlow * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0) * 0.3 * uCharge;

        float dist = length(cameraPosition - vWorldPos);
        float f = 1.0 - exp(-dist * uFogDensity);
        vec3 fc = mix(uFogColorDeep, uFogColor, vDepth);
        col = mix(col, fc, clamp(f, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

// Lightning-ish arc geometry rebuilt each frame.
class Arc {
  constructor(scene, color = 0x9fe8ff) {
    this.segments = 14;
    this.positions = new Float32Array(this.segments * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.positions, 3));
    this.geo = geo;
    this.mat = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.line = new THREE.Line(geo, this.mat);
    this.line.frustumCulled = false;
    scene.add(this.line);
    this.life = 0;
    this.period = 1.5 + Math.random() * 2.5;
    this.timer = Math.random() * this.period;
  }

  rebuild(from, to, jitter) {
    const p = this.positions;
    for (let i = 0; i < this.segments; i++) {
      const t = i / (this.segments - 1);
      const x = from.x + (to.x - from.x) * t;
      const y = from.y + (to.y - from.y) * t;
      const z = from.z + (to.z - from.z) * t;
      const env = Math.sin(t * Math.PI) * jitter;
      p[i * 3] = x + (Math.random() - 0.5) * env;
      p[i * 3 + 1] = y + (Math.random() - 0.5) * env;
      p[i * 3 + 2] = z + (Math.random() - 0.5) * env;
    }
    this.geo.attributes.position.needsUpdate = true;
  }

  update(dt, from, to) {
    this.timer += dt;
    if (this.timer > this.period) {
      this.timer = 0;
      this.life = 0.16 + Math.random() * 0.14;
      this.rebuild(from, to, 2.6);
    }
    if (this.life > 0) {
      this.life -= dt;
      // Crankle: re-jitter while live so it reads as a moving arc.
      this.rebuild(from, to, 2.6);
      this.mat.opacity = Math.min(1, this.life * 6) * 0.9;
    } else {
      this.mat.opacity = 0;
    }
  }
}

export function createEels(scene) {
  const rand = makeRng(31337);
  const group = new THREE.Group();
  group.name = "electric-eels";
  scene.add(group);

  const eelGeo = makeFishGeometry({ length: 5.4, height: 0.42, width: 0.26, kind: "eelLike" });
  const mat = makeEelMaterial();
  const eels = [];
  const arcs = [];

  // Point light pool — only a few real lights for performance.
  const eelLights = [];
  for (let i = 0; i < 6; i++) {
    const light = new THREE.PointLight(0x6fdcff, 0, 46, 2);
    light.visible = false;
    scene.add(light);
    eelLights.push(light);
  }

  const N = 11;
  for (let i = 0; i < N; i++) {
    const mesh = new THREE.Mesh(eelGeo, mat);
    const a = (i / N) * Math.PI * 2;
    const r = 24 + rand() * 95;
    const home = new THREE.Vector3(
      Math.cos(a) * r,
      -6 + rand() * 24,
      Math.sin(a) * r
    );
    group.add(mesh);
    const arc = new Arc(scene);
    arcs.push(arc);
    eels.push({
      mesh,
      home,
      phase: rand() * 100,
      speed: 1.4 + rand() * 0.9,
      arc,
      arcTimer: rand() * 2,
      light: eelLights[i % eelLights.length],
      charge: 0.4 + rand() * 0.6,
    });
  }

  const head = new THREE.Vector3();
  const tail = new THREE.Vector3();
  const tmpA = new THREE.Vector3();

  return {
    group,
    eels,
    update(dt, t) {
      mat.uniforms.uTime.value = t;
      mat.uniforms.uCharge.value = 0.7 + Math.sin(t * 1.4) * 0.3;

      for (let i = 0; i < eels.length; i++) {
        const e = eels[i];
        // Drift on a lissajous around home.
        const p = e.mesh.position;
        p.set(
          e.home.x + Math.sin(t * 0.21 + e.phase) * 16,
          e.home.y + Math.sin(t * 0.33 + e.phase * 1.7) * 7.5,
          e.home.z + Math.cos(t * 0.18 + e.phase * 0.6) * 16
        );
        // Avoid burying in the floor.
        const gy = terrainHeight(p.x, p.z) + 2.2;
        if (p.y < gy) p.y = gy;

        // Face direction of travel.
        tmpA.set(
          e.home.x + Math.sin((t + 0.15) * 0.21 + e.phase) * 16,
          e.home.y + Math.sin((t + 0.15) * 0.33 + e.phase * 1.7) * 7.5,
          e.home.z + Math.cos((t + 0.15) * 0.18 + e.phase * 0.6) * 16
        );
        e.mesh.lookAt(tmpA.x, tmpA.y, tmpA.z);
        e.mesh.rotation.z = Math.sin(t * 0.9 + e.phase) * 0.28;

        // Electrical discharge between head and mid-body.
        head.copy(p).addScaledVector(tmpA.sub(p).normalize(), 2.4);
        tail.copy(p).addScaledVector(
          new THREE.Vector3(Math.sin(t * 3 + e.phase), Math.cos(t * 2.4 + e.phase), Math.cos(t * 3.2 + e.phase))
            .normalize(),
          3.6
        );
        e.arc.update(dt, head, tail);

        // Spark light follows the arc, only during discharge.
        if (e.arc.mat.opacity > 0.03) {
          e.light.position.copy(head);
          e.light.intensity = e.arc.mat.opacity * 26 * e.charge;
          e.light.visible = true;
        } else {
          e.light.intensity *= 0.82;
          if (e.light.intensity < 0.2) e.light.visible = false;
        }
      }
    },
  };
}
