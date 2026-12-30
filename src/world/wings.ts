import * as THREE from 'three';
import { InstancedBatch, Rng, shade, type Frame } from './InstancedBatch';
import { addParkedCart } from './horseCarts';
import { buildProceduralBuilding, type BuildingStyle } from './proceduralBuildings';
import { cobbleRibbon } from './cobblestone';
import { dirtPatch, dirtRibbon, type DirtJoin } from './dirtPath';
import type { Emitter } from './nightLights';
import type { HamletWalker, OutskirtsHost, PastureSpot } from './outskirts';

type Sample = { x: number; z: number; tx: number; tz: number; dist: number };
type SoilPatch = { x: number; z: number; w: number; d: number; yaw: number; seed: number };
type ClearRect = { minX: number; maxX: number; minZ: number; maxZ: number };

const WOOD = 0x6e4e34;
const STONE = [0x8d8678, 0x7a756c, 0x9a9284, 0x6f6a62];
const LEAVES = [0x5a7a3a, 0x4c6e3a, 0x6a8440, 0x44663e, 0x76883e];
const BUSH = [0x4a6a34, 0x3e5c30, 0x5a7438, 0x52743a];
const CROP = [0x7a8644, 0x6e7c3c, 0x847848, 0x6a7840, 0x8a7a42];
const STRAW = [0xc9a227, 0xd4b44a, 0xb8922a];
const EAST_MAIN = densify([[67.7, 0.05], [80, 0.5], [96, -1.5], [112, 1.7], [130, 0.2], [148, -2.1], [166, 1.2], [186, 2.1]], 0.85);
const WEST_MAIN = densify([[-63.7, -0.05], [-76, -0.7], [-92, 1.3], [-108, -1.5], [-126, 0.4], [-144, 1.9], [-162, -1.1], [-186, 0.6]], 0.85);
const EAST_NORTH = densify([[64.7, 59.5], [80, 59.2], [96, 59.8], [110, 59.5], [126, 58.5], [142, 60.5], [160, 58.3], [176, 59.9], [186, 58.7]], 0.85);
const WEST_NORTH = densify([[-64.7, 59.5], [-80, 59.8], [-96, 59.2], [-110, 59.5], [-126, 60.3], [-142, 58.5], [-160, 60.4], [-176, 58.6], [-186, 59.5]], 0.85);

function sampleNearX(road: Sample[], x: number): Sample {
  let best = road[0]!;
  for (const p of road) if (Math.abs(p.x - x) < Math.abs(best.x - x)) best = p;
  return best;
}

const EAST_LINK_S = sampleNearX(EAST_MAIN, 108);
const EAST_LINK_N = sampleNearX(EAST_NORTH, 109.4);
const WEST_LINK_S = sampleNearX(WEST_MAIN, -106);
const WEST_LINK_N = sampleNearX(WEST_NORTH, -109.6);
const EAST_FARM_J = sampleNearX(EAST_MAIN, 148.4);
const WEST_FARM_J = sampleNearX(WEST_MAIN, -144.2);
const WEST_SOUTH_J = sampleNearX(WEST_MAIN, -150);

const EAST_LINK = densify([[EAST_LINK_S.x, EAST_LINK_S.z], [107.2, EAST_LINK_S.z + 5.4], [106, 18], [104, 36], [107, 50], [108.6, EAST_LINK_N.z - 5.1], [EAST_LINK_N.x, EAST_LINK_N.z]], 0.9);
const WEST_LINK = densify([[WEST_LINK_S.x, WEST_LINK_S.z], [-105.2, WEST_LINK_S.z + 5.4], [-104, 16], [-107, 34], [-109, 48], [-109.2, WEST_LINK_N.z - 5.1], [WEST_LINK_N.x, WEST_LINK_N.z]], 0.9);
const EAST_FARM = densify([[EAST_FARM_J.x, EAST_FARM_J.z], [149.2, EAST_FARM_J.z - 4.6], [150, -16], [146, -30], [142, -42]], 0.9);
const WEST_FARM = densify([[WEST_FARM_J.x, WEST_FARM_J.z], [-146.4, WEST_FARM_J.z + 4.6], [-148, 16], [-152, 30], [-146, 42]], 0.9);
const WEST_SOUTH = densify([[WEST_SOUTH_J.x, WEST_SOUTH_J.z], [-151.1, WEST_SOUTH_J.z - 4.6], [-152, -18], [-148, -30], [-150, -38]], 0.9);

