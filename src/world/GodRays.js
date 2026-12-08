import * as THREE from "three";
import { NOISE } from "../core/glsl.js";
import { WORLD } from "./World.js";
import { makeRng } from "../core/noise.js";

// Volumetric shafts: additive cones/planes hanging from the water roof.
// Each ray is a tall, slightly flared quad billboard that always faces the
// camera around the vertical axis, with a soft animated falloff.
export function createGodRays(scene, count = 22) {
  const rand = makeRng(2024);
  const group = new THREE.Group();
  group.name = "god-rays";

  const geo = new THREE.PlaneGeometry(1, 1, 1, 12);
  geo.translate(0, -0.5, 0); // pivot at top

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0xbfe8e4) },
      uIntensity: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vDepthFade;
      void main(){
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vec4 mv = viewMatrix * wp;
        vDepthFade = smoothstep(260.0, 40.0, -mv.z);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vDepthFade;
      ${NOISE}
      void main(){
        // vUv.y: 1 at the surface, 0 at the bottom of the shaft.
        float y = vUv.y;
        // Soft horizontal falloff (bell across the ray's width).
        float x = abs(vUv.x - 0.5) * 2.0;
        float across = pow(1.0 - clamp(x, 0.0, 1.0), 2.2);

        // Fade out at both ends of the ray.
        float endFade = smoothstep(0.0, 0.42, y) * smoothstep(1.0, 0.82, y);

        // Animated dust motes / ripples inside the shaft.
        float t = uTime;
        float grain = vnoise(vec3(vUv * vec2(6.0, 3.0), t * 0.25));
        grain = mix(1.0, grain * 1.9, 0.55);

        // Slow pulse so beams breathe.
        float breathe = 0.72 + 0.28 * sin(t * 0.35 + vWorldPos.x * 0.03 + vWorldPos.z * 0.02);

        float a = across * endFade * grain * breathe * vDepthFade * uIntensity;
        vec3 col = uColor * a;
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const rays = [];
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(geo, mat.clone());
    // Spread over the basin, clustered toward the center where the roof is bright.
    const a = rand() * Math.PI * 2;
    const r = Math.pow(rand(), 0.75) * WORLD.radius * 0.82;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const width = 9 + rand() * 34;
    const height = WORLD.roofY - (-30) + rand() * 20;
    m.position.set(x, WORLD.roofY + 3, z);
    m.scale.set(width, height, 1);
    m.rotation.y = rand() * Math.PI;
    m.userData = {
      baseWidth: width,
      baseY: WORLD.roofY + 3,
      phase: rand() * Math.PI * 2,
      speed: 0.15 + rand() * 0.25,
      sway: 4 + rand() * 10,
    };
    m.renderOrder = 2;
    m.frustumCulled = false;
    group.add(m);
    rays.push(m);
  }

  scene.add(group);

  return {
    group,
    materials: rays.map((r) => r.material),
    update(t, camera) {
      for (const m of rays) {
        m.material.uniforms.uTime.value = t;
        // Billboard around Y toward the camera.
        const dx = camera.position.x - m.position.x;
        const dz = camera.position.z - m.position.z;
        m.rotation.y = Math.atan2(dx, dz);
        // Slow lateral sway with breathing width.
        const u = m.userData;
        const s = 0.85 + Math.sin(t * u.speed + u.phase) * 0.22;
        m.scale.x = u.baseWidth * s;
        // Keep the top pinned and let the bottom wander a touch.
        m.position.y = u.baseY + Math.sin(t * u.speed * 1.6 + u.phase) * 1.2;
      }
    },
  };
}

// Suspended particulate ("marine snow") that gives the air its volume.
export function createMarineSnow(scene, count = 5200) {
  const rand = makeRng(99);
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count * 4);
  const sizes = new Float32Array(count);

  const R = WORLD.radius * 1.15;
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2;
    const r = Math.pow(rand(), 0.6) * R;
    positions[i * 3] = Math.cos(a) * r;
    positions[i * 3 + 1] = -32 + rand() * (WORLD.roofY + 26);
    positions[i * 3 + 2] = Math.sin(a) * r;
    seeds[i * 4] = rand() * 100;
    seeds[i * 4 + 1] = rand();
    seeds[i * 4 + 2] = rand();
    seeds[i * 4 + 3] = rand();
    sizes[i] = 0.5 + Math.pow(rand(), 3) * 3.4;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 4));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uColor: { value: new THREE.Color(0xcfe8e4) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPixelRatio;
      attribute vec4 aSeed;
      attribute float aSize;
      varying float vAlpha;
      varying float vSeed;
      void main(){
        vec3 p = position;
        float t = uTime;
        // Slow sinking + gentle current drift; particles wrap in Y.
        float span = 100.0;
        p.y = mod(p.y + 32.0 - t * (0.25 + aSeed.y * 0.5), span) - 32.0;
        p.x += sin(t * 0.21 + aSeed.x) * 2.2 + t * 0.14 * (aSeed.z - 0.5);
        p.z += cos(t * 0.18 + aSeed.x * 1.7) * 2.2;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        float dist = -mv.z;
        gl_Position = projectionMatrix * mv;

        float sz = aSize * (140.0 / max(dist, 1.0));
        gl_PointSize = clamp(sz * uPixelRatio, 0.6, 26.0);
        // Fade very close and very far particles.
        vAlpha = smoothstep(1.0, 6.0, dist) * smoothstep(220.0, 60.0, dist);
        vAlpha *= 0.25 + aSeed.w * 0.6;
        vSeed = aSeed.x;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uColor;
      varying float vAlpha;
      varying float vSeed;
      void main(){
        vec2 d = gl_PointCoord - 0.5;
        float r = length(d);
        float a = smoothstep(0.5, 0.05, r);
        a *= vAlpha;
        vec3 col = uColor * (0.7 + 0.3 * sin(vSeed * 10.0));
        gl_FragColor = vec4(col * a, a * 0.55);
      }
    `,
  });

  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.name = "marine-snow";
  scene.add(pts);

  return {
    points: pts,
    update(t, pixelRatio) {
      mat.uniforms.uTime.value = t;
      mat.uniforms.uPixelRatio.value = pixelRatio;
    },
  };
}
