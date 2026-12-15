import * as T from "three";
const V = T.Vector3,
  { random, PI, sin, cos } = Math;
import { frond, fern, vase, tentacle, organic } from "./botany.js";
export function flora(batch, stamp, time, bottom) {
  const batches = [];
  function species(kind, make, n, colored = false) {
    const lod = [0, 1, 2].map(make);
    const b = batch(lod[0], n, {
      side: T.DoubleSide,
      flatShading: false,
      vertexColors: colored,
      roughness: 0.62,
    });
    b.lod = lod;
    organic(b, time, kind);
    batches.push(b);
    return b;
  }
  const blade = species("blade", (i) => frond(false, i), 18000, true),
    grass = species("grass", (i) => frond(true, i), 19000, true);
  const stems = (i) =>
    new T.CylinderGeometry(0.8, 1, 1, [5, 8, 14][i], 1, true);
  const stipe = species("stem", stems, 30000),
    float = species(
      "stem",
      (i) => new T.SphereGeometry(1, 6 + 4 * i, 4 + 3 * i),
      18000,
    );
  const bone = species("coral", stems, 47000),
    tips = species("coral", (i) => new T.IcosahedronGeometry(1, i), 24000);
  const cup = species("sponge", vase, 3500, true),
    fans = species("fern", fern, 4200, true),
    arms = species("tentacle", tentacle, 12000, true);
  const obj = new T.Object3D(),
    up = new V(0, 1, 0);
  function segment(m, a, b, r, color) {
    const d = b.clone().sub(a);
    obj.position.lerpVectors(a, b, 0.5);
    obj.scale.set(r, d.length() + 0.02, r);
    obj.quaternion.setFromUnitVectors(up, d.normalize());
    obj.updateMatrix();
    m.setMatrixAt(m.count, obj.matrix);
    m.setColorAt(m.count++, new T.Color(color));
  }
  function kelp(p, h) {
    const phase = random() * 6.28,
      lean = random() * 0.11,
      n = Math.ceil(h / 0.52);
    const color = new T.Color().setHSL(
      0.13 + random() * 0.113,
      0.56 + random() * 0.28,
      0.185 + random() * 0.15,
    );
    for (let i = 0; i < 6; i++) {
      const a = (i * PI) / 3;
      segment(
        stipe,
        p.clone().add(new V(0, 0.3, 0)),
        p.clone().add(new V(0.43 * cos(a), -0.04, 0.43 * sin(a))),
        0.074,
        0x584220,
      );
    }
    let prev = p;
    for (let i = 1; i <= n; i++) {
      const t = i / n,
        y = t * h,
        a = phase + i * 2.91 + random() * 0.7;
      const q = p
        .clone()
        .add(
          new V(
            y * lean + 0.37 * (sin(y * 0.71 + phase) - sin(phase)),
            y,
            0.24 * (sin(y * 0.6 + phase) - sin(phase)),
          ),
        );
      segment(stipe, prev, q, 0.046 * (1 - 0.4 * t), 0x787135);
      prev = q;
      if (i < 2 || random() < 0.09) continue;
      const l = (1.4 + random() * 1.59) * (0.52 + 0.62 * sin(t * 2.72)),
        tint = color.clone().multiplyScalar(0.62 + random() * 0.62 + t * 0.5);
      stamp(float, q, 0.078, 0.143, 0.078, 0xa79431, a, -0.36);
      stamp(
        blade,
        q,
        l * (0.56 + random() * 0.44),
        l,
        l,
        tint,
        a,
        -0.19 - random() * 0.86,
      );
    }
  }
  function meadow(p, fernBed = false, rockOnly = false) {
    if (fernBed) {
      const color = [0xb03851, 0x9a4b42, 0x957323, 0x7b294e][
        Math.floor(random() * 4)
      ];
      for (let i = 0; i < 8; i++) {
        const size = 0.53 + random() * 1.17;
        stamp(
          fans,
          p,
          size,
          size,
          size,
          color,
          i * 2.4,
          -0.08 - random() * 0.86,
        );
      }
    }
    if (rockOnly) return;
    const hue = 0.22 + random() * 0.16;
    for (let i = 0; i < 20; i++) {
      const q = p
          .clone()
          .add(new V(random() * 1.8 - 0.9, 0, random() * 1.8 - 0.9)),
        l = 0.34 + random() ** 2 * 1.36;
      q.y = bottom(q.x, q.z) - 0.085;
      stamp(
        grass,
        q,
        l,
        l,
        l,
        new T.Color().setHSL(hue, 0.56, 0.19 + random() * 0.14),
        random() * 6.28,
        -random() * 0.49,
      );
    }
  }
  function coral(p, kind) {
    const a = random() * PI * 2,
      scale = 0.48 + random() * 0.92;
    const color = [0xde4863, 0xfa9454, 0xc765ae, 0x8f68cf, 0xffb36a][
      Math.floor(random() * 5)
    ];
    if (kind === "sponge" || (!kind && random() < 0.29)) {
      for (let i = 0; i < 9; i++) {
        const r = scale * (0.083 + random() * 0.13),
          h = scale * (0.3 + random() * 0.9),
          q = p
            .clone()
            .add(
              new V(
                0.55 * sin(i * 2.4) * scale,
                h / 2,
                0.55 * cos(i * 2.4) * scale,
              ),
            );
        stamp(cup, q, r, h, r, color);
      }
      return;
    }
    if (kind === "anemone" || (!kind && random() < 0.24)) {
      const petals = [0xffb2a1, 0xb686dc, 0x76d7b0, 0xe78555][
        Math.floor(random() * 4)
      ];
      for (let i = 0; i < 68; i++) {
        const t = Math.sqrt(i / 68),
          a = i * 2.39996,
          r = scale * 0.4 * t,
          l = scale * (0.44 + random() * 0.31) * (1 - 0.25 * t);
        const q = p.clone().add(new V(r * cos(a), 0.015, -r * sin(a)));
        stamp(arms, q, l, l, l, petals, a, -t * 0.66);
      }
      return;
    }
    const fan = kind === "fan" || (!kind && random() < 0.53);
    function twig(q, dir, angle, n) {
      const r = scale * (fan ? 0.018 : 0.036) * (1 + n * 0.49),
        l = scale * (0.22 + n * 0.074) * (0.7 + 0.6 * random());
      const target = q
        .clone()
        .add(
          new V(
            sin(angle) * cos(dir),
            cos(angle),
            sin(angle) * sin(dir),
          ).multiplyScalar(l),
        );
      segment(bone, q, target, r, color);
      if (!n) {
        stamp(
          tips,
          target,
          r,
          r * 1.7,
          r,
          new T.Color(color).lerp(new T.Color(0xffedbb), 0.44),
        );
        return;
      }
      for (const sign of [-1, 1])
        twig(
          target,
          dir + (random() - 0.5) * (fan ? 0.25 : 2.6),
          angle * 0.73 + sign * (0.2 + random() * 0.47),
          n - 1,
        );
    }
    for (let i = -1; i <= 1; i++)
      twig(p, a + i * (fan ? 0.11 : 1.77), i * 0.84, fan ? 4 : 3);
  }
  return {
    kelp,
    meadow,
    coral,
    batches,
  };
}