function stitchRoads(...parts: { x: number; z: number }[][]): { x: number; z: number }[] {
  const out: { x: number; z: number }[] = [];
  for (const part of parts) {
    for (const p of part) {
      const last = out[out.length - 1];
      if (last && Math.hypot(p.x - last.x, p.z - last.z) < 0.35) continue;
      out.push({ x: p.x, z: p.z });
    }
  }
  return out;
}

function citySpan(x0: number, x1: number, z: number): { x: number; z: number }[] {
  const pts: { x: number; z: number }[] = [];
  const step = x1 >= x0 ? 2 : -2;
  for (let x = x0; step > 0 ? x <= x1 : x >= x1; x += step) pts.push({ x, z });
  return pts;
}

/** Rotas longas: ala oeste ↔ shtetl ↔ ala leste, pela rua principal e pela avenida norte. */
export function wingCartRoutes(): { x: number; z: number }[][] {
  const westMain = [...WEST_MAIN].reverse();
  const westNorth = [...WEST_NORTH].reverse();
  return [
    stitchRoads(westMain, citySpan(-62, 66, 0), EAST_MAIN),
    stitchRoads(westNorth, citySpan(-63, 63, 59.5), EAST_NORTH),
  ];
}

const WING_JOINS: DirtJoin[] = [
  { x: EAST_LINK_S.x, z: EAST_LINK_S.z, r: 5.4 },
  { x: EAST_LINK_N.x, z: EAST_LINK_N.z, r: 5.4 },
  { x: WEST_LINK_S.x, z: WEST_LINK_S.z, r: 5.4 },
  { x: WEST_LINK_N.x, z: WEST_LINK_N.z, r: 5.4 },
  { x: EAST_FARM_J.x, z: EAST_FARM_J.z, r: 5.1 },
  { x: WEST_FARM_J.x, z: WEST_FARM_J.z, r: 5.1 },
  { x: WEST_SOUTH_J.x, z: WEST_SOUTH_J.z, r: 5.1 },
];

function cobbleTongue(x0: number, x1: number, z: number, half: number): THREE.Mesh {
  return cobbleRibbon(densify([[x0, z], [x1, z]], 0.35), half, 0.038);
}

function villageTaper(cobbleHalf: number, ruralHalf: number, span = 10): (s: Sample) => number {
  return (s) => {
    const t = Math.min(1, s.dist / span);
    const e = t * t * (3 - 2 * t);
    return cobbleHalf * (1 - e) + ruralHalf * e;
  };
}

function flareNearJoin(base: number, joins: DirtJoin[], extra = 0.72, span = 6.4): (s: Sample) => number {
  return (s) => {
    let boost = 0;
    for (const j of joins) {
      const d = Math.hypot(s.x - j.x, s.z - j.z);
      if (d < span) {
        const t = 1 - d / span;
        boost = Math.max(boost, t * t * extra);
      }
    }
    return base + boost;
  };
}

const MAIN_DIRT = [EAST_MAIN, WEST_MAIN, EAST_NORTH, WEST_NORTH];
const DIRT = [EAST_LINK, WEST_LINK, EAST_FARM, WEST_FARM, WEST_SOUTH];
const ROADS = [...MAIN_DIRT, ...DIRT];

function densify(points: [number, number][], step: number): Sample[] {
  const raw: { x: number; z: number }[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, z0] = points[i]!;
    const [x1, z1] = points[i + 1]!;
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / step));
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

