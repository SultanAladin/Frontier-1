import * as THREE from "three";
import { WORLD } from "./World.js";
import { NOISE, CAUSTICS } from "../core/glsl.js";

// The inverted sea. A huge circular dome-shaped surface above the arena,
// seen from underneath: total internal reflection, bright patches where light
// punches through, slow swell, and a thin "meniscus" where it meets the rim.
export function createWaterRoof(scene, renderer) {
  const R = 820;
  const geo = new THREE.PlaneGeometry(R * 2, R * 2, 160, 160);
  geo.rotateX(Math.PI / 2); // faces down toward the viewer

  // Slight dish so the surface curves away at the edges (feels like a dome of sea).
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z) / R;
    // Curve the sea upward at the rim so the ocean wraps over the horizon.
    pos.setY(i, Math.pow(r, 2.6) * 130);
  }
  geo.computeVertexNormals();

  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uColorShallow: { value: new THREE.Color(0x9fe6e2) },
      uColorDeep: { value: new THREE.Color(0x0a3a44) },
      uLightColor: { value: new THREE.Color(0xd8fff6) },
      uRoofY: { value: WORLD.roofY },
      uRadius: { value: R },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWPos;
      varying float vWave;
      varying vec2 vUvR;

      // Fade displacement out at the edges so the plane doesn't crack.
      float edgeFade(vec2 xz){
        float r = length(xz) / 820.0;
        return 1.0 - smoothstep(0.55, 0.98, r);
      }
      void main(){
        vec3 p = position;
        vec2 xz = p.xz;
        float fade = edgeFade(xz);
        float t = uTime;

        // Three overlapping directional swells.
        float w1 = sin(dot(xz, vec2(0.045, 0.062)) + t * 0.42) * 2.6;
        float w2 = sin(dot(xz, vec2(-0.081, 0.037)) + t * 0.61) * 1.5;
        float w3 = sin(dot(xz, vec2(0.021, -0.093)) + t * 0.33) * 1.9;
        // Choppy ripples, scaled by height for a rolling horizon.
        float ripple =
          sin(xz.x * 0.34 + t * 1.4) * cos(xz.y * 0.29 - t * 1.1) * 0.55 +
          sin(xz.x * 0.71 - t * 1.9) * cos(xz.y * 0.66 + t * 1.6) * 0.22;

        float h = (w1 + w2 + w3) * fade + ripple * fade;
        // The plane points down; positive Y pushes it up (closer to us) => shallower water look.
        p.y += h;
        vWave = h;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWPos = wp.xyz;
        vUvR = xz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform vec3 uColorShallow;
      uniform vec3 uColorDeep;
      uniform vec3 uLightColor;
      uniform float uRadius;
      varying vec3 vWPos;
      varying float vWave;
      varying vec2 vUvR;
      ${NOISE}
      ${CAUSTICS}

      void main(){
        vec2 p = vWPos.xz;
        float r = length(p) / uRadius;

        // --- Snell's window: concentric bright rings where light refracts through ---
        vec2 warp = vec2(
          fbm3(vec3(p * 0.018, uTime * 0.05)),
          fbm3(vec3(p * 0.018 + 9.2, uTime * 0.05))
        ) - 0.5;

        float rings = sin(length(p * 0.052 + warp * 6.0) * 9.0 - uTime * 0.5);
        float snell = smoothstep(0.1, 0.95, rings * 0.5 + 0.5);
        snell *= smoothstep(0.15, 1.0, 1.0 - r);
        snell *= 0.35 + 0.65 * smoothstep(-4.0, 5.0, vWave);

        // --- Total internal reflection: dark mirror patches between the windows ---
        float tir = fbm3(vec3(p * 0.035 + warp * 2.0, uTime * 0.04));
        tir = smoothstep(0.42, 0.72, tir);

        // --- Caustic web crawling across the underside ---
        float c = caustics(p * 0.011 + warp * 0.01, uTime * 0.28);
        float c2 = caustics(p * 0.0071 - 3.1, uTime * 0.17);

        // --- Base tint: shallow teal near the middle, ink at the edges ---
        vec3 col = mix(uColorDeep, uColorShallow, smoothstep(1.0, 0.28, r) * 0.7);
        col = mix(col, uColorDeep * 0.5, tir * 0.55);

        // --- Light shafts piercing the surface ---
        float shaft = fbm3(vec3(p * 0.06, uTime * 0.12));
        shaft = pow(smoothstep(0.5, 0.9, shaft), 2.0);

        vec3 light = uLightColor;
        float lum = 0.0;
        lum += snell * 0.75;
        lum += (c * 0.8 + c2 * 0.6) * 0.55;
        lum += shaft * 0.5;
        lum += 0.06;
        col += light * lum;

        // Fresnel-ish rim brightening at grazing angles from the viewer.
        vec3 V = normalize(cameraPosition - vWPos);
        float fres = pow(1.0 - abs(V.y), 2.0);
        col += uLightColor * fres * 0.35;

        // Distance haze toward the horizon ring so the seam disappears.
        float horizon = smoothstep(0.72, 1.0, r);
        col = mix(col, uColorDeep * 0.85, horizon);

        float alpha = clamp(lum * 0.9 + 0.22, 0.0, 1.0);
        alpha *= smoothstep(1.0, 0.9, r);

        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = WORLD.roofY;
  mesh.renderOrder = -5;
  mesh.frustumCulled = false;
  mesh.name = "water-roof";
  scene.add(mesh);

  return {
    mesh,
    update(t) {
      mat.uniforms.uTime.value = t;
    },
  };
}
