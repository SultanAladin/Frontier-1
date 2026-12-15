import * as T from "three";
import { V, sin, cos, PI, sm } from "./nature.js";
// Parallel-transport the skin along the changing spine so the markings travel with it.
export function constrictor(e, p, side) {
  const n = 116,
    k = 16,
    geo = new T.PlaneGeometry(1, 1, k, n),
    pos = geo.attributes.position;
  const skin = new T.MeshStandardMaterial({
    roughness: 0.43,
    side: T.DoubleSide,
  });
  skin.onBeforeCompile = (s) => {
    s.vertexShader =
      "varying vec2 scaleUV;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
 scaleUV=uv;`,
      );
    s.fragmentShader =
      "varying vec2 scaleUV;\n" +
      s.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
 vec2 v=scaleUV*vec2(32.,252.);v.x+=.5*mod(floor(v.y),2.);float ridge=smoothstep(.14,.53,length(fract(v)-.5));float y=scaleUV.y*19.;float x=scaleUV.x*6.283;float spot=sin(y*3.14+.7*sin(x*3.))+.63*cos(x*4.+sin(y));vec3 c=mix(vec3(.195,.21,.048),vec3(.48,.3,.08),smoothstep(.09,.36,spot));c=mix(c,vec3(.038,.023,.009),1.-smoothstep(.25,.37,abs(spot)));diffuseColor.rgb=c*(1.-.37*ridge);`,
      );
  };
  const body = new T.Mesh(geo, skin);
  e.scene.add(body);
  const head = p.clone().add(new V(-side * 3, 6, 2)),
    focus = head.clone();
  let reach = 0,
    held = null,
    hold = 0,
    cool = 0;
  const dir = new V();
  let next = 0;
  function reset() {
    next = 0;
    reach = hold = cool = 0;
    held = null;
    head.copy(p).add(new V(-side * 3, 6, 2));
  }
  function update(t, dt) {
    cool -= dt;
    hold -= dt;
    if (hold <= 0) held = null;
    const c = held || (cool <= 0 && e.nearest(p, 16));
    reach = T.MathUtils.damp(reach, c ? 1 : 0, c ? 5 : 1.7, dt);
    if (c || reach > 0.01 || t >= next) {
      next = t + 0.08;
      const rest = p
        .clone()
        .add(
          new V(
            -side * (3 + 0.45 * sin(t)),
            6 + 0.36 * cos(t * 1.4),
            2 + 0.6 * sin(t * 0.7),
          ),
        );
      const target = c ? c.p.clone() : rest;
      if (held) target.add(new V(1.7, 0.6, 0));
      head.lerp(target, 1 - Math.exp(-dt * (c ? 12 : 4)));
      focus.copy(head);
      const nodes = [],
        angle = side > 0 ? PI : 0;
      for (let i = 0; i <= 54; i++) {
        const f = i / 54,
          a = angle + side * (1 - f) * (18.8 - 8 * reach),
          r = 1.48 + 0.16 * sin(f * 7 + t * 0.4);
        nodes.push(
          p
            .clone()
            .add(new V(r * cos(a), 11.8 - f * (4.7 - 1.8 * reach), r * sin(a))),
        );
      }
      const anchor = nodes.at(-1),
        coil = held ? sm(1.36 - hold, 0, 0.48) * sm(hold, 0, 0.4) : 0;
      for (let j = 1; j <= 16; j++) {
        const f = j / 16,
          a = (f - 1) * PI * 2.2;
        const q = anchor.clone().lerp(head, f);
        q.z +=
          sin(f * PI) * (0.35 + reach * (1.15 + 0.47 * sin(6 * f - t * 2)));
        q.y -= sin(f * PI) * (0.44 + 0.14 * sin(t));
        if (held)
          q.lerp(
            held.p.clone().add(new V(1.8 * cos(a), 1.1 - f * 0.5, 2 * sin(a))),
            coil * sm(f, 0.18, 0.54),
          );
        nodes.push(q);
      }
      const line = new T.CatmullRomCurve3(nodes),
        points = line.getSpacedPoints(n);
      const vertex = new V(),
        axis = new V(0, 1, 0),
        b = new V();
      for (let i = 0; i <= n; i++) {
        dir
          .subVectors(points[Math.min(n, i + 1)], points[Math.max(0, i - 1)])
          .normalize();
        b.crossVectors(dir, axis).normalize();
        axis.crossVectors(b, dir).normalize();
        const r = 0.09 + 0.48 * sm(i, 0, 31) - 0.21 * sm(i, 85, n);
        for (let j = 0; j <= k; j++) {
          const a = (2 * PI * j) / k;
          const q = vertex
            .copy(points[i])
            .addScaledVector(axis, r * cos(a))
            .addScaledVector(b, r * sin(a));
          pos.setXYZ(i * (k + 1) + j, ...q);
        }
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
    }
    const { pose, ball, limb } = e;
    pose(head, Math.atan2(dir.x, dir.z), 1, -Math.asin(dir.y));
    ball(0x7e773a, 0, 0.05, 0.37, 1.43, 0.82, 1.61);
    ball(0x94854b, 0, 0.03, 0.97, 1.03, 0.53, 0.91);
    ball(0xe3c685, 0, -0.22, 0.72, 1.15, 0.29, 1.38);
    for (const d of [-1, 1]) {
      ball(0x32231a, d * 0.54, 0.1, 0.52, 0.28, 0.27, 0.98, 0, -d * 0.28);
      ball(0xeeb33c, d * 0.56, 0.24, 0.69, 0.25, 0.24, 0.24);
      ball(0x16130a, d * 0.653, 0.25, 0.74, 0.049, 0.19, 0.072);
      ball(0x20160a, d * 0.31, 0.18, 1.24, 0.09, 0.08, 0.11);
      const l = Math.max(0, sin(t * 3)) ** 5;
      if (l > 0.03) {
        const tip = new V(0, -0.14 + 0.1 * sin(t * 22), 1.28 + l * 0.7);
        limb("rod", 0x8a243b, new V(0, -0.14, 1.26), tip, 0.048);
        limb(
          "rod",
          0x93263a,
          tip,
          tip.clone().add(new V(d * 0.17 * l, 0, 0.36 * l)),
          0.028,
        );
      }
    }
    pose();
    if (c && !held && head.distanceTo(c.p) < 1.8 && e.hit(c, 1.36, "coil")) {
      held = c;
      hold = 1.36;
      cool = 5;
      return 1;
    }
    return 0;
  }
  return { focus, update, reset };
}