function distTo(samples: Sample[], x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i]!;
    const b = samples[i + 1]!;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / len2));
    best = Math.min(best, Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t)));
  }
  return best;
}

function distanceToRoad(x: number, z: number): number {
  let best = Infinity;
  for (const road of ROADS) best = Math.min(best, distTo(road, x, z));
  if (Math.abs(z - 59.5) < 8 && Math.abs(x) > 64 && Math.abs(x) < 112) best = Math.min(best, Math.abs(z - 59.5));
  if (Math.abs(z) < 7 && Math.abs(x) > 60 && Math.abs(x) < 68) best = Math.min(best, Math.abs(z));
  return best;
}

/** True se o ponto cai sobre a continuação de terra das ruas da vila. */
export function isOnWingRoad(x: number, z: number, pad = 0): boolean {
  if (distTo(EAST_MAIN, x, z) < 2.6 + pad) return true;
  if (distTo(WEST_MAIN, x, z) < 2.6 + pad) return true;
  if (distTo(EAST_NORTH, x, z) < 2.7 + pad) return true;
  if (distTo(WEST_NORTH, x, z) < 2.7 + pad) return true;
  if (x > 62 && x < 70 && Math.abs(z) < 2.6 + pad) return true;
  if (x < -58 && x > -66 && Math.abs(z) < 2.6 + pad) return true;
  return false;
}

function inKeep(x: number, z: number): boolean {
  return Math.abs(x) < 65.5 && z > -64 && z < 202;
}

function inWing(x: number, z: number): boolean {
  return Math.abs(x) > 66 && Math.abs(x) < 186 && z > -60 && z < 196;
}

export function wingClearRects(): ClearRect[] {
  const rects: ClearRect[] = [];
  for (const road of ROADS) {
    const pad = MAIN_DIRT.includes(road) ? 4.8 : 3.6;
    for (let i = 0; i < road.length; i += 3) {
      const p = road[i]!;
      rects.push({ minX: p.x - pad, maxX: p.x + pad, minZ: p.z - pad, maxZ: p.z + pad });
    }
  }
  rects.push({ minX: 64, maxX: 112, minZ: 54.8, maxZ: 64.2 });
  rects.push({ minX: -112, maxX: -64, minZ: 54.8, maxZ: 64.2 });
  return rects;
}

export function buildWings(host: OutskirtsHost): {
  group: THREE.Group;
  emitters: Emitter[];
  animals: PastureSpot[];
  walkers: HamletWalker[];
} {
  const batch = new InstancedBatch();
  const rng = new Rng(1917);
  const animals: PastureSpot[] = [];
  const soils: SoilPatch[] = [];

  dressRoad(batch, rng, host, EAST_MAIN, 2.55);
  dressRoad(batch, rng, host, WEST_MAIN, 2.55);
  dressRoad(batch, rng, host, EAST_NORTH, 2.65);
  dressRoad(batch, rng, host, WEST_NORTH, 2.65);
  dressRoad(batch, rng, host, EAST_LINK, 1.7);
  dressRoad(batch, rng, host, WEST_LINK, 1.7);
  dressRoad(batch, rng, host, EAST_FARM, 1.55);
  dressRoad(batch, rng, host, WEST_FARM, 1.55);
  dressRoad(batch, rng, host, WEST_SOUTH, 1.55);
  dressExistingNorth(batch, rng, host);

  buildWest(batch, rng, host, animals, soils);
  buildEast(batch, rng, host, animals, soils);
  scatterWilds(batch, rng, host);

  const group = batch.build('wings');
  const joinOpts = { y: 0.034, joins: WING_JOINS };
  const sideOpts = { y: 0.033, joins: WING_JOINS };
  group.add(dirtRibbon(EAST_MAIN, villageTaper(2.85, 2.55), joinOpts));
  group.add(dirtRibbon(WEST_MAIN, villageTaper(2.85, 2.55), joinOpts));
  group.add(dirtRibbon(EAST_NORTH, villageTaper(2.95, 2.65), joinOpts));
  group.add(dirtRibbon(WEST_NORTH, villageTaper(2.95, 2.65), joinOpts));
  group.add(dirtRibbon(EAST_LINK, flareNearJoin(1.7, WING_JOINS), sideOpts));
  group.add(dirtRibbon(WEST_LINK, flareNearJoin(1.7, WING_JOINS), sideOpts));
  group.add(dirtRibbon(EAST_FARM, flareNearJoin(1.55, WING_JOINS, 0.62), sideOpts));
  group.add(dirtRibbon(WEST_FARM, flareNearJoin(1.55, WING_JOINS, 0.62), sideOpts));
  group.add(dirtRibbon(WEST_SOUTH, flareNearJoin(1.55, WING_JOINS, 0.62), sideOpts));
  group.add(cobbleTongue(64.8, 68.3, 0, 2.88));
  group.add(cobbleTongue(-60.8, -64.3, 0, 2.88));
  group.add(cobbleTongue(61.8, 65.3, 59.5, 2.98));
  group.add(cobbleTongue(-61.8, -65.3, 59.5, 2.98));
  for (const soil of soils) group.add(dirtPatch(soil.x, soil.z, soil.w, soil.d, soil.yaw, soil.seed));
  return { group, emitters: batch.emitters, animals, walkers: wingWalkers() };
}

