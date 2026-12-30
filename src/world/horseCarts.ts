import * as THREE from 'three';
import { ageOf, pigment, surfaceId, type Surface } from './pbr';
import { batchMaterial, makeGeometry, shade, type Frame, type Rng, type Shape } from './InstancedBatch';

type Anim = { kind: 'leg'; py: number; pz: number; phase: number } | { kind: 'wheel'; py: number; pz: number };
type Part = { shape: Shape; color: number; x: number; y: number; z: number; sx: number; sy: number; sz: number; rx: number; rz: number; anim?: Anim; s: Surface };

export const CART_LENGTH = 5.2;
export const CART_WIDTH = 1.9;

const HORSES = [0x7a4e30, 0x4a3022, 0xa87a50, 0xd8ccb8, 0x2e2622, 0x8a5a3a];
const WOODS = [0xa8683a, 0x8a5a36, 0x6f8a5a, 0x5a7a9a, 0xa8503e];
const COATS = [0x2e2e38, 0x6b3a55, 0x3a6a8a, 0x4a5a48, 0x7a4a3a, 0x5a3a6a];
const SCARVES = [0xc8504a, 0xe0b040, 0x5a8ac0, 0xf0e6d0, 0x6aa070];
const SKIN = 0xe8b894;

type Kind = 'goods' | 'hay' | 'covered' | 'people';
const KINDS: Kind[] = ['goods', 'hay', 'covered', 'people'];

