import * as THREE from 'three';
import { InstancedBatch, Rng, shade, type Frame } from './InstancedBatch';
import { addParkedCart } from './horseCarts';
import { buildProceduralBuilding, type BuildingStyle } from './proceduralBuildings';
import { dirtPatch, dirtRibbon, type DirtJoin } from './dirtPath';
import type { Emitter } from './nightLights';
import type { PersonStyle } from './characters/cast';

export type OutskirtsHost = {
  addBox(x: number, z: number, w: number, d: number): void;
  addCircle(x: number, z: number, r: number): void;
  isBlocked(x: number, z: number, r: number): boolean;
};

export type PastureSpot = {
  kind: 'cow' | 'horse';
  x: number;
  z: number;
  rot: number;
  color: number;
  points: { x: number; z: number }[];
  range: { minX: number; maxX: number; minZ: number; maxZ: number };
};

export type HamletWalker = {
  style: PersonStyle;
  x: number;
  z: number;
  points: { x: number; z: number }[];
};

type Sample = { x: number; z: number; tx: number; tz: number; dist: number };

const WOOD = 0x6e4e34;
const STONE = [0x8d8678, 0x7a756c, 0x9a9284, 0x6f6a62];
const LEAVES = [0x5a7a3a, 0x4c6e3a, 0x6a8440, 0x44663e, 0x76883e];
const BUSH = [0x4a6a34, 0x3e5c30, 0x5a7438, 0x52743a];
const CROP = [0x7a8644, 0x6e7c3c, 0x847848, 0x6a7840, 0x8a7a42];
const STRAW = [0xc9a227, 0xd4b44a, 0xb8922a];

/** Eixo da trilha, do fim da avenida norte até a segunda vila. */
const WAYPOINTS: [number, number][] = [
  [0.1, 62.45],
  [1.6, 70],
  [2.8, 78],
  [-0.4, 88],
  [-3.6, 98],
  [-4.8, 108],
  [-1.2, 118],
  [3.4, 128],
  [5.4, 136],
  [2.2, 146],
  [4.8, 154],
  [3.2, 160],
  [2.4, 168],
  [1.8, 176],
];

function densify(points: [number, number][], step: number): Sample[] {
  const raw: { x: number; z: number }[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, z0] = points[i]!;
    const [x1, z1] = points[i + 1]!;
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.round(len / step));
    for (let s = 0; s < n; s++) {
      const t = s / n;
      raw.push({ x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t });
    }
  }
  const last = points[points.length - 1]!;
  raw.push({ x: last[0], z: last[1] });

  const out: Sample[] = [];
  let dist = 0;
  for (let i = 0; i < raw.length; i++) {
    const prev = raw[Math.max(0, i - 1)]!;
    const next = raw[Math.min(raw.length - 1, i + 1)]!;
    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    if (i > 0) dist += Math.hypot(raw[i]!.x - raw[i - 1]!.x, raw[i]!.z - raw[i - 1]!.z);
    out.push({ x: raw[i]!.x, z: raw[i]!.z, tx, tz, dist });
  }
  return out;
}

const ROAD = densify(WAYPOINTS, 0.85);

/** Eixo da trilha norte, para carroças e viajantes entre as duas vilas. */
export function northTrailRoute(): { x: number; z: number }[] {
  return [{ x: 0.1, z: 59.5 }, ...ROAD.map((p) => ({ x: p.x, z: p.z }))];
}

export function distanceToRoad(x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i < ROAD.length - 1; i++) {
    const a = ROAD[i]!;
    const b = ROAD[i + 1]!;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / len2));
    best = Math.min(best, Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t)));
  }
  return best;
}

/** Faixas aproximadas para o pólen não nascer sobre a terra batida. */
export function roadClearRects(): { minX: number; maxX: number; minZ: number; maxZ: number }[] {
  const rects = [];
  for (let i = 0; i < ROAD.length; i += 3) {
    const p = ROAD[i]!;
    const pad = p.z > 157 ? 5.4 : 4.2;
    rects.push({ minX: p.x - pad, maxX: p.x + pad, minZ: p.z - pad, maxZ: p.z + pad });
  }
  return rects;
}

function inHamlet(x: number, z: number): boolean {
  return x > -32 && x < 34 && z > 150 && z < 194;
}

function inPasture(x: number, z: number): boolean {
  return (
    (x > -46 && x < -14 && z > 91 && z < 117) ||
    (x > 17 && x < 47 && z > 110 && z < 134) ||
    (x > 18 && x < 34 && z > 176 && z < 190)
  );
}

