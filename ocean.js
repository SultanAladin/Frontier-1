import * as T from "three";
// Crossing swell trains. Tangents are derivatives of the displaced surface.
export function ocean(scene) {
  const time = { value: 0 };
  const sea = new T.Mesh(
    new T.PlaneGeometry(1050, 1050, 420, 420).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: { time, hull: { value: new T.Matrix4() } },
      vertexShader: `
 uniform float time;varying vec3 P,N;varying float foam;
 void wave(vec2 d,float lengthWave,float a,float q,inout vec3 p,inout vec3 dx,inout vec3 dz){
 d=normalize(d);float k=6.283185/lengthWave;float phase=k*dot(d,position.xz)-sqrt(13.*k)*time;
 float c=cos(phase),s=sin(phase);p+=a*vec3(q*d.x*c,s,q*d.y*c);
 vec3 dv=a*k*vec3(-q*d.x*s,c,-q*d.y*s);dx+=dv*d.x;dz+=dv*d.y;foam+=a*k*q*s;}
 void main(){vec3 p=position,dx=vec3(1,0,0),dz=vec3(0,0,1);foam=0.;
 wave(vec2(.18,1.),420.,9.6,.72,p,dx,dz);wave(vec2(1.,.16),91.,4.4,.78,p,dx,dz);wave(vec2(.72,-.63),55.,2.4,.71,p,dx,dz);wave(vec2(.83,.31),29.,1.4,.6,p,dx,dz);wave(vec2(.32,1.),17.,.59,.56,p,dx,dz);
 N=normalize(cross(dz,dx));P=(modelMatrix*vec4(p,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`,
      fragmentShader: `uniform mat4 hull;varying vec3 P,N;varying float foam;uniform float time;
 float hash(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
 float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
 void main(){vec3 local=(hull*vec4(P,1.)).xyz;if(abs(local.x)<25.&&abs(local.z+230.)<293.)discard;vec2 q=P.xz*.63;float chop=noise(q+time*.85)+.45*noise(q*3.-time)+.19*noise(q*8.+time*2.);
 vec3 v=normalize(cameraPosition-P),n=normalize(N+vec3(dFdx(chop),0.,dFdy(chop))*.52);float f=pow(1.-max(dot(v,n),0.),4.);
 vec3 r=reflect(-v,n);float spec=pow(max(dot(r,normalize(vec3(.3,.51,-.8))),0.),74.);
 vec3 col=mix(vec3(.006,.027,.056),vec3(.029,.185,.2),smoothstep(-2.,12.,P.y+13.));col=mix(col,vec3(.27,.36,.46),.18+.7*f)+spec*.92;
 float wake=(1.-smoothstep(23.,38.,abs(P.x)))*step(-520.,P.z)*step(P.z,60.);
 float white=smoothstep(.49,.75,foam+.38*(chop-.55)+.45*wake);col=mix(col,vec3(.79,.9,1.),white*(.53+.38*chop));col=mix(col,vec3(.138,.193,.25),smoothstep(72.,300.,distance(P,cameraPosition)));gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
 }`,
    }),
  );
  sea.position.set(0, -13, -240);
  scene.add(sea);
  return (t, deck) => {
    time.value = t;
    deck.updateMatrixWorld(true);
    sea.material.uniforms.hull.value.copy(deck.matrixWorld).invert();
  };
}