/** Carroça puxada por cavalo, com cocheiro e passageiros. Frente para +Z. */
function cartParts(rng: Rng, kind: Kind = rng.pick(KINDS)): Part[] {
  const parts: Part[] = [];
  let cur: Surface = 'fur';
  const add = (shape: Shape, color: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, rz = 0, anim?: Anim) =>
    parts.push({ shape, color, x, y, z, sx, sy, sz, rx, rz, anim, s: cur });
  const box = (c: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0) => add('box', c, x, y, z, sx, sy, sz, rx);

  // ——— Cavalo ———
  const coat = rng.pick(HORSES);
  const mane = coat === 0xd8ccb8 ? 0x8a7a68 : 0x1e1814;
  const hz = 1.45;
  add('ball', coat, 0, 1.15, hz, 0.72, 0.78, 1.75);
  box(coat, 0, 1.55, hz + 0.68, 0.32, 0.75, 0.4, 0.5);
  box(coat, 0, 1.82, hz + 1.0, 0.3, 0.32, 0.62, 0.35);
  box(mane, 0, 1.68, hz + 0.5, 0.12, 0.7, 0.14, 0.5);
  box(mane, 0, 0.98, hz - 0.9, 0.14, 0.65, 0.14, 0.25);
  for (const s of [-1, 1]) {
    box(coat, s * 0.1, 2.1, hz + 0.86, 0.07, 0.18, 0.07);
    box(0x111111, s * 0.16, 1.9, hz + 1.0, 0.03, 0.07, 0.07);
    for (const f of [-1, 1]) {
      const lz = hz + f * 0.5;
      const anim: Anim = { kind: 'leg', py: 1.0, pz: lz, phase: s * f > 0 ? 0 : Math.PI };
      add('box', coat, s * 0.2, 0.55, lz, 0.16, 0.95, 0.18, 0, 0, anim);
      add('box', 0x1e1814, s * 0.2, 0.06, lz, 0.19, 0.12, 0.22, 0, 0, anim);
    }
  }
  // Arreios e varais
  cur = 'leather';
  box(0x5a2a1a, 0, 1.38, hz + 0.55, 0.5, 0.2, 0.55, 0.5);
  box(0x8a3a2a, 0, 1.53, hz, 0.5, 0.08, 0.4);
  for (const s of [-1, 1]) {
    cur = 'timber';
    box(0x6a4428, s * 0.45, 1.0, 0.85, 0.07, 0.07, 2.1, -0.08);
    cur = 'leather';
    box(0x2a1a10, s * 0.2, 1.72, 0.95, 0.03, 0.03, 2.6, -0.05);
  }

  // ——— Carroça ———
  cur = 'timber';
  const wood = rng.pick(WOODS);
  const dark = 0x5e3c24;
  const cz = -1.3;
  box(dark, 0, 0.78, cz, 1.5, 0.14, 2.5);
  for (const s of [-1, 1]) {
    box(wood, s * 0.72, 1.08, cz, 0.1, 0.5, 2.5);
    box(wood, 0, 1.08, cz + s * 1.2, 1.5, 0.5, 0.1);
    for (const f of [-1, 1]) {
      const r = f < 0 ? 1.05 : 0.85;
      const wy = r / 2, wz = cz + f * 0.85, wx = s * 0.88;
      const anim: Anim = { kind: 'wheel', py: wy, pz: wz };
      cur = 'metal';
      add('ring', dark, wx, wy, wz, 1, r, r);
      add('cyl', 0xc89a50, wx, wy, wz, 0.18, 0.16, 0.18, 0, Math.PI / 2);
      cur = 'timber';
      for (let k = 0; k < 3; k++) add('box', 0x9a6a40, wx, wy, wz, 0.06, r * 0.88, 0.06, (k * Math.PI) / 3, 0, anim);
    }
  }
  // Banco do cocheiro
  box(dark, 0, 1.2, -0.4, 1.4, 0.12, 0.45);

  const person = (x: number, y: number, z: number, driver = false) => {
    const c = rng.pick(COATS);
    const woman = !driver && rng.chance(0.55);
    cur = 'wool';
    add('taper', c, x, y + 0.35, z, 0.5, 0.7, 0.4);
    for (const s of [-1, 1]) {
      box(shade(c, -0.08), x + s * 0.12, y + 0.05, z + 0.2, 0.17, 0.17, 0.5);
      box(c, x + s * 0.27, y + 0.42, z + 0.12, 0.13, 0.13, 0.45, 0.5);
    }
    cur = 'skin';
    add('ball', SKIN, x, y + 0.9, z, 0.4, 0.42, 0.4);
    cur = 'eye';
    for (const s of [-1, 1]) box(0x1a1210, x + s * 0.08, y + 0.93, z + 0.19, 0.05, 0.06, 0.03);
    cur = 'cotton';
    if (woman) {
      const sc = rng.pick(SCARVES);
      add('ball', sc, x, y + 1.0, z - 0.06, 0.46, 0.36, 0.44);
      box(sc, x, y + 0.78, z - 0.2, 0.3, 0.3, 0.08);
    } else {
      cur = 'heavyWool';
      add('cyl', 0x1c1c20, x, y + 1.07, z, 0.6, 0.05, 0.6);
      add('cyl', 0x1c1c20, x, y + 1.18, z, 0.36, 0.22, 0.36);
      cur = 'hair';
      add('ball', rng.pick([0x3a2a20, 0x6a4a30, 0xb8b0a8]), x, y + 0.76, z + 0.13, 0.28, 0.24, 0.18);
    }
    cur = 'timber';
  };
  person(-0.33, 1.3, -0.4, true);
  person(0.33, 1.3, -0.4);

  if (kind === 'goods') {
    add('cyl', 0x8a5a36, -0.35, 1.25, -2.0, 0.55, 0.8, 0.55);
    cur = 'metal';
    add('cyl', 0x3a3a3a, -0.35, 1.3, -2.0, 0.58, 0.08, 0.58);
    cur = 'planks';
    box(0xc89a60, 0.35, 1.15, -1.95, 0.55, 0.6, 0.6);
    cur = 'canvas';
    add('ball', 0xe8dcc0, 0.3, 1.2, -1.25, 0.6, 0.7, 0.55);
    add('ball', 0xd8c8a8, -0.35, 1.15, -1.3, 0.55, 0.6, 0.5);
  } else if (kind === 'hay') {
    cur = 'straw';
    box(0xe0b84a, 0, 1.25, -1.7, 1.3, 0.8, 1.4);
    add('ball', 0xf0cc60, 0, 1.65, -1.7, 1.4, 0.7, 1.5);
  } else if (kind === 'covered') {
    cur = 'canvas';
    add('arch', 0xf2e8d0, 0, 1.6, -1.65, 1.6, 1.1, 1.7);
    for (const s of [-1, 1]) box(0xf2e8d0, s * 0.76, 1.45, -1.65, 0.08, 0.35, 1.7);
  } else {
    box(dark, 0, 1.1, -1.9, 1.3, 0.1, 0.45);
    person(-0.33, 1.2, -1.9);
    person(0.33, 1.2, -1.9);
  }
  return parts;
}

