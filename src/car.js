// Procedural rally car. Local frame: +X forward, +Y up, +Z right.
// Lower body and greenhouse are separate bevelled extrusions so the glass sits
// in a real window opening with body-coloured pillars.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeSoftSprite } from './textures.js';

const WHEEL_RADIUS = 0.36;
const WHEELBASE = 2.62;
const HALF_WIDTH = 0.81;

function extrude(shapePts, depth, bevel = 0.045) {
  const shape = new THREE.Shape();
  shape.moveTo(shapePts[0][0], shapePts[0][1]);
  for (let i = 1; i < shapePts.length; i++) shape.lineTo(shapePts[i][0], shapePts[i][1]);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.8,
    bevelSegments: 3,
    curveSegments: 4,
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return geo;
}

export function createCar(tyreTex) {
  const root = new THREE.Group();
  root.name = 'car';

  // --- materials ----------------------------------------------------------
  const paint = new THREE.MeshPhysicalMaterial({
    color: 0x8e1c18,
    metalness: 0.32,
    roughness: 0.3,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.2,
  });
  const trim = new THREE.MeshStandardMaterial({ color: 0x141518, roughness: 0.6, metalness: 0.2 });
  const darkPaint = new THREE.MeshPhysicalMaterial({
    color: 0x17231f,
    metalness: 0.45,
    roughness: 0.3,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.15,
  });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x0b1013,
    metalness: 0.15,
    roughness: 0.04,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    envMapIntensity: 1.8,
  });
  const rubber = new THREE.MeshStandardMaterial({
    color: 0x131315,
    roughness: 0.94,
    metalness: 0,
    map: tyreTex.map,
    normalMap: tyreTex.normalMap,
    normalScale: new THREE.Vector2(1.0, 1.0),
  });
  if (tyreTex.map) {
    tyreTex.map.repeat.set(24, 1);
    tyreTex.normalMap.repeat.set(24, 1);
  }
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x33363b, metalness: 0.95, roughness: 0.26 });
  const discMat = new THREE.MeshStandardMaterial({ color: 0x70757a, metalness: 0.9, roughness: 0.45 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: 0xa8261f, metalness: 0.3, roughness: 0.4 });
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfdf6e2,
    emissive: 0xfff1c9,
    emissiveIntensity: 0.25,
    roughness: 0.18,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0x7c100e,
    emissive: 0xff2a12,
    emissiveIntensity: 0.25,
    roughness: 0.32,
  });
  const mudMat = new THREE.MeshStandardMaterial({ color: 0x821c17, roughness: 0.85, side: THREE.DoubleSide });

  // --- lower body ---------------------------------------------------------
  const lower = extrude(
    [
      [-2.02, -0.3],
      [-2.13, -0.06],
      [-2.06, 0.24],
      [-1.62, 0.33],
      [-0.6, 0.36],
      [0.52, 0.37],
      [0.9, 0.33],
      [1.62, 0.29],
      [2.03, 0.24],
      [2.11, 0.0],
      [2.04, -0.2],
      [1.88, -0.35],
      [1.0, -0.39],
      [-0.9, -0.39],
    ],
    1.62,
    0.05,
  );
  const body = new THREE.Mesh(lower, paint);
  body.castShadow = true;
  body.receiveShadow = true;
  root.add(body);

  // --- greenhouse (glass shell) ------------------------------------------
  const cabin = extrude(
    [
      [-1.42, 0.3],
      [-1.16, 0.84],
      [0.27, 0.88],
      [0.83, 0.32],
    ],
    1.42,
    0.02,
  );
  const cabinMesh = new THREE.Mesh(cabin, glass);
  cabinMesh.castShadow = true;
  root.add(cabinMesh);

  // roof in contrasting paint
  const roofShape = [
    [-1.2, 0.83],
    [-1.02, 0.885],
    [0.18, 0.905],
    [0.35, 0.86],
  ];
  const roof = new THREE.Mesh(extrude(roofShape, 1.46, 0.03), paint);
  roof.castShadow = true;
  root.add(roof);

  // pillars
  const addPillar = (x1, y1, x2, y2, z, thick = 0.075) => {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const g = new THREE.BoxGeometry(len, thick, 0.055);
    const m = new THREE.Mesh(g, paint);
    m.position.set((x1 + x2) / 2, (y1 + y2) / 2, z);
    m.rotation.z = Math.atan2(y2 - y1, x2 - x1);
    root.add(m);
  };
  for (const s of [-1, 1]) {
    addPillar(0.8, 0.34, 0.3, 0.86, s * 0.755); // A
    addPillar(-0.42, 0.31, -0.44, 0.88, s * 0.755); // B
    addPillar(-1.14, 0.84, -1.4, 0.32, s * 0.755); // C
    // window frame trim
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.03, 0.03), trim);
    frame.position.set(-0.55, 0.315, s * 0.762);
    root.add(frame);
  }

  // door shut lines and handles
  for (const s of [-1, 1]) {
    for (const x of [0.48, -0.86]) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.6, 0.006), trim);
      line.position.set(x, -0.03, s * (HALF_WIDTH + 0.055));
      root.add(line);
    }
    const handle = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.035, 0.03, 2, 0.012), trim);
    handle.position.set(-0.2, 0.2, s * (HALF_WIDTH + 0.06));
    root.add(handle);
  }

  // --- trim --------------------------------------------------------------
  const frontBumper = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.34, 1.64, 4, 0.08), trim);
  frontBumper.position.set(1.99, 0.03, 0);
  frontBumper.castShadow = true;
  root.add(frontBumper);

  const rearBumper = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.32, 1.58, 4, 0.08), trim);
  rearBumper.position.set(-2.03, 0.01, 0);
  root.add(rearBumper);

  const splitter = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.045, 1.5), trim);
  splitter.position.set(1.97, -0.21, 0);
  root.add(splitter);

  for (const s of [-1, 1]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.11, 0.09), trim);
    skirt.position.set(-0.1, -0.36, s * (HALF_WIDTH + 0.035));
    root.add(skirt);
  }

  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.17, 0.9), trim);
  grille.position.set(2.1, 0.13, 0);
  root.add(grille);
  for (let i = 0; i < 3; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.015, 0.9), new THREE.MeshStandardMaterial({ color: 0x3a3c40, metalness: 0.8, roughness: 0.4 }));
    slat.position.set(2.13, 0.07 + i * 0.06, 0);
    root.add(slat);
  }

  // bonnet vents + scoop
  for (const s of [-1, 1]) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.022, 0.14), trim);
    vent.position.set(1.2, 0.345, s * 0.4);
    vent.rotation.z = -0.09;
    root.add(vent);
  }

  // --- arches ------------------------------------------------------------
  for (const x of [WHEELBASE / 2, -WHEELBASE / 2]) {
    for (const s of [-1, 1]) {
      const flare = new THREE.Mesh(new THREE.TorusGeometry(WHEEL_RADIUS + 0.075, 0.07, 6, 20, Math.PI), trim);
      flare.position.set(x, -0.2, s * (HALF_WIDTH + 0.045));
      flare.scale.z = 0.7;
      flare.castShadow = true;
      root.add(flare);
      // arch shadow
      const inner = new THREE.Mesh(
        new THREE.CircleGeometry(WHEEL_RADIUS + 0.03, 18),
        new THREE.MeshBasicMaterial({ color: 0x050505, toneMapped: false }),
      );
      inner.position.set(x, -0.21, s * (HALF_WIDTH + 0.005));
      inner.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
      root.add(inner);
    }
  }

  // --- mirrors / lights / spoiler ---------------------------------------
  for (const s of [-1, 1]) {
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 0.13), trim);
    stalk.position.set(0.56, 0.63, s * (HALF_WIDTH + 0.1));
    root.add(stalk);
    const housing = new THREE.Mesh(new RoundedBoxGeometry(0.17, 0.095, 0.1, 3, 0.03), darkPaint);
    housing.position.set(0.54, 0.645, s * (HALF_WIDTH + 0.175));
    root.add(housing);
    const mirror = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.075), new THREE.MeshStandardMaterial({ color: 0x9aa6ad, metalness: 1, roughness: 0.05 }));
    mirror.position.set(0.455, 0.645, s * (HALF_WIDTH + 0.176));
    mirror.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2;
    root.add(mirror);

    const lamp = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.13, 0.36, 3, 0.03), lampMat);
    lamp.position.set(2.075, 0.16, s * 0.46);
    root.add(lamp);
    const tail = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.14, 0.3, 2, 0.02), tailMat);
    tail.position.set(-2.13, 0.14, s * 0.55);
    root.add(tail);
  }

  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 1.42), darkPaint);
  spoiler.position.set(-1.93, 0.9, 0);
  spoiler.rotation.z = 0.06;
  spoiler.castShadow = true;
  root.add(spoiler);
  for (const s of [-1, 1]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.19, 0.04), trim);
    strut.position.set(-1.9, 0.815, s * 0.52);
    root.add(strut);
  }

  // roof vent
  const vent = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.05, 0.24, 3, 0.02), trim);
  vent.position.set(0.02, 0.925, 0);
  root.add(vent);

  // mudflaps
  for (const s of [-1, 1]) {
    for (const x of [WHEELBASE / 2 - 0.55, -WHEELBASE / 2 - 0.45]) {
      const flap = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.32), mudMat);
      flap.position.set(x, -0.49, s * (HALF_WIDTH + 0.04));
      flap.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
      root.add(flap);
    }
  }

  // exhaust
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.17, 10), discMat);
  exhaust.rotation.z = Math.PI / 2;
  exhaust.position.set(-2.13, -0.25, 0.5);
  root.add(exhaust);

  // --- wheels ------------------------------------------------------------
  const wheels = [];
  const tyreGeo = makeTyreGeometry();
  const rimGeo = makeRimGeometry();
  const discGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.024, 18);
  discGeo.rotateX(Math.PI / 2);
  const caliperGeo = new THREE.BoxGeometry(0.09, 0.13, 0.06);

  for (let i = 0; i < 4; i++) {
    const wheel = new THREE.Group();
    const tyre = new THREE.Mesh(tyreGeo, rubber);
    tyre.castShadow = true;
    tyre.receiveShadow = true;
    wheel.add(tyre);
    wheel.add(new THREE.Mesh(rimGeo, rimMat));
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.z = -0.03;
    wheel.add(disc);
    const caliper = new THREE.Mesh(caliperGeo, caliperMat);
    caliper.position.set(0.12, 0.1, -0.075);
    wheel.add(caliper);
    wheels.push(wheel);
  }

  // --- soft contact shadow ----------------------------------------------
  const shadowTex = makeSoftSprite('rgba(0,0,0,0.9)', 'rgba(0,0,0,0)');
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(4.7, 2.35),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      toneMapped: false,
      color: 0x000000,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.renderOrder = 1;

  // subtle headlights
  const headlight = new THREE.SpotLight(0xffe6b8, 0, 40, 0.45, 0.7, 1.2);
  headlight.position.set(2.0, 0.2, 0);
  headlight.target.position.set(12, -0.6, 0);
  root.add(headlight);
  root.add(headlight.target);
  const tailLight = new THREE.PointLight(0xff3a1e, 0, 6, 2);
  tailLight.position.set(-2.2, 0.2, 0);
  root.add(tailLight);

  return {
    root,
    wheels,
    materials: { paint, trim, glass, rubber, rimMat, lampMat, tailMat },
    shadowTex,
    shadow,
    setLights(on) {
      headlight.intensity = on ? 16 : 0;
      tailLight.intensity = on ? 1.2 : 0;
      lampMat.emissiveIntensity = on ? 2.4 : 0.25;
      tailMat.emissiveIntensity = on ? 1.4 : 0.25;
    },
  };
}

