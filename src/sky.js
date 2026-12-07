// Golden-hour forest sky, sun, ambient light and an environment map generated
// from the same procedural sky so paint and glass reflect it.

import * as THREE from 'three';

const SKY_VERT = `
varying vec3 vDir;
void main(){
  vDir = normalize(position);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
}`;

const SKY_FRAG = `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uGround;
uniform vec3 uSunColor;
uniform vec3 uSunDir;
varying vec3 vDir;
void main(){
  float h = vDir.y;
  vec3 col = mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.58));
  col = mix(col, uGround, smoothstep(0.0, -0.12, h));
  float sd = max(dot(normalize(vDir), normalize(uSunDir)), 0.0);
  col += uSunColor * pow(sd, 900.0) * 4.2;
  col += uSunColor * pow(sd, 14.0) * 0.16;
  col += uSunColor * pow(sd, 3.0) * 0.03;
  // haze band along the treeline
  col = mix(col, uHorizon * 1.04, smoothstep(0.22, 0.0, abs(h)) * 0.35);
  gl_FragColor = vec4(col, 1.0);
}`;

export function createSky(scene, renderer, opts = {}) {
  const sunDir = new THREE.Vector3(-0.5, 0.42, -0.62).normalize();
  const colors = {
    zenith: new THREE.Color(0x4f6e8c),
    horizon: new THREE.Color(0xd7b189),
    ground: new THREE.Color(0x4b4736),
    sun: new THREE.Color(0xffd9a5),
  };
  const uniforms = {
    uZenith: { value: colors.zenith },
    uHorizon: { value: colors.horizon },
    uGround: { value: colors.ground },
    uSunColor: { value: colors.sun },
    uSunDir: { value: sunDir },
  };

  const domeGeo = new THREE.SphereGeometry(480, 40, 24);
  const domeMat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  scene.add(dome);

  // environment map for PBR reflections
  const envScene = new THREE.Scene();
  const envDome = new THREE.Mesh(domeGeo, domeMat);
  envScene.add(envDome);
  const envGround = new THREE.Mesh(
    new THREE.CircleGeometry(400, 32),
    new THREE.MeshBasicMaterial({ color: 0x3a3a2c }),
  );
  envGround.rotation.x = -Math.PI / 2;
  envGround.position.y = -2;
  envScene.add(envGround);
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRT = pmrem.fromScene(envScene, 0.06);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 1.25;
  pmrem.dispose();

  // sun
  const sun = new THREE.DirectionalLight(0xffe2c0, 3.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const cam = sun.shadow.camera;
  cam.near = 1;
  cam.far = 180;
  cam.left = -36;
  cam.right = 36;
  cam.top = 36;
  cam.bottom = -36;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 2.2;
  scene.add(sun);
  scene.add(sun.target);

  const hemi = new THREE.HemisphereLight(0xb0c4d2, 0x6f6046, 5.6);
  scene.add(hemi);

  const fill = new THREE.DirectionalLight(0x9fb6c6, 0.6);
  fill.position.set(30, 22, 40);
  scene.add(fill);

  scene.fog = new THREE.FogExp2(0x8b8674, 0.0058);

  return {
    dome,
    sun,
    hemi,
    env: envRT.texture,
    sunDir,
    follow(target) {
      dome.position.copy(target);
      sun.position.copy(target).addScaledVector(sunDir, 90);
      sun.target.position.copy(target);
      sun.target.updateMatrixWorld();
      sun.updateMatrixWorld();
    },
  };
}
