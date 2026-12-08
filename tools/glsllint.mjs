// Semantic lint for our GLSL. Not a full compiler, but it catches the
// expensive bugs: undeclared identifiers, calls to missing functions,
// swizzles on matN types, and varying mismatches between stages.
import { parser } from '@shaderfrog/glsl-parser';

const THREE_BUILTINS = new Set([
  'gl_Position','gl_FragColor','gl_PointSize','gl_PointCoord','gl_FragCoord','gl_FrontFacing',
  'position','normal','uv','uv2','modelMatrix','viewMatrix','projectionMatrix','modelViewMatrix',
  'normalMatrix','cameraPosition','isOrthographic','tangent','color','instanceMatrix','logDepthBufFC',
  'gl_InstanceID','gl_VertexID','gl_DepthRange','gl_MaxVertexAttribs',
]);
const GLSL_BUILTINS = `
sin cos tan asin acos atan sinh cosh tanh pow exp log exp2 log2 sqrt inversesqrt abs sign floor
ceil fract mod min max clamp mix step smoothstep length distance dot cross normalize faceforward
reflect refract matrixCompMult outerProduct transpose determinant inverse lessThan lessThanEqual
greaterThan greaterThanEqual equal notEqual any all not texture texture2D texture2DProj
textureLod textureCube dFdx dFdy dFdxFine dFdyFine fwidth round trunc mod289 permute
vec2 vec3 vec4 mat2 mat3 mat4 float int bool ivec2 ivec3 ivec4 bvec2 bvec3 bvec4 uint
`.trim().split(/\s+/);
const BUILTINS = new Set([...GLSL_BUILTINS, ...THREE_BUILTINS]);

const TYPE_KW = new Set(['float','int','bool','vec2','vec3','vec4','mat2','mat3','mat4','ivec2','ivec3','ivec4','sampler2D','samplerCube','uint']);

export function lintShader(src, stage, label) {
  const problems = [];
  // 1. Declaration / parameter / for-init collection via the AST when possible.
  const declared = new Set();
  for (const m of src.matchAll(/#define\s+(\w+)/g)) declared.add(m[1]);
  // comma-separated locals: "float a = 1.0, b = 2.0"
  for (const m of src.matchAll(/(?:float|int|bool|vec[234]|mat[234]|ivec[234])\s+([^;]+);/g)) {
    for (const n of m[1].split(',')) {
      const name = n.trim().split(/[\s=\[]/)[0];
      if (/^[A-Za-z_]\w*$/.test(name)) declared.add(name);
    }
  }
  for (const m of src.matchAll(/\b(?:uniform|varying|attribute|in|out|const)\s+(?:highp|mediump|lowp\s+)?(\w+)\s+([^;]+);/g)) {
    const type = m[1];
    if (!TYPE_KW.has(type)) continue;
    for (const n of m[2].split(',')) {
      const name = n.trim().split(/[\s=\[]/)[0];
      if (name) declared.add(name);
    }
  }
  // struct names + their fields (treat fields as declared)
  for (const m of src.matchAll(/struct\s+(\w+)\s*\{([^}]*)\}/g)) {
    declared.add(m[1]);
    for (const f of m[2].split(';')) {
      const name = f.trim().split(/[\s=\[]/)[0];
      if (name && !TYPE_KW.has(name)) declared.add(f.trim().split(/\s+/).pop());
    }
  }
  // locals: "<type> name" anywhere
  for (const m of src.matchAll(/\b(float|int|bool|vec2|vec3|vec4|mat2|mat3|mat4|ivec2|ivec3|ivec4)\s+([A-Za-z_]\w*)/g)) {
    declared.add(m[2]);
  }
  // function params and names
  for (const m of src.matchAll(/\b(\w+)\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*\{/g)) {
    declared.add(m[1]);
    for (const p of m[3].split(',')) {
      const parts = p.trim().split(/\s+/);
      if (parts.length >= 2) declared.add(parts[parts.length - 1].replace(/\[.*$/, ''));
    }
  }
  // for-loop counters
  for (const m of src.matchAll(/for\s*\(\s*\w+\s+([A-Za-z_]\w*)/g)) declared.add(m[1]);

  // 2. Remove comments/strings so we don't lint prose.
  const code = src.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/.*$/gm, ' ');

  // 3. Identifier use: anything followed by ( is a call, else a reference.
  const ignored = new Set([
    'if','else','for','while','do','return','break','continue','discard','struct','void','true','false',
    'main','precision','highp','mediump','lowp','define','ifdef','endif','ifndef','include','uniform','varying','attribute','tonemapping_fragment','colorspace_fragment','USE_INSTANCING','instanceMatrix','encodings_fragment','fog_fragment','dithering_fragment',
  ]);
  for (const m of code.matchAll(/\b([A-Za-z_]\w*)\b\s*(\()?/g)) {
    const name = m[1];
    const isCall = !!m[2];
    if (declared.has(name) || BUILTINS.has(name) || ignored.has(name)) continue;
    if (TYPE_KW.has(name)) continue;
    // member access: preceded by '.'
    const idx = m.index;
    if (idx > 0 && code[idx - 1] === '.') continue;
    // struct-ish field usage is common; only report calls and obvious refs
    problems.push(`${stage}: undeclared ${isCall ? 'function call' : 'identifier'} "${name}"`);
  }

  // 4. matN swizzles (illegal): variable known to be mat -> .xz etc.
  const matVars = new Set();
  for (const m of src.matchAll(/\bmat[234]\s+([A-Za-z_]\w*)/g)) matVars.add(m[1]);
  for (const m of src.matchAll(/\bmat[234]\s+([A-Za-z_]\w*)\s*\(/g)) matVars.add(m[1]);
  for (const v of matVars) {
    const re = new RegExp(`\\b${v}\\s*\\.\\s*([xyzwrgba]{2,4})\\b`, 'g');
    for (const m of src.matchAll(re)) {
      problems.push(`${stage}: illegal swizzle .${m[1]} on matrix "${v}"`);
    }
    const re2 = new RegExp(`\\b${v}\\s*\\.\\s*[xyzwrgba]\\b`, 'g');
    for (const m of src.matchAll(re2)) {
      problems.push(`${stage}: illegal component access on matrix "${v}"`);
    }
  }
  return problems;
}

export function lintProgram(vs, fs, label = '') {
  const out = [...lintShader(vs, 'vertex', label), ...lintShader(fs, 'fragment', label)];
  // varying match
  const getVaryings = (src, attr) => {
    const set = new Map();
    for (const m of src.matchAll(new RegExp(`\\b${attr}\\s+(?:highp|mediump|lowp\\s+)?(\\w+)\\s+(\\w+)`, 'g'))) {
      set.set(m[2], m[1]);
    }
    return set;
  };
  const vOut = getVaryings(vs, 'varying');
  const fIn = getVaryings(fs, 'varying');
  for (const [n, t] of vOut) {
    if (fIn.has(n) && fIn.get(n) !== t) out.push(`varying type mismatch "${n}": vs ${t} vs fs ${fIn.get(n)}`);
  }
  return out;
}
