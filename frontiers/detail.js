import * as T from "three";
import { sin, cos, random, PI, point, abs } from "./nature.js";
// Variation is anchored in world space, so adjacent tiles share the same grain.
export function finishGround(material, id) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "varying vec3 patchCoord;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\npatchCoord=position;",
      );
    shader.fragmentShader =
      `varying vec3 patchCoord;
 float grain2(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
 float soft(vec2 p){vec2 f=fract(p);f=f*f*(3.-2.*f);vec2 i=floor(p);return mix(mix(grain2(i),grain2(i+vec2(1,0)),f.x),mix(grain2(i+vec2(0,1)),grain2(i+1.),f.x),f.y);}
 ` +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
 vec2 q=patchCoord.xz;
 float patches=soft(q*.33)+.47*soft(q*2.)+.28*soft(q*6.);
 diffuseColor.rgb*=.52+.48*patches+.15*grain2(floor(q*36.));
 ${id === 27 ? "diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.79,.68,.59),smoothstep(1.,1.35,patches)*.55);" : ""}
 ${id === 25 || id === 20 ? "vec2 grout=abs(fract(q*vec2(.34,.61)+.02*patches)-.5);diffuseColor.rgb*=1.-.32*smoothstep(.481,.499,max(grout.x,grout.y));" : ""}`,
      );
  };
}
export function scatter(e, height) {
  const { id, center, part, box, rock, limb } = e;
  if (id === 18 || id === 19) return;
  for (let i = 0; i < 2400; i++) {
    const s = random() * 1135 - 25,
      x = center(s) + (random() - 0.5) * 143,
      y = height(x, s),
      r = 0.14 + random() ** 3 * 1.08;
    if (id === 16) {
      if (y < -0.5 && i % 3 === 0) {
        part("rod", 0x556524, x, 0.12, -s, r, 0.07, r);
        part("tip", 0xf1c38c, x, 0.38, -s, 0.42, 0.64, 0.42);
      }
      continue;
    }
    if (id === 23) {
      box(
        i % 2 ? 0x895437 : 0x454447,
        x,
        y + 0.11,
        -s,
        r * 1.7,
        0.16,
        r * 0.72,
        random(),
        i,
        0.16,
      );
      if (i % 4 === 0)
        part("rod", 0x292b2a, x, y + 0.2, -s, 1.29, 0.48, 1.29, 0.26, i);
      continue;
    }
    if (id === 24 || id === 28) {
      if (i % 4 === 0) rock(0x314842, x, y, -s, r * 2, r, r * 1.47, i, 0.22);
      continue;
    }
    if (id === 25 && abs(x) < 44) continue;
    rock(
      id === 27 ? 0xd6a373 : 0x796b56,
      x,
      y,
      -s,
      r * 1.5,
      0.7 * r,
      1.2 * r,
      0.3,
      i,
    );
    if (id !== 27 && i % 3 === 0)
      for (let n = 0; n < 5; n++)
        part(
          "leaf",
          id === 26 ? 0x4f683b : 0x927e3a,
          x + 0.36 * sin(n),
          y + 0.48 * r,
          -s + 0.4 * cos(n),
          0.37,
          1.6 * r,
          0.16,
          0.72,
          n,
        );
  }
  if (id === 20) {
    for (const [j, s] of e.stations.entries())
      for (let n = 0; n < 20; n++) {
        const x = center(s) + (j % 2 ? 1 : -1) * (23 + random() * 31),
          z = s + random() * 52;
        box(0x97836a, x, 0.47, -z, 3, 2, 4, 0.3, n, 0.1);
        for (let k = 0; k < 3; k++)
          part("leaf", 0x547033, x, 1.65, -z, 1, 2.1, 0.36, 0.77, k * 2);
      }
  }
  if (id === 27) {
    for (let i = 0; i < 90; i++) {
      const s = i * 12,
        x = e.path(i % 2 ? 1.5 : -1.5, s),
        y = height(x, s);
      for (let j = 0; j < 9; j++) {
        const h = 1 + random() * 5;
        part(
          "tip",
          j % 2 ? 0xecdabe : 0xb8b8af,
          x + 2 * sin(j),
          y + h * 0.38,
          -s + cos(j) * 2,
          1.36,
          h,
          1,
          0.44,
          j,
        );
      }
    }
  }
  if (id === 17) {
    for (let i = 0; i < 15; i++) {
      const s = i * 72 + 30,
        X = center(s) + (i % 2 ? 1 : -1) * 52;
      for (let j = 0; j < 14; j++) {
        const z = s + j * 4,
          x = X + 3 * sin(z * 0.05);
        box(0x705239, x, height(x, z) + 1, -z, 0.19, 2, 0.25);
        if (j)
          for (let h of [0.65, 1.46])
            limb(
              "box",
              0xb9a178,
              point(x, height(x, z) + h, z),
              point(X + 3 * sin((z - 4) * 0.05), height(x, z - 4) + h, z - 4),
              0.17,
            );
      }
    }
  }
}
// Cull the kilometre-long scenery by section instead of submitting every tree and wall per frame.
export function chunks(scene) {
  const m = new T.Matrix4(),
    c = new T.Color();
  for (const b of [...scene.children]) {
    if (!b.isInstancedMesh || b.userData.dynamic || b.count < 260) continue;
    const bins = new Map();
    for (let i = 0; i < b.count; i++) {
      b.getMatrixAt(i, m);
      const row = Math.floor(m.elements[14] / 93);
      if (!bins.has(row)) bins.set(row, []);
      bins.get(row).push(i);
    }
    for (const indices of bins.values()) {
      const sub = new T.InstancedMesh(b.geometry, b.material, indices.length);
      indices.forEach((i, j) => {
        b.getMatrixAt(i, m);
        b.getColorAt(i, c);
        sub.setMatrixAt(j, m);
        sub.setColorAt(j, c);
      });
      sub.computeBoundingSphere();
      scene.add(sub);
    }
    scene.remove(b);
    b.dispose();
  }
}