export function buildOutskirts(host: OutskirtsHost): {
  group: THREE.Group;
  emitters: Emitter[];
  animals: PastureSpot[];
  walkers: HamletWalker[];
} {
  const batch = new InstancedBatch();
  const rng = new Rng(1904);
  const animals: PastureSpot[] = [];
  const soils: SoilPatch[] = [];

  buildRoad(batch, rng, host);
  buildCountryside(batch, rng, host, soils);
  buildPasture(batch, rng, host, animals, {
    cx: -30, cz: 104, w: 28, d: 22, gate: 'east', kind: 'cow', count: 5,
    colors: [0x6a5040, 0x4a3828, 0x8a6a48, 0x7a5a38, 0x5a4030],
  });
  buildPasture(batch, rng, host, animals, {
    cx: 32, cz: 122, w: 26, d: 20, gate: 'west', kind: 'horse', count: 4,
    colors: [0x5a4030, 0x2a2218, 0x8a6a48, 0x6a5040],
  });
  buildHamlet(batch, rng, host, animals, soils);

  const group = batch.build('outskirts');
  const hamletHalf = (s: Sample) => {
    const rural = (s.z > 157 ? 2.72 : 2.08) + Math.sin(s.dist * 0.13) * 0.28;
    if (s.z >= 72) return rural;
    const t = Math.min(1, Math.max(0, (s.z - 62.45) / 9.55));
    const e = t * t * (3 - 2 * t);
    return 2.55 * (1 - e) + rural * e;
  };
  const leftJoin = joinOnRoad(170.6, -1);
  const rightJoin = joinOnRoad(171.1, 1);
  const leftRoad = densify([[-10.8, 170.4], [-6.4, 170.5], leftJoin], 0.7);
  const rightRoad = densify([rightJoin, [6.6, 171.25], [11.6, 171.4]], 0.7);
  const hamletJoins: DirtJoin[] = [
    { x: leftJoin[0], z: leftJoin[1], r: 5.2 },
    { x: rightJoin[0], z: rightJoin[1], r: 5.2 },
  ];
  group.add(dirtRibbon(ROAD, hamletHalf, { y: 0.034, joins: hamletJoins }));
  const hamletFlare = (s: Sample) => {
    let boost = 0;
    for (const j of hamletJoins) {
      const d = Math.hypot(s.x - j.x, s.z - j.z);
      if (d < 5.8) {
        const t = 1 - d / 5.8;
        boost = Math.max(boost, t * t * 0.55);
      }
    }
    return 1.42 + boost;
  };
  group.add(dirtRibbon(leftRoad, hamletFlare, { y: 0.033, joins: hamletJoins }));
  group.add(dirtRibbon(rightRoad, hamletFlare, { y: 0.033, joins: hamletJoins }));
  for (const soil of soils) group.add(dirtPatch(soil.x, soil.z, soil.w, soil.d, soil.yaw, soil.seed));
  return { group, emitters: batch.emitters, animals, walkers: hamletWalkers() };
}

type SoilPatch = { x: number; z: number; w: number; d: number; yaw: number; seed: number };

function roadSampleNear(z: number): Sample {
  let best = ROAD[0]!;
  for (const p of ROAD) {
    if (Math.abs(p.z - z) < Math.abs(best.z - z)) best = p;
  }
  return best;
}

function joinOnRoad(z: number, side: -1 | 1): [number, number] {
  const s = roadSampleNear(z);
  const yaw = Math.atan2(s.tx, s.tz);
  const half = (s.z > 157 ? 2.72 : 2.08) + Math.sin(s.dist * 0.13) * 0.28;
  const lat = side * (half - 0.38);
  return [s.x + Math.cos(yaw) * lat, s.z - Math.sin(yaw) * lat];
}

function roadHalf(dist: number): number {
  return 2.08 + Math.sin(dist * 0.13) * 0.3;
}

