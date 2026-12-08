import * as THREE from "three";
import { NOISE } from "../core/glsl.js";

// Material for the big individual creatures (sharks, whales, rays, eels).
// Same lighting language as the fish, but adds skin patterning and a
// body-wave that reads as a tail stroke from a distance.
export function makeCreatureMaterial({
  fog,
  lightDir,
  dorsal = 0x2a4550,
  ventral = 0xdfeae6,
  pattern = "none",
  patternColor = 0xb9d9d4,
  waveAmp = 0.25,
  waveFreq = 5.0,
  emissive = 0x000000,
  emissiveStrength = 0,
  rough = 0.6,
  doubleSide = false,
}) {
  return new THREE.ShaderMaterial({
    side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: {
      uTime: { value: 0 },
      uLightDir: { value: lightDir.clone() },
      uDorsal: { value: new THREE.Color(dorsal) },
      uVentral: { value: new THREE.Color(ventral) },
      uPatternColor: { value: new THREE.Color(patternColor) },
      uEmissive: { value: new THREE.Color(emissive) },
      uEmissiveStrength: { value: emissiveStrength },
      uPatternMode: { value: pattern === "spots" ? 1 : pattern === "stripes" ? 2 : 0 },
      uWaveAmp: { value: waveAmp },
      uWaveFreq: { value: waveFreq },
      uFogColor: { value: fog.color },
      uFogColorDeep: { value: fog.colorDeep },
      uFogDensity: { value: fog.density },
      uRough: { value: rough },
      uWound: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uWaveAmp;
      uniform float uWaveFreq;
      attribute float bodyT;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying float vBodyT;
      varying float vDepthShade;

      void main(){
        float tailW = pow(1.0 - clamp(bodyT, 0.0, 1.0), 1.8);
        float ang = uTime * 1.55 - bodyT * uWaveFreq;
        float lateral = sin(ang) * uWaveAmp * tailW;
        float pitch = cos(ang * 0.5) * uWaveAmp * 0.25 * tailW;

        vec3 p = position;
        p.x += lateral;
        p.y += pitch;

        vec4 wp4 = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp4.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vBodyT = bodyT;
        vDepthShade = clamp((wp4.y + 40.0) / 90.0, 0.0, 1.0);
        gl_Position = projectionMatrix * viewMatrix * wp4;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uLightDir;
      uniform vec3 uDorsal;
      uniform vec3 uVentral;
      uniform vec3 uPatternColor;
      uniform vec3 uEmissive;
      uniform float uEmissiveStrength;
      uniform float uPatternMode;
      uniform float uTime;
      uniform vec3 uFogColor;
      uniform vec3 uFogColorDeep;
      uniform float uFogDensity;
      uniform float uRough;
      uniform float uWound;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying float vBodyT;
      varying float vDepthShade;
      ${NOISE}

      void main(){
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uLightDir);
        float up = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);

        // Countershading: dark back, pale belly, mottled waterline.
        float line = smoothstep(0.38, 0.62, up + vnoise(vWorldPos * 0.55) * 0.16 - 0.08);
        vec3 base = mix(uVentral, uDorsal, line);

        // Patterns
        if (uPatternMode > 1.5) {
          // Whale-shark style stripes / bars.
          float bars = sin(vBodyT * 42.0 + sin(vWorldPos.x * 0.8) * 0.6);
          float mask = smoothstep(0.55, 0.9, bars) * smoothstep(0.35, 0.75, up);
          base = mix(base, uPatternColor, mask * 0.5);
        } else if (uPatternMode > 0.5) {
          // Spots clustered on the back.
          vec3 sp = vWorldPos * 0.75;
          float n = vnoise(sp) * 0.6 + vnoise(sp * 2.3) * 0.4;
          float spots = smoothstep(0.66, 0.78, n) * smoothstep(0.4, 0.8, up);
          base = mix(base, uPatternColor, spots * 0.85);
          float grid = smoothstep(0.75, 0.9, vnoise(sp * 6.0)) * smoothstep(0.5, 0.9, up);
          base = mix(base, uPatternColor * 0.7, grid * 0.4);
        }

        // Skin grain.
        base *= 0.88 + vnoise(vWorldPos * 3.5) * 0.28;

        // Wrapped diffuse + a soft rim from the surface light.
        float ndl = dot(N, L);
        float wrap = clamp((ndl + 0.6) / 1.6, 0.0, 1.0);
        float shade = 0.2 + wrap * 0.95;
        float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
        vec3 spec = vec3(0.85, 1.0, 1.0) * pow(max(dot(reflect(-L, N), V), 0.0), mix(90.0, 18.0, uRough)) * (1.4 - uRough);

        vec3 col = base * shade;
        col += vec3(0.4, 0.8, 0.85) * fres * 0.5;
        col += spec;
        col += uEmissive * uEmissiveStrength;
        col *= mix(0.55, 1.0, vDepthShade);

        // Battle scars / barnacle wounds, only when uWound > 0.
        if (uWound > 0.01) {
          float w = smoothstep(0.72, 0.8, vnoise(vWorldPos * 4.0));
          col = mix(col, vec3(0.65, 0.45, 0.4), w * uWound);
        }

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
