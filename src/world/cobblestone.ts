import { withNightLighting } from './nightLights';
import * as THREE from 'three';
import { Rng } from './InstancedBatch';

/** Tamanho em unidades do mundo coberto por uma repetição da textura. */
const TILE = 4;

type Maps = { map: THREE.DataTexture; normalMap: THREE.DataTexture; orm: THREE.DataTexture };
let maps: Maps | null = null;
const materials = new Map<number, THREE.MeshStandardMaterial>();

function dataTex(data: Uint8Array, size: number, srgb = false): THREE.DataTexture {
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Gera cor, relevo, oclusão e roughness dos paralelepípedos. */
function cobbleMaps(): Maps {
  if (maps) return maps;
  const N = 512;
  const rng = new Rng(1848);
  const grain = (P: number) => {
    const lat = Float32Array.from({ length: P * P }, () => rng.next());
    return (x: number, y: number) => {
      const fx = (x / N) * P, fy = (y / N) * P, ix = Math.floor(fx), iy = Math.floor(fy);
      let tx = fx - ix, ty = fy - iy;
      tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
      const a = (i: number, j: number) => lat[(j % P) * P + (i % P)]!;
      return (a(ix, iy) * (1 - tx) + a(ix + 1, iy) * tx) * (1 - ty) + (a(ix, iy + 1) * (1 - tx) + a(ix + 1, iy + 1) * tx) * ty;
    };
  };
  const low = grain(6), mid = grain(32), fine = grain(128);
  const tones = [[150, 140, 126], [138, 130, 120], [160, 148, 132], [128, 124, 118], [146, 134, 118], [136, 134, 130]];
  const H = new Float32Array(N * N);
  const col = new Uint8Array(N * N * 4), orm = new Uint8Array(N * N * 4), nor = new Uint8Array(N * N * 4);
  const rows = 10, rh = N / rows;
  for (let r = 0; r < rows; r++) {
    const widths = Array.from({ length: 8 }, () => rng.range(0.75, 1.25));
    const k = N / widths.reduce((a, b) => a + b, 0);
    let x0 = (r % 2) * (N / 16);
    for (const w0 of widths) {
      const w = w0 * k;
      const tone = rng.pick(tones);
      const lift = rng.range(0.75, 1), rough = rng.range(0, 0.08), rad = rng.range(8, 14);
      for (let y = Math.ceil(r * rh); y < (r + 1) * rh; y++) {
        for (let xi = Math.ceil(x0); xi < x0 + w; xi++) {
          const x = xi % N, i = y * N + x;
          const l = low(x, y), m = mid(x, y), f = fine(x, y);
          // Distância com sinal até a borda arredondada da pedra
          const qx = Math.abs(xi - x0 - w / 2) - (w / 2 - 2 - rad), qy = Math.abs(y - r * rh - rh / 2) - (rh / 2 - 2 - rad);
          const d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad + (m - 0.5) * 5;
          const inside = Math.min(1, Math.max(0, -d / 10));
          const dome = Math.sqrt(inside);
          H[i] = dome * lift + (m - 0.5) * 0.12 + (f - 0.5) * 0.08;
          const stone = Math.min(1, Math.max(0, -d / 1.5));
          const v = (0.86 + l * 0.24 + (m - 0.5) * 0.16 + (f - 0.5) * 0.14) * (0.88 + dome * 0.12);
          const dirt = [104, 95, 82];
          for (let c = 0; c < 3; c++) col[i * 4 + c] = Math.min(255, dirt[c]! * (0.8 + f * 0.4) * (1 - stone) + tone[c]! * v * stone);
          col[i * 4 + 3] = 255;
          // Topo polido pelo tráfego; juntas mais ásperas
          const ro = Math.min(0.95, Math.max(0.75, 0.95 - dome * (0.16 - rough) + (f - 0.5) * 0.05));
          orm[i * 4] = 255 * (0.7 + 0.3 * dome);
          orm[i * 4 + 1] = 255 * ro;
          orm[i * 4 + 2] = 0;
          orm[i * 4 + 3] = 255;
        }
      }
      x0 += w;
    }
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const at = (a: number, b: number) => H[((b + N) % N) * N + ((a + N) % N)]!;
    const dx = (at(x + 1, y) - at(x - 1, y)) * 4, dy = (at(x, y + 1) - at(x, y - 1)) * 4;
    const len = Math.hypot(dx, dy, 1), i = (y * N + x) * 4;
    nor[i] = (-dx / len * 0.5 + 0.5) * 255; nor[i + 1] = (-dy / len * 0.5 + 0.5) * 255; nor[i + 2] = (1 / len * 0.5 + 0.5) * 255; nor[i + 3] = 255;
  }
  maps = { map: dataTex(col, N, true), normalMap: dataTex(nor, N), orm: dataTex(orm, N) };
  return maps;
}

/** Aplica UVs em coordenadas do mundo a uma geometria já deitada no plano XZ. */
function worldUv(geo: THREE.BufferGeometry): void {
  const pos = geo.attributes.position!;
  const uv = geo.attributes.uv!;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / TILE, -pos.getZ(i) / TILE);
  uv.needsUpdate = true;
}

function paved(geo: THREE.BufferGeometry, tint: number): THREE.Mesh {
  worldUv(geo);
  let mat = materials.get(tint);
  if (!mat) {
    const { map, normalMap, orm } = cobbleMaps();
    mat = new THREE.MeshStandardMaterial({ color: tint, map, normalMap, roughnessMap: orm, aoMap: orm, roughness: 1, metalness: 0 });
    mat.normalScale.set(0.7, 0.7);
    withNightLighting(mat);
    materials.set(tint, mat);
  }
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

/** Piso de paralelepípedos. Sobreposições ficam contínuas porque a textura segue o mundo. */
export function cobblePath(w: number, d: number, x: number, y: number, z: number, tint = 0xffffff): THREE.Mesh {
  return paved(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, z), tint);
}

export type CobbleSample = { x: number; z: number; tx: number; tz: number };

/** Faixa contínua de paralelepípedos, com UVs de mundo para emendar a rua existente. */
export function cobbleRibbon(samples: CobbleSample[], half: number, y = 0.04): THREE.Mesh {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i]!;
    const yaw = Math.atan2(s.tx, s.tz);
    const nx = Math.cos(yaw);
    const nz = -Math.sin(yaw);
    pos.push(s.x - nx * half, y, s.z - nz * half, s.x + nx * half, y, s.z + nz * half);
  }
  for (let i = 0; i < samples.length - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(samples.length * 4), 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = paved(geo, 0xffffff);
  const mat = mesh.material as THREE.MeshStandardMaterial;
  mat.polygonOffset = true;
  mat.polygonOffsetFactor = -1;
  mat.polygonOffsetUnits = -1;
  return mesh;
}
