import * as T from "three";
import { vehicle, rotateFans } from "./vehicle.js";
const V = T.Vector3,
  { sin, cos, PI, random, exp } = Math,
  tau = 2 * PI,
  clamp = T.MathUtils.clamp;
const noise = `float hash(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float cloud(vec2 p){float s=0.;float a=.5;for(int i=0;i<6;i++){s+=a*n(p);p=mat2(1.67,1.22,-1.22,1.67)*p+4.1;a*=.51;}return s;}\n`;
export function extinction() {
  const scene = new T.Scene(),
    clock = { value: 0 },
    sky = new T.Mesh(
      new T.SphereGeometry(490, 48, 24),
      new T.ShaderMaterial({
        side: T.BackSide,
        depthWrite: false,
        uniforms: { t: clock },
        vertexShader: `varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `varying vec3 ray;uniform float t;${noise}
 void main(){vec3 d=normalize(ray);float h=max(0.,d.y);float sun=length(d-normalize(vec3(.13,.145,-1.)));vec2 p=d.xz/(h+.11)*1.75+t*.014;float f=cloud(p+.8*cloud(p*1.8));float edge=cloud(p+vec2(.07,.04));vec3 haze=vec3(.62,.205,.108);vec3 c=mix(haze,vec3(.052,.075,.123),smoothstep(.0,.48,h));c+=vec3(1.,.23,.055)*exp(-sun*4.)*1.8;c+=vec3(4.,2.,.62)*(1.-smoothstep(.047,.054,sun));vec3 ash=mix(vec3(.22,.22,.235),vec3(.018,.025,.045),smoothstep(.33,.8,f));ash+=vec3(.9,.245,.085)*exp(-sun*3.)*(1.-f)*max(.2,1.+4.*(edge-f));c=mix(c,ash,smoothstep(.28,.58,f)*smoothstep(.02,.21,h));gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`,
      }),
    );
  scene.add(sky);
  scene.fog = new T.FogExp2(0xcb8271, 0.008);
  const sun = new T.DirectionalLight(0xffad79, 3.3);
  sun.position.set(15, 24, -90);
  scene.add(sun, new T.HemisphereLight(0xc2d5ff, 0x60372c, 1.2));
  const L = 340;
  function lane(s, x = 0, i = 0) {
    const u = clamp(s / L, 0, 1),
      spread = [0, -75, 82, -125, 124][i];
    return new V(
      50 + x + sin(PI * u) * (spread + 18 * sin(9 * u + i)),
      0,
      170 - s,
    );
  }
  const gate = new T.Mesh(
    new T.TorusGeometry(12, 0.52, 8, 64),
    new T.MeshBasicMaterial({ color: 0xffdc76 }),
  );
  gate.position.copy(lane(L)).y = 3;
  scene.add(gate);
  const beam = new T.Mesh(
    new T.CylinderGeometry(0.6, 2, 125),
    new T.MeshBasicMaterial({
      color: 0xffcf68,
      transparent: true,
      opacity: 0.63,
    }),
  );
  beam.position.copy(lane(L)).y = 62;
  scene.add(beam);
  const base = (x, z) =>
    1.3 * sin(x * 0.052 + z * 0.04) +
    1.1 * cos(z * 0.076) +
    0.23 * sin(0.29 * x) * cos(z * 0.3);
  const scars = [];
  function height(x, z) {
    let y = base(x, z);
    for (const b of scars) {
      let dx = x - b.x,
        dz = z - b.z;
      if (Math.abs(dx) > b.r * 1.6 || Math.abs(dz) > b.r * 1.6) continue;
      let d = Math.hypot(dx, dz) / b.r;
      y +=
        b.r *
        (0.21 * exp(-((d - 1) ** 2) * 31) - 0.48 * Math.max(0, 1 - d * d));
    }
    return Math.max(-8, y);
  }
  const ground = new T.PlaneGeometry(460, 460, 460, 460)
      .rotateX(-PI / 2)
      .translate(60, 0, 0),
    verts = ground.attributes.position;
  // Flat shading derives normals from fragment derivatives. Update only affected grid rows.
  function patch(b) {
    const r = Math.ceil(b.r * 1.6) + 1;
    for (
      let z = Math.max(0, Math.floor(b.z + 230) - r);
      z <= Math.min(460, Math.floor(b.z + 230) + r);
      z++
    ) {
      const lo = Math.max(0, Math.floor(b.x + 170) - r),
        hi = Math.min(460, Math.floor(b.x + 170) + r);
      if (hi < lo) continue;
      for (let x = lo; x <= hi; x++)
        verts.setY(z * 461 + x, height(x - 170, z - 230));
      verts.addUpdateRange((z * 461 + lo) * 3, (hi - lo + 1) * 3);
    }
    verts.needsUpdate = true;
  }
  function shape() {
    for (let i = 0; i < verts.count; i++)
      verts.setY(i, height(verts.getX(i), verts.getZ(i)));
    verts.needsUpdate = true;
    ground.computeVertexNormals();
  }
  shape();
  const stone = new T.MeshStandardMaterial({
    color: 0x434958,
    roughness: 0.62,
    flatShading: true,
  });
  stone.onBeforeCompile = (s) => {
    s.vertexShader =
      "varying vec3 geoP;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\ngeoP=position;",
      );
    s.fragmentShader =
      "varying vec3 geoP;\n" +
      noise +
      s.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
 vec2 uvRock=geoP.xz+geoP.y*.6;float shale=cloud(uvRock*vec2(.64,2.1));diffuseColor.rgb*=.23+1.9*shale*shale+.31*n(uvRock*11.);`,
      );
  };
  scene.add(new T.Mesh(ground, stone));
  function instances(g, m, n) {
    let b = new T.InstancedMesh(g, m, n);
    b.frustumCulled = false;
    scene.add(b);
    return b;
  }
  const obj = new T.Object3D();
  function put(b, i, p, w, h, l, rx = 0, ry = 0, rz = 0) {
    obj.position.copy(p);
    obj.scale.set(w, h, l);
    obj.rotation.set(rx, ry, rz);
    obj.updateMatrix();
    b.setMatrixAt(i, obj.matrix);
  }
  const spike = new T.DodecahedronGeometry(1, 0),
    a = spike.attributes.position;
  for (let i = 0; i < a.count; i++) {
    let y = a.getY(i),
      w = 1.05 - y * 0.77;
    a.setXYZ(i, a.getX(i) * w, y, a.getZ(i) * w);
  }
  spike.computeVertexNormals();
  const shards = instances(spike, stone, 2500),
    rubble = instances(new T.IcosahedronGeometry(1, 1), stone, 3000);
  // Isolated island outcrops rather than continuous boundaries.
  let k = 0,
    j = 0;
  const routes = Array.from({ length: 5 }, (_, i) =>
    Array.from({ length: 86 }, (_, n) => lane(n * 4, 0, i)),
  ).flat();
  for (let n = 0; n < 110; n++) {
    const p = new V(random() * 425 - 150, 0, random() * 420 - 210);
    if (routes.some((q) => q.distanceTo(p) < 34)) continue;
    for (let i = 0; i < 9; i++) {
      let h = 4 + random() ** 2 * 26;
      put(
        shards,
        k++,
        p
          .clone()
          .add(new V(random() * 10 - 5, h * 0.55 - 2, random() * 10 - 5)),
        h * 0.17,
        h,
        h * 0.12,
        random() - 0.5,
        random() * 6,
        random() - 0.5,
      );
    }
    for (let i = 0; i < 24; i++) {
      let w = 0.3 + random() * 3,
        q = p.clone().add(new V(random() * 35 - 17, 0, random() * 35 - 17));
      q.y = base(q.x, q.z);
      put(rubble, j++, q, w, w * 1.2, w, random(), random() * 6);
    }
  }
  for (let n = 0; n < 700; n++) {
    let q = new V(random() * 420 - 150, 0, random() * 420 - 210),
      w = 0.15 + random() ** 3 * 2;
    if (routes.some((p) => p.distanceTo(q) < 10) || j >= 3000) continue;
    q.y = base(q.x, q.z);
    put(rubble, j++, q, w, w, w, random(), random());
  }
  shards.count = k;
  rubble.count = j;
  const shade = instances(
    new T.CircleGeometry(1, 18).rotateX(-PI / 2),
    new T.MeshBasicMaterial({
      color: 0x090911,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
    5,
  );
  const cars = Array.from({ length: 5 }, (_, i) => {
    let mesh = vehicle();
    scene.add(mesh);
    return { mesh, s: -i * 6, x: (i - 2) * 3, v: 17, home: (i - 2) * 3 };
  });
  // Fixed-size particle pools, with a soft irregular opacity mask on each smoke sprite.
  function sprites(count, hot) {
    let g = new T.BufferGeometry(),
      data = new Float32Array(count * 3),
      sizes = new Float32Array(count),
      colors = new Float32Array(count * 3);
    for (let [key, array, size] of [
      ["position", data, 3],
      ["radius", sizes, 1],
      ["tint", colors, 3],
    ])
      g.setAttribute(key, new T.BufferAttribute(array, size));
    let m = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: hot ? T.AdditiveBlending : T.NormalBlending,
      vertexShader: `attribute float radius;attribute vec3 tint;varying vec3 c;void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(radius*650./max(.1,-p.z),1.,210.);c=tint;}`,
      fragmentShader: `varying vec3 c;void main(){vec2 p=gl_PointCoord-.5;float r=length(p);float alpha=1.-smoothstep(.0,.49,r);gl_FragColor=vec4(c,alpha*${hot ? "1." : "0.38"});
 #include <colorspace_fragment>
 }`,
    });
    let b = new T.Points(g, m);
    b.frustumCulled = false;
    scene.add(b);
    let i = 0;
    return {
      add(p, r, c) {
        if (i >= count) return;
        p.toArray(data, i * 3);
        sizes[i] = r;
        colors.set(c, i * 3);
        i++;
      },
      flush() {
        g.setDrawRange(0, i);
        for (let attr of Object.values(g.attributes)) attr.needsUpdate = true;
        i = 0;
      },
    };
  }
  const smoke = sprites(4200, false),
    fire = sprites(5500, true),
    chunks = instances(new T.IcosahedronGeometry(1), stone, 1400),
    embers = [],
    events = [],
    lights = Array.from({ length: 3 }, () => {
      let l = new T.PointLight(0xff5821, 0, 30);
      scene.add(l);
      return l;
    });
  let light = 0,
    serial = 0,
    impacts = 0,
    next = 0;
  function spawn(i, age = 0) {
    let type = i % 3,
      anchor = Math.min(L - 16, cars[i % 5].s + 40 + random() * 30),
      p = lane(anchor, (random() - 0.5) * 17, i % 5);
    if (i === 0) p = lane(43, -4);
    if (i === 1) p = lane(75, 7);
    if (i % 4 === 3) p = lane(anchor - random() * 90, (random() - 0.5) * 110);
    p.y = height(p.x, p.z) + (type === 2 ? 29 : 0);
    events.push({
      type,
      p,
      age,
      dir: new V((i % 2 ? 1 : -1) * (type === 1 ? 29 : 12), -38, -9),
      r: type === 2 ? 2.8 : 2 + random(),
      hit: false,
    });
  }
  function blast(p, r, air) {
    if (!air) {
      scars.push({ x: p.x, z: p.z, r: r * 2.6 });
      if (scars.length > 80) patch(scars.shift());
      patch(scars.at(-1));
      impacts++;
    }
    for (let i = 0; i < (air ? 50 : 86); i++) {
      let a = random() * tau,
        v = random() * 23;
      embers.push({
        p: p.clone(),
        v: new V(
          v * cos(a),
          air ? random() * 15 - 23 : random() * 24 + 2,
          v * sin(a),
        ),
        age: 0,
        r: i < 8 && air ? 0.72 : random() * 0.32,
        child: i < 8 && air,
      });
    }
  }
  for (let i = 0; i < 6; i++) spawn(serial++, -0.85 - i * 0.57);
  const birds = instances(
    new T.ConeGeometry(0.28, 1.4, 3),
    new T.MeshBasicMaterial({ color: 0x161926 }),
    60,
  );
  let focus, watched;
  function update(dt) {
    clock.value += dt;
    let t = clock.value;
    next -= dt;
    if (next < 0) {
      spawn(serial++, -3.6);
      next = 0.87 + random() * 0.46;
    }
    let ci = 0;
    light = 0;
    for (let l of lights) l.intensity = 0;
    // Distant shower behind the foreground bolides.
    for (let i = 0; i < 52; i++) {
      const u = (t * 0.21 + i * 0.618) % 1,
        p = new V(60 + sin(i * 39) * 174, 132 * (1 - u), cos(i * 17) * 175);
      p.x += u * 37;
      fire.add(p, 1.55, [1, 0.31, 0.08]);
      for (let j = 1; j < 19; j++) {
        p.y += 1.4;
        p.x -= 0.39;
        smoke.add(p, 1.9 + j * 0.16, [0.035, 0.039, 0.049]);
        if (j < 9) fire.add(p, 1.1 - j * 0.08, [0.9, 0.16, 0.03]);
      }
    }
    for (let e of events) {
      e.age += dt;
      let { age, p, dir, type, r } = e,
        air = type === 2,
        q = p.clone().addScaledVector(dir, Math.min(0, age));
      if (age >= 0 && !e.hit) {
        e.hit = true;
        blast(p, r, air);
        focus = e;
        e.step = 0;
      }
      if (type === 1 && age >= 0) {
        let f = Math.min(age, 1.55);
        q.addScaledVector(dir, f * (1 - f * 0.3));
        q.y = height(q.x, q.z) + 0.6;
        if (f > e.step + 0.105) {
          blast(q, 1.03, false);
          e.step = f;
        }
      }
      if (age < 0 || (type === 1 && age < 1.55)) {
        put(chunks, ci++, q, r, r, r, t * 2, t * 3);
        fire.add(q, r * 4, [1, 0.25, 0.035]);
        for (let i = 0; i < 50; i++) {
          let u = i / 50,
            b = q.clone().addScaledVector(dir, -u * 0.92);
          if (age > 0) b.y = q.y + u * 6;
          b.x += sin(i * 4 + t * 5) * u * 2;
          b.z += cos(i * 8) * u * 2;
          smoke.add(b, r * (1.6 + u * 3), [0.035, 0.036, 0.048]);
          if (i < 20) fire.add(b, r * 1.65 * (1 - i / 21), [1, 0.18, 0.025]);
        }
      }
      if (age >= 0) {
        if (age < 0.56) {
          fire.add(q, 30 * (1 - age), [1, 0.52, 0.13]);
          if (light < 3) {
            let l = lights[light++];
            l.position.copy(q).y += 3;
            l.intensity = 2100 * (1 - age / 0.56);
          }
        }
        for (let i = 0; i < 65; i++) {
          let a = i * 2.4,
            u = (i * 0.618) % 1,
            b = q
              .clone()
              .add(
                new V(
                  cos(a) * (2 + u * 4) + age * 1.2,
                  age * (1 + u * 4),
                  sin(a) * (2 + u * 4),
                ),
              );
          smoke.add(
            b,
            (3 + age * 1.8) * Math.min(1, 8 - age),
            [0.048, 0.044, 0.052],
          );
          if (!air && i < 20) {
            b.y = height(b.x, b.z) + 0.3;
            fire.add(b, 1 + sin(t * 9 + i) * 0.5, [1, 0.12, 0.01]);
          }
        }
      }
    }
    for (let i = events.length - 1; i >= 0; i--)
      if (events[i].age > 8) events.splice(i, 1);
    for (let i = embers.length - 1; i >= 0; i--) {
      let b = embers[i];
      b.age += dt;
      b.v.y -= 22 * dt;
      b.p.addScaledVector(b.v, dt);
      if (b.age > 3 || b.p.y < height(b.p.x, b.p.z) - 0.15) {
        if (b.child) blast(b.p, 0.68, false);
        embers.splice(i, 1);
        continue;
      }
      if (ci < 1400 && b.r > 0.12)
        put(chunks, ci++, b.p, b.r, b.r, b.r, b.age * 5, i);
      fire.add(b.p, b.r * 2 + 0.16, [1, 0.24, 0.03]);
      if (b.child) smoke.add(b.p, 2, [0.06, 0.04, 0.03]);
    }

    chunks.count = ci;
    chunks.instanceMatrix.needsUpdate = true;
    smoke.flush();
    fire.flush();
    if (cars.every((c) => c.s >= L)) cars.forEach((c, i) => (c.s = -6 * i));
    cars.forEach((c, i) => {
      let cost = Infinity,
        goal = c.x;
      for (let x = -9; x <= 9; x += 3) {
        let risk = Math.abs(x - c.home) * 0.3 + Math.abs(x - c.x) * 0.55;
        for (let s of [5, 11, 17]) {
          let p = lane(c.s + s, x, i);
          risk += Math.abs(height(p.x, p.z) - base(p.x, p.z)) * 4;
          for (let e of events)
            if (e.age > -1.5 && e.age < 1 && e.type !== 2)
              risk += Math.max(0, 10 - p.distanceTo(e.p));
        }
        if (risk < cost) {
          cost = risk;
          goal = x;
        }
      }
      c.x += clamp(goal - c.x, -dt * 8, dt * 8);
      c.v = T.MathUtils.damp(c.v, cost > 10 ? 7 : 17 + i * 0.19, 3, dt);
      c.s = Math.min(
        L,
        c.s + (dt * c.v) / lane(c.s, 0, i).distanceTo(lane(c.s + 1, 0, i)),
      );
      if (c.s > L - 24) c.x = T.MathUtils.damp(c.x, c.home, 4, dt);
      let p = lane(c.s, c.x, i),
        q = lane(c.s + 4, c.x, i);
      p.y = height(p.x, p.z) + 1.3;
      q.y = height(q.x, q.z) + 1.3;
      put(
        shade,
        i,
        p.clone().add(new V(0, -1.18, 0)),
        1.55,
        1,
        2.2,
        0,
        Math.atan2(q.x - p.x, q.z - p.z),
      );
      shade.instanceMatrix.needsUpdate = true;
      c.mesh.position.copy(p);
      c.mesh.lookAt(p.clone().multiplyScalar(2).sub(q));
      rotateFans(c.mesh, dt, 1400);
    });
    for (let i = 0; i < 30; i++)
      for (let side of [-1, 1]) {
        let p = lane(
          cars[0].s + 46 + i * 0.85,
          17 * sin(t * 0.4) + sin(i * 34) * 9,
        );
        p.y = 12 + sin(i * 8) * 4 + sin(t + i);
        p.x += side * 0.51;
        put(
          birds,
          2 * i + (side + 1) / 2,
          p,
          0.46,
          1,
          0.2,
          0,
          0,
          PI / 2 + side * 0.57 * sin(t * 7 + i),
        );
      }
    birds.instanceMatrix.needsUpdate = true;
    return `07  /  EXTINCTION   ·   ${impacts} CRATERS   ·   ${cars.filter((c) => c.s >= L).length}/5 AT EXIT`;
  }
  function view(camera, mode) {
    const lead = cars.find((c) => c.s < L) || cars[0];
    let p = lane(lead.s);
    if (mode === "bull") {
      if (!watched || watched.age > 1.9)
        watched =
          events.find((e) => e.age < 0 && e.age > -2) || focus || events[0];
      let e = watched;
      p = e.p.clone();
      camera.position.copy(p).add(new V(14, 12, 24));
      camera.lookAt(p.add(new V(0, 9, 0)));
    } else {
      camera.position.copy(lane(lead.s - 22, lead.x + 2, cars.indexOf(lead)));
      camera.position.y = 12;
      camera.lookAt(lane(lead.s + 14, lead.x, cars.indexOf(lead)).setY(5));
    }
  }
  return { scene, update, view, cars, events, scars };
}