/** Consome o sorteio de uma carroça sem colocá-la no mapa. */
export function skipParkedCart(rng: Rng): void {
  cartParts(rng);
}

export function addParkedCart(frame: Frame, rng: Rng): void {
  for (const p of cartParts(rng)) frame.put(p.shape, p.color, p.x, p.y, p.z, p.sx, p.sy, p.sz, 0, p.rx, p.rz, 'solid', p.s);
}

type Mover = { x: number; z: number; dir: 1 | -1; speed: number; cur: number; phase: number };
type Slot = { mover: number; index: number; local: THREE.Matrix4; anim?: Anim };

/** Carroças em movimento: um InstancedMesh por formato para todas elas. */
export class CartTraffic {
  readonly group = new THREE.Group();
  private readonly movers: Mover[] = [];
  private readonly sets: { mesh: THREE.InstancedMesh; slots: Slot[] }[] = [];
  private readonly bases: THREE.Matrix4[] = [];
  private readonly out = new THREE.Matrix4();
  private readonly rot = new THREE.Matrix4();
  private readonly tmp = new THREE.Matrix4();

  constructor(rng: Rng, private readonly roadY: number, roadZ: number, private readonly limit: number) {
    const n = 10;
    const byShape = new Map<Shape, { mover: number; part: Part }[]>();
    for (let i = 0; i < n; i++) {
      const dir = i % 2 ? 1 : -1;
      const speed = rng.range(2.6, 3.6);
      this.movers.push({ x: -limit + 10 + (i >> 1) * ((limit * 2) / (n / 2)) + (dir > 0 ? 0 : 15), z: roadZ + dir * 1.5, dir, speed, cur: speed, phase: rng.range(0, 6) });
      this.bases.push(new THREE.Matrix4());
      for (const part of cartParts(rng, KINDS[i % KINDS.length])) {
        if (!byShape.has(part.shape)) byShape.set(part.shape, []);
        byShape.get(part.shape)!.push({ mover: i, part });
      }
    }
    const col = new THREE.Color();
    for (const [shape, list] of byShape) {
      const geo = makeGeometry(shape);
      geo.setAttribute('aSurf', new THREE.InstancedBufferAttribute(Float32Array.from(list.flatMap(({ part }, i) => {
        const seed = (i * 0.618034) % 1;
        return [surfaceId(part.s), ageOf(seed), seed];
      })), 3));
      const mesh = new THREE.InstancedMesh(geo, batchMaterial(shape), list.length);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      const slots = list.map(({ mover, part: p }, index) => {
        mesh.setColorAt(index, col.setHex(pigment(p.color, p.s)));
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rx, 0, p.rz, 'YXZ'));
        return { mover, index, anim: p.anim, local: new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3(p.sx, p.sy, p.sz)) };
      });
      this.sets.push({ mesh, slots });
      this.group.add(mesh);
    }
    this.update(0);
  }

  update(dt: number, player?: { x: number; z: number }): void {
    this.movers.forEach((c, i) => {
      let gap = Infinity;
      if (player && Math.abs(player.z - c.z) < 2) {
        const ahead = (player.x - c.x) * c.dir;
        if (ahead > -1) gap = ahead;
      }
      for (const o of this.movers) {
        if (o === c || o.dir !== c.dir) continue;
        const ahead = (o.x - c.x) * c.dir;
        if (ahead > 0) gap = Math.min(gap, ahead - 3);
      }
      const target = gap < 5 ? 0 : gap < 9 ? c.speed * 0.5 : c.speed;
      c.cur += (target - c.cur) * Math.min(1, dt * (target < c.cur ? 6 : 1.5));
      c.x += c.dir * c.cur * dt;
      c.phase += c.cur * dt * 2.6;
      if (c.x > this.limit) c.x = -this.limit;
      if (c.x < -this.limit) c.x = this.limit;
      this.bases[i]!.makeRotationY((c.dir * Math.PI) / 2).setPosition(c.x, this.roadY, c.z);
    });
    for (const { mesh, slots } of this.sets) {
      for (const s of slots) {
        let local = s.local;
        if (s.anim) {
          const mv = this.movers[s.mover]!;
          const ph = mv.phase;
          const ang = s.anim.kind === 'leg' ? Math.sin(ph + s.anim.phase) * 0.3 * Math.min(1, mv.cur) : ph * 0.8;
          this.rot.makeRotationX(ang);
          const e = this.rot.elements;
          // Translação para girar em torno do pivô
          e[13] = s.anim.py - (e[5]! * s.anim.py + e[9]! * s.anim.pz);
          e[14] = s.anim.pz - (e[6]! * s.anim.py + e[10]! * s.anim.pz);
          local = this.tmp.multiplyMatrices(this.rot, s.local);
        }
        mesh.setMatrixAt(s.index, this.out.multiplyMatrices(this.bases[s.mover]!, local));
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

export type CartPoint = { x: number; z: number };

type CachedPath = { pts: CartPoint[]; dist: number[]; length: number };
type RouteMover = {
  path: number;
  s: number;
  dir: 1 | -1;
  speed: number;
  cur: number;
  phase: number;
  wait: number;
  lane: number;
};

function cachePath(pts: CartPoint[]): CachedPath {
  const dist = [0];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    dist.push(dist[i - 1]! + Math.hypot(b.x - a.x, b.z - a.z));
  }
  return { pts, dist, length: dist[dist.length - 1] ?? 0 };
}

function samplePath(path: CachedPath, s: number): { x: number; z: number; tx: number; tz: number } {
  const t = Math.max(0, Math.min(path.length, s));
  let i = 1;
  while (i < path.dist.length - 1 && path.dist[i]! < t) i++;
  const a = path.pts[i - 1]!;
  const b = path.pts[Math.min(i, path.pts.length - 1)]!;
  const span = (path.dist[i] ?? path.length) - (path.dist[i - 1] ?? 0) || 1;
  const u = (t - (path.dist[i - 1] ?? 0)) / span;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz) || 1;
  return { x: a.x + dx * u, z: a.z + dz * u, tx: dx / len, tz: dz / len };
}

/** Carroças que percorrem rotas longas entre as alas, com cocheiro e passageiros. */
export class RouteCartTraffic {
  readonly group = new THREE.Group();
  private readonly paths: CachedPath[];
  private readonly movers: RouteMover[] = [];
  private readonly sets: { mesh: THREE.InstancedMesh; slots: Slot[] }[] = [];
  private readonly bases: THREE.Matrix4[] = [];
  private readonly out = new THREE.Matrix4();
  private readonly rot = new THREE.Matrix4();
  private readonly tmp = new THREE.Matrix4();

  constructor(
    rng: Rng,
    routes: CartPoint[][],
    private readonly roadY: number,
    cartsPerRoute = 2,
  ) {
    this.paths = routes.filter((r) => r.length > 1).map(cachePath);
    const byShape = new Map<Shape, { mover: number; part: Part }[]>();
    let n = 0;
    for (let p = 0; p < this.paths.length; p++) {
      const path = this.paths[p]!;
      const count = Math.max(1, cartsPerRoute);
      for (let i = 0; i < count; i++) {
        const dir: 1 | -1 = i % 2 ? -1 : 1;
        const speed = rng.range(2.4, 3.3);
        const s = path.length * ((i + 1) / (count + 1));
        this.movers.push({
          path: p,
          s,
          dir,
          speed,
          cur: speed,
          phase: rng.range(0, 6),
          wait: rng.range(0.2, 1.4),
          lane: 1.05,
        });
        this.bases.push(new THREE.Matrix4());
        for (const part of cartParts(rng, KINDS[n % KINDS.length])) {
          if (!byShape.has(part.shape)) byShape.set(part.shape, []);
          byShape.get(part.shape)!.push({ mover: n, part });
        }
        n++;
      }
    }
    const col = new THREE.Color();
    for (const [shape, list] of byShape) {
      const geo = makeGeometry(shape);
      geo.setAttribute('aSurf', new THREE.InstancedBufferAttribute(Float32Array.from(list.flatMap(({ part }, i) => {
        const seed = (i * 0.618034) % 1;
        return [surfaceId(part.s), ageOf(seed), seed];
      })), 3));
      const mesh = new THREE.InstancedMesh(geo, batchMaterial(shape), list.length);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      const slots = list.map(({ mover, part: p }, index) => {
        mesh.setColorAt(index, col.setHex(pigment(p.color, p.s)));
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rx, 0, p.rz, 'YXZ'));
        return { mover, index, anim: p.anim, local: new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3(p.sx, p.sy, p.sz)) };
      });
      this.sets.push({ mesh, slots });
      this.group.add(mesh);
    }
    this.update(0);
  }

  /** Posições atuais, para testes e verificação. */
  positions(): { x: number; z: number }[] {
    return this.movers.map((c) => {
      const pose = this.poseOf(c);
      return { x: pose.x, z: pose.z };
    });
  }

  private poseOf(c: RouteMover): { x: number; z: number; yaw: number } {
    const path = this.paths[c.path]!;
    const look = samplePath(path, c.s + c.dir * 2.4);
    const here = samplePath(path, c.s);
    const tx = (look.x - here.x) || here.tx * c.dir;
    const tz = (look.z - here.z) || here.tz * c.dir;
    const len = Math.hypot(tx, tz) || 1;
    const hx = tx / len;
    const hz = tz / len;
    return {
      x: here.x - hz * c.lane * c.dir,
      z: here.z + hx * c.lane * c.dir,
      yaw: Math.atan2(hx, hz),
    };
  }

  update(dt: number, player?: { x: number; z: number }): void {
    this.movers.forEach((c, i) => {
      const path = this.paths[c.path]!;
      if (c.wait > 0) {
        c.wait -= dt;
        c.cur += (0 - c.cur) * Math.min(1, dt * 4);
      } else {
        let gap = Infinity;
        const pose = this.poseOf(c);
        if (player) {
          const ahead = (player.x - pose.x) * Math.sin(pose.yaw) + (player.z - pose.z) * Math.cos(pose.yaw);
          const side = Math.abs((player.x - pose.x) * Math.cos(pose.yaw) - (player.z - pose.z) * Math.sin(pose.yaw));
          if (ahead > -1 && side < 2.4) gap = ahead;
        }
        for (const o of this.movers) {
          if (o === c || o.path !== c.path || o.dir !== c.dir) continue;
          const ahead = (o.s - c.s) * c.dir;
          if (ahead > 0) gap = Math.min(gap, ahead - 6);
        }
        const target = gap < 5 ? 0 : gap < 10 ? c.speed * 0.5 : c.speed;
        c.cur += (target - c.cur) * Math.min(1, dt * (target < c.cur ? 6 : 1.5));
        c.s += c.dir * c.cur * dt;
        if (c.s >= path.length) {
          c.s = path.length;
          c.dir = -1;
          c.wait = 1.1 + (i % 3) * 0.35;
        } else if (c.s <= 0) {
          c.s = 0;
          c.dir = 1;
          c.wait = 1.1 + (i % 3) * 0.35;
        }
      }
      c.phase += c.cur * dt * 2.6;
      const pose = this.poseOf(c);
      this.bases[i]!.makeRotationY(pose.yaw).setPosition(pose.x, this.roadY, pose.z);
    });
    for (const { mesh, slots } of this.sets) {
      for (const s of slots) {
        let local = s.local;
        if (s.anim) {
          const mv = this.movers[s.mover]!;
          const ph = mv.phase;
          const ang = s.anim.kind === 'leg' ? Math.sin(ph + s.anim.phase) * 0.3 * Math.min(1, mv.cur) : ph * 0.8;
          this.rot.makeRotationX(ang);
          const e = this.rot.elements;
          e[13] = s.anim.py - (e[5]! * s.anim.py + e[9]! * s.anim.pz);
          e[14] = s.anim.pz - (e[6]! * s.anim.py + e[10]! * s.anim.pz);
          local = this.tmp.multiplyMatrices(this.rot, s.local);
        }
        mesh.setMatrixAt(s.index, this.out.multiplyMatrices(this.bases[s.mover]!, local));
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
