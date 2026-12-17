/**
 * Turns the generator's ModelOutput into three.js objects.
 *  - Channels become plain meshes (per-vertex install day, soot colour).
 *  - Instanced families become InstancedMeshes (per-instance install day and colour).
 *  - Exposed rebar is drawn once, from the rust layer; the steel copy is removed where it is exposed,
 *    so the two never z-fight.
 */
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Mesh,
  Object3D,
  PlaneGeometry,
} from 'three';
import type { ChannelOutput, FamilyOutput, ModelOutput } from '../core/model';
import { clipDepthMaterial, makeMaterial } from './materials';

export type Layer = 'building' | 'rebar' | 'glass' | 'vegetation' | 'vehicles' | 'ground';

export const LAYERS: Layer[] = ['building', 'rebar', 'glass', 'vegetation', 'vehicles', 'ground'];

export function layerOf(channel: string): Layer {
  if (channel === 'rebar' || channel === 'rebar_exposed' || channel === 'pile_cage') return 'rebar';
  if (/glass|window/.test(channel)) return 'glass';
  if (/tree|bark|grass|lawn|garden|deadtree/.test(channel)) return 'vegetation';
  if (/hulk|tire|car_|vehicle/.test(channel)) return 'vehicles';
  if (/^(ground|soil|asphalt|road|paving|curb|paint|marking)$/.test(channel)) return 'ground';
  return 'building';
}

export interface SceneBundle {
  group: Group;
  layers: Record<Layer, Object3D[]>;
  /** Objects that picking can hit (rebar is excluded: it is too dense to pick usefully). */
  pickables: Object3D[];
  /** Per-mesh lookup: triangle -> element id (chunks) or instance -> element id (instanced). */
  resolve: (obj: Object3D, faceIndex: number | undefined, instanceId: number | undefined) => number | undefined;
  stats: { meshes: number; instanced: number; instances: number; triangles: number };
}

const UNIT_GEOM: Record<FamilyOutput['type'], () => BufferGeometry> = {
  bar: () => new CylinderGeometry(0.5, 0.5, 1, 8, 1, false),
  box: () => new BoxGeometry(1, 1, 1),
  quad: () => new PlaneGeometry(1, 1),
};

export function buildScene(out: ModelOutput): SceneBundle {
  const group = new Group();
  group.name = 'city';
  const layers = Object.fromEntries(LAYERS.map((l) => [l, [] as Object3D[]])) as Record<Layer, Object3D[]>;
  const pickables: Object3D[] = [];
  const depth = clipDepthMaterial();
  const elements = out.elements;
  const stats = { meshes: 0, instanced: 0, instances: 0, triangles: 0 };
  const chunkOf = new Map<Object3D, ChannelOutput>();
  const familyOf = new Map<Object3D, FamilyOutput>();

  for (const ch of out.channels) {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(ch.position, 3));
    g.setAttribute('normal', new Float32BufferAttribute(ch.normal, 3));
    g.setAttribute('uv', new Float32BufferAttribute(ch.uv, 2));
    g.setAttribute('color', new Float32BufferAttribute(ch.color, 3));
    g.setAttribute('aTime', new Float32BufferAttribute(ch.time, 1));
    g.setIndex(new BufferAttribute(ch.index, 1));
    g.computeBoundingSphere();
    const mesh = new Mesh(g, makeMaterial(ch.name, false));
    mesh.name = `chunk:${ch.name}`;
    mesh.castShadow = !mesh.material.transparent && layerOf(ch.name) !== 'ground';
    mesh.receiveShadow = true;
    mesh.customDepthMaterial = mesh.material.transparent ? undefined : depth;
    group.add(mesh);
    const layer = layerOf(ch.name);
    layers[layer].push(mesh);
    if (layer !== 'rebar') pickables.push(mesh);
    chunkOf.set(mesh, ch);
    stats.meshes++;
    stats.triangles += ch.triangles;
  }

  for (const f of out.families) {
    let matrix = f.matrix;
    let time = f.time;
    let color = f.color;
    let elem = f.elem;
    let count = f.count;
    // Exposed rebar is drawn in the rust layer only.
    if (f.channel === 'rebar') {
      const keep: number[] = [];
      for (let i = 0; i < count; i++) if (!elements[elem[i]]?.exposed) keep.push(i);
      if (keep.length !== count) {
        matrix = gather(matrix, keep, 16);
        time = gather(time, keep, 1);
        color = gather(color, keep, 3);
        elem = gatherInto(elem, keep, 1);
        count = keep.length;
      }
    }
    if (count === 0) continue;
    const g = UNIT_GEOM[f.type]();
    g.setAttribute('aTime', new InstancedBufferAttribute(time, 1));
    const mesh = new InstancedMesh(g, makeMaterial(f.channel, true), count);
    mesh.instanceMatrix = new InstancedBufferAttribute(matrix, 16);
    mesh.instanceColor = new InstancedBufferAttribute(color, 3);
    mesh.frustumCulled = false;
    mesh.name = f.key;
    mesh.castShadow = !mesh.material.transparent && layerOf(f.channel) !== 'ground';
    mesh.receiveShadow = true;
    mesh.customDepthMaterial = mesh.material.transparent ? undefined : depth;
    group.add(mesh);
    const layer = layerOf(f.channel);
    layers[layer].push(mesh);
    if (layer !== 'rebar') pickables.push(mesh);
    familyOf.set(mesh, { ...f, matrix, time, color, elem, count });
    stats.instanced++;
    stats.instances += count;
    stats.triangles += count * (f.type === 'bar' ? 16 : f.type === 'box' ? 12 : 2);
  }

  const resolve: SceneBundle['resolve'] = (obj, faceIndex, instanceId) => {
    const fam = familyOf.get(obj);
    if (fam) {
      if (instanceId === undefined) return undefined;
      return fam.elem[instanceId];
    }
    const ch = chunkOf.get(obj);
    if (ch && faceIndex !== undefined) return ch.triElement[faceIndex];
    return undefined;
  };

  return { group, layers, pickables, resolve, stats };
}

function gather(src: Float32Array, keep: number[], stride: number): Float32Array {
  const out = new Float32Array(keep.length * stride);
  for (let k = 0; k < keep.length; k++) {
    const base = keep[k] * stride;
    for (let s = 0; s < stride; s++) out[k * stride + s] = src[base + s];
  }
  return out;
}

function gatherInto(src: Uint32Array, keep: number[], stride: number): Uint32Array {
  const out = new Uint32Array(keep.length * stride);
  for (let k = 0; k < keep.length; k++) {
    const base = keep[k] * stride;
    for (let s = 0; s < stride; s++) out[k * stride + s] = src[base + s];
  }
  return out;
}