function buildRoad(batch: InstancedBatch, rng: Rng, host: OutskirtsHost): void {
  let nextLamp = 8;
  let lampSide = -1;
  for (let i = 0; i < ROAD.length; i++) {
    const p = ROAD[i]!;
    const yaw = Math.atan2(p.tx, p.tz);
    const half = roadHalf(p.dist);
    const nx = Math.cos(yaw);
    const nz = -Math.sin(yaw);

    if (rng.chance(0.3)) {
      const side = rng.chance(0.5) ? -1 : 1;
      const along = rng.chance(0.35) ? rng.range(-0.4, 0.4) : side * rng.range(half * 0.55, half + 0.35);
      batch.surface = 'stone';
      batch.add('ball', rng.pick(STONE), p.x + nx * along, 0.07, p.z + nz * along, rng.range(0.12, 0.3), rng.range(0.07, 0.16), rng.range(0.12, 0.28));
    }

    // Tufos verticais no miolo e nas margens, sem placas coplanares
    if (rng.chance(0.4)) {
      grassTuft(batch, rng, p.x + rng.range(-0.55, 0.55), p.z + rng.range(-0.28, 0.28), rng.range(0.14, 0.28));
    }
    if (rng.chance(0.3)) {
      const side = rng.chance(0.5) ? -1 : 1;
      grassTuft(batch, rng, p.x + nx * side * rng.range(half * 0.4, half * 0.9), p.z + nz * side * rng.range(half * 0.4, half * 0.9), rng.range(0.12, 0.22));
    }
    if (i % 2 === 0) {
      const side = rng.chance(0.5) ? -1 : 1;
      grassTuft(batch, rng, p.x + nx * side * (half + rng.range(0.2, 1.35)), p.z + nz * side * (half + rng.range(0.2, 1.35)), rng.range(0.18, 0.36));
    }
    if (i % 2 === 0 && rng.chance(0.75)) {
      const side = rng.chance(0.5) ? -1 : 1;
      bush(batch, rng, p.x + nx * side * (half + rng.range(1.45, 2.7)), p.z + nz * side * (half + rng.range(1.45, 2.7)), rng.range(0.32, 0.62));
    }
    if (rng.chance(0.18)) {
      batch.surface = 'dirt';
      batch.add('box', rng.pick([0x6a5340, 0x5e4a38, 0x745844]), p.x + nx * rng.range(-0.7, 0.7), 0.038, p.z + nz * rng.range(-0.7, 0.7), rng.range(0.35, 0.7), 0.012, rng.range(0.12, 0.22), yaw, 0, 0, 'flat');
    }

    if (p.dist >= nextLamp && p.z < 154) {
      const lx = p.x + nx * lampSide * (half + 1.35);
      const lz = p.z + nz * lampSide * (half + 1.35);
      if (!host.isBlocked(lx, lz, 0.4) && distanceToRoad(lx, lz) > 2.6) {
        lamp(batch, host, lx, lz);
        lampSide *= -1;
        nextLamp += 15.5 + rng.range(-1.2, 1.6);
      } else {
        nextLamp += 2;
      }
    }
  }

  // Árvores isoladas acompanhando a trilha, sem fechar a passagem
  for (let i = 6; i < ROAD.length - 8; i += 9) {
    const p = ROAD[i]!;
    const yaw = Math.atan2(p.tx, p.tz);
    const side = i % 18 < 9 ? -1 : 1;
    const x = p.x + Math.cos(yaw) * side * rng.range(8.4, 12.2);
    const z = p.z - Math.sin(yaw) * side * rng.range(8.4, 12.2);
    if (inPasture(x, z) || inHamlet(x, z) || host.isBlocked(x, z, 1.3) || distanceToRoad(x, z) < 8.2) continue;
    plantTree(batch, rng, x, z, rng.range(0.82, 1.22));
    host.addCircle(x, z, 0.45);
  }
}

