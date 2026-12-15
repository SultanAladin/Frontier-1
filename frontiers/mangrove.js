import * as T from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { V, sin, cos, random, PI } from "./nature.js";

export function channel({ scene, cars, L }) {
  const pool = new Reflector(new T.PlaneGeometry(430, L + 200), {
    textureWidth: 768,
    textureHeight: 512,
    multisample: 0,
  });
  pool.rotation.x = -PI / 2;
  pool.position.z = -L / 2;
  scene.add(pool);
  const m = pool.material,
    u = m.uniforms;
  u.clock = { value: 0 };
  u.boats = { value: cars.map(() => new V()) };
  u.mist = { value: scene.background };
  m.vertexShader = `uniform mat4 textureMatrix; varying vec4 mirror; varying vec3 p;
 void main(){mirror=textureMatrix*vec4(position,1.);p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
  m.fragmentShader = `uniform sampler2D tDiffuse;uniform float clock;uniform vec3 boats[5],mist;varying vec4 mirror;varying vec3 p;
 float hash(vec2 v){vec3 a=fract(v.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
 float noise(vec2 v){vec2 i=floor(v),f=fract(v);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
 void main(){vec2 q=p.xz;float t=clock;vec2 ripple=vec2(noise(q*vec2(.65,2.1)+t*.39),noise(q.yx*vec2(3.,1.)-t*.52))-.5;
 ripple+=.33*vec2(noise(q*6.+t)-.5,noise(q*9.-t)-.5);float foam=0.;
 for(int i=0;i<5;i++){vec2 d=q-boats[i].xz;float r=length(d);float edge=abs(d.x)-1.4-.42*d.y;float w=exp(-abs(edge)*1.6-max(0.,d.y)*.15)*smoothstep(-1.,1.,d.y);float pulse=exp(-abs(r-2.)*1.5);float a=(w+pulse)*boats[i].y;foam+=a; ripple+=a*vec2(sin(edge*7.-t*4.),cos(5.*r-t*6.));}
 vec3 eye=normalize(cameraPosition-p);float dist=distance(cameraPosition,p);vec3 n=normalize(vec3(ripple.x*.14,1.,ripple.y*.14));float f=pow(1.-max(0.,dot(n,eye)),3.);
 vec2 uv=mirror.xy/mirror.w+ripple*vec2(.012,.021);vec3 reflection=texture2D(tDiffuse,uv).rgb;
 vec3 c=mix(vec3(.009,.055,.022)+.008*noise(q*.5),reflection*vec3(.47,.68,.52),.24+.55*f);
 c+=vec3(1.,.87,.55)*pow(max(0.,dot(reflect(-eye,n),normalize(vec3(-.61,.51,-.62)))),380.)*2.;c+=vec3(.54,.65,.53)*foam*(.18+noise(q*8.+t));
 vec2 drift=q+vec2(.21*sin(.22*t+q.y*.3),.046*t);float matting=noise(drift*.092+noise(drift*.18)*.7)+.22*noise(drift*.63)+.1*noise(drift*2.);
 float flecks=noise(drift*12.);float film=smoothstep(.665,.746,matting+.19*(flecks-.5)-foam*.7);
 float light=.18+1.12*smoothstep(.38,.73,noise(q*vec2(.074,.19)+noise(q*.32)*.28));
 c*=.45+.62*light; c=mix(c,mix(vec3(.037,.081,.011),vec3(.29,.42,.061),flecks*flecks)*light,film*.95);
 gl_FragColor=vec4(mix(c,mist,1.-exp(-.00013*dist*dist)),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`;
  return (t, h) => {
    pool.position.y = h;
    u.clock.value = t;
    cars.forEach((c, i) =>
      u.boats.value[i].set(
        c.p.x,
        c.home ? 0 : Math.max(0, 1 - Math.abs(c.p.y - h - 1) * 0.65),
        c.p.z,
      ),
    );
  };
}
// A transparent sprig, drawn at full resolution with paired leaflets and midribs.
function sprig() {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const g = canvas.getContext("2d");
  g.translate(256, 512);
  g.strokeStyle = "#625439";
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(0, -459);
  g.stroke();
  for (let i = 0; i < 9; i++)
    for (const d of [-1, 1]) {
      g.save();
      g.translate(0, -i * 48 - 7);
      g.rotate(d * (1.24 - i * 0.102));
      const l = 218 - i * 12;
      g.scale(l / 200, l / 200);
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(-54, -52, -52, -137, 0, -200);
      g.bezierCurveTo(58, -142, 47, -51, 0, 0);
      const grad = g.createLinearGradient(-44, 0, 45, 0);
      grad.addColorStop(0, "#799743");
      grad.addColorStop(0.5, "#bed26a");
      grad.addColorStop(0.51, "#62853b");
      grad.addColorStop(1, "#9eb553");
      g.fillStyle = grad;
      g.fill();
      g.strokeStyle = "#cad57b";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -190);
      g.stroke();
      g.restore();
    }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}
export function grove(scene, maps) {
  const map = maps ? maps.leaves : sprig(),
    clock = { value: 0 };
  const owner = new T.Group();
  if (!maps) owner.dispose = () => map?.dispose();
  scene.add(owner);
  const foliage = new T.MeshLambertMaterial({
    map,
    side: T.DoubleSide,
    alphaTest: 0.42,
    vertexColors: true,
  });
  // Both wood and leaves follow one world-space bend, keyed by the tree location.
  const bend = `vec3 origin=modelMatrix[3].xyz;float seed=sin(origin.z*9.17+origin.x*3.71);float rise=max(0.,position.y-6.);float bend=smoothstep(6.,21.,position.y);transformed.y+=rise*(.42+.35*seed);transformed.x+=bend*(8.+6.*seed);transformed.z+=bend*4.*sin(origin.x)+.11*rise*sin(position.x*.31+seed);`;
  foliage.onBeforeCompile = (s) => {
    s.uniforms.clock = clock;
    s.vertexShader =
      "uniform float clock;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
 ${bend}
 transformed.x+=uv.y*(.15*sin(clock*1.7+position.z+modelMatrix[3].x)+.05*sin(clock*4.+position.x));`,
      );
  };
  const bark = maps
    ? new T.MeshStandardMaterial({
        map: maps.bark,
        bumpMap: maps.bark,
        bumpScale: 0.34,
        roughness: 0.9,
      })
    : new T.MeshLambertMaterial({ color: 0x514637 });
  bark.onBeforeCompile = (s) => {
    s.vertexShader =
      "varying vec3 trunk;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
 ${bend}
 trunk=(modelMatrix*vec4(transformed,1.)).xyz;`,
      );
    s.fragmentShader =
      "varying vec3 trunk;\n" +
      s.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
 float grain=sin(trunk.x*33.+trunk.z*27.+sin(trunk.y*2.+trunk.z*7.)+sin(trunk.x*13.));diffuseColor.rgb*=.75+.17*grain+.12*sin(3.*grain+trunk.x*77.);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.054,.085,.019),smoothstep(.3,1.,sin(trunk.x*2.+sin(trunk.z*3.)))*.68);diffuseColor.rgb*=.43+.57*smoothstep(.1,1.6,trunk.y);`,
      );
  };
  function tree() {
    const farWood = [],
      farLeaves = [],
      wood = [],
      leaves = [];
    function branch(nodes, r, end) {
      const line = new T.CatmullRomCurve3(nodes),
        n = r > 0.35 ? (maps ? 26 : 16) : 8,
        k = r > 0.35 ? (maps ? 20 : 12) : 6,
        g = new T.TubeGeometry(line, n, 1, k),
        p = g.attributes.position;
      for (let i = 0; i <= n; i++) {
        const c = line.getPointAt(i / n);
        for (let j = 0; j <= k; j++) {
          const idx = i * (k + 1) + j,
            v = new V()
              .fromBufferAttribute(p, idx)
              .sub(c)
              .multiplyScalar(
                (r + ((end - r) * i) / n) *
                  (1 + 0.075 * sin((j * PI * 8) / k + i * 0.24)),
              )
              .add(c);
          p.setXYZ(idx, ...v);
        }
      }
      if (maps) {
        const uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++)
          uv.setXY(
            i,
            uv.getY(i) * Math.max(0.5, r * 1.42),
            (uv.getX(i) * line.getLength()) / 4,
          );
      }
      g.computeVertexNormals();
      wood.push(g);
      if (r > 0.3) farWood.push(new T.TubeGeometry(line, 6, r * 0.77, 6));
    }
    const offset = (a, r, y) => new V(r * sin(a), y, r * cos(a));
    const crown = offset(random() * 6, 2, 14);
    branch(
      [new V(0, -5, 0), new V(), new V(0, 7, 0), new V(0.7, 10, -0.6), crown],
      1.32,
      0.68,
    );
    for (let i = 0; i < 12; i++) {
      const a = i * 0.524 + random() * 0.33,
        r = (maps ? 1.9 : 3) + random() * 5,
        h = 3 + random() * 4,
        knee = offset(a, r * 0.76, h * 0.48);
      branch(
        [
          new V(0, h, 0),
          offset(a - 0.26, r * 0.38, h * 0.79),
          knee,
          offset(a + 0.09, r, 0.3),
          offset(a + 0.2, r + 1, -5),
        ],
        maps ? 0.32 + random() * 0.46 : 0.64,
        0.14,
      );
      for (let d of [-1, 1])
        branch(
          [
            knee,
            offset(a + d * 0.23, r * 0.95, 1.2),
            offset(a + d * 0.34, r + 1, -4),
          ],
          0.26,
          0.07,
        );
    }
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4,
        r = 4 + random() * 5,
        base = crown.clone().add(offset(a, r, random() * 6));
      branch(
        [
          crown.clone().add(new V(0, -2, 0)),
          crown.clone().add(offset(a + 0.33, r * 0.54, 0)),
          base,
        ],
        0.56,
        0.18,
      );
      for (let j = 0; j < 6; j++) {
        const b = j * 1.047 + a,
          tip = base.clone().add(offset(b, 2 + random() * 2, random() * 3));
        branch(
          [
            base,
            base
              .clone()
              .lerp(tip, 0.48)
              .add(new V(0, 0.6, 0)),
            tip,
          ],
          0.19,
          0.035,
        );
        if (random() < 0.18)
          branch(
            [
              tip,
              tip.clone().add(new V(0.35, -3, 0)),
              tip.clone().add(new V(0, -5 - random() * 7, 0.6)),
            ],
            0.056,
            0.016,
          );
        for (let k = 0; k < 12; k++) {
          const g = new T.PlaneGeometry(2.8, 3.3, 2, 2).translate(0, 1.65, 0);
          const p = g.attributes.position;
          for (let z = 0; z < p.count; z++)
            p.setZ(z, 0.08 * p.getY(z) ** 2 + 0.17 * Math.abs(p.getX(z)));
          g.computeVertexNormals();
          g.rotateX(0.76 + random() * 1.65)
            .rotateY(k * 2.4)
            .translate(...tip);
          const tint = 0.38 + random() * 0.62;
          g.setAttribute(
            "color",
            new T.Float32BufferAttribute(
              Array.from({ length: p.count }, () => [
                tint,
                tint,
                0.82 * tint,
              ]).flat(),
              3,
            ),
          );
          leaves.push(g);
          if (k % 3 === 0) {
            const distant = new T.PlaneGeometry(4.3, 4.6)
              .translate(0, 2.3, 0)
              .rotateX(1 + k * 0.1)
              .rotateY(k * 2.4)
              .translate(...tip);
            distant.setAttribute(
              "color",
              new T.Float32BufferAttribute(new Array(12).fill(tint), 3),
            );
            farLeaves.push(distant);
          }
        }
      }
    }
    return [
      mergeGeometries(wood),
      mergeGeometries(leaves),
      mergeGeometries(farWood),
      mergeGeometries(farLeaves),
    ];
  }
  const variants = Array.from({ length: 5 }, tree);
  // Include the shader-displaced canopy in frustum tests.
  for (const g of variants.flat()) {
    g.computeBoundingSphere();
    g.boundingSphere.radius += 24;
  }
  function plant(x, z, size = 1, side = 1, snake = false, y = 0) {
    const [w, l, fw, fl] = variants[Math.floor(random() * variants.length)],
      group = new T.LOD();
    group.addLevel(
      new T.Group().add(new T.Mesh(w, bark), new T.Mesh(l, foliage)),
      0,
    );
    group.addLevel(
      new T.Group().add(new T.Mesh(fw, bark), new T.Mesh(fl, foliage)),
      maps ? 48 : 64,
      0.08,
    );
    group.addLevel(new T.Group(), maps ? 156 : 226);
    group.position.set(x, y, z);
    group.rotation.y = (side > 0 ? PI : 0) + (random() - 0.5) * 1.34;
    const width = snake ? 1 : 0.48 + random() * 0.62;
    group.scale.set(
      width * size,
      size * (snake ? 1 : 1 + random() * 0.45),
      width * size,
    );
    scene.add(group);
  }
  return { plant, clock, map };
}
export function lilies(scene, terrain, L) {
  const group = new T.Group(),
    pads = new T.InstancedMesh(
      new T.CircleGeometry(1, 28, 0.14, 6).rotateX(-PI / 2),
      new T.MeshStandardMaterial({ side: T.DoubleSide }),
      1400,
    ),
    petals = new T.InstancedMesh(
      new T.SphereGeometry(0.5, 10, 8),
      new T.MeshStandardMaterial(),
      2400,
    ),
    o = new T.Object3D();
  pads.count = petals.count = 0;
  for (let i = 0; i < 260; i++) {
    const x = random() * 150 - 75,
      z = -random() * L;
    if (terrain(x, -z) > -1) continue;
    for (let j = 0; j < 5; j++) {
      const r = 0.29 + random() * 0.47;
      o.position.set(
        x + j * cos(i + j) * 0.81,
        0.037 + j * 0.005,
        z + j * sin(i + j) * 0.81,
      );
      o.rotation.set(0, random() * 6, 0);
      o.scale.set(r, 1, r * 0.88);
      o.updateMatrix();
      pads.setMatrixAt(pads.count, o.matrix);
      pads.setColorAt(pads.count++, new T.Color(j % 2 ? 0x52782f : 0x839943));
    }
    if (i % 3 === 0)
      for (let k = 0; k < 18; k++) {
        const a = k * 2.4,
          r = 0.23 - 0.01 * k;
        o.position.set(x + r * sin(a), 0.17 + 0.009 * k, z + r * cos(a));
        o.rotation.set(0.97 - 0.04 * k, a, 0, "YXZ");
        o.scale.set(0.17, 0.55, 0.079);
        o.updateMatrix();
        petals.setMatrixAt(petals.count, o.matrix);
        petals.setColorAt(
          petals.count++,
          new T.Color(k < 9 ? 0xecadc7 : k < 15 ? 0xfff4eb : 0xffbc27),
        );
      }
  }
  group.add(pads, petals);
  scene.add(group);
  return (h) => (group.position.y = h);
}
