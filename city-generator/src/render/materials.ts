/**
 * Material palette keyed by the generator's channel names, plus the shader patch that
 * clips geometry by install day and adds a warm "fresh pour" glow at the construction front.
 */
import {
  Color,
  DoubleSide,
  FrontSide,
  MeshDepthMaterial,
  MeshStandardMaterial,
  RGBADepthPacking,
  type Material,
} from 'three';

/** The subset of three's shader-compile parameters that the clip patch touches. */
interface Shader {
  uniforms: Record<string, { value: unknown }>;
  vertexShader: string;
  fragmentShader: string;
}

export interface PaletteEntry {
  color: string;
  roughness: number;
  metalness: number;
  emissive?: string;
  emissiveIntensity?: number;
  opacity?: number;
  transparent?: boolean;
  doubleSide?: boolean;
  envMapIntensity?: number;
}

export const PALETTE: Record<string, PaletteEntry> = {
  ground: { color: '#6e6c67', roughness: 0.95, metalness: 0 },
  soil: { color: '#5d4a3b', roughness: 1, metalness: 0 },
  asphalt: { color: '#2a2b2e', roughness: 0.88, metalness: 0 },
  paving: { color: '#9b9890', roughness: 0.9, metalness: 0 },
  curb: { color: '#bcb9b1', roughness: 0.85, metalness: 0 },
  paint: { color: '#ece9e0', roughness: 0.6, metalness: 0 },
  grass: { color: '#4d7a37', roughness: 0.95, metalness: 0 },
  lamp: { color: '#3b3f45', roughness: 0.45, metalness: 0.7 },
  light_emit: { color: '#fff1d6', roughness: 0.3, metalness: 0, emissive: '#ffd9a0', emissiveIntensity: 2.2 },
  tree_leaf: { color: '#3f6d2c', roughness: 0.8, metalness: 0 },
  bark: { color: '#4b3b2c', roughness: 0.95, metalness: 0 },
  hulk: { color: '#6a4a34', roughness: 0.92, metalness: 0.15 },
  tire: { color: '#141414', roughness: 0.9, metalness: 0 },
  rubble: { color: '#7c7872', roughness: 1, metalness: 0 },
  rebar: { color: '#8c9196', roughness: 0.35, metalness: 0.85 },
  rebar_exposed: { color: '#8a4a24', roughness: 0.78, metalness: 0.25 },
  concrete: { color: '#b8b6b0', roughness: 0.88, metalness: 0 },
  precast: { color: '#cbc7bd', roughness: 0.7, metalness: 0 },
  stone: { color: '#d2c9b8', roughness: 0.72, metalness: 0 },
  terrazzo: { color: '#d0cbc1', roughness: 0.4, metalness: 0 },
  membrane: { color: '#2d3136', roughness: 0.7, metalness: 0 },
  metal_panel: { color: '#a3acb5', roughness: 0.35, metalness: 0.75 },
  alu: { color: '#bcc3ca', roughness: 0.3, metalness: 0.85 },
  alu_light: { color: '#dadfe4', roughness: 0.3, metalness: 0.75 },
  spandrel: { color: '#30353b', roughness: 0.5, metalness: 0.2 },
  solar: { color: '#1c2b48', roughness: 0.2, metalness: 0.45 },
  steel: { color: '#7d8590', roughness: 0.3, metalness: 0.9 },
  timber: { color: '#a77d4f', roughness: 0.65, metalness: 0 },
  desk: { color: '#8b6d4e', roughness: 0.55, metalness: 0 },
  carpet: { color: '#4b5059', roughness: 1, metalness: 0 },
  ceiling: { color: '#ecece7', roughness: 0.9, metalness: 0 },
  pipe_water: { color: '#2f6fb5', roughness: 0.4, metalness: 0.5 },
  pipe_drain: { color: '#6b786e', roughness: 0.6, metalness: 0 },
  pipe_fire: { color: '#b52a2e', roughness: 0.4, metalness: 0.3 },
  pipe_power: { color: '#e2a52b', roughness: 0.45, metalness: 0.2 },
  duct: { color: '#c9ccd0', roughness: 0.45, metalness: 0.6 },
  glass_clear: { color: '#a6d6ea', roughness: 0.04, metalness: 0.1, opacity: 0.32, transparent: true, doubleSide: true, envMapIntensity: 1.6 },
  glass: { color: '#6c9fb6', roughness: 0.06, metalness: 0.1, opacity: 0.55, transparent: true, doubleSide: true, envMapIntensity: 1.4 },
  light: { color: '#fff3d8', roughness: 0.3, metalness: 0, emissive: '#ffe4b5', emissiveIntensity: 2.5 },
  signage: { color: '#f2f2f2', roughness: 0.4, metalness: 0, emissive: '#ffffff', emissiveIntensity: 0.4 },
  roof_plant: { color: '#5f666d', roughness: 0.5, metalness: 0.5 },
  solar_panel: { color: '#1c2b48', roughness: 0.2, metalness: 0.45 },
  reception: { color: '#6a5a4a', roughness: 0.5, metalness: 0 },
  feature_wall: { color: '#3c3f44', roughness: 0.7, metalness: 0 },
  lawn: { color: '#557f3c', roughness: 0.95, metalness: 0 },
  garden: { color: '#4a6d33', roughness: 0.9, metalness: 0 },
  road: { color: '#2a2b2e', roughness: 0.88, metalness: 0 },
  marking: { color: '#e6e3da', roughness: 0.6, metalness: 0 },
  debris: { color: '#6d6a65', roughness: 1, metalness: 0 },
  damage_fragment: { color: '#8e8a83', roughness: 0.95, metalness: 0 },
  damage_stub: { color: '#9d9a94', roughness: 0.9, metalness: 0 },
  vehicle: { color: '#5b6068', roughness: 0.4, metalness: 0.6 },
  car_body: { color: '#5b6068', roughness: 0.4, metalness: 0.6 },
  car_glass: { color: '#1d2a33', roughness: 0.05, metalness: 0.1, opacity: 0.5, transparent: true, doubleSide: true },
  window: { color: '#8fb9cc', roughness: 0.06, metalness: 0.1, opacity: 0.45, transparent: true, doubleSide: true, envMapIntensity: 1.4 },
  wall_panel: { color: '#c3c0b8', roughness: 0.8, metalness: 0 },
  pile: { color: '#8b8a85', roughness: 0.9, metalness: 0 },
  pile_cage: { color: '#8c9196', roughness: 0.35, metalness: 0.85 },
  pile_cap: { color: '#b1afa8', roughness: 0.88, metalness: 0 },
  slab: { color: '#bab8b2', roughness: 0.88, metalness: 0 },
  column: { color: '#b6b4ae', roughness: 0.88, metalness: 0 },
  beam: { color: '#b3b1ab', roughness: 0.88, metalness: 0 },
  wall: { color: '#bdbbb5', roughness: 0.88, metalness: 0 },
  parapet: { color: '#c0bdb5', roughness: 0.85, metalness: 0 },
  plinth: { color: '#8f8b84', roughness: 0.8, metalness: 0 },
  canopy: { color: '#3c4046', roughness: 0.5, metalness: 0.4 },
  storefront: { color: '#2b3137', roughness: 0.2, metalness: 0.4 },
  balcony: { color: '#d4d1ca', roughness: 0.8, metalness: 0 },
  stair: { color: '#aaa79f', roughness: 0.8, metalness: 0 },
  antenna: { color: '#d0d4d8', roughness: 0.35, metalness: 0.8 },
  tree: { color: '#3f6d2c', roughness: 0.8, metalness: 0 },
  deadtree: { color: '#4a4138', roughness: 0.95, metalness: 0 },
};

