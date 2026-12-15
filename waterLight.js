import * as T from "three";
// Render one static light-space depth atlas of the rock canopy. The volume
// pass and the seabed shaders use the same sun direction and occlusion.
const illumination = `
uniform sampler2D relief, waves;
uniform mat4 lightSpace;
uniform float tide;
float exposureAt(vec3 p){
 vec3 q=(lightSpace*vec4(p,1.)).xyz*.5+.5;
 return smoothstep(-.002,.0002,texture2D(relief,q.xy).r-q.z+.0009);
}
vec2 projectSun(vec3 p){return p.xz+(20.-p.y)*vec2(-5.,-3.)/17.;}
`;
// Periodic cellular wave fronts, warped by two counter-propagating swells.
const ripple = `
uniform float tide;varying vec2 screenUV;
vec2 hash2(vec2 p){p=mod(p,12.);return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.54);}
void main(){
 vec2 p=screenUV*12.;float a=tide*.66;
 p+=.23*sin(p.yx*2.0944+a)+.102*cos(p*3.14159-a*1.38)+.08*sin(p.yx*5.23599-a);
 vec2 i=floor(p),f=fract(p);float nearD=9.,farD=9.;
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
 vec2 cell=vec2(x,y);vec2 d=cell+.5+.36*sin(a+6.28318*hash2(i+cell))-f;
 float dist=dot(d,d);farD=min(farD,max(nearD,dist));nearD=min(nearD,dist);
 }
 float gap=sqrt(farD)-sqrt(nearD);
 float caustic=.73*exp(-gap*37.)+.27*exp(-gap*7.);
 float sunPool=sin(p.x*1.0472+sin(p.y*1.5708+a))+cos(p.y*1.0472-a*.4);
 gl_FragColor=vec4(caustic,smoothstep(.12,1.62,sunPool),0.,1.);
}`;
const vertexShader = `varying vec2 screenUV;void main(){screenUV=uv;gl_Position=vec4(position.xy,0.,1.);}`;
export function waterLight(sun, time) {
  const light = new T.OrthographicCamera(-105, 105, 105, -105, 1, 250);
  light.position.copy(sun.position).normalize().multiplyScalar(115);
  light.lookAt(0, 0, 0);
  light.updateMatrixWorld();
  light.layers.set(2);
  const atlas = new T.WebGLRenderTarget(2048, 2048, {
    depthTexture: new T.DepthTexture(2048, 2048),
  });
  const color = new T.WebGLRenderTarget(1, 1, {
    depthTexture: new T.DepthTexture(1, 1),
    type: T.HalfFloatType,
  });
  const beams = new T.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const waves = new T.WebGLRenderTarget(512, 512, {
    depthBuffer: false,
    wrapS: T.RepeatWrapping,
    wrapT: T.RepeatWrapping,
  });
  const uniforms = {
    lightSpace: {
      value: new T.Matrix4().multiplyMatrices(
        light.projectionMatrix,
        light.matrixWorldInverse,
      ),
    },
    relief: { value: atlas.depthTexture },
    waves: { value: waves.texture },
    tide: time,
    base: { value: color.texture },
    depthTex: { value: color.depthTexture },
    haze: { value: beams.texture },
    inverseVP: { value: new T.Matrix4() },
    eye: { value: new T.Vector3() },
  };
  function receive(mesh) {
    mesh.material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader =
        "varying vec3 waterP;\n" +
        s.vertexShader.replace(
          "#include <project_vertex>",
          `#include <project_vertex>
  vec4 wp=vec4(transformed,1.);
  #ifdef USE_INSTANCING
  wp=instanceMatrix*wp;
  #endif
  waterP=(modelMatrix*wp).xyz;`,
        );
      s.fragmentShader =
        illumination +
        "varying vec3 waterP;\n" +
        s.fragmentShader.replace(
          "#include <color_fragment>",
          `#include <color_fragment>
  vec2 sunUV=projectSun(waterP);
  float lit=exposureAt(waterP+vec3(0.,.16,0.));
  vec2 swell=texture2D(waves,sunUV*.033+vec2(.003,-.002)*tide).rg;
  float detail=texture2D(waves,sunUV.yx*.047-tide*.003).r;
  float crest=pow(swell.r+.52*detail,1.27);
  diffuseColor.rgb*=mix(vec3(.16,.28,.38),vec3(.7,.86,.85)+vec3(1.53,2.12,1.92)*crest*(.57+swell.g),lit);
  `,
        );
    };
  }
  const quad = new T.PlaneGeometry(2, 2),
    ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  function pass(fragmentShader, inputs = uniforms) {
    const m = new T.Mesh(
      quad,
      new T.ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: inputs,
        depthWrite: false,
        depthTest: false,
      }),
    );
    m.frustumCulled = false;
    return m;
  }
  const water = pass(ripple, { tide: time });
  const volume = pass(
    illumination +
      `
 varying vec2 screenUV;uniform sampler2D depthTex;uniform mat4 inverseVP;uniform vec3 eye;
 void main(){
 float depth=texture2D(depthTex,screenUV).x;
 vec4 farPoint=inverseVP*vec4(screenUV*2.-1.,depth*2.-1.,1.);
 vec3 ray=farPoint.xyz/farPoint.w-eye;
 float len=min(length(ray),49.);vec3 dir=normalize(ray);
 float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
 float energy=0.;
 for(int i=0;i<28;i++){
 float d=(float(i)+jitter)*len/28.;vec3 p=eye+dir*d;
 vec2 uv=projectSun(p);
 vec2 ripple=texture2D(waves,uv*.019+vec2(tide*.001,0.)).rg;
 float strands=texture2D(waves,uv*vec2(.068,.011)+vec2(tide*.001,.12)).g;
 float lace=pow(max(0.,.5+.5*cos(uv.x*3.65+sin(uv.y*.6+tide*.32)+1.6*sin(uv.x*.91))),4.);
 float source=(.009+ripple.g*(.18+.38*ripple.r+1.63*strands*lace)+.87*lace*strands)*exposureAt(p);
 energy+=source*exp(-d*.046-(20.-p.y)*.052);
 }
 float facing=pow(max(0.,dot(dir,normalize(vec3(-5.,17.,-3.)))),4.);
 gl_FragColor=vec4(vec3(.37,.91,1.)*energy*len/28.*(.118+.13*facing),len/49.);
 }`,
  );
  const compose = pass(
    `varying vec2 screenUV;uniform sampler2D base,haze;
 void main(){vec3 rgb=texture2D(base,screenUV).rgb;
 vec3 rays=texture2D(haze,screenUV).rgb;
 gl_FragColor=vec4(rgb+rays,1.);
 #include <colorspace_fragment>
 }`,
    { base: uniforms.base, haze: uniforms.haze },
  );
  const size = new T.Vector2(),
    depthMaterial = new T.MeshDepthMaterial({ side: T.DoubleSide });
  let baked = false;
  function render(renderer, scene, camera, clusters) {
    if (!baked) {
      const visible = clusters.map((m) => m.visible);
      clusters.forEach((m) => (m.visible = true));
      scene.overrideMaterial = depthMaterial;
      renderer.setRenderTarget(atlas);
      renderer.render(scene, light);
      scene.overrideMaterial = null;
      clusters.forEach((m, i) => (m.visible = visible[i]));
      baked = true;
    }
    renderer.getDrawingBufferSize(size);
    color.setSize(size.x, size.y);
    beams.setSize(Math.ceil(size.x / 2), Math.ceil(size.y / 2));
    renderer.setRenderTarget(waves);
    renderer.render(water, ortho);
    renderer.setRenderTarget(color);
    renderer.render(scene, camera);
    uniforms.eye.value.copy(camera.position);
    uniforms.inverseVP.value.multiplyMatrices(
      camera.matrixWorld,
      camera.projectionMatrixInverse,
    );
    renderer.setRenderTarget(beams);
    renderer.render(volume, ortho);
    renderer.setRenderTarget(null);
    renderer.render(compose, ortho);
  }
  return { receive, render };
}
