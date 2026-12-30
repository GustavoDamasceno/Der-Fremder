import * as THREE from 'three';
import { ageOf, surfaceId, worldMaterial } from './pbr';

export type PathSample = { x: number; z: number; tx: number; tz: number; dist: number };

const TILE = 3.4;

function hash(x: number, z: number): number {
  const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

function pathMaterial(geo: THREE.BufferGeometry, color: number): THREE.MeshStandardMaterial {
  const mat = worldMaterial('dirt', color, geo).clone();
  mat.vertexColors = true;
  mat.polygonOffset = true;
  mat.polygonOffsetFactor = -1;
  mat.polygonOffsetUnits = -2;
  mat.roughness = 0.94;
  mat.metalness = 0;
  mat.needsUpdate = true;
  mat.customProgramCacheKey = () => 'pbr-world-dirt-path';
  return mat;
}

function finish(geo: THREE.BufferGeometry, color: number): THREE.Mesh {
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, pathMaterial(geo, color));
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}

function paintSurf(geo: THREE.BufferGeometry, kinds?: Array<'grass' | 'dirt'>): void {
  const pos = geo.attributes.position!;
  const n = pos.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const surf = kinds?.[i] === 'grass' ? 'grass' : 'dirt';
    a.set([surfaceId(surf), ageOf(hash(x, z), 0.22), hash(x * 0.17, z * 0.31)], i * 3);
  }
  geo.setAttribute('aSurf', new THREE.BufferAttribute(a, 3));
}

function dirtTone(kind: 'grass' | 'mix' | 'edge' | 'rut' | 'center', n: number): [number, number, number] {
  if (kind === 'grass') return [0.62 + n * 0.08, 1.22 + n * 0.1, 0.7 + n * 0.08];
  if (kind === 'mix') return [0.78 + n * 0.08, 1.02 + n * 0.08, 0.72 + n * 0.08];
  if (kind === 'edge') return [0.92 + n * 0.1, 0.84 + n * 0.08, 0.68 + n * 0.08];
  if (kind === 'rut') return [0.62 + n * 0.08, 0.52 + n * 0.06, 0.4 + n * 0.06];
  return [1.0 + n * 0.08, 0.92 + n * 0.06, 0.76 + n * 0.08];
}

export type DirtJoin = { x: number; z: number; r: number };
export type DirtRibbonOpts = { y?: number; joins?: DirtJoin[] };

function ribbonOpts(yOrOpts: number | DirtRibbonOpts | undefined): { y: number; joins: DirtJoin[] } {
  if (typeof yOrOpts === 'number' || yOrOpts === undefined) return { y: yOrOpts ?? 0.034, joins: [] };
  return { y: yOrOpts.y ?? 0.034, joins: yOrOpts.joins ?? [] };
}

function joinInfluence(joins: DirtJoin[], x: number, z: number): number {
  let best = 0;
  for (const j of joins) {
    const d = Math.hypot(x - j.x, z - j.z);
    if (d < j.r) best = Math.max(best, 1 - d / j.r);
  }
  return best;
}

/**
 * Faixa contínua de terra batida.
 * Nas junções a saia de grama recua para a outra via poder se fundir.
 */