const FALLBACK: PaletteEntry = { color: '#8a8a8a', roughness: 0.7, metalness: 0.1 };

export function paletteFor(name: string): PaletteEntry {
  const exact = PALETTE[name];
  if (exact) return exact;
  // Exposed-rebar and variant layers fall back to the base material name.
  const base = name.replace(/_exposed$|_panel$|_light$/, '');
  return PALETTE[base] ?? FALLBACK;
}

/** Shared uniforms: every material patched by withClip reads these. */
export const clipUniforms = {
  uScrub: { value: 1 },
  uFresh: { value: 0.02 },
  uGlow: { value: 1 },
};

const VERT_DECL = /* glsl */ `
attribute float aTime;
varying float vInstall;
`;
const VERT_BODY = /* glsl */ `
vInstall = aTime;
`;
const FRAG_DECL = /* glsl */ `
uniform float uScrub;
uniform float uFresh;
uniform float uGlow;
varying float vInstall;
`;
const FRAG_BODY = /* glsl */ `
if (vInstall > uScrub) discard;
`;
const FRAG_GLOW = /* glsl */ `
{
  float age = uScrub - vInstall;
  float fresh = (1.0 - smoothstep(0.0, uFresh, age)) * uGlow;
  totalEmissiveRadiance += vec3(1.0, 0.55, 0.22) * fresh * 1.4;
}
`;

/** Patch a standard material so that its geometry is clipped by the construction scrubber. */
type CompileParams = Parameters<Material['onBeforeCompile']>[0];

export function withClip(material: Material): Material {
  const mat = material as MeshStandardMaterial;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (params: CompileParams, renderer) => {
    prev?.call(mat, params, renderer);
    const shader = params as unknown as Shader;
    shader.uniforms.uScrub = clipUniforms.uScrub;
    shader.uniforms.uFresh = clipUniforms.uFresh;
    shader.uniforms.uGlow = clipUniforms.uGlow;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_DECL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_BODY}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_DECL}`)
      .replace('void main() {', `void main() {\n${FRAG_BODY}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${FRAG_GLOW}`);
  };
  mat.customProgramCacheKey = () => 'clip-v1';
  return mat;
}

/** Depth material for shadow maps that honours the same clip. */
export function clipDepthMaterial(): MeshDepthMaterial {
  const d = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  d.onBeforeCompile = (params: CompileParams) => {
    const shader = params as unknown as Shader;
    shader.uniforms.uScrub = clipUniforms.uScrub;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_DECL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_BODY}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uScrub;\nvarying float vInstall;\n`)
      .replace('void main() {', `void main() {\n${FRAG_BODY}`);
  };
  d.customProgramCacheKey = () => 'clip-depth-v1';
  return d;
}

/**
 * Chunk materials carry a per-vertex soot colour; instanced materials carry it per instance
 * (InstancedMesh.instanceColor), so vertexColors must be off for them.
 */
export function makeMaterial(name: string, instanced: boolean): MeshStandardMaterial {
  const p = paletteFor(name);
  const m = new MeshStandardMaterial({
    color: new Color(p.color),
    roughness: p.roughness,
    metalness: p.metalness,
    emissive: p.emissive ? new Color(p.emissive) : new Color(0x000000),
    emissiveIntensity: p.emissiveIntensity ?? 1,
    transparent: !!p.transparent,
    opacity: p.opacity ?? 1,
    side: p.doubleSide ? DoubleSide : FrontSide,
    envMapIntensity: p.envMapIntensity ?? 1,
    depthWrite: !p.transparent,
    vertexColors: !instanced,
  });
  return withClip(m) as MeshStandardMaterial;
}
