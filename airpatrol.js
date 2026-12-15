import * as T from "three";
const V = T.Vector3;
export function searchlight(scene, color, intensity, range, angle) {
  const light = new T.SpotLight(color, intensity, range, angle, 0.52, 1.5);
  const geometry = new T.ConeGeometry(Math.tan(angle), 1, 24, 1, true)
    .translate(0, -0.5, 0)
    .rotateX(-Math.PI / 2);
  const cone = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: { tint: { value: new T.Color(color) } },
      vertexShader: `varying float d;void main(){d=position.z;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform vec3 tint;varying float d;void main(){gl_FragColor=vec4(tint,.16*pow(max(0.,1.-d),2.));}`,
    }),
  );
  scene.add(light, light.target, cone);
  return (a, b) => {
    light.position.copy(a);
    light.target.position.copy(b);
    cone.position.copy(a);
    cone.scale.setScalar(a.distanceTo(b));
    cone.lookAt(b);
  };
}
export function airPatrol(scene, z, i, wreck = false) {
  const root = new T.Group();
  scene.add(root);
  const dark = 0x172128,
    green = 0x414f4c,
    glass = 0x183547;
  function part(parent, geometry, c, x, y, z, w, h, d, lit = false) {
    const mesh = new T.Mesh(
      geometry,
      lit
        ? new T.MeshBasicMaterial({ color: c })
        : new T.MeshStandardMaterial({ color: c, roughness: 0.42 }),
    );
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    parent.add(mesh);
    return mesh;
  }
  const cube = new T.BoxGeometry(),
    ball = new T.SphereGeometry(1, 20, 12);
  part(root, ball, green, 0, 0, 0, 1.52, 1.46, 3.84);
  part(root, ball, glass, 0, 0.34, 1.64, 1.49, 1.18, 2.2);
  part(root, cube, dark, 0, 0.74, 3.23, 0.11, 1.3, 1.01).rotation.x = -0.56;
  part(
    root,
    new T.CylinderGeometry(0.24, 0.85, 8, 12),
    green,
    0,
    0.52,
    -6,
    1,
    1,
    1,
  ).rotation.x = -1.46;
  part(root, cube, green, 0, 1.7, -9.71, 0.21, 3.2, 1.1).rotation.x = -0.35;
  part(root, cube, green, 0, 1, -8, 4, 0.16, 0.76);
  for (const s of [-1, 1]) {
    part(root, ball, green, s * 0.76, 1.16, -0.84, 0.59, 0.56, 1.98);
    part(root, cube, dark, s * 1.22, -1.82, 0, 0.14, 0.15, 5.7);
    for (let f of [-1, 1]) {
      part(
        root,
        cube,
        dark,
        s * 1.05,
        -1.33,
        f * 1.41,
        0.12,
        1.13,
        0.14,
      ).rotation.z = s * 0.36;
      part(root, cube, glass, s * 1.48, 0.2, f * 0.65, 0.07, 1.02, 1.09);
    }
    part(
      root,
      ball,
      s > 0 ? 0xff3322 : 0x33ffaa,
      s * 1.55,
      0.1,
      0,
      0.12,
      0.12,
      0.12,
      true,
    );
  }
  part(root, cube, dark, 0, 1.86, 0, 0.22, 1.35, 0.22);
  const rotor = part(root, ball, dark, 0, 2.48, 0, 0.48, 0.23, 0.48),
    tail = part(root, ball, dark, 0.29, 1.53, -9.54, 0.13, 0.13, 0.13);
  for (let j = 0; j < 2; j++) {
    part(rotor, cube, dark, 0, 0, 0, 34, 0.32, 0.75).rotation.y =
      (j * Math.PI) / 2;
    part(tail, cube, dark, 0, 0, 0, 0.56, 19, 1.4).rotation.x =
      (j * Math.PI) / 2;
  }
  if (wreck) {
    rotor.rotation.x = 0.66;
    rotor.scale.x = 0.19;
    return { root };
  }
  const lamp = part(
      root,
      ball,
      0xfff5cb,
      0,
      -1.23,
      1.72,
      0.3,
      0.28,
      0.32,
      true,
    ),
    beam = searchlight(scene, 0xfff3cd, 2400, 52, 0.19);
  return {
    root,
    update(t) {
      const a = t * 0.155 + i * Math.PI;
      root.position.set(
        114 * Math.sin(a),
        22 + 2 * Math.cos(3 * a),
        z + 4 * Math.cos(a),
      );
      root.rotation.set(
        0.07,
        Math.atan2(114 * Math.cos(a), -4 * Math.sin(a)),
        0.26 * Math.sin(a),
        "YXZ",
      );
      rotor.rotation.y = t * 32;
      tail.rotation.x = t * 44;
      beam(
        lamp.getWorldPosition(new V()),
        new V(root.position.x + 12 * Math.cos(a), 0, z + 7 * Math.sin(t)),
      );
    },
  };
}
export function plane(scene, broken = false) {
  const root = new T.Group();
  scene.add(root);
  function part(c, x, y, z, w, h, d, g = new T.BoxGeometry()) {
    const m = new T.Mesh(
      g,
      new T.MeshStandardMaterial({ color: c, roughness: 0.69 }),
    );
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    root.add(m);
    return m;
  }
  const green = broken ? 0x424340 : 0x657066,
    black = 0x22282a;
  part(green, 0, 0, 0, 0.92, 0.91, 5.8, new T.SphereGeometry(1, 16, 12));
  part(black, 0, 0.77, -0.34, 0.68, 0.67, 1.67, new T.SphereGeometry(1, 12, 8));
  part(green, 0, 1, 4.45, 0.2, 2, 1.68).rotation.x = 0.35;
  part(green, 0, 0.34, 4.36, 4.5, 0.23, 1.23);
  for (const s of [-1, 1]) {
    let wing = part(green, s * 3.7, 0, -0.38, 6.3, 0.27, 2.32);
    wing.rotation.y = -s * 0.12;
    wing.rotation.z = broken && s === 1 ? 0.65 : s * 0.06;
    if (!broken || s < 0)
      part(0xe6bc67, s * 5.8, 0.32, -0.11, 0.7, 0.3, 2.3).rotation.y =
        -s * 0.12;
  }
  part(black, 0, 0, -4.9, 0.65, 0.65, 0.84, new T.SphereGeometry(1, 16, 8));
  const prop = part(black, 0, 0, -5.42, 0.23, 4, 0.13);
  return { root, prop };
}
