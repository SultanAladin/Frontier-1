import * as THREE from "three";

// Custom post chain: scene render -> bright pass + radial blur (bloom)
// -> depth-marched god rays -> composite (bloom, rays, vignette, grain,
// chromatic edge, ACES tone map done by the renderer on the final pass).
//
// Everything is hand-written so there are no addon dependencies.

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main(){
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const NOISE_FRAG = /* glsl */ `
  float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
`;

export class PostFX {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;

    this.sceneRT = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      depthBuffer: true,
      stencilBuffer: false,
    });
    this.sceneRT.texture.colorSpace = THREE.NoColorSpace;

    this.brightRT = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
    });
    this.blurRT = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
    });
    this.blurRT2 = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
    });

    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quadGeo = new THREE.PlaneGeometry(2, 2);
    this.quad = new THREE.Mesh(this.quadGeo, null);
    this.quad.frustumCulled = false;

    // --- Bright pass ---
    this.brightMat = new THREE.ShaderMaterial({
      uniforms: {
        uTex: { value: this.sceneRT.texture },
        uThreshold: { value: 0.72 },
        uKnee: { value: 0.35 },
      },
      vertexShader: VERT,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform sampler2D uTex;
        uniform float uThreshold;
        uniform float uKnee;
        varying vec2 vUv;
        void main(){
          vec3 c = texture2D(uTex, vUv).rgb;
          float l = max(c.r, max(c.g, c.b));
          float soft = clamp(l - uThreshold + uKnee, 0.0, 2.0 * uKnee);
          soft = soft * soft / (4.0 * uKnee + 1e-4);
          float contrib = max(soft, l - uThreshold) / max(l, 1e-4);
          gl_FragColor = vec4(c * contrib, 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false,
    });

    // --- Separable blur ---
    this.blurMat = new THREE.ShaderMaterial({
      uniforms: {
        uTex: { value: null },
        uDir: { value: new THREE.Vector2(1, 0) },
        uRes: { value: new THREE.Vector2(1, 1) },
      },
      vertexShader: VERT,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform sampler2D uTex;
        uniform vec2 uDir;
        uniform vec2 uRes;
        varying vec2 vUv;
        void main(){
          vec2 px = uDir / uRes;
          vec3 sum = vec3(0.0);
          // 9-tap gaussian
          sum += texture2D(uTex, vUv - px * 4.0).rgb * 0.0162;
          sum += texture2D(uTex, vUv - px * 3.0).rgb * 0.0540;
          sum += texture2D(uTex, vUv - px * 2.0).rgb * 0.1216;
          sum += texture2D(uTex, vUv - px * 1.0).rgb * 0.1938;
          sum += texture2D(uTex, vUv).rgb * 0.2270;
          sum += texture2D(uTex, vUv + px * 1.0).rgb * 0.1938;
          sum += texture2D(uTex, vUv + px * 2.0).rgb * 0.1216;
          sum += texture2D(uTex, vUv + px * 3.0).rgb * 0.0540;
          sum += texture2D(uTex, vUv + px * 4.0).rgb * 0.0162;
          gl_FragColor = vec4(sum, 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false,
    });

    // --- God rays: march toward the brightest spot in the sky ---
    this.raysMat = new THREE.ShaderMaterial({
      uniforms: {
        uTex: { value: this.blurRT.texture },
        uTime: { value: 0 },
        uSun: { value: new THREE.Vector2(0.5, 0.92) },
        uAspect: { value: 1 },
        uIntensity: { value: 0.85 },
      },
      vertexShader: VERT,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform sampler2D uTex;
        uniform float uTime;
        uniform vec2 uSun;
        uniform float uAspect;
        uniform float uIntensity;
        varying vec2 vUv;
        ${NOISE_FRAG}
        void main(){
          vec2 uv = vUv;
          vec2 delta = (uv - uSun);
          float dist = length(delta * vec2(uAspect, 1.0));
          const int STEPS = 22;
          vec3 acc = vec3(0.0);
          float decay = 1.0;
          vec2 stepv = delta / float(STEPS) * 1.05;
          vec2 p = uv;
          // Jitter the start to hide banding.
          p -= stepv * hash12(uv * 913.7 + uTime);
          for (int i = 0; i < STEPS; i++){
            p -= stepv;
            vec3 s = texture2D(uTex, clamp(p, 0.001, 0.999)).rgb;
            // Weight samples nearer the light more heavily.
            acc += s * decay;
            decay *= 0.955;
          }
          acc /= float(STEPS);
          // Only light shafts; mask very close to the light so it doesn't blow out.
          acc *= smoothstep(0.02, 0.35, dist);
          vec3 col = acc * vec3(0.72, 0.95, 0.92) * uIntensity * 7.0;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false,
    });

    // --- Composite ---
    this.compMat = new THREE.ShaderMaterial({
      uniforms: {
        uScene: { value: this.sceneRT.texture },
        uBloom: { value: this.blurRT2.texture },
        uRays: { value: this.blurRT.texture },
        uBloomStrength: { value: 0.55 },
        uTime: { value: 0 },
        uResolution: { value: new THREE.Vector2(1, 1) },
        uVignette: { value: 0.9 },
        uGrain: { value: 0.045 },
        uExposure: { value: 1.0 },
      },
      vertexShader: VERT,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform sampler2D uScene;
        uniform sampler2D uBloom;
        uniform sampler2D uRays;
        uniform float uBloomStrength;
        uniform float uTime;
        uniform vec2 uResolution;
        uniform float uVignette;
        uniform float uGrain;
        uniform float uExposure;
        varying vec2 vUv;
        ${NOISE_FRAG}

        vec3 aces(vec3 x){
          const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
          return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
        }

        void main(){
          vec2 uv = vUv;
          // --- subtle chromatic aberration toward the edges ---
          vec2 c = uv - 0.5;
          float r2 = dot(c, c);
          vec2 off = c * r2 * 0.0075;
          vec3 scene;
          scene.r = texture2D(uScene, uv + off).r;
          scene.g = texture2D(uScene, uv).g;
          scene.b = texture2D(uScene, uv - off).b;

          vec3 bloom = texture2D(uBloom, uv).rgb;
          vec3 rays = texture2D(uRays, uv).rgb;

          vec3 col = scene;
          col += bloom * uBloomStrength;
          col += rays * 0.55;

          // --- water-column grade: cool shadows, teal mids ---
          float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
          vec3 shadowTint = vec3(0.55, 0.85, 0.95);
          col = mix(col, col * shadowTint, (1.0 - smoothstep(0.0, 0.35, lum)) * 0.6);
          col = mix(col, col * vec3(0.92, 1.03, 1.0), 0.5);

          // --- exposure + filmic tone ---
          col *= uExposure;
          col = aces(col);

          // --- vignette ---
          float vig = smoothstep(0.95, 0.25, length((uv - 0.5) * vec2(uResolution.x / uResolution.y, 1.0)) * 0.92);
          col *= mix(1.0, vig, uVignette);

          // --- fine grain + scanline-free noise dither ---
          float g = hash12(uv * uResolution + fract(uTime) * 137.0) - 0.5;
          col += g * uGrain;

          gl_FragColor = vec4(max(col, 0.0), 1.0);
          #include <colorspace_fragment>
        }
      `,
      depthTest: false,
      depthWrite: false,
    });

    this.setSize(window.innerWidth, window.innerHeight);
  }

  setSize(w, h) {
    const dpr = this.renderer.getPixelRatio();
    const pw = Math.max(1, Math.floor(w * dpr));
    const ph = Math.max(1, Math.floor(h * dpr));
    this.sceneRT.setSize(pw, ph);
    // Bloom runs at half resolution: cheaper and smoother.
    const bw = Math.max(1, Math.floor(pw / 2));
    const bh = Math.max(1, Math.floor(ph / 2));
    this.brightRT.setSize(bw, bh);
    this.blurRT.setSize(bw, bh);
    this.blurRT2.setSize(bw, bh);
    this.blurMat.uniforms.uRes.value.set(bw, bh);
    this.compMat.uniforms.uResolution.value.set(pw, ph);
    this.raysMat.uniforms.uAspect.value = w / h;
    this.width = pw;
    this.height = ph;
  }

  _draw(material, target) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.clear();
    this.renderer.render(this.quad, this.quadCam);
  }

  render(time) {
    const r = this.renderer;

    // 1. Scene
    r.setRenderTarget(this.sceneRT);
    r.clear();
    r.render(this.scene, this.camera);

    // 2. Bright pass
    this.brightMat.uniforms.uTex.value = this.sceneRT.texture;
    this._draw(this.brightMat, this.brightRT);

    // 3. Bloom: two ping-pong blur passes (H then V, twice for width)
    this.blurMat.uniforms.uTex.value = this.brightRT.texture;
    this.blurMat.uniforms.uDir.value.set(1, 0);
    this._draw(this.blurMat, this.blurRT);
    this.blurMat.uniforms.uTex.value = this.blurRT.texture;
    this.blurMat.uniforms.uDir.value.set(0, 1);
    this._draw(this.blurMat, this.blurRT2);
    this.blurMat.uniforms.uTex.value = this.blurRT2.texture;
    this.blurMat.uniforms.uDir.value.set(1.6, 0);
    this._draw(this.blurMat, this.blurRT);
    this.blurMat.uniforms.uTex.value = this.blurRT.texture;
    this.blurMat.uniforms.uDir.value.set(0, 1.6);
    this._draw(this.blurMat, this.blurRT2);

    // 4. God rays from the (blurred) bright buffer — write into blurRT
    this.raysMat.uniforms.uTex.value = this.brightRT.texture;
    this.raysMat.uniforms.uTime.value = time;
    this._draw(this.raysMat, this.blurRT);

    // 5. Composite to screen
    this.compMat.uniforms.uTime.value = time;
    this.compMat.uniforms.uScene.value = this.sceneRT.texture;
    this.compMat.uniforms.uBloom.value = this.blurRT2.texture;
    this.compMat.uniforms.uRays.value = this.blurRT.texture;
    this.quad.material = this.compMat;
    r.setRenderTarget(null);
    r.clear();
    r.render(this.quad, this.quadCam);
  }
}