function buildCountryside(batch: InstancedBatch, rng: Rng, host: OutskirtsHost, soils: SoilPatch[]): void {
  const plots: [number, number, number, number, number][] = [
    [-38, 78, 16, 9, 0.18],
    [-22, 86, 12, 7, -0.12],
    [24, 76, 14, 8, 0.22],
    [38, 90, 13, 8, -0.16],
    [-42, 128, 15, 8, 0.1],
    [40, 146, 14, 8, -0.2],
    [-18, 138, 11, 6.5, 0.14],
    [18, 86, 10, 6, -0.08],
    [-46, 148, 12, 7, 0.2],
    [22, 148, 11, 6.5, 0.06],
    [-28, 168, 10, 6, -0.1],
    [8, 190, 14, 6, 0.12],
  ];
  const planted: { x: number; z: number; w: number; d: number }[] = [];
  for (const [x, z, w, d, yaw] of plots) {
    if (distanceToRoad(x, z) < 9 || inPasture(x, z)) continue;
    cropPlot(batch, rng, x, z, w, d, yaw, soils);
    planted.push({ x, z, w, d });
  }
  const inCrop = (x: number, z: number) => planted.some((p) => Math.abs(x - p.x) < p.w * 0.55 + 1.6 && Math.abs(z - p.z) < p.d * 0.55 + 1.6);

  // Pequenas elevações
  for (let i = 0; i < 22; i++) {
    const x = rng.range(-56, 56);
    const z = rng.range(70, 196);
    if (distanceToRoad(x, z) < 7.2 || inHamlet(x, z) || inPasture(x, z) || host.isBlocked(x, z, 2.2)) continue;
    const s = rng.range(2.4, 4.8);
    batch.surface = 'grass';
    batch.add('ball', rng.pick([0x6a7a42, 0x73864a, 0x62743c, 0x708448]), x, 0.12, z, s, rng.range(0.42, 0.9), s * rng.range(0.75, 1.2), 0, 0, 0, 'solid', 'grass');
    if (rng.chance(0.55)) {
      batch.add('ball', rng.pick([0x62743c, 0x6e8244]), x + rng.range(-1.2, 1.2), 0.1, z + rng.range(-1.1, 1.1), s * 0.55, rng.range(0.28, 0.5), s * 0.5, 0, 0, 0, 'solid', 'grass');
    }
    host.addCircle(x, z, s * 0.34);
  }

  const groves: [number, number, number][] = [
    [-48, 76, 9], [44, 80, 8], [-50, 116, 10], [48, 98, 9],
    [-42, 142, 8], [42, 150, 8], [-20, 92, 5], [20, 110, 5],
    [-54, 94, 7], [54, 130, 7], [-26, 126, 6], [16, 140, 6],
    [-10, 82, 4], [12, 98, 4], [-52, 168, 7], [50, 172, 7],
    [-36, 188, 7], [36, 192, 7], [0, 196, 6], [-18, 78, 4],
    [30, 100, 4], [-8, 132, 4], [-30, 158, 4], [28, 158, 4],
    [-44, 180, 6], [44, 184, 6], [-14, 148, 3], [18, 92, 3],
  ];
  for (const [gx, gz, n] of groves) {
    for (let i = 0; i < n; i++) {
      const x = gx + rng.range(-5.5, 5.5);
      const z = gz + rng.range(-5, 5);
      if (distanceToRoad(x, z) < 8.4 || inHamlet(x, z) || inPasture(x, z) || inCrop(x, z) || host.isBlocked(x, z, 1.4)) continue;
      plantTree(batch, rng, x, z, rng.range(0.88, 1.28));
      host.addCircle(x, z, 0.45);
    }
  }

  // Cerca viva nas laterais do território
  for (let i = 0; i < 52; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * rng.range(54, 62);
    const z = rng.range(68, 198);
    if (host.isBlocked(x, z, 1.2)) continue;
    plantTree(batch, rng, x, z, rng.range(1.0, 1.45));
    host.addCircle(x, z, 0.5);
  }

  for (let i = 0; i < 260; i++) {
    const x = rng.range(-58, 58);
    const z = rng.range(66, 198);
    if (distanceToRoad(x, z) < 5.2 || inHamlet(x, z) || inPasture(x, z) || host.isBlocked(x, z, 0.8)) continue;
    if (rng.chance(0.62)) bush(batch, rng, x, z, rng.range(0.42, 0.95));
    else rockCluster(batch, rng, host, x, z);
  }

  for (const [x, z] of [[-16, 100], [14, 118], [-34, 88], [28, 140], [-12, 146], [10, 74]] as const) {
    if (distanceToRoad(x, z) < 6 || inPasture(x, z) || host.isBlocked(x, z, 1.1)) continue;
    haystack(batch, rng, x, z);
    host.addCircle(x, z, 0.95);
  }

  fenceRun(batch, host, -9.2, 76, -8.4, 94);
  fenceRun(batch, host, 9.6, 98, 11.2, 116);
  fenceRun(batch, host, -11.4, 124, -9.8, 142);
  fenceRun(batch, host, 12.4, 78, 18.5, 80);
  fenceRun(batch, host, -22, 132, -16, 133.5);
}

function cropPlot(batch: InstancedBatch, rng: Rng, x: number, z: number, w: number, d: number, yaw: number, soils: SoilPatch[]): void {
  soils.push({ x, z, w, d, yaw, seed: x * 0.17 + z });
  const f = batch.frame(x, z, yaw);
  const rows = Math.max(4, Math.round(d / 0.78));
  const cols = Math.max(5, Math.round(w / 0.72));
  for (let r = 0; r < rows; r++) {
    const lz = -d / 2 + (r + 0.5) * (d / rows) + rng.range(-0.06, 0.06);
    for (let c = 0; c < cols; c++) {
      if (rng.chance(0.08)) continue;
      const lx = -w / 2 + (c + 0.5) * (w / cols) + rng.range(-0.08, 0.08);
      cropPlant(f, rng, lx, lz);
    }
  }
}

function cropPlant(f: Frame, rng: Rng, lx: number, lz: number): void {
  const h = rng.range(0.62, 1.08);
  const leaf = rng.pick(CROP);
  f.put('taper', 0x5a6a32, lx, h * 0.46, lz, 0.055, h * 0.92, 0.055, 0, 0, 0, 'solid', 'straw');
  f.batch.surface = 'foliage';
  f.put('ball', leaf, lx + rng.range(-0.04, 0.04), h * 0.72, lz, rng.range(0.22, 0.34), rng.range(0.28, 0.42), rng.range(0.2, 0.32));
  f.put('ball', shade(leaf, rng.range(-0.04, 0.08)), lx + rng.range(-0.1, 0.1), h * 1.02, lz + rng.range(-0.08, 0.08), 0.16, 0.22, 0.16);
  f.put('ball', shade(leaf, -0.05), lx + rng.range(-0.12, 0.12), h * 0.58, lz + rng.range(-0.1, 0.1), 0.14, 0.18, 0.14);
  if (rng.chance(0.6)) {
    f.put('ball', shade(leaf, 0.05), lx + rng.range(-0.08, 0.08), h * 1.16, lz + rng.range(-0.06, 0.06), 0.12, 0.16, 0.12);
  }
}