export function dirtRibbon(
  samples: PathSample[],
  halfAt: (s: PathSample, i: number) => number,
  yOrOpts: number | DirtRibbonOpts = 0.034,
): THREE.Mesh {
  const { y, joins } = ribbonOpts(yOrOpts);
  const cols = 11;
  const pos: number[] = [];
  const col: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const surfKinds: Array<'grass' | 'dirt'> = [];

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i]!;
    const yaw = Math.atan2(s.tx, s.tz);
    const nx = Math.cos(yaw);
    const nz = -Math.sin(yaw);
    const half = halfAt(s, i);
    const join = joinInfluence(joins, s.x, s.z);
    const fringe = 1 - join * 0.92;
    const wobbleL = (hash(s.x, s.z) - 0.5) * 1.15 * fringe;
    const wobbleR = (hash(s.z, s.x + 3.1) - 0.5) * 1.15 * fringe;
    const rutShift = Math.sin(s.dist * 0.17) * 0.1 + (hash(s.dist, 2.2) - 0.5) * 0.08;
    const widths = [
      -half - 2.05 * fringe + wobbleL,
      -half - 1.25 * fringe + wobbleL * 0.75,
      -half - 0.62 * fringe + wobbleL * 0.45,
      -half - 0.12 + wobbleL * 0.2,
      -0.82 + rutShift,
      0,
      0.82 + rutShift,
      half + 0.12 + wobbleR * 0.2,
      half + 0.62 * fringe + wobbleR * 0.45,
      half + 1.25 * fringe + wobbleR * 0.75,
      half + 2.05 * fringe + wobbleR,
    ];
    const lift = [
      0.014,
      0.016,
      y - 0.012,
      y - 0.005,
      y - 0.006,
      y + Math.sin(s.dist * 0.21) * 0.006 + (hash(s.x, s.z) - 0.5) * 0.004,
      y - 0.006,
      y - 0.005,
      y - 0.012,
      0.016,
      0.014,
    ];
    const kinds: Array<'grass' | 'mix' | 'edge' | 'rut' | 'center'> = [
      'grass', 'grass', 'mix', 'edge', 'rut', 'center', 'rut', 'edge', 'mix', 'grass', 'grass',
    ];
    for (let c = 0; c < cols; c++) {
      const px = s.x + nx * widths[c]!;
      const pz = s.z + nz * widths[c]!;
      pos.push(px, lift[c]!, pz);
      const n = hash(px * 0.7, pz * 0.7);
      const edgeKind = join > 0.45 && (kinds[c] === 'grass' || kinds[c] === 'mix') ? 'edge' : kinds[c]!;
      const t = dirtTone(edgeKind, n);
      col.push(t[0], t[1], t[2]);
      uv.push(px / TILE, -pz / TILE);
      surfKinds.push(edgeKind === 'grass' || edgeKind === 'mix' ? 'grass' : 'dirt');
    }
  }

  for (let i = 0; i < samples.length - 1; i++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = i * cols + c;
      const b = a + 1;
      const d = a + cols;
      const e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const mesh = finish(geo, 0x866444);
  paintSurf(geo, surfKinds);
  return mesh;
}

/** Canteiro irregular de terra, com bordas onduladas e transição para a grama. */
export function dirtPatch(cx: number, cz: number, w: number, d: number, yaw: number, seed: number, y = 0.028): THREE.Mesh {
  const cols = Math.max(6, Math.round(w / 0.7));
  const rows = Math.max(5, Math.round(d / 0.7));
  const pos: number[] = [];
  const col: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const surfKinds: Array<'grass' | 'dirt'> = [];
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);

  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const edge = r === 0 || c === 0 || r === rows || c === cols;
      const n = hash(cx + c * 0.37 + seed, cz + r * 0.41);
      const inset = edge ? 0.28 + n * 0.62 : 0;
      const lx = (u - 0.5) * (w - inset * 2) + (n - 0.5) * (edge ? 0.42 : 0.06);
      const lz = (v - 0.5) * (d - inset * 2) + (hash(cz + r, cx + c) - 0.5) * (edge ? 0.38 : 0.05);
      const px = cx + lx * cy + lz * sy;
      const pz = cz - lx * sy + lz * cy;
      pos.push(px, edge ? 0.015 : y + (n - 0.5) * 0.004, pz);
      const t = dirtTone(edge ? 'mix' : n > 0.55 ? 'edge' : n > 0.28 ? 'center' : 'rut', n);
      col.push(t[0], t[1], t[2]);
      uv.push(px / TILE, -pz / TILE);
      surfKinds.push(edge ? 'grass' : 'dirt');
    }
  }

  const stride = cols + 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * stride + c;
      const b = a + 1;
      const d0 = a + stride;
      const e = d0 + 1;
      idx.push(a, d0, b, b, d0, e);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const mesh = finish(geo, 0x7a5a3c);
  paintSurf(geo, surfKinds);
  return mesh;
}
