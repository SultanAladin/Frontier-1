import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

// ---------------------------------------------------------------------------
// Post chain. The scene renders LINEAR HDR into a half-float target, blooms
// through a mip pyramid, then goes through a hand-written grade:
//   exposure → ACES → saturation → lift/gamma/gain → aberration → vignette
//   → grain → sRGB.
// Everything that makes the reference art sing (glowing god rays, the Snell
// window, bioluminescent coral) depends on this being HDR, not clamped.
// ---------------------------------------------------------------------------

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uExposure: { value: 1.40 },
    uTime: { value: 0 },
    uSaturation: { value: 1.50 },
    uContrast: { value: 1.12 },
    uLift: { value: new THREE.Color(0.018, 0.026, 0.044) },
    uGain: { value: new THREE.Color(1.02, 1.0, 1.03) },
    uVignette: { value: 0.34 },
    uGrain: { value: 0.014 },
    uAberration: { value: 0.0016 },
    uBloomMix: { value: 1.0 },
    uResolution: { value: new THREE.Vector2(1, 1) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform float uExposure, uTime, uSaturation, uContrast, uVignette, uGrain, uAberration;
    uniform vec3 uLift, uGain;
    uniform vec2 uResolution;
    varying vec2 vUv;

    vec3 aces(vec3 x){
      // Stephen Hill's fit — keeps hue better than Narkowicz in the highlights
      const mat3 inM = mat3(0.59719, 0.07600, 0.02840,
                            0.35458, 0.90834, 0.13383,
                            0.04823, 0.01566, 0.83777);
      const mat3 outM = mat3( 1.60475, -0.10208, -0.00327,
                             -0.53108,  1.10813, -0.07276,
                             -0.07367, -0.00605,  1.07602);
      vec3 v = inM * x;
      vec3 a = v * (v + 0.0245786) - 0.000090537;
      vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
      return clamp(outM * (a / b), 0.0, 1.0);
    }
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float luma(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }

    // -- compact FXAA (edge-aware directional blend) --------------------
    vec3 fxaa(sampler2D tex, vec2 uv, vec2 rcp){
      vec3 rgbM = texture2D(tex, uv).rgb;
      vec3 rgbNW = texture2D(tex, uv + vec2(-1.0, -1.0) * rcp).rgb;
      vec3 rgbNE = texture2D(tex, uv + vec2( 1.0, -1.0) * rcp).rgb;
      vec3 rgbSW = texture2D(tex, uv + vec2(-1.0,  1.0) * rcp).rgb;
      vec3 rgbSE = texture2D(tex, uv + vec2( 1.0,  1.0) * rcp).rgb;

      float lNW = luma(rgbNW), lNE = luma(rgbNE), lSW = luma(rgbSW), lSE = luma(rgbSE), lM = luma(rgbM);
      float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
      float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
      if (lMax - lMin < max(0.035, lMax * 0.115)) return rgbM;

      vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), ((lNW + lSW) - (lNE + lSE)));
      float dirReduce = max((lNW + lNE + lSW + lSE) * 0.03125, 0.0078125);
      float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
      dir = clamp(dir * rcpDirMin, vec2(-8.0), vec2(8.0)) * rcp;

      vec3 rgbA = 0.5 * (texture2D(tex, uv + dir * (1.0 / 3.0 - 0.5)).rgb
                       + texture2D(tex, uv + dir * (2.0 / 3.0 - 0.5)).rgb);
      vec3 rgbB = rgbA * 0.5 + 0.25 * (texture2D(tex, uv + dir * -0.5).rgb
                                     + texture2D(tex, uv + dir *  0.5).rgb);
      float lB = luma(rgbB);
      return (lB < lMin || lB > lMax) ? rgbA : rgbB;
    }
    vec3 toSRGB(vec3 c){
      c = clamp(c, 0.0, 1.0);
      return mix(c * 12.92, 1.055 * pow(c, vec3(1.0/2.4)) - 0.055, step(vec3(0.0031308), c));
    }

    void main(){
      vec2 uv = vUv;
      vec2 dir = uv - 0.5;
      float r2 = dot(dir, dir);

      vec2 rcp = 1.0 / uResolution;

      // --- anti-alias first, then split the channels for aberration ------
      vec3 mid = fxaa(tDiffuse, uv, rcp);
      vec2 off = dir * uAberration * (0.35 + r2 * 3.0);
      vec3 col;
      col.r = texture2D(tDiffuse, uv + off + rcp * 0.5).r;
      col.g = mid.g;
      col.b = texture2D(tDiffuse, uv - off - rcp * 0.5).b;
      col = mix(col, mid, 0.55);

      // --- exposure & filmic tonemap ------------------------------------
      col *= uExposure;
      col = aces(col);

      // --- saturation & contrast (around a pivot) -----------------------
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(lum), col, uSaturation);
      col = (col - 0.5) * uContrast + 0.5;

      // --- lift / gain: cool the shadows, keep highlights neutral -------
      col = col * uGain + uLift * (1.0 - smoothstep(0.0, 0.45, lum));

      // --- vignette ------------------------------------------------------
      float vig = smoothstep(0.95, 0.22, r2 * 2.2);
      col *= mix(1.0, vig, uVignette);

      // --- grain: fine, animated, luminance-weighted ---------------------
      float g = hash(uv * uResolution + fract(uTime) * 173.0) - 0.5;
      // grain sits in the midtones only — never on sand highlights
      float grainMask = smoothstep(0.0, 0.18, lum) * (1.0 - smoothstep(0.55, 0.95, lum));
      col += g * uGrain * grainMask;

      // --- final sRGB ----------------------------------------------------
      col = toSRGB(clamp(col, 0.0, 1.0));

      // subtle scanline-free dither so gradients never band
      col += (hash(uv * uResolution * 0.5) - 0.5) / 255.0;
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export class Post {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    // The reef is thousands of tiny instanced shells and fronds, so edges are
    // everywhere. MSAA on a half-float target is prohibitively expensive on
    // integrated/local GPUs, so anti-aliasing is done post-hoc with FXAA in
    // the grade pass below (see `merge`). Same result, a fraction of the cost.
    const rt = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      depthBuffer: true,
      stencilBuffer: false,
      colorSpace: THREE.LinearSRGBColorSpace,
    });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.setPixelRatio(renderer.getPixelRatio());

    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(innerWidth, innerHeight), 0.72, 0.75, 0.80
    );
    this.composer.addPass(this.bloom);

    this.grade = new ShaderPass(GradeShader);
    this.grade.renderToScreen = true;
    this.composer.addPass(this.grade);

    this.enabled = true;
  }

  setSize(w, h) {
    this.composer.setSize(w, h);
    this.grade.uniforms.uResolution.value.set(w, h);
  }

  setQuality(tier) {
    // bloom gets cheaper on low tiers
    this.bloom.enabled = tier >= 1;
    this.grade.uniforms.uGrain.value = tier >= 2 ? 0.028 : 0.016;
  }

  render(dt) {
    this.grade.uniforms.uTime.value += dt;
    this.composer.render(dt);
  }
}

export { GradeShader };
