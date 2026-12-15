import * as T from "three";
const { sin, cos, abs } = Math,
  smooth = T.MathUtils.smoothstep;
export function coast(scene) {
  const shore = (x) => 34 + 3 * sin(0.12 * x) + 1.6 * cos(0.29 * x);
  function height(x, z) {
    const d = shore(x) - z,
      edge = smooth(abs(x), 66, 112),
      beach = smooth(z, -55, -12),
      clear = smooth(abs(x - 39 * Math.round(x / 39)), 6, 16),
      dune =
        0.48 +
        0.23 * sin(0.17 * x + 0.07 * z) +
        0.21 * cos(0.22 * z + 0.1 * x) +
        0.08 * sin(0.55 * x + 0.33 * z);
    return (
      -0.04 +
      Math.min(0, d * 0.18) +
      smooth(d, 0, 12) *
        (edge * (4 + 19 * dune) +
          beach * clear * dune * 4 +
          0.047 * sin(x * 0.9 + z * 0.6))
    );
  }
  const geo = new T.PlaneGeometry(440, 460, 440, 460)
      .rotateX(-Math.PI / 2)
      .translate(0, 0, -130),
    p = geo.attributes.position,
    colors = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      y = height(x, z);
    p.setY(i, y);
    const c = new T.Color(0x716456)
      .lerp(new T.Color(0xd6bf93), smooth(shore(x) - z, 0, 12))
      .lerp(new T.Color(0x82785c), smooth(y, 1, 7));
    c.multiplyScalar(0.91 + 0.06 * sin(4 * x + z) + Math.random() * 0.13);
    colors.push(...c.toArray());
  }
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  scene.add(
    new T.Mesh(
      geo,
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
    ),
  );
  const sea = new T.PlaneGeometry(440, 150, 280, 100)
      .rotateX(-Math.PI / 2)
      .translate(0, 0, 90),
    time = { value: 0 };
  scene.add(
    new T.Mesh(
      sea,
      new T.ShaderMaterial({
        uniforms: { time },
        vertexShader: `uniform float time;varying vec2 q;void main(){vec3 p=position;q=p.xz;p.y=-.24+.21*sin(p.z*.82+time*1.7+sin(p.x*.3));gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
        fragmentShader: `varying vec2 q;uniform float time;void main(){float d=q.y-34.-3.*sin(.12*q.x)-1.6*cos(.29*q.x);if(d<0.)discard;float crest=sin(d*.87+time*1.7+.5*sin(q.x*2.));vec3 sea=mix(vec3(.19,.39,.4),vec3(.035,.10,.15),smoothstep(0.,40.,d));gl_FragColor=vec4(mix(sea,vec3(.82,.87,.8),smoothstep(.74,1.,crest)*(1.-smoothstep(1.,17.,d))),1.);
#include <colorspace_fragment>
}`,
      }),
    ),
  );
  return { height, time };
}