function grassTuft(batch: InstancedBatch, rng: Rng, x: number, z: number, h: number): void {
  batch.surface = 'grass';
  batch.add('cone', rng.pick([0x6a7c44, 0x62763e, 0x738650, 0x5e703c]), x, h * 0.5, z, h * 0.7, h, h * 0.7, rng.range(0, Math.PI), 0, 0, 'solid', 'grass');
}

function buildPasture(
  batch: InstancedBatch,
  rng: Rng,
  host: OutskirtsHost,
  animals: PastureSpot[],
  spec: {
    cx: number; cz: number; w: number; d: number;
    gate: 'east' | 'west';
    kind: 'cow' | 'horse';
    count: number;
    colors: number[];
  },
): void {
  const { cx, cz, w, d } = spec;
  const minX = cx - w / 2;
  const maxX = cx + w / 2;
  const minZ = cz - d / 2;
  const maxZ = cz + d / 2;
  fenceRect(batch, host, minX, maxX, minZ, maxZ, spec.gate);

  const range = { minX: minX + 2.2, maxX: maxX - 2.2, minZ: minZ + 2.2, maxZ: maxZ - 2.2 };
  for (let i = 0; i < spec.count; i++) {
    const x = rng.range(range.minX, range.maxX);
    const z = rng.range(range.minZ, range.maxZ);
    const points = [];
    for (let s = 0; s < 6; s++) {
      const a = (s / 6) * Math.PI * 2 + i * 0.7;
      points.push({
        x: cx + Math.cos(a) * (w * 0.28) + rng.range(-0.6, 0.6),
        z: cz + Math.sin(a) * (d * 0.26) + rng.range(-0.6, 0.6),
      });
    }
    animals.push({
      kind: spec.kind,
      x, z,
      rot: rng.range(0, Math.PI * 2),
      color: spec.colors[i % spec.colors.length]!,
      points,
      range,
    });
  }

  trough(batch, host, cx - w * 0.28, cz + d * 0.28);
  haystack(batch, rng, cx + w * 0.22, cz - d * 0.22);
  host.addCircle(cx + w * 0.22, cz - d * 0.22, 0.9);
}

function buildHamlet(batch: InstancedBatch, rng: Rng, host: OutskirtsHost, animals: PastureSpot[], soils: SoilPatch[]): void {
  const houses: { x: number; z: number; w: number; d: number; h: number; style: BuildingStyle; rot: number }[] = [
    { x: -13, z: 160, w: 6.4, d: 5.2, h: 3.3, style: 'cottage', rot: Math.PI / 2 },
    { x: 16.5, z: 159, w: 6.2, d: 5.0, h: 3.5, style: 'timber', rot: -Math.PI / 2 },
    { x: -14.5, z: 173, w: 6.8, d: 5.4, h: 3.6, style: 'brick', rot: Math.PI / 2 },
    { x: 15.5, z: 174, w: 6.0, d: 5.1, h: 3.2, style: 'cottage', rot: -Math.PI / 2 },
    { x: -1.5, z: 182, w: 7.0, d: 5.6, h: 3.8, style: 'timber', rot: Math.PI },
    { x: 8.2, z: 168.5, w: 5.4, d: 4.6, h: 3.1, style: 'cottage', rot: -Math.PI / 2 },
  ];

  for (const h of houses) {
    buildProceduralBuilding(batch, h.w, h.h, h.style, { x: h.x, z: h.z, depth: h.d, rotY: h.rot });
    const c = Math.abs(Math.cos(h.rot));
    const s = Math.abs(Math.sin(h.rot));
    host.addBox(h.x, h.z, h.w * c + h.d * s + 0.6, h.w * s + h.d * c + 0.6);
    yardFence(batch, host, h.x, h.z, h.rot);
    garden(batch, rng, h.x, h.z, h.rot, soils);
  }

  well(batch, host, 2.2, 164.5);

  const cart = batch.frame(11.2, 156.2, Math.PI / 2);
  addParkedCart(cart, rng);
  host.addBox(11.2, 156.2, 2.2, 5.2);

  woodpile(batch, host, -6.4, 166.4);
  barrel(batch, host, -8.6, 169.2);
  barrel(batch, host, 6.8, 162.4);
  bench(batch, host, -3.4, 167.8, 0.2);

  shed(batch, host, -24.5, 164);

  for (let i = 0; i < 36; i++) {
    const x = rng.range(-8, 10);
    const z = rng.range(156, 180);
    if (host.isBlocked(x, z, 0.5)) continue;
    if (distanceToRoad(x, z) < 1.1 && rng.chance(0.45)) continue;
    grassTuft(batch, rng, x, z, rng.range(0.14, 0.28));
  }
  for (let i = 0; i < 22; i++) {
    const x = rng.range(-5.5, 7.5);
    const z = rng.range(158, 176);
    if (host.isBlocked(x, z, 0.4) || distanceToRoad(x, z) > 3.4) continue;
    batch.surface = 'stone';
    batch.add('ball', rng.pick(STONE), x, 0.06, z, rng.range(0.12, 0.24), rng.range(0.06, 0.12), rng.range(0.12, 0.22));
  }

  for (let i = 0; i < 28; i++) {
    const x = rng.range(-26, 28);
    const z = rng.range(152, 188);
    if (distanceToRoad(x, z) < 5.4 || host.isBlocked(x, z, 0.7)) continue;
    bush(batch, rng, x, z, rng.range(0.38, 0.78));
  }

  for (const [x, z] of [[-22, 156], [24.5, 166], [-20.5, 180], [12, 186], [-6, 152], [27, 154], [-26, 172], [-28, 186], [4, 190], [32, 170], [-18, 188], [18, 190], [-30, 160], [30, 162], [-8, 186]] as const) {
    if (distanceToRoad(x, z) < 7.2 || inPasture(x, z) || host.isBlocked(x, z, 1.3)) continue;
    plantTree(batch, rng, x, z, rng.range(0.92, 1.15));
    host.addCircle(x, z, 0.45);
  }

  lamp(batch, host, -4.8, 158.2);
  lamp(batch, host, 12.8, 170.4);
  lamp(batch, host, 1.4, 178.6);

  buildPasture(batch, rng, host, animals, {
    cx: 26, cz: 183, w: 14, d: 11, gate: 'west', kind: 'cow', count: 2,
    colors: [0x7a5a38, 0x4a3828],
  });
}