function dressRoad(
  batch: InstancedBatch,
  rng: Rng,
  host: OutskirtsHost,
  road: Sample[],
  half: number,
): void {
  let nextLamp = 10;
  let lampSide = -1;
  for (let i = 0; i < road.length; i++) {
    const p = road[i]!;
    const yaw = Math.atan2(p.tx, p.tz);
    const nx = Math.cos(yaw);
    const nz = -Math.sin(yaw);

    const nearJoin = (Math.abs(p.z) < 6 && ((p.x > 64 && p.x < 69.2) || (p.x < -60 && p.x > -65.2)))
      || (Math.abs(p.z - 59.5) < 6 && ((p.x > 62 && p.x < 67.4) || (p.x < -62 && p.x > -67.4)))
      || WING_JOINS.some((j) => Math.hypot(p.x - j.x, p.z - j.z) < 4.2);

    if (rng.chance(nearJoin ? 0.62 : 0.34)) {
      const side = rng.chance(0.5) ? -1 : 1;
      const along = rng.chance(0.4) ? rng.range(-0.35, 0.35) : side * rng.range(half * 0.5, half + 0.4);
      batch.surface = 'stone';
      batch.add('ball', rng.pick(nearJoin ? [0xb4a890, 0xaca088, 0x9a9284, 0x8d8678] : STONE), p.x + nx * along, 0.07, p.z + nz * along, rng.range(0.12, 0.28), rng.range(0.07, 0.15), rng.range(0.12, 0.26));
    }
    if (rng.chance(0.38)) grassTuft(batch, rng, p.x + rng.range(-0.55, 0.55), p.z + rng.range(-0.3, 0.3), rng.range(0.14, 0.28));
    if (rng.chance(0.28)) {
      const side = rng.chance(0.5) ? -1 : 1;
      grassTuft(batch, rng, p.x + nx * side * rng.range(half * 0.35, half * 0.85), p.z + nz * side * rng.range(half * 0.35, half * 0.85), rng.range(0.12, 0.22));
    }
    if (i % 2 === 0) {
      const side = rng.chance(0.5) ? -1 : 1;
      grassTuft(batch, rng, p.x + nx * side * (half + rng.range(0.25, 1.35)), p.z + nz * side * (half + rng.range(0.25, 1.35)), rng.range(0.16, 0.34));
    }
    if (i % 2 === 0 && rng.chance(0.7)) {
      const side = rng.chance(0.5) ? -1 : 1;
      bush(batch, rng, p.x + nx * side * (half + rng.range(1.6, 2.9)), p.z + nz * side * (half + rng.range(1.6, 2.9)), rng.range(0.32, 0.62));
    }

    if (p.dist >= nextLamp) {
      const lampOff = half + 1.35;
      const lx = p.x + nx * lampSide * lampOff;
      const lz = p.z + nz * lampSide * lampOff;
      if (!nearJoin && !host.isBlocked(lx, lz, 0.4) && distanceToRoad(lx, lz) > half + 0.4) {
        lamp(batch, host, lx, lz, 0);
        lampSide *= -1;
        nextLamp += 16.5 + rng.range(-1.1, 1.5);
      } else nextLamp += 2;
    }
  }

  const clear = 7.4;
  for (let i = 5; i < road.length - 4; i += 7) {
    const p = road[i]!;
    const yaw = Math.atan2(p.tx, p.tz);
    const side = i % 14 < 7 ? -1 : 1;
    const dist = rng.range(clear + 0.4, clear + 3.6);
    const x = p.x + Math.cos(yaw) * side * dist;
    const z = p.z - Math.sin(yaw) * side * dist;
    if (!inWing(x, z) || host.isBlocked(x, z, 1.3) || distanceToRoad(x, z) < clear) continue;
    plantTree(batch, rng, x, z, rng.range(0.84, 1.22));
    host.addCircle(x, z, 0.45);
  }
}

