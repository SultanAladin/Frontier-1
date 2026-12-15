import * as T from "three";
const { sin, cos, PI } = Math;
// Parametric surfaces share the same UV layout across detail levels.
function patch(rows, cols, sample) {
  const v = [],
    rgb = [],
    uv = [],
    idx = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const u = i / cols,
        t = j / rows,
        a = v.length / 3;
      const [x, y, z, r, g, b] = sample(u, t);
      v.push(x, y, z);
      rgb.push(r, g, b);
      uv.push(u, t);
      if (i && j)
        idx.push(a - cols - 2, a - cols - 1, a, a - cols - 2, a, a - 1);
    }
  const geo = new T.BufferGeometry();
  for (const [key, array, n] of [
    ["position", v, 3],
    ["color", rgb, 3],
    ["uv", uv, 2],
  ])
    geo.setAttribute(key, new T.Float32BufferAttribute(array, n));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}
export function frond(grass, detail) {
  const rows = (grass ? [7, 14, 24] : [16, 32, 72])[detail],
    cols = (grass ? [2, 2, 4] : [4, 6, 12])[detail];
  return patch(rows, cols, (u, t) => {
    const s = u * 2 - 1,
      e = Math.abs(s),
      side = s < 0 ? 1 : 0;
    const crown = sin(PI * t ** (grass ? 1.19 : 0.78)) ** (grass ? 0.26 : 0.67);
    const width =
      (grass ? 0.021 : 0.122) *
      (0.032 + crown) *
      (1 + 0.1 * sin(11 * t + side));
    const scallop =
      sin(35 * t + 1.9 * sin(t * 9) + side * 3.4) +
      0.38 * sin(66 * t + side * 9);
    const twist = grass ? t * 1.15 : t * 2.25 + 0.43 * sin(t * 7.8);
    const across = s * width * (1 + 0.071 * scallop * e ** 3);
    const fold =
      width *
      (0.11 * Math.exp(-e * 12) -
        0.37 * e ** 2 +
        0.21 * scallop * e ** 3 +
        0.049 * sin(s * 15 + t * 11));
    const x =
      (grass ? 0.32 : 0.61) * t * t + across * cos(twist) - fold * sin(twist);
    const y =
      t - (grass ? 0.075 : 0.37) * t ** 3 + width * scallop * e ** 3 * 0.18;
    const z = across * sin(twist) + fold * cos(twist) + 0.068 * sin(t * 5) * t;
    const tint =
      (0.46 + 0.67 * t ** 0.68) * (1 - 0.18 * e + 0.18 * Math.exp(-e * 12));
    return [x, y, z, tint * (1 + 0.12 * e), tint, tint * 0.74];
  });
}
// Fluted sponge with an actual rolled rim and a recessed, dark interior.
export function vase(detail) {
  return patch([10, 17, 32][detail], [10, 18, 34][detail], (u, t) => {
    const a = u * 2 * PI,
      h = Math.min(1, t / 0.73),
      lip = sin(PI * Math.max(0, (t - 0.73) / 0.27));
    const inner = T.MathUtils.smoothstep(t, 0.73, 0.92),
      r =
        (0.57 +
          0.43 * h +
          0.11 * sin(8 * h) +
          0.06 * sin(13 * a + 3 * h) +
          0.055 * sin(5 * a)) *
        (1 - inner * 0.27);
    const y =
      h - 0.5 + 0.06 * h * sin(4 * a + 1.5) + 0.056 * lip - 0.39 * inner ** 3;
    const shade = (0.44 + 0.56 * h + 0.26 * lip) * (1 - inner * 0.94);
    return [cos(a) * r + 0.34 * h * h, y, sin(a) * r, shade, shade, shade];
  });
}
// Flexible tapered filaments with a slightly swollen terminal bulb.
export function tentacle(detail) {
  return patch([5, 9, 16][detail], [4, 6, 9][detail], (u, t) => {
    const a = 2 * PI * u,
      r =
        (0.043 - 0.024 * t + 0.025 * Math.exp(-((t - 0.92) ** 2) * 360)) *
        (1 - T.MathUtils.smoothstep(t, 0.94, 1));
    const c = 0.21 + 0.9 * t,
      tip = T.MathUtils.smoothstep(t, 0.82, 0.98);
    return [
      0.25 * t * t + r * cos(a),
      t,
      0.072 * sin(5 * t) * t + r * sin(a),
      c + 0.45 * tip,
      c + 0.76 * tip,
      c + 0.4 * tip,
    ];
  });
}
// A flattened sea fern made of opposite tapered pinnae joined to a rachis.
export function fern(detail) {
  const count = [10, 18, 29][detail],
    v = [],
    idx = [],
    uv = [],
    c = [];
  function strip(base, length, width, side) {
    const n = detail * 2 + 3;
    for (let j = 0; j <= n; j++) {
      const f = j / n,
        y = base + f * length * (side ? 0.49 : 1),
        x = side * length * f + 0.24 * y * y,
        z = 0.073 * sin(y * 6) + 0.06 * f * side;
      const w = width * (side ? 0.018 + sin(PI * f) ** 0.75 : 1 - f * 0.92);
      for (const sign of [-1, 1]) {
        v.push(
          x + (side ? 0 : w * sign),
          y + (side ? w * sign : 0),
          z + sign * w * 0.34,
        );
        uv.push((sign + 1) / 2, y);
        c.push(0.35 + y, 0.34 + y, 0.3 + y);
      }
      const a = v.length / 3 - 1;
      if (j) idx.push(a - 3, a - 2, a, a - 3, a, a - 1);
    }
  }
  strip(0, 1, 0.015, 0);
  for (let i = 0; i < count; i++)
    for (const side of [-1, 1]) {
      const t = 0.13 + (i / count) * 0.84;
      strip(t, 0.24 * sin(PI * t) ** 0.8, 0.24 / count, side);
    }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(v, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(c, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const noise = `
float tissueHash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float tissue(vec2 p){vec2 cell=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(tissueHash(cell),tissueHash(cell+vec2(1,0)),f.x),mix(tissueHash(cell+vec2(0,1)),tissueHash(cell+1.),f.x),f.y);}
`;
export function organic(mesh, time, kind) {
  const flexible = ["blade", "grass", "fern", "tentacle"].includes(kind),
    leaf = kind === "blade" || kind === "grass";
  const move = flexible || kind === "stem";
  const m = mesh.material;
  m.customProgramCacheKey = () => `organism-${kind}`;
  m.onBeforeCompile = (s) => {
    s.uniforms.currentTime = time;
    const shared =
      "uniform float currentTime;varying vec2 st;varying vec3 water;varying float seed;\n";
    s.vertexShader =
      shared +
      s.vertexShader
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
 st=uv;seed=dot(instanceMatrix[3].xz,vec2(2.7,5.3));
 ${
   flexible
     ? `float pulse=currentTime*1.36+seed*.39-uv.y*3.;
 transformed.z+=uv.y*uv.y*(.088*sin(pulse)+.032*sin(2.71*pulse));
 transformed.x+=uv.y*uv.y*.084*cos(pulse*.67);
 transformed.y+=uv.y*uv.y*.051*sin(pulse*.84);`
     : ""
 }
 `,
        )
        .replace(
          "#include <project_vertex>",
          T.ShaderChunk.project_vertex.replace(
            "mvPosition = modelViewMatrix",
            `
 ${
   move
     ? `float heightInFlow=max(0.,mvPosition.y);
 float phase=currentTime*.63+mvPosition.z*.14+mvPosition.x*.09-heightInFlow*.31;
 mvPosition.x+=heightInFlow*(.085*sin(phase)+.051+.019*sin(phase*2.12));
 mvPosition.z+=heightInFlow*.039*cos(phase*.78+heightInFlow*.22);`
     : ""
 }
 water=mvPosition.xyz;mvPosition=modelViewMatrix`,
          ),
        );
    s.fragmentShader =
      shared +
      noise +
      s.fragmentShader
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
 vec2 q=st+fract(seed)*7.;
 float speck=tissue(q*vec2(39.,112.));
 float stain=tissue(q*vec2(5.,19.));
 ${
   leaf
     ? `float edge=abs(st.x-.5)*2.;
 float grain=sin(st.x*147.+stain*2.+st.y*3.);
 float ribs=pow(abs(cos(82.*st.y-edge*4.+stain)),14.);
 float eroded=smoothstep(.79,1.,edge)*smoothstep(.42,.83,stain);
 if(eroded+speck*.18>.83)discard;
 diffuseColor.rgb*=vec3(1.+.38*eroded,1.-.31*eroded,.94)*(.69+.41*stain+.19*speck+.028*grain+.071*ribs+.23*exp(-edge*45.));`
     : `diffuseColor.rgb*=.71+.32*stain+.26*speck;
 ${
   kind === "sponge"
     ? `vec2 cells=q*vec2(76.,33.);vec2 rnd=vec2(tissueHash(floor(cells)),tissueHash(floor(cells)+12.));
 float pore=length(fract(cells)-.23-.54*rnd);
 diffuseColor.rgb*=.38+.62*smoothstep(.04,.23,pore);`
     : ""
 }`
 }
 vec2 ca=water.xz*.89+water.y*.29;ca+=sin(ca.yx*1.5+currentTime*.51)*.68;
 float caustic=exp(-abs(sin(ca.x*2.+currentTime*.31)+sin(ca.y*1.9-currentTime*.26))*9.);
 diffuseColor.rgb*=.83+.43*caustic;
 `,
        )
        .replace(
          "#include <opaque_fragment>",
          `
 ${
   flexible
     ? `float glancing=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
 float transmission=.11+.19*st.y+.27*glancing;
 outgoingLight+=diffuseColor.rgb*vec3(1.18,1.08,.68)*transmission; outgoingLight*=mix(vec3(.57,.68,.77),vec3(.92,.97,.99),smoothstep(.1,14.,water.y));`
     : ""
 }
 #include <opaque_fragment>`,
        );
  };
}