function hamletWalkers(): HamletWalker[] {
  return [
    { style: 'khaye', x: -4, z: 162, points: [{ x: -4, z: 162 }, { x: 1, z: 166 }, { x: -6, z: 170 }, { x: -2, z: 164 }] },
    { style: 'motl', x: 8, z: 163, points: [{ x: 8, z: 163 }, { x: 11, z: 168 }, { x: 6, z: 171 }] },
    { style: 'freyde', x: 0, z: 174, points: [{ x: 0, z: 174 }, { x: -5, z: 176 }, { x: 3, z: 172 }] },
    { style: 'leib', x: 4, z: 168, points: [{ x: 4, z: 168 }, { x: 7, z: 173 }, { x: 2, z: 176 }, { x: 5, z: 170 }] },
  ];
}

function plantTree(batch: InstancedBatch, rng: Rng, x: number, z: number, scale: number): void {
  const s = scale * rng.range(0.88, 1.18);
  const f = batch.frame(x, z, rng.range(0, Math.PI * 2));
  const leaf = rng.pick(LEAVES);
  const kind = rng.int(0, 2);
  f.put('taper', 0x6e5440, 0, 0.9 * s, 0, 0.5 * s, 1.8 * s, 0.5 * s, 0, 0, 0, 'solid', 'straw');
  batch.surface = 'foliage';
  if (kind === 0) {
    f.put('cone', shade(leaf, -0.12), 0, 2.2 * s, 0, 2.6 * s, 2.2 * s, 2.6 * s);
    f.put('cone', shade(leaf, -0.06), 0, 3.3 * s, 0, 1.9 * s, 1.9 * s, 1.9 * s);
  } else if (kind === 1) {
    f.put('ball', leaf, 0, 2.6 * s, 0, 2.6 * s, 2.4 * s, 2.6 * s);
    f.put('ball', shade(leaf, 0.08), 0.7 * s, 2.4 * s, 0.3 * s, 1.6 * s, 1.5 * s, 1.6 * s);
    f.put('ball', shade(leaf, 0.04), -0.5 * s, 3.3 * s, -0.2 * s, 1.5 * s, 1.4 * s, 1.5 * s);
  } else {
    f.put('ball', leaf, 0, 2.9 * s, 0, 1.9 * s, 3.0 * s, 1.9 * s);
    f.put('ball', shade(leaf, 0.08), 0.2 * s, 3.9 * s, 0.2 * s, 1.2 * s, 1.4 * s, 1.2 * s);
  }
  batch.surface = 'stone';
}

function bush(batch: InstancedBatch, rng: Rng, x: number, z: number, s: number): void {
  batch.surface = 'foliage';
  const leaf = rng.pick(BUSH);
  batch.add('ball', leaf, x, s * 0.42, z, s, s * 0.7, s);
  if (rng.chance(0.7)) batch.add('ball', shade(leaf, 0.06), x + s * 0.35, s * 0.32, z - s * 0.15, s * 0.7, s * 0.5, s * 0.7);
}