function dressExistingNorth(batch: InstancedBatch, rng: Rng, host: OutskirtsHost): void {
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 10; i++) {
      const x = side * rng.range(70, 106);
      const z = 59.5 + (rng.chance(0.5) ? 1 : -1) * rng.range(8.6, 13.2);
      if (!inWing(x, z) || host.isBlocked(x, z, 1.2) || distanceToRoad(x, z) < 8.2) continue;
      plantTree(batch, rng, x, z, rng.range(0.86, 1.18));
      host.addCircle(x, z, 0.45);
    }
  }
}

function buildWest(batch: InstancedBatch, rng: Rng, host: OutskirtsHost, animals: PastureSpot[], soils: SoilPatch[]): void {
  const houses: { x: number; z: number; w: number; d: number; h: number; style: BuildingStyle; rot: number }[] = [
    { x: -118, z: 18, w: 6.3, d: 5.1, h: 3.3, style: 'cottage', rot: Math.PI / 2 },
    { x: -132, z: 28, w: 6.0, d: 5.0, h: 3.4, style: 'timber', rot: -0.2 },
    { x: -124, z: 40, w: 5.6, d: 4.7, h: 3.1, style: 'brick', rot: Math.PI },
    { x: -156, z: -22, w: 6.4, d: 5.2, h: 3.5, style: 'cottage', rot: 0.15 },
    { x: -128, z: 148, w: 6.1, d: 5.0, h: 3.2, style: 'timber', rot: Math.PI / 2 },
  ];
  placeHomes(batch, rng, host, soils, houses);
  well(batch, host, -126, 24);
  shed(batch, host, -140, 14);
  woodpile(batch, host, -114, 32);
  barrel(batch, host, -121, 22);
  bench(batch, host, -129, 21, 0.3);
  const cart = batch.frame(-136, 8, 0.2);
  addParkedCart(cart, rng);
  host.addBox(-136, 8, 5.2, 2.2);

  for (const plot of [[-150, 8, 14, 8, 0.16], [-168, -18, 13, 7, -0.12], [-158, 48, 12, 7, 0.1], [-172, 78, 14, 8, -0.18], [-120, 92, 12, 7, 0.14], [-154, 128, 13, 7, 0.08], [-170, 168, 12, 7, -0.1], [-118, -36, 11, 6.5, 0.2]] as const) {
    cropPlot(batch, rng, plot[0], plot[1], plot[2], plot[3], plot[4], soils);
  }

  buildPasture(batch, rng, host, animals, { cx: -150, cz: -38, w: 24, d: 18, gate: 'east', kind: 'cow', count: 4, colors: [0x6a5040, 0x4a3828, 0x8a6a48, 0x5a4030] });
  buildPasture(batch, rng, host, animals, { cx: -158, cz: 96, w: 22, d: 18, gate: 'west', kind: 'horse', count: 3, colors: [0x5a4030, 0x2a2218, 0x8a6a48] });
  fenceRun(batch, host, -112, -8, -112, -24);
  fenceRun(batch, host, -138, 52, -122, 53);
}

