import * as T from "three";
// Deck-local shallow sheet. Each shared edge transfers the same volume out of
// the upstream cell and into its neighbour. Open scuppers drain at the rails.
export function deckWash(deck) {
  const W = 41,
    H = 294,
    N = W * H,
    dx = 50 / (W - 1),
    dz = 586 / (H - 1);
  const grid = new T.PlaneGeometry(50, 586, W - 1, H - 1)
    .rotateX(-Math.PI / 2)
    .translate(0, 0, -230);
  const depth = new Float32Array(N),
    change = new Float32Array(N),
    u = new Float32Array(N),
    v = new Float32Array(N),
    foam = new Float32Array(N);
  grid.setAttribute("water", new T.BufferAttribute(depth, 1));
  grid.setAttribute("froth", new T.BufferAttribute(foam, 1));
  const time = { value: 0 };
  const sheet = new T.Mesh(
    grid,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms: { time },
      vertexShader: `attribute float water,froth; varying vec3 p; varying vec2 state;
 void main(){p=position;state=vec2(water,froth);p.y+=.043+water;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
      fragmentShader: `varying vec3 p;varying vec2 state;uniform float time;
 float hash(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
 float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
 void main(){float h=state.x;if(h<.008)discard;
 vec2 q=p.xz*vec2(.73,1.4);float rip=noise(q+time*1.7)+.52*noise(q*3.7-time*2.)+.22*noise(q*9.+time);
 float froth=smoothstep(.72,1.36,state.y+.69*rip+.46*(1.-smoothstep(.02,.15,h)));
 float glint=pow(max(0.,sin(11.*rip+6.*h)),12.);
 vec3 col=mix(vec3(.025,.116,.155),vec3(.18,.37,.45),rip*.58)+.18*glint;
 col=mix(col,vec3(.88,.96,1.),froth);gl_FragColor=vec4(col,smoothstep(.008,.056,h)*min(.94,.34+.45*h+.47*froth));
 #include <colorspace_fragment>
 }`,
    }),
  );
  sheet.frustumCulled = false;
  deck.add(sheet);
  function flux(i, j, vel, d, gravity, dt) {
    let a = depth[i],
      b = depth[j];
    if (a + b < 0.001) {
      vel[i] = 0;
      return;
    }
    const speed = (vel[i] = T.MathUtils.clamp(
      (vel[i] + dt * (gravity + (14 * (a - b)) / d)) / (1 + 0.51 * dt),
      -9,
      9,
    ));
    const amount = ((speed * dt) / d) * (speed > 0 ? a : b);
    change[i] -= amount;
    change[j] += amount;
  }
  const rail = new T.Vector3();
  function step(t, dt) {
    change.fill(0);
    let gx = -12 * Math.sin(deck.rotation.z),
      gz = 12 * Math.sin(deck.rotation.x);
    for (let j = 0; j < H; j++)
      for (let x = 0; x < W; x++) {
        let i = j * W + x;
        if (x < W - 1) flux(i, i + 1, u, dx, gx, dt);
        if (j < H - 1) flux(i, i + W, v, dz, gz, dt);
        if (x === 0 || x === W - 1) {
          let side = x === 0 ? -1 : 1;
          rail.set(side * 25, 0, -523 + j * dz).applyMatrix4(deck.matrixWorld);
          const X = rail.x,
            Z = rail.z + 240;
          // Same dominant wave directions, amplitudes and phase speeds as the ocean shader.
          let crest =
            -13 +
            9.6 * Math.sin(0.01473 * (0.18 * X + Z) - 0.441 * t) +
            4.4 * Math.sin(0.0682 * (X + 0.16 * Z) - 0.947 * t) +
            2.4 * Math.sin(0.119 * (0.72 * X - 0.63 * Z) - 1.219 * t);
          const over = Math.max(0, crest - rail.y + 0.6);
          if (over > 0) {
            change[i] += dt * over * 1.55;
            u[x ? i - 1 : i] = -side * Math.min(9, over * 2 + 3);
            foam[i] = 1;
          } else change[i] -= depth[i] * dt * 2.3;
        }
      }
    for (let i = 0; i < N; i++) {
      foam[i] = Math.max(
        foam[i] * (1 - 1.6 * dt),
        Math.min(1, (Math.abs(change[i]) / dt) * 0.32),
      );
      depth[i] = Math.min(
        1.65,
        Math.max(0, depth[i] + change[i]) * (1 - 0.18 * dt),
      );
    }
  }
  const focus = new T.Vector3(0, 0, 0);
  let hold = 0;
  return {
    focus,
    depth,
    reset() {
      hold = 0;
      for (const a of [depth, u, v, foam]) a.fill(0);
    },
    update(t, dt) {
      time.value = t;
      while (dt > 0) {
        let h = Math.min(0.025, dt);
        step(t - dt, h);
        dt -= h;
      }
      hold -= dt;
      if (hold <= 0) {
        let best = 0,
          index = 0;
        for (let i = 0; i < N; i++) {
          let weight = depth[i] * (1 - Math.abs((i % W) - 20) / 22);
          if (weight > best) {
            best = weight;
            index = i;
          }
        }
        if (best > 0.02) {
          focus.set(
            -25 + (index % W) * dx,
            0,
            -523 + Math.floor(index / W) * dz,
          );
          hold = 6;
        }
      }
      grid.attributes.water.needsUpdate =
        grid.attributes.froth.needsUpdate = true;
    },
  };
}