function rockCluster(batch: InstancedBatch, rng: Rng, host: OutskirtsHost, x: number, z: number): void {
  batch.surface = 'stone';
  const s = rng.range(0.26, 0.72);
  batch.add('ball', rng.pick(STONE), x, s * 0.26, z, s, s * 0.5, s * rng.range(0.8, 1.2));
  if (rng.chance(0.45)) {
    const t = s * rng.range(0.45, 0.7);
    batch.add('ball', rng.pick(STONE), x + rng.range(-0.4, 0.4), t * 0.22, z + rng.range(-0.35, 0.35), t, t * 0.45, t);
  }
  if (s > 0.5) host.addCircle(x, z, s * 0.45);
}

function haystack(batch: InstancedBatch, rng: Rng, x: number, z: number): void {
  batch.surface = 'straw';
  const c = rng.pick(STRAW);
  batch.add('cyl', c, x, 0.42, z, 1.35, 0.84, 1.35, 0, 0, 0, 'solid', 'straw');
  batch.add('cone', shade(c, 0.06), x, 1.12, z, 1.45, 0.7, 1.45, 0, 0, 0, 'solid', 'straw');
}

function trough(batch: InstancedBatch, host: OutskirtsHost, x: number, z: number): void {
  batch.surface = 'wood';
  batch.add('box', WOOD, x, 0.28, z, 1.3, 0.5, 0.65);
  batch.add('box', 0x4a7a9a, x, 0.5, z, 1.15, 0.1, 0.48, 0, 0, 0, 'solid', 'stone');
  host.addCircle(x, z, 0.8);
}

function well(batch: InstancedBatch, host: OutskirtsHost, x: number, z: number): void {
  batch.surface = 'stone';
  batch.add('cyl', 0x8a8478, x, 0.48, z, 1.9, 0.95, 1.9);
  batch.add('cyl', 0x3a4a58, x, 0.92, z, 1.35, 0.18, 1.35);
  batch.surface = 'wood';
  batch.add('box', WOOD, x - 0.7, 1.4, z, 0.12, 1.3, 0.12);
  batch.add('box', WOOD, x + 0.7, 1.4, z, 0.12, 1.3, 0.12);
  batch.add('box', WOOD, x, 2.05, z, 1.6, 0.12, 0.12);
  batch.add('cyl', 0xa88858, x, 1.5, z, 0.36, 0.28, 0.36);
  host.addCircle(x, z, 1.15);
}

function woodpile(batch: InstancedBatch, host: OutskirtsHost, x: number, z: number): void {
  batch.surface = 'wood';
  for (let i = 0; i < 6; i++) {
    batch.add('cyl', i % 2 ? 0x8a6238 : 0x7a5430, x + i * 0.26, 0.2, z, 0.22, 1.25, 0.22, 0, 0, Math.PI / 2);
  }
  for (let i = 0; i < 4; i++) {
    batch.add('cyl', 0x8a6238, x + 0.2 + i * 0.26, 0.42, z, 0.2, 1.15, 0.2, 0, 0, Math.PI / 2);
  }
  host.addCircle(x + 0.6, z, 0.85);
}

function barrel(batch: InstancedBatch, host: OutskirtsHost, x: number, z: number): void {
  batch.surface = 'wood';
  batch.add('cyl', 0x7a5430, x, 0.38, z, 0.62, 0.76, 0.62);
  batch.add('cyl', 0x5a4030, x, 0.38, z, 0.66, 0.08, 0.66);
  host.addCircle(x, z, 0.4);
}

function bench(batch: InstancedBatch, host: OutskirtsHost, x: number, z: number, rot: number): void {
  const f = batch.frame(x, z, rot);
  batch.surface = 'wood';
  f.box(WOOD, 0, 0.42, 0, 1.7, 0.1, 0.48);
  f.box(WOOD, 0, 0.7, -0.2, 1.7, 0.1, 0.08);
  f.box(WOOD, -0.7, 0.22, 0.12, 0.1, 0.44, 0.1);
  f.box(WOOD, 0.7, 0.22, 0.12, 0.1, 0.44, 0.1);
  host.addBox(x, z, 1.9, 0.7);
}

function shed(batch: InstancedBatch, host: OutskirtsHost, x: number, z: number): void {
  batch.surface = 'wood';
  batch.add('box', 0x6b4a2e, x, 1.35, z, 4.2, 2.7, 3.4, 0, 0, 0, 'solid', 'timber');
  batch.add('gable', 0x5a3a22, x, 2.7, z, 4.6, 1.15, 3.8, 0, 0, 0, 'solid', 'timber');
  batch.add('box', 0x5a3a1e, x, 1.05, z + 1.72, 1.5, 2.05, 0.1, 0, 0, 0, 'solid', 'timber');
  host.addBox(x, z, 4.6, 3.8);
}