function buildEast(batch: InstancedBatch, rng: Rng, host: OutskirtsHost, animals: PastureSpot[], soils: SoilPatch[]): void {
  const houses: { x: number; z: number; w: number; d: number; h: number; style: BuildingStyle; rot: number }[] = [
    { x: 120, z: -16, w: 6.2, d: 5.0, h: 3.4, style: 'timber', rot: -Math.PI / 2 },
    { x: 134, z: -28, w: 6.5, d: 5.2, h: 3.3, style: 'cottage', rot: 0.1 },
    { x: 126, z: 22, w: 5.8, d: 4.8, h: 3.2, style: 'brick', rot: Math.PI / 2 },
    { x: 158, z: 36, w: 6.0, d: 5.0, h: 3.5, style: 'cottage', rot: Math.PI },
    { x: 132, z: 142, w: 6.3, d: 5.1, h: 3.3, style: 'timber', rot: -Math.PI / 2 },
  ];
  placeHomes(batch, rng, host, soils, houses);
  well(batch, host, 128, -20);
  shed(batch, host, 146, -12);
  woodpile(batch, host, 116, -24);
  barrel(batch, host, 123, -14);
  bench(batch, host, 131, -18, -0.2);
  const cart = batch.frame(140, 6, Math.PI / 2);
  addParkedCart(cart, rng);
  host.addBox(140, 6, 2.2, 5.2);

  for (const plot of [[154, 10, 14, 8, -0.14], [168, -24, 13, 7, 0.12], [160, 52, 12, 7, -0.08], [172, 84, 14, 8, 0.16], [118, 96, 12, 7, -0.12], [156, 124, 13, 7, 0.1], [170, 166, 12, 7, -0.16], [120, -42, 11, 6.5, 0.18]] as const) {
    cropPlot(batch, rng, plot[0], plot[1], plot[2], plot[3], plot[4], soils);
  }

  buildPasture(batch, rng, host, animals, { cx: 152, cz: -40, w: 24, d: 18, gate: 'west', kind: 'horse', count: 4, colors: [0x5a4030, 0x2a2218, 0x8a6a48, 0x6a5040] });
  buildPasture(batch, rng, host, animals, { cx: 160, cz: 100, w: 22, d: 18, gate: 'east', kind: 'cow', count: 3, colors: [0x7a5a38, 0x4a3828, 0x6a5040] });
  fenceRun(batch, host, 112, 10, 112, 26);
  fenceRun(batch, host, 138, -48, 154, -47);
}

function placeHomes(
  batch: InstancedBatch,
  rng: Rng,
  host: OutskirtsHost,
  soils: SoilPatch[],
  houses: { x: number; z: number; w: number; d: number; h: number; style: BuildingStyle; rot: number }[],
): void {
  for (const h of houses) {
    buildProceduralBuilding(batch, h.w, h.h, h.style, { x: h.x, z: h.z, depth: h.d, rotY: h.rot });
    const c = Math.abs(Math.cos(h.rot));
    const s = Math.abs(Math.sin(h.rot));
    host.addBox(h.x, h.z, h.w * c + h.d * s + 0.6, h.w * s + h.d * c + 0.6);
    yardFence(batch, host, h.x, h.z, h.rot);
    garden(batch, rng, h.x, h.z, h.rot, soils);
  }
}

