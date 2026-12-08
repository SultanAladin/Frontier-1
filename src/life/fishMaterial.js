import * as THREE from "three";
import { NOISE } from "../core/glsl.js";

// Shared fish material: hand-rolled lighting (key light from the roof),
// subsurface rim, body wave for tail motion, and distance fog.
export function makeFishMaterial({ fog, lightDir, colorA, colorB, emissive = 0x000000, sss = 0.55, scale = 1 }) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uLightDir: { value: lightDir.clone() },
      uColorA: { value: new THREE.Color(colorA) },
      uColorB: { value: new THREE.Color(colorB) },
      uEmissive: { value: new THREE.Color(emissive) },
      uSss: { value: sss },
      uFogColor: { value: fog.color },
      uFogColorDeep: { value: fog.colorDeep },
      uFogDensity: { value: fog.density },
      uWaveAmp: { value: 0.55 },
      uWaveFreq: { value: 9.0 },
    },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uWaveAmp;
      uniform float uWaveFreq;
      attribute float bodyT;
      attribute vec3 aOffset;
      attribute vec3 aAxisFwd;   // forward (-Z-ish) in instance space
      attribute vec3 aAxisUp;
      attribute vec2 aMeta;      // x: phase, y: speed factor
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying float vBodyT;
      varying float vDepthShade;

      void main(){
        // Local swim wave: head (bodyT=1) holds steady, tail whips.
        float tailW = pow(1.0 - clamp(bodyT, 0.0, 1.0), 2.0);
        float phase = aMeta.x;
        float spd = aMeta.y;
        float t = uTime * (2.6 + spd * 2.4);
        float lateral = sin(t - bodyT * uWaveFreq + phase) * uWaveAmp * tailW;
        float droop = cos(t * 0.7 - bodyT * 4.0 + phase) * 0.06 * tailW;

        vec3 localPos = position + vec3(lateral, droop, 0.0);

        // Build instance basis (forward, up, right).
        vec3 F = normalize(aAxisFwd);
        vec3 Uc = aAxisUp - F * dot(aAxisUp, F);
        vec3 U = length(Uc) > 0.001 ? normalize(Uc) : normalize(cross(F, vec3(0.0, 0.0, 1.0)));
        vec3 R = normalize(cross(F, U));
        // Geometry points down +Z, so map local +Z to F.
        vec3 wpos = aOffset + R * localPos.x + U * localPos.y + F * localPos.z;

        // Normals: cheap approximation, rotate the local normal into world.
        vNormalW = normalize(R * normal.x + U * normal.y + F * normal.z);
        vWorldPos = wpos;
        vBodyT = bodyT;
        vDepthShade = clamp((wpos.y + 40.0) / 90.0, 0.0, 1.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(wpos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uLightDir;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform vec3 uEmissive;
      uniform float uSss;
      uniform vec3 uFogColor;
      uniform vec3 uFogColorDeep;
      uniform float uFogDensity;
      uniform float uTime;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying float vBodyT;
      varying float vDepthShade;
      ${NOISE}

      void main(){
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uLightDir);

        // Back/side gradient along the body: darker spine, pale belly.
        float dorsal = clamp(N.y, 0.0, 1.0);
        float belly = clamp(-N.y, 0.0, 1.0);
        vec3 base = mix(uColorB, uColorA, smoothstep(0.1, 0.9, dorsal));
        base = mix(base, vec3(0.85, 0.93, 0.93), belly * 0.55);

        // Wrapped diffuse from the surface light above.
        float ndl = dot(N, L);
        float wrap = clamp((ndl + 0.55) / 1.55, 0.0, 1.0);
        float shade = 0.16 + wrap * 0.9;

        // Subsurface: light bleeding through thin fins.
        float sss = pow(clamp(dot(N, -L) * 0.5 + 0.5, 0.0, 1.0), 2.0) * uSss;
        // Fins (low bodyT) glow a bit more.
        sss *= mix(1.6, 0.5, clamp(vBodyT, 0.0, 1.0));

        float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
        vec3 spec = vec3(0.9, 1.0, 1.0) * pow(max(dot(reflect(-L, N), V), 0.0), 42.0) * 1.3;

        // Iridescent shift on flanks (common in reef fish).
        float irid = sin(vBodyT * 9.0 + N.x * 5.0 + uTime * 0.3) * 0.5 + 0.5;
        vec3 iridCol = mix(vec3(0.35, 0.85, 0.95), vec3(0.85, 0.55, 0.95), irid);

        vec3 col = base * shade;
        col += iridCol * fres * 0.5;
        col += vec3(0.45, 0.95, 0.85) * sss * 0.6;
        col += spec;
        col += uEmissive;

        // Depth tint.
        col *= mix(0.55, 1.0, vDepthShade);

        // Fog.
        float dist = length(cameraPosition - vWorldPos);
        float f = 1.0 - exp(-dist * uFogDensity);
        vec3 fc = mix(uFogColorDeep, uFogColor, vDepthShade);
        col = mix(col, fc, clamp(f, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

// Instanced fish mesh wrapper that keeps per-instance orientation attributes.
export class FishSchool {
  constructor(geometry, material, count, scene, { castShadow = false } = {}) {
    this.count = count;
    const base = geometry.clone();
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index;
    for (const [name, attr] of Object.entries(base.attributes)) {
      geo.setAttribute(name, attr);
    }
    geo.instanceCount = count;
    this.aOffset = new Float32Array(count * 3);
    this.aAxisFwd = new Float32Array(count * 3);
    this.aAxisUp = new Float32Array(count * 3);
    this.aMeta = new Float32Array(count * 2);

    this.offsetAttr = new THREE.InstancedBufferAttribute(this.aOffset, 3);
    this.fwdAttr = new THREE.InstancedBufferAttribute(this.aAxisFwd, 3);
    this.upAttr = new THREE.InstancedBufferAttribute(this.aAxisUp, 3);
    this.metaAttr = new THREE.InstancedBufferAttribute(this.aMeta, 2);

    geo.setAttribute("aOffset", this.offsetAttr);
    geo.setAttribute("aAxisFwd", this.fwdAttr);
    geo.setAttribute("aAxisUp", this.upAttr);
    geo.setAttribute("aMeta", this.metaAttr);

    this.mesh = new THREE.Mesh(geo, material);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = castShadow;
    scene.add(this.mesh);
    this.geometry = geo;
    this.material = material;
  }

  setInstance(i, pos, fwd, up, phase, speed) {
    const i3 = i * 3;
    this.aOffset[i3] = pos.x;
    this.aOffset[i3 + 1] = pos.y;
    this.aOffset[i3 + 2] = pos.z;
    this.aAxisFwd[i3] = fwd.x;
    this.aAxisFwd[i3 + 1] = fwd.y;
    this.aAxisFwd[i3 + 2] = fwd.z;
    this.aAxisUp[i3] = up.x;
    this.aAxisUp[i3 + 1] = up.y;
    this.aAxisUp[i3 + 2] = up.z;
    this.aMeta[i * 2] = phase;
    this.aMeta[i * 2 + 1] = speed;
  }

  commit() {
    this.offsetAttr.needsUpdate = true;
    this.fwdAttr.needsUpdate = true;
    this.upAttr.needsUpdate = true;
    this.metaAttr.needsUpdate = true;
  }
}