function garden(batch: InstancedBatch, rng: Rng, x: number, z: number, rot: number, soils: SoilPatch[]): void {
  const back = rot + Math.PI;
  const fx = Math.sin(back);
  const fz = Math.cos(back);
  const gx = x + fx * 5.6;
  const gz = z + fz * 5.6;
  soils.push({ x: gx, z: gz, w: 2.5, d: 1.7, yaw: rot, seed: gx + gz });
  batch.surface = 'foliage';
  for (let i = 0; i < 7; i++) {
    const s = rng.range(0.22, 0.4);
    batch.add('ball', rng.pick([0x4a7a34, 0x5a8838, 0x3e6a30]), gx + rng.range(-0.8, 0.8), s * 0.42, gz + rng.range(-0.5, 0.5), s, s * 0.62, s);
  }
}

function lamp(batch: InstancedBatch, host: OutskirtsHost, x: number, z: number): void {
  const f = batch.frame(x, z, 0);
  const iron = 0x2c3a34;
  batch.surface = 'metal';
  f.put('taper', iron, 0, 0.35, 0, 0.46, 0.7, 0.46);
  f.put('cyl', iron, 0, 1.9, 0, 0.15, 2.8, 0.15);
  f.put('cyl', iron, 0, 0.8, 0, 0.26, 0.1, 0.26);
  f.box(iron, 0, 2.95, 0, 0.6, 0.06, 0.06);
  f.box(iron, 0, 3.3, 0, 0.34, 0.08, 0.34);
  f.put('box', 0xffd98a, 0, 3.6, 0, 0.36, 0.52, 0.36, 0, 0, 0, 'glow');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.box(iron, sx * 0.19, 3.6, sz * 0.19, 0.05, 0.54, 0.05);
  f.put('hip', iron, 0, 3.86, 0, 0.62, 0.32, 0.62);
  f.put('ball', iron, 0, 4.24, 0, 0.14, 0.14, 0.14);
  batch.surface = 'stone';
  host.addCircle(x, z, 0.24);
}

function fenceRun(batch: InstancedBatch, host: OutskirtsHost, x0: number, z0: number, x1: number, z1: number): void {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(2, Math.round(len / 1.55));
  batch.surface = 'wood';
  batch.age = 0.72;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = x0 + (x1 - x0) * t;
    const z = z0 + (z1 - z0) * t;
    batch.add('box', WOOD, x, 0.5, z, 0.1, 1.0, 0.1);
  }
  const mx = (x0 + x1) / 2;
  const mz = (z0 + z1) / 2;
  const yaw = Math.atan2(x1 - x0, z1 - z0);
  batch.add('box', WOOD, mx, 0.4, mz, 0.07, 0.07, len, yaw);
  batch.add('box', WOOD, mx, 0.74, mz, 0.07, 0.07, len, yaw);
  batch.age = undefined;
  const c = Math.abs(Math.cos(yaw));
  const s = Math.abs(Math.sin(yaw));
  host.addBox(mx, mz, 0.28 * c + len * s, 0.28 * s + len * c);
}

function fenceRect(
  batch: InstancedBatch,
  host: OutskirtsHost,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  gate: 'east' | 'west',
): void {
  const gap = 3.4;
  const midZ = (minZ + maxZ) / 2;
  fenceRun(batch, host, minX, minZ, maxX, minZ);
  fenceRun(batch, host, minX, maxZ, maxX, maxZ);
  if (gate === 'east') {
    fenceRun(batch, host, minX, minZ, minX, maxZ);
    fenceRun(batch, host, maxX, minZ, maxX, midZ - gap / 2);
    fenceRun(batch, host, maxX, midZ + gap / 2, maxX, maxZ);
  } else {
    fenceRun(batch, host, maxX, minZ, maxX, maxZ);
    fenceRun(batch, host, minX, minZ, minX, midZ - gap / 2);
    fenceRun(batch, host, minX, midZ + gap / 2, minX, maxZ);
  }
}

function yardFence(batch: InstancedBatch, host: OutskirtsHost, x: number, z: number, rot: number): void {
  const back = rot + Math.PI;
  const fx = Math.sin(back);
  const fz = Math.cos(back);
  const sx = Math.cos(back);
  const sz = -Math.sin(back);
  const bx = x + fx * 4.4;
  const bz = z + fz * 4.4;
  fenceRun(batch, host, bx - sx * 3.1, bz - sz * 3.1, bx + sx * 3.1, bz + sz * 3.1);
  fenceRun(batch, host, bx - sx * 3.1, bz - sz * 3.1, x - sx * 3.1 + fx * 1.2, z - sz * 3.1 + fz * 1.2);
  fenceRun(batch, host, bx + sx * 3.1, bz + sz * 3.1, x + sx * 3.1 + fx * 1.2, z + sz * 3.1 + fz * 1.2);
}
