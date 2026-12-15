import * as T from "three";
const fragmentShader = `
varying vec2 v;uniform float t;uniform int kind;
float hash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float mist(vec2 p){return noise(p)*.55+noise(p*2.3)*.27+noise(p*5.7)*.14+noise(p*13.)*.07;}
varying vec3 sight;
float profile(vec2 q){
 if(kind==1)return abs(q.x)*.87+abs(q.y)*1.12;
 if(kind==2)return max(abs(q.x)*.92,abs(q.y)*1.16);
 return length(q);
}
// Perspective rays intersect a long hollow shaft behind the aperture.
vec3 corridor(vec2 p){
 vec2 ray=sight.xy/max(abs(sight.z),.05);
 vec2 dir=ray/max(length(ray),.00001);
 float lo=0.,hi=3.;
 for(int i=0;i<11;i++){
  float mid=(lo+hi)*.5;
  if(profile(p+dir*mid)<1.19)lo=mid;else hi=mid;
 }
 float depth=lo/max(length(ray),.001);
 vec2 wall=p+dir*lo;
 float angle=atan(wall.y,wall.x);
 float z=depth*.84-t*.29;
 float fade=exp(-.105*depth);
 float cells=kind==2?20.:12.;
 float u=angle*cells/6.2831853;
 float width=clamp(fwidth(z),.009,.5);
 float rib=abs(fract(z+.5)-.5);
 float rail=abs(fract(u+.5)-.5);
 float frame=(1.-smoothstep(.008,.025+width,rib))*(1.-width*2.);
 float seam=1.-smoothstep(.005,.04+width*.2,rail);
 vec3 tint=kind==0?vec3(.29,.055,1.):kind==1?vec3(.45,.55,1.):vec3(1.,.024,.035);
 float smoke=mist(vec2(cos(angle),sin(angle))*3.+depth*.25-t*.12);
 float panel=hash(vec2(floor(u),floor(z)));
 float surface=kind==2?panel*.19:smoke*smoke*.63;
 vec3 result=vec3(.003,.001,.011)+tint*fade*(surface+.36*exp(-rib*12.)+.13*seam+frame*.76);
 // Suspended motes occupy separate depth planes, not the portal face.
 for(int i=0;i<9;i++){
  float layer=float(i)+.4;
  if(layer>depth)break;
  vec2 cell=(p+ray*layer)*7.+layer*19.+vec2(.0,t*.15);
  float spark=hash(floor(cell));
  result+=(tint+.4)*step(.93,spark)*exp(-length(fract(cell)-.5)*24.)*exp(-layer*.18);
 }
 return result;
}
uniform sampler2D glassMap;
void main(){
 vec2 glassData=texture2D(glassMap,v/3.+.5).rg;
 vec2 p=v;float r=length(p),a=atan(p.y,p.x);float d;vec3 col,edge;
 if(kind==0){
 float b=a+4.*r-t*.72;
 float swirl=mist(vec2(cos(b),sin(b))*r*3.+t*.12);
 d=(.5-glassData.g)*.512;
 col=vec3(.18,.025,.52)*swirl;
 edge=vec3(.34,.12,1.)+vec3(.24,.66,.45)*swirl;
 }else if(kind==1){
 float wave=mist(p*9.+vec2(t*2.,-t));
 d=(.5-glassData.g)*.512+.024*(wave-.5);
 col=vec3(.012,.006,.035)+vec3(.2,.03,.35)*wave*pow(r,3.);
 edge=vec3(.54,.53,1.4)*(1.+noise(p*35.+t*6.));
 }else{
 vec2 cell=floor(p*9.);float q=hash(cell+floor(t*3.+hash(cell))*0.01);
 d=length((cell+.5)/9.*vec2(.87,1.15))-.91+.32*(q-.5);
 float grid=min(fract(p.x*9.),fract(p.y*9.));
 col=vec3(.014,.008,.026)+vec3(.8,.014,.01)*pow(mist(p*6.-t*.45),4.)*(1.-r);
 edge=vec3(1.5,.035,.045)*(.45+1.6*step(grid,.075));
 }
 float crack=kind<2?glassData.r*(.89+.11*sin(4.*t+17.*r)):0.;
 vec3 hall=corridor(p);
 col=mix(hall,col,smoothstep(-.16,.04,d));
 float glow=exp(-abs(d)*18.);float line=exp(-abs(d)*68.);
 float alpha=max(1.-smoothstep(0.,.04,d),glow);
 alpha=max(alpha,min(1.,crack*2.));
 col+=vec3(.65,.62,1.)*crack*2.;
 if(alpha<.012)discard;
 gl_FragColor=vec4(col+edge*(glow*.65+line*2.)+line*.32,alpha);
 #include <colorspace_fragment>
}`;
// Bake a stable, non-repeating fracture network once per opening. Green encodes
// signed rim distance; red carries the hairlines and secondary stress fractures.
function glassMap(kind) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1536;
  const ctx = canvas.getContext("2d");
  ctx.translate(768, 768);
  ctx.scale(512, -512);
  let seed = 14731 + kind * 9743;
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const polar = (a, r) => [r * Math.cos(a), r * Math.sin(a)];
  const rim = [];
  for (let a = 0; a < Math.PI * 2; a += 0.045 + rand() ** 2 * 0.27) {
    const base = kind
      ? 1.03 / (0.87 * Math.abs(Math.cos(a)) + 1.12 * Math.abs(Math.sin(a)))
      : 0.895;
    rim.push(
      polar(a, base + 0.14 * (rand() - 0.5) + (rand() < 0.16 ? 0.115 : 0)),
    );
  }
  ctx.fillStyle = "black";
  ctx.fillRect(-1.5, -1.5, 3, 3);
  ctx.beginPath();
  rim.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.lineJoin = "round";
  ctx.fillStyle = "#00ff00";
  ctx.fill();
  for (let i = 32; i >= 1; i--) {
    ctx.lineWidth = i * 0.016;
    ctx.strokeStyle = `rgb(0,${128 - i * 4},0)`;
    ctx.stroke();
  }
  ctx.save();
  ctx.clip();
  ctx.fill();
  for (let i = 32; i >= 1; i--) {
    ctx.lineWidth = i * 0.016;
    ctx.strokeStyle = `rgb(0,${128 + i * 4},0)`;
    ctx.stroke();
  }
  ctx.restore();
  ctx.globalCompositeOperation = "lighter";
  function line(a, b, width, brightness) {
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.lineWidth = width;
    ctx.strokeStyle = `rgba(255,0,0,${brightness})`;
    ctx.stroke();
  }
  function split(start, angle, len, width, depth) {
    let p = start;
    const path = [p];
    let heading = angle;
    for (let i = 0; i < 7; i++) {
      heading = angle + (heading - angle) * 0.43 + (rand() - 0.5) * 0.89;
      const [x, y] = polar(heading, len * (0.05 + 0.18 * rand()));
      const q = [p[0] + x, p[1] + y];
      if (Math.max(...q.map(Math.abs)) > 1.485) break;
      const w = width * (1 - i * 0.12);
      line(p, q, w * 3, 0.13);
      line(p, q, w, 0.96);
      if (depth && i < 5 && rand() < 0.39)
        split(
          q,
          heading + (rand() < 0.5 ? -1 : 1) * (0.39 + rand() * 0.94),
          len * (0.18 + 0.32 * rand()),
          w * 0.52,
          depth - 1,
        );
      path.push(q);
      p = q;
    }
    return path;
  }
  let previous;
  for (const p of rim) {
    if (rand() < 0.45) continue;
    const a = Math.atan2(p[1], p[0]);
    const path = split(
      p,
      a + rand() * 0.96 - 0.48,
      0.1 + 0.62 * rand() ** 1.6,
      0.004 + 0.009 * rand(),
      2,
    );
    if (previous && path.length > 2 && previous.length > 2 && rand() < 0.55) {
      const u = previous[2],
        v = path[2];
      if (Math.hypot(u[0] - v[0], u[1] - v[1]) < 0.43) {
        const m = [(u[0] + v[0]) * 0.484, (u[1] + v[1]) * 0.484];
        line(u, m, 0.003, 0.7);
        line(m, v, 0.003, 0.7);
      }
    }
    previous = path;
  }
  return new T.CanvasTexture(canvas);
}
export function portals() {
  const group = new T.Group(),
    time = { value: 0 };
  const gates = [0x813cff, 0xbbcaff, 0xff1326].map((color, kind) => {
    const gate = new T.Group();
    gate.position.set((kind - 1) * 18, 4.65, -34);
    group.add(gate);
    const surface = new T.Mesh(
      new T.PlaneGeometry(18, 18),
      new T.ShaderMaterial({
        uniforms: {
          glassMap: { value: kind < 2 ? glassMap(kind) : null },
          t: time,
          kind: { value: kind },
        },
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        vertexShader: `varying vec2 v;varying vec3 sight;void main(){sight=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;v=position.xy/6.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader,
      }),
    );
    gate.add(surface);
    const light = new T.PointLight(color, 110, 14);
    light.position.set(0, -2, 1);
    gate.add(light);
    const debris = new T.InstancedMesh(
      kind === 2 ? new T.BoxGeometry() : new T.OctahedronGeometry(),
      new T.MeshStandardMaterial({
        color: 0x161126,
        emissive: color,
        emissiveIntensity: 0.23,
        flatShading: true,
      }),
      65,
    );
    gate.add(debris);
    debris.frustumCulled = false;
    return { gate, light, debris };
  });
  const obj = new T.Object3D();
  function animate(t) {
    time.value = t;
    gates.forEach(({ debris, light }, k) => {
      light.intensity = 120 + 30 * Math.sin(5 * t + k);
      for (let i = 0; i < 65; i++) {
        const a = i * 2.4 + t * (0.2 + (i % 7) * 0.05),
          x = Math.cos(a),
          y = Math.sin(a),
          radius =
            (6.3 + 1.6 * Math.sin(i * 33 + t)) /
            (k === 1 ? Math.abs(x) * 0.87 + Math.abs(y) * 1.12 : 1);
        obj.position.set(radius * x, radius * y, 1.6 * Math.sin(t + i));
        obj.rotation.set(t, i, a);
        obj.scale.setScalar(0.05 + (i % 11) ** 2 * 0.003);
        if (k === 2) obj.rotation.set(0, 0, 0);
        debris.setMatrixAt(i, obj.matrix);
      }
      debris.instanceMatrix.needsUpdate = true;
    });
  }
  function crossing(from, to) {
    let f = (-34 - from.z) / (to.z - from.z);
    if (!(f > 0 && f <= 1)) return -1;
    const p = from.clone().lerp(to, f);
    return gates.findIndex(({ gate }, k) => {
      const x = Math.abs(p.x - gate.position.x),
        y = Math.abs(p.y - gate.position.y);
      return k === 1 ? 0.87 * x + 1.12 * y < 6.2 : Math.hypot(x, y) < 5.5;
    });
  }
  return { group, animate, crossing };
}