function scatterWilds(batch: InstancedBatch, rng: Rng, host: OutskirtsHost): void {
  const groves: [number, number, number][] = [
    [-170, -8, 7], [-168, 62, 7], [-174, 140, 8], [-96, -40, 6], [-100, 120, 6], [-176, 180, 6],
    [170, 8, 7], [168, 64, 7], [174, 138, 8], [96, -44, 6], [102, 118, 6], [176, 182, 6],
    [-88, 28, 5], [90, -8, 5], [-90, 168, 5], [92, 170, 5],
  ];
  for (const [gx, gz, n] of groves) {
    for (let i = 0; i < n; i++) {
      const x = gx + rng.range(-5.2, 5.2);
      const z = gz + rng.range(-4.8, 4.8);
      if (!inWing(x, z) || inKeep(x, z) || distanceToRoad(x, z) < 8.4 || isOnWingRoad(x, z, 5.6) || host.isBlocked(x, z, 1.4)) continue;
      plantTree(batch, rng, x, z, rng.range(0.88, 1.28));
      host.addCircle(x, z, 0.45);
    }
  }
  for (let i = 0; i < 48; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * rng.range(176, 186);
    const z = rng.range(-54, 190);
    if (host.isBlocked(x, z, 1.2) || distanceToRoad(x, z) < 8.2 || isOnWingRoad(x, z, 5.6)) continue;
    plantTree(batch, rng, x, z, rng.range(1.0, 1.42));
    host.addCircle(x, z, 0.5);
  }
  for (let i = 0; i < 220; i++) {
    const x = (rng.chance(0.5) ? -1 : 1) * rng.range(70, 180);
    const z = rng.range(-56, 190);
    if (!inWing(x, z) || distanceToRoad(x, z) < 5.2 || isOnWingRoad(x, z, 2.2) || host.isBlocked(x, z, 0.8)) continue;
    if (rng.chance(0.62)) bush(batch, rng, x, z, rng.range(0.42, 0.92));
    else rockCluster(batch, rng, host, x, z);
  }
  for (let i = 0; i < 16; i++) {
    const x = (rng.chance(0.5) ? -1 : 1) * rng.range(78, 170);
    const z = rng.range(-50, 180);
    if (!inWing(x, z) || distanceToRoad(x, z) < 8.4 || host.isBlocked(x, z, 2.1)) continue;
    const s = rng.range(2.3, 4.4);
    batch.surface = 'grass';
    batch.add('ball', rng.pick([0x6a7a42, 0x73864a, 0x62743c, 0x708448]), x, 0.12, z, s, rng.range(0.4, 0.85), s * rng.range(0.75, 1.15), 0, 0, 0, 'solid', 'grass');
    host.addCircle(x, z, s * 0.32);
  }
  for (const [x, z] of [[-160, 20], [164, -8], [-110, 70], [114, 74], [-170, 110], [168, 150], [-100, -20], [98, 40]] as const) {
    if (distanceToRoad(x, z) < 8 || host.isBlocked(x, z, 1.1)) continue;
    haystack(batch, rng, x, z);
    host.addCircle(x, z, 0.95);
  }
}

function wingWalkers(): HamletWalker[] {
  return [
    { style: 'berl', x: -122, z: 22, points: [{ x: -122, z: 22 }, { x: -118, z: 28 }, { x: -126, z: 26 }] },
    { style: 'sora', x: -130, z: 18, points: [{ x: -130, z: 18 }, { x: -124, z: 14 }, { x: -128, z: 24 }] },
    { style: 'dina', x: 124, z: -18, points: [{ x: 124, z: -18 }, { x: 130, z: -22 }, { x: 122, z: -24 }] },
    { style: 'mendl', x: 136, z: -16, points: [{ x: 136, z: -16 }, { x: 130, z: -12 }, { x: 138, z: -20 }] },
  ];
}