function makeTyreGeometry() {
  const pts = [
    new THREE.Vector2(0.248, -0.138),
    new THREE.Vector2(0.328, -0.135),
    new THREE.Vector2(0.354, -0.1),
    new THREE.Vector2(0.36, -0.055),
    new THREE.Vector2(0.36, 0.055),
    new THREE.Vector2(0.354, 0.1),
    new THREE.Vector2(0.328, 0.135),
    new THREE.Vector2(0.248, 0.138),
  ];
  const geo = new THREE.LatheGeometry(pts, 44);
  geo.rotateX(Math.PI / 2);
  return geo;
}

function makeRimGeometry() {
  const parts = [];
  const barrel = new THREE.CylinderGeometry(0.247, 0.247, 0.21, 28, 1, true);
  barrel.rotateX(Math.PI / 2);
  parts.push(barrel);
  const face = new THREE.CylinderGeometry(0.238, 0.238, 0.028, 28);
  face.rotateX(Math.PI / 2);
  face.translate(0, 0, 0.065);
  parts.push(face);
  const hub = new THREE.CylinderGeometry(0.07, 0.07, 0.1, 14);
  hub.rotateX(Math.PI / 2);
  hub.translate(0, 0, 0.08);
  parts.push(hub);
  for (let i = 0; i < 10; i++) {
    const spoke = new THREE.BoxGeometry(0.038, 0.185, 0.032);
    spoke.translate(0, 0.115, 0.062);
    spoke.rotateZ((i / 10) * Math.PI * 2);
    parts.push(spoke);
  }
  return mergeGeometries(parts, false);
}