function cropPlot(batch: InstancedBatch, rng: Rng, x: number, z: number, w: number, d: number, yaw: number, soils: SoilPatch[]): void {
  if (!inWing(x, z) || distanceToRoad(x, z) < 8) return;
  soils.push({ x, z, w, d, yaw, seed: x * 0.17 + z });
  const f = batch.frame(x, z, yaw);
  const rows = Math.max(4, Math.round(d / 0.78));
  const cols = Math.max(5, Math.round(w / 0.72));
  for (let r = 0; r < rows; r++) {
    const lz = -d / 2 + (r + 0.5) * (d / rows) + rng.range(-0.06, 0.06);
    for (let c = 0; c < cols; c++) {
      if (rng.chance(0.08)) continue;
      cropPlant(f, rng, -w / 2 + (c + 0.5) * (w / cols) + rng.range(-0.08, 0.08), lz);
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
  if (rng.chance(0.6)) f.put('ball', shade(leaf, 0.05), lx + rng.range(-0.08, 0.08), h * 1.16, lz + rng.range(-0.06, 0.06), 0.12, 0.16, 0.12);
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
  spec: { cx: number; cz: number; w: number; d: number; gate: 'east' | 'west'; kind: 'cow' | 'horse'; count: number; colors: number[] },
): void {
  const { cx, cz, w, d } = spec;
  fenceRect(batch, host, cx - w / 2, cx + w / 2, cz - d / 2, cz + d / 2, spec.gate);
  const range = { minX: cx - w / 2 + 2.2, maxX: cx + w / 2 - 2.2, minZ: cz - d / 2 + 2.2, maxZ: cz + d / 2 - 2.2 };
  for (let i = 0; i < spec.count; i++) {
    const x = rng.range(range.minX, range.maxX);
    const z = rng.range(range.minZ, range.maxZ);
    const points = [];
    for (let s = 0; s < 6; s++) {
      const a = (s / 6) * Math.PI * 2 + i * 0.7;
      points.push({ x: cx + Math.cos(a) * (w * 0.28) + rng.range(-0.6, 0.6), z: cz + Math.sin(a) * (d * 0.26) + rng.range(-0.6, 0.6) });
    }
    animals.push({ kind: spec.kind, x, z, rot: rng.range(0, Math.PI * 2), color: spec.colors[i % spec.colors.length]!, points, range });
  }
  trough(batch, host, cx - w * 0.28, cz + d * 0.28);
  haystack(batch, rng, cx + w * 0.22, cz - d * 0.22);
  host.addCircle(cx + w * 0.22, cz - d * 0.22, 0.9);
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
  for (let i = 0; i < 6; i++) batch.add('cyl', i % 2 ? 0x8a6238 : 0x7a5430, x + i * 0.26, 0.2, z, 0.22, 1.25, 0.22, 0, 0, Math.PI / 2);
  for (let i = 0; i < 4; i++) batch.add('cyl', 0x8a6238, x + 0.2 + i * 0.26, 0.42, z, 0.2, 1.15, 0.2, 0, 0, Math.PI / 2);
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
  const gx = x + Math.sin(back) * 5.6;
  const gz = z + Math.cos(back) * 5.6;
  soils.push({ x: gx, z: gz, w: 2.5, d: 1.7, yaw: rot, seed: gx + gz });
  batch.surface = 'foliage';
  for (let i = 0; i < 7; i++) {
    const s = rng.range(0.22, 0.4);
    batch.add('ball', rng.pick([0x4a7a34, 0x5a8838, 0x3e6a30]), gx + rng.range(-0.8, 0.8), s * 0.42, gz + rng.range(-0.5, 0.5), s, s * 0.62, s);
  }
}

function lamp(batch: InstancedBatch, host: OutskirtsHost, x: number, z: number, y = 0): void {
  const f = batch.frame(x, z, 0, y);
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
    batch.add('box', WOOD, x0 + (x1 - x0) * t, 0.5, z0 + (z1 - z0) * t, 0.1, 1.0, 0.1);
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

function fenceRect(batch: InstancedBatch, host: OutskirtsHost, minX: number, maxX: number, minZ: number, maxZ: number, gate: 'east' | 'west'): void {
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
