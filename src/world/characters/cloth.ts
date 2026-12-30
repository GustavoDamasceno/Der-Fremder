import * as THREE from 'three';
import { pbrMaterial, pigment, surfaceId, type Surface } from '../pbr';
import { boneIndex, type BoneName } from './skeleton';
import type { WeightFn } from './skinBuilder';

/** Propriedades físicas de um tecido. */
export type Fabric = {
  name: string;
  /** Gramatura em g/m². */
  weight: number;
  /** Espessura em mm — afasta o tecido do corpo. */
  thickness: number;
  /** Resistência à dobra (0..1). */
  stiffness: number;
  /** Quanto o tecido cede ao ser puxado (0..1). */
  elasticity: number;
  /** Amortecimento interno. */
  damping: number;
  /** Quanto o corte sustenta a forma original. */
  shape: number;
  /** Amplitude das pregas. */
  fold: number;
};

export const FABRICS = {
  linen: { name: 'linho', weight: 180, thickness: 0.5, stiffness: 0.35, elasticity: 0.02, damping: 2.5, shape: 0.05, fold: 1 },
  cotton: { name: 'algodão', weight: 140, thickness: 0.4, stiffness: 0.15, elasticity: 0.04, damping: 2, shape: 0.035, fold: 1.2 },
  wool: { name: 'lã', weight: 380, thickness: 1.6, stiffness: 0.5, elasticity: 0.05, damping: 3.5, shape: 0.07, fold: 0.8 },
  heavyWool: { name: 'lã grossa', weight: 600, thickness: 3, stiffness: 0.75, elasticity: 0.03, damping: 4.5, shape: 0.1, fold: 0.6 },
  worsted: { name: 'lã penteada', weight: 280, thickness: 0.9, stiffness: 0.55, elasticity: 0.03, damping: 3.5, shape: 0.12, fold: 0.6 },
  silk: { name: 'seda', weight: 110, thickness: 0.3, stiffness: 0.2, elasticity: 0.04, damping: 1.8, shape: 0.05, fold: 1.1 },
  knit: { name: 'tricô de lã', weight: 320, thickness: 3.5, stiffness: 0.2, elasticity: 0.15, damping: 3.5, shape: 0.04, fold: 0.9 },
  canvas: { name: 'lona', weight: 340, thickness: 1, stiffness: 0.6, elasticity: 0.01, damping: 3.5, shape: 0.06, fold: 0.7 },
  cord: { name: 'cordão de lã', weight: 200, thickness: 2, stiffness: 0.05, elasticity: 0.02, damping: 2, shape: 0.01, fold: 0 },
} satisfies Record<string, Fabric>;
export type FabricName = keyof typeof FABRICS;

/** Ambiente físico compartilhado por todos os personagens. */
export const clothEnv = {
  /** Vento em m/s, no espaço do mundo. */
  wind: new THREE.Vector3(1.2, 0, 0.4),
  time: 0,
  indoors: false,
  gust: 1,
};

/** Brisa com rajadas lentas. */
export function updateWind(dt: number, indoors: boolean): void {
  clothEnv.time += dt;
  clothEnv.indoors = indoors;
  const t = clothEnv.time;
  const ang = 0.35 + Math.sin(t * 0.05) * 0.5;
  const gust = Math.max(0, Math.sin(t * 0.31) * 0.6 + Math.sin(t * 0.83 + 1) * 0.4);
  const s = (1.0 + gust * 2.6) * clothEnv.gust;
  clothEnv.wind.set(Math.cos(ang) * s, 0, Math.sin(ang) * s);
}

export type Obstacle =
  | { kind: 'box'; minX: number; maxX: number; minZ: number; maxZ: number; minY?: number; maxY?: number }
  | { kind: 'cyl'; x: number; z: number; r: number; maxY?: number }
  | { kind: 'capsule'; a: THREE.Vector3; b: THREE.Vector3; r: number };

export type ClothSpec = {
  fabric: FabricName;
  cols: number; rows: number;
  closed: boolean;
  /** Posição de repouso (espaço do modelo). u, v em 0..1. */
  at: (u: number, v: number) => [number, number, number];
  bind: BoneName | WeightFn;
  color: (row: number, col: number) => number;
  /** Linhas presas ao corpo. */
  pinned?: number;
  /** Deslocamento máximo permitido em relação ao corte. */
  slack: number;
  /** Camada de baixo sobre a qual esta peça repousa. */
  over?: number;
  /** Tira fina: renderizada em cruz. */
  cord?: boolean;
  /** Ajustes próprios desta peça sobre o tecido base. */
  tune?: Partial<Omit<Fabric, 'name'>>;
  /** Peça cujo ponto mais próximo carrega a fixação desta (ex.: franjas). */
  hangFrom?: number;
  /** Quanto o corte sustenta a peça na vertical (1 = padrão; perto de 0 cai livre). */
  support?: number;
};

type Piece = {
  spec: ClothSpec; f: Fabric; n: number;
  rest: Float32Array; target: Float32Array; pos: Float32Array; prev: Float32Array; nor: Float32Array;
  bi: Uint16Array; bw: Float32Array;
  ca: Int32Array; cb: Int32Array; cl: Float32Array; ck: Float32Array;
  maxD: Float32Array;
  vbase: number;
};

const STEP = 1 / 60;
const GRAVITY = 9.8;
/** Aceleração (m/s²) por m/s de ar relativo, para um tecido médio. */
const AIR = 1.7;
export const fabricSurface = (f: FabricName): Surface => (f === 'cord' ? 'wool' : f);

/** Cápsula do corpo presa a ossos. */
export type BodyCapsule = { a: THREE.Vector3; b: THREE.Vector3; r: number };

export class ClothSystem {
  readonly mesh: THREE.Mesh;
  private readonly pieces: Piece[] = [];
  private readonly mats: Float32Array;
  private readonly used: number[];
  private readonly m = new THREE.Matrix4();
  private readonly touching: BodyCapsule[] = [];
  private readonly posAttr: THREE.BufferAttribute;
  private readonly norAttr: THREE.BufferAttribute;
  private acc = 0;
  private lastH = STEP;
  private ready = false;
  private readonly lastRoot = new THREE.Matrix4();
  private readonly inv = new THREE.Matrix4();
  private readonly delta = new THREE.Matrix4();
  private readonly carry = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly p0 = new THREE.Vector3();
  private readonly s0 = new THREE.Vector3();
  private readonly vel = new THREE.Vector3();
  private scale = 1;
  obstacles: Obstacle[] = [];
  ground = 0;

  constructor(specs: ClothSpec[], private readonly bones: THREE.Bone[], private readonly inverses: THREE.Matrix4[], private readonly capsules: BodyCapsule[]) {
    this.mats = new Float32Array(bones.length * 16);
    const index: number[] = [];
    const colors: number[] = [];
    const surf: number[] = [];
    const rest: number[] = [];
    const c = new THREE.Color();
    let vb = 0;
    for (const spec of specs) {
      const f: Fabric = { ...FABRICS[spec.fabric], ...spec.tune };
      const { cols, rows, closed } = spec;
      const n = cols * rows;
      const P: Piece = {
        spec, f, n, vbase: vb,
        rest: new Float32Array(n * 3), target: new Float32Array(n * 3), pos: new Float32Array(n * 3), prev: new Float32Array(n * 3), nor: new Float32Array(n * 3),
        bi: new Uint16Array(n * 4), bw: new Float32Array(n * 4), maxD: new Float32Array(n),
        ca: new Int32Array(0), cb: new Int32Array(0), cl: new Float32Array(0), ck: new Float32Array(0),
      };
      const pinned = spec.pinned ?? 1;
      for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
        const i = r * cols + k;
        const u = closed ? k / cols : cols > 1 ? k / (cols - 1) : 0;
        const v = r / (rows - 1);
        const [x, y, z] = spec.at(u, v);
        P.rest.set([x, y, z], i * 3);
        const w = (typeof spec.bind === 'string' ? [[spec.bind, 1] as [BoneName, number]] : spec.bind(x, y, z))
          .filter((e) => e[1] > 0.001).sort((a, b) => b[1] - a[1]).slice(0, 4);
        const sum = w.reduce((a, e) => a + e[1], 0) || 1;
        w.forEach((e, j) => { P.bi[i * 4 + j] = boneIndex[e[0] as BoneName]; P.bw[i * 4 + j] = e[1] / sum; });
        const free = r < pinned ? 0 : (r - pinned + 1) / (rows - pinned);
        P.maxD[i] = spec.slack * Math.pow(free, 0.8);
      }
      const A: number[] = [], B: number[] = [], L: number[] = [], K: number[] = [];
      const link = (a: number, b: number, k: number) => {
        if (P.maxD[a] === 0 && P.maxD[b] === 0) return;
        A.push(a * 3); B.push(b * 3); K.push(k);
        L.push(Math.hypot(P.rest[a * 3]! - P.rest[b * 3]!, P.rest[a * 3 + 1]! - P.rest[b * 3 + 1]!, P.rest[a * 3 + 2]! - P.rest[b * 3 + 2]!));
      };
      const col = (k: number) => (closed ? (k + cols) % cols : k);
      const ok = (k: number) => closed || (k >= 0 && k < cols);
      const stretch = 1 - f.elasticity * 2;
      for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
        const i = r * cols + k;
        if (cols > 1 && ok(k + 1)) link(i, r * cols + col(k + 1), stretch);
        if (r + 1 < rows) link(i, i + cols, stretch);
        if (cols > 1 && r + 1 < rows && ok(k + 1)) {
          link(i, (r + 1) * cols + col(k + 1), 0.4);
          link(r * cols + col(k + 1), i + cols, 0.4);
        }
        if (cols > 2 && ok(k + 2)) link(i, r * cols + col(k + 2), f.stiffness * 0.5);
        if (r + 2 < rows) link(i, i + cols * 2, f.stiffness * 0.5);
      }
      P.ca = Int32Array.from(A); P.cb = Int32Array.from(B); P.cl = Float32Array.from(L); P.ck = Float32Array.from(K);

      // Malha: vértices por faixa para cores nítidas
      const segs = closed ? cols : cols - 1;
      const S = fabricSurface(spec.fabric);
      const keep = (i: number) => { surf.push(surfaceId(S), 0.6, 0.37); rest.push(P.rest[i * 3]!, P.rest[i * 3 + 1]!, P.rest[i * 3 + 2]!); };
      if (spec.cord) {
        c.setHex(pigment(spec.color(0, 0), S));
        for (let r = 0; r < rows; r++) for (let j = 0; j < 4; j++) keep(r);
        for (let r = 0; r < rows; r++) for (let j = 0; j < 4; j++) colors.push(c.r, c.g, c.b);
        for (let r = 0; r < rows - 1; r++) for (const j of [0, 2]) {
          const a = vb + r * 4 + j;
          index.push(a, a + 4, a + 5, a, a + 5, a + 1);
        }
        vb += rows * 4;
      } else {
        for (let r = 0; r < rows - 1; r++) {
          for (let rr = 0; rr < 2; rr++) for (let k = 0; k <= segs; k++) {
            c.setHex(pigment(spec.color(r, k), S));
            keep((r + rr) * cols + (k % cols));
            colors.push(c.r, c.g, c.b);
          }
          for (let k = 0; k < segs; k++) {
            const a = vb + k, b = vb + segs + 1 + k;
            index.push(a, b, b + 1, a, b + 1, a + 1);
          }
          vb += (segs + 1) * 2;
        }
      }
      this.pieces.push(P);
    }
    const used = new Set<number>();
    for (const P of this.pieces) for (let i = 0; i < P.bi.length; i++) if (P.bw[i]! > 0) used.add(P.bi[i]!);
    this.used = [...used];
    const g = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(new Float32Array(vb * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.norAttr = new THREE.BufferAttribute(new Float32Array(vb * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.posAttr);
    g.setAttribute('normal', this.norAttr);
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.setAttribute('aSurf', new THREE.Float32BufferAttribute(surf, 3));
    g.setAttribute('aRest', new THREE.Float32BufferAttribute(rest, 3));
    g.setIndex(index);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.8);
    this.mesh = new THREE.Mesh(g, pbrMaterial('body'));
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.name = 'cloth';
  }

  reset(): void { this.ready = false; }

  private computeTargets(): void {
    for (const i of this.used) this.mats.set(this.m.multiplyMatrices(this.bones[i]!.matrixWorld, this.inverses[i]!).elements, i * 16);
    const M = this.mats;
    for (const P of this.pieces) {
      for (let i = 0; i < P.n; i++) {
        const x = P.rest[i * 3]!, y = P.rest[i * 3 + 1]!, z = P.rest[i * 3 + 2]!;
        let ox = 0, oy = 0, oz = 0;
        for (let j = 0; j < 4; j++) {
          const w = P.bw[i * 4 + j]!;
          if (w === 0) break;
          const o = P.bi[i * 4 + j]! * 16;
          ox += w * (M[o]! * x + M[o + 4]! * y + M[o + 8]! * z + M[o + 12]!);
          oy += w * (M[o + 1]! * x + M[o + 5]! * y + M[o + 9]! * z + M[o + 13]!);
          oz += w * (M[o + 2]! * x + M[o + 6]! * y + M[o + 10]! * z + M[o + 14]!);
        }
        P.target[i * 3] = ox; P.target[i * 3 + 1] = oy; P.target[i * 3 + 2] = oz;
      }
      const host = P.spec.hangFrom != null && this.ready ? this.pieces[P.spec.hangFrom] : undefined;
      if (host) {
        // A franja acompanha a borda simulada da peça que a sustenta
        const u = this.layerMap(P, host)[0]! * 3;
        const dx = host.pos[u]! - host.target[u]!, dy = host.pos[u + 1]! - host.target[u + 1]!, dz = host.pos[u + 2]! - host.target[u + 2]!;
        for (let i = 0; i < P.n * 3; i += 3) { P.target[i] += dx; P.target[i + 1] += dy; P.target[i + 2] += dz; }
      }
    }
  }

  /** `root` é a matriz de mundo do personagem; ossos e cápsulas já atualizados. */
  update(dt: number, root: THREE.Matrix4, simulate: boolean): void {
    if (this.pieces.length === 0) return;
    this.scale = this.s0.setFromMatrixScale(root).x;
    this.inv.copy(root).invert();
    const e = root.elements, l = this.lastRoot.elements;
    const jump = Math.hypot(e[12]! - l[12]!, e[13]! - l[13]!, e[14]! - l[14]!);
    if (!simulate || jump > 2.5) this.ready = false;
    this.computeTargets();
    if (!simulate || !this.ready || jump > 2.5) {
      for (const P of this.pieces) { P.pos.set(P.target); P.prev.set(P.target); }
      this.vel.set(0, 0, 0);
      this.ready = simulate;
      if (simulate) for (let i = 0; i < 12; i++) this.step(STEP);
    } else if (dt > 0) {
      // Parte do deslocamento é carregada junto: o jogo anda bem mais rápido que uma pessoa real.
      this.delta.copy(this.lastRoot).invert().premultiply(root);
      this.delta.decompose(this.p0, this.q, this.s0);
      this.vel.set((e[12]! - l[12]!) / dt, (e[13]! - l[13]!) / dt, (e[14]! - l[14]!) / dt);
      const sp = this.vel.length();
      const keep = sp > 2 ? 2 / sp : 1;
      this.vel.multiplyScalar(keep);
      const carry = 1 - 0.35 * keep;
      this.q.slerp(IDENTITY, 0.4);
      // Translação em torno da raiz
      const ox = l[12]!, oy = l[13]!, oz = l[14]!;
      this.carry.makeRotationFromQuaternion(this.q);
      const t = this.p0.set(ox, oy, oz).applyMatrix4(this.carry);
      this.carry.setPosition(ox + (e[12]! - ox) * carry - t.x, oy + (e[13]! - oy) * carry - t.y, oz + (e[14]! - oz) * carry - t.z);
      for (const P of this.pieces) { transformAll(P.pos, this.carry.elements); transformAll(P.prev, this.carry.elements); }
      this.acc += dt;
      if (this.acc >= STEP - 1e-3) {
        // Um passo por quadro: em taxas menores o passo alonga até 1/30 s
        const h = Math.min(1 / 30, Math.max(STEP, this.acc));
        this.step(h);
        this.acc = Math.max(0, Math.min(STEP * 0.5, this.acc - h));
      }
      // Mantém as costuras coladas mesmo entre passos
      for (const P of this.pieces) for (let i = 0; i < P.n; i++) if (P.maxD[i] === 0) for (let j = 0; j < 3; j++) P.pos[i * 3 + j] = P.prev[i * 3 + j] = P.target[i * 3 + j]!;
    }
    this.lastRoot.copy(root);
    this.write();
  }

  private step(h: number): void {
    const S = this.scale;
    const wind = clothEnv.indoors ? ZERO : clothEnv.wind;
    const t = clothEnv.time;
    const ratio = h / this.lastH;
    this.lastH = h;
    for (const P of this.pieces) {
      const { pos, prev, target, f, maxD, nor } = P;
      const cols = P.spec.cols;
      // Arrasto do ar: tecidos leves respondem mais ao vento e à velocidade
      const drag = Math.min(3, Math.pow(300 / f.weight, 0.8));
      const damp = Math.exp(-(f.damping + 2) * h) * ratio;
      const hs = (h / STEP) ** 2;
      const pull = f.shape * 0.3 * hs;
      const lift = Math.min(0.5, f.shape * 1.2 * (P.spec.support ?? 1) * hs);
      // Só as cápsulas ao alcance desta peça
      let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
      for (let o = 0; o < pos.length; o += 3) {
        const x = pos[o]!, y = pos[o + 1]!, z = pos[o + 2]!;
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (z < z0) z0 = z; if (z > z1) z1 = z;
      }
      this.touching.length = 0;
      for (const c of this.capsules) {
        const r = c.r + 0.1 * S;
        if (Math.max(c.a.y, c.b.y) + r < y0 || Math.min(c.a.y, c.b.y) - r > y1) continue;
        if (Math.max(c.a.x, c.b.x) + r < x0 || Math.min(c.a.x, c.b.x) - r > x1) continue;
        if (Math.max(c.a.z, c.b.z) + r < z0 || Math.min(c.a.z, c.b.z) - r > z1) continue;
        this.touching.push(c);
      }
      const slack = P.spec.slack || 1;
      const airX = wind.x - this.vel.x * 0.7, airZ = wind.z - this.vel.z * 0.7;
      for (let i = 0; i < P.n; i++) {
        const o = i * 3;
        if (maxD[i] === 0) {
          for (let j = 0; j < 3; j++) pos[o + j] = prev[o + j] = target[o + j]!;
          continue;
        }
        const x = pos[o]!, y = pos[o + 1]!, z = pos[o + 2]!;
        let vx = (x - prev[o]!) * damp, vy = (y - prev[o + 1]!) * damp, vz = (z - prev[o + 2]!) * damp;
        const sp = Math.sqrt(vx * vx + vy * vy + vz * vz), lim = 3 * h * S;
        if (sp > lim) { vx *= lim / sp; vy *= lim / sp; vz *= lim / sp; }
        prev[o] = x; prev[o + 1] = y; prev[o + 2] = z;
        const flutter = 1 + 0.3 * Math.sin(t * 6 + x * 4 + z * 3 - (i / cols | 0) * 0.6);
        const ax = airX * flutter, az = airZ * flutter;
        // O ar empurra mais quando bate de frente na superfície
        const face = cols > 1 ? 0.6 + 0.6 * Math.abs(nor[o]! * ax + nor[o + 2]! * az) / (Math.sqrt(ax * ax + az * az) + 1e-3) : 1;
        const k = drag * face * AIR * h * h;
        // Firme perto da costura, solto na barra
        const hold = pull * (1.6 - maxD[i]! / slack);
        pos[o] = x + vx + ax * k + (target[o]! - x) * hold;
        pos[o + 1] = y + vy - GRAVITY * h * h + (target[o + 1]! - y) * lift;
        pos[o + 2] = z + vz + az * k + (target[o + 2]! - z) * hold;
      }
      const under = P.spec.over != null ? this.pieces[P.spec.over] : undefined;
      const gap = (0.012 + f.thickness * 0.004) * S;
      for (let it = 0; it < 2; it++) {
        const { ca, cb, cl, ck } = P;
        for (let c = 0; c < ca.length; c++) {
          const a = ca[c]!, b = cb[c]!;
          const dx = pos[b]! - pos[a]!, dy = pos[b + 1]! - pos[a + 1]!, dz = pos[b + 2]! - pos[a + 2]!;
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
          const rest = cl[c]! * S;
          // Comprimir é fácil (forma pregas); esticar, não
          const kk = (d < rest ? ck[c]! * (0.15 + f.stiffness * 0.5) : ck[c]!) * (rest - d) / d;
          const wa = maxD[a / 3] === 0 ? 0 : 1, wb = maxD[b / 3] === 0 ? 0 : 1;
          const sa = (kk * wa) / (wa + wb), sb = (kk * wb) / (wa + wb);
          pos[a] -= dx * sa; pos[a + 1] -= dy * sa; pos[a + 2] -= dz * sa;
          pos[b] += dx * sb; pos[b + 1] += dy * sb; pos[b + 2] += dz * sb;
        }
        for (let i = 0; i < P.n; i++) {
          const md = maxD[i]! * S;
          if (md === 0) continue;
          const o = i * 3;
          const dx = pos[o]! - target[o]!, dy = pos[o + 1]! - target[o + 1]!, dz = pos[o + 2]! - target[o + 2]!;
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (d > md) { const s = md / d; pos[o] = target[o]! + dx * s; pos[o + 1] = target[o + 1]! + dy * s; pos[o + 2] = target[o + 2]! + dz * s; }
          if (it === 1) {
            this.collide(P, o, gap);
            if (under) this.layer(P, under, i, gap);
          }
        }
      }
      this.normals(P);
    }
  }

  /** Mantém a camada externa por fora da interna. */
  private layer(P: Piece, U: Piece, i: number, gap: number): void {
    const o = i * 3;
    const map = this.layerMap(P, U);
    const u = map[i]! * 3;
    const nx = U.nor[u]!, ny = U.nor[u + 1]!, nz = U.nor[u + 2]!;
    // Referência: posição da camada interna somada ao afastamento de repouso
    const rx = U.pos[u]! + (P.target[o]! - U.target[u]!);
    const ry = U.pos[u + 1]! + (P.target[o + 1]! - U.target[u + 1]!);
    const rz = U.pos[u + 2]! + (P.target[o + 2]! - U.target[u + 2]!);
    const d = (P.pos[o]! - rx) * nx + (P.pos[o + 1]! - ry) * ny + (P.pos[o + 2]! - rz) * nz;
    const min = -gap * 0.5;
    if (d < min) { P.pos[o] += nx * (min - d); P.pos[o + 1] += ny * (min - d); P.pos[o + 2] += nz * (min - d); }
  }
  private readonly maps = new Map<Piece, Int32Array>();
  private layerMap(P: Piece, U: Piece): Int32Array {
    let m = this.maps.get(P);
    if (m) return m;
    m = new Int32Array(P.n);
    for (let i = 0; i < P.n; i++) {
      let best = 0, bd = Infinity;
      for (let j = 0; j < U.n; j++) {
        const d = (P.rest[i * 3]! - U.rest[j * 3]!) ** 2 + (P.rest[i * 3 + 1]! - U.rest[j * 3 + 1]!) ** 2 + (P.rest[i * 3 + 2]! - U.rest[j * 3 + 2]!) ** 2;
        if (d < bd) { bd = d; best = j; }
      }
      m[i] = best;
    }
    this.maps.set(P, m);
    return m;
  }

  private collide(P: Piece, o: number, gap: number): void {
    const p = P.pos;
    for (const ob of this.obstacles) {
      if (ob.kind === 'capsule') pushCapsule(p, o, ob.a, ob.b, ob.r + gap);
      else if (ob.kind === 'cyl') {
        if (ob.maxY != null && p[o + 1]! > ob.maxY) continue;
        const dx = p[o]! - ob.x, dz = p[o + 2]! - ob.z, r = ob.r + gap, d = Math.hypot(dx, dz);
        if (d < r && d > 1e-5) { p[o] = ob.x + (dx / d) * r; p[o + 2] = ob.z + (dz / d) * r; }
      } else {
        const x = p[o]!, y = p[o + 1]!, z = p[o + 2]!;
        const y0 = ob.minY ?? -Infinity, y1 = ob.maxY ?? Infinity;
        if (x < ob.minX - gap || x > ob.maxX + gap || z < ob.minZ - gap || z > ob.maxZ + gap || y < y0 - gap || y > y1 + gap) continue;
        const a = x - ob.minX + gap, b = ob.maxX + gap - x, c = z - ob.minZ + gap, d = ob.maxZ + gap - z, up = y1 + gap - y;
        const m = Math.min(a, b, c, d, up);
        if (m === up) p[o + 1] = y1 + gap;
        else if (m === a) p[o] = ob.minX - gap;
        else if (m === b) p[o] = ob.maxX + gap;
        else if (m === c) p[o + 2] = ob.minZ - gap;
        else p[o + 2] = ob.maxZ + gap;
      }
    }
    // O corpo tem prioridade sobre o cenário
    for (let i = 0; i < this.touching.length; i++) { const c = this.touching[i]!; pushCapsule(p, o, c.a, c.b, c.r + gap); }
    const floor = this.ground + gap;
    if (p[o + 1]! < floor) {
      p[o + 1] = floor;
      P.prev[o] += (p[o]! - P.prev[o]!) * 0.5;
      P.prev[o + 2] += (p[o + 2]! - P.prev[o + 2]!) * 0.5;
    }
  }

  private normals(P: Piece): void {
    const { cols, rows, closed } = P.spec;
    const p = P.pos, n = P.nor;
    if (cols < 2) return;
    for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
      const k0 = (r * cols + (closed ? (k + cols - 1) % cols : Math.max(0, k - 1))) * 3;
      const k1 = (r * cols + (closed ? (k + 1) % cols : Math.min(cols - 1, k + 1))) * 3;
      const r0 = (Math.max(0, r - 1) * cols + k) * 3, r1 = (Math.min(rows - 1, r + 1) * cols + k) * 3;
      const ux = p[k1]! - p[k0]!, uy = p[k1 + 1]! - p[k0 + 1]!, uz = p[k1 + 2]! - p[k0 + 2]!;
      const vx = p[r1]! - p[r0]!, vy = p[r1 + 1]! - p[r0 + 1]!, vz = p[r1 + 2]! - p[r0 + 2]!;
      const x = vy * uz - vz * uy, y = vz * ux - vx * uz, z = vx * uy - vy * ux;
      const l = Math.sqrt(x * x + y * y + z * z) || 1;
      const o = (r * cols + k) * 3;
      n[o] = x / l; n[o + 1] = y / l; n[o + 2] = z / l;
    }
  }

  private write(): void {
    const out = this.posAttr.array as Float32Array, on = this.norAttr.array as Float32Array;
    const e = this.inv.elements;
    const put = (w: number, x: number, y: number, z: number) => {
      out[w] = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!;
      out[w + 1] = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!;
      out[w + 2] = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
    };
    const putN = (w: number, x: number, y: number, z: number) => {
      const a = e[0]! * x + e[4]! * y + e[8]! * z, b = e[1]! * x + e[5]! * y + e[9]! * z, c = e[2]! * x + e[6]! * y + e[10]! * z;
      const l = Math.sqrt(a * a + b * b + c * c) || 1;
      on[w] = a / l; on[w + 1] = b / l; on[w + 2] = c / l;
    };
    for (const P of this.pieces) {
      const { cols, rows, closed, cord } = P.spec;
      const p = P.pos;
      let w = P.vbase * 3;
      if (cord) {
        const s = 0.008 * this.scale;
        for (let r = 0; r < rows; r++) {
          const o = r * 3, x = p[o]!, y = p[o + 1]!, z = p[o + 2]!;
          put(w, x - s, y, z); putN(w, 0, 0, 1); put(w + 3, x + s, y, z); putN(w + 3, 0, 0, 1);
          put(w + 6, x, y, z - s); putN(w + 6, 1, 0, 0); put(w + 9, x, y, z + s); putN(w + 9, 1, 0, 0);
          w += 12;
        }
        continue;
      }
      this.normals(P);
      const segs = closed ? cols : cols - 1;
      // Pregas: onde o tecido foi comprimido, a sobra vira dobra
      const disp = this.folds(P);
      for (let r = 0; r < rows - 1; r++) for (let rr = 0; rr < 2; rr++) for (let k = 0; k <= segs; k++) {
        const i = (r + rr) * cols + (k % cols), o = i * 3, d = disp[i]!;
        const nx = P.nor[o]!, ny = P.nor[o + 1]!, nz = P.nor[o + 2]!;
        put(w, p[o]! + nx * d, p[o + 1]! + ny * d, p[o + 2]! + nz * d);
        putN(w, nx, ny, nz);
        w += 3;
      }
    }
    this.posAttr.needsUpdate = true;
    this.norAttr.needsUpdate = true;
  }

  private readonly foldBuf = new Map<Piece, Float32Array>();
  private folds(P: Piece): Float32Array {
    let f = this.foldBuf.get(P);
    if (!f) { f = new Float32Array(P.n); this.foldBuf.set(P, f); }
    const { cols, rows, closed } = P.spec;
    const S = this.scale;
    const dist = (a: Float32Array, i: number, j: number) => {
      const x = a[i * 3]! - a[j * 3]!, y = a[i * 3 + 1]! - a[j * 3 + 1]!, z = a[i * 3 + 2]! - a[j * 3 + 2]!;
      return Math.sqrt(x * x + y * y + z * z);
    };
    for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
      const i = r * cols + k;
      if (P.maxD[i] === 0) { f[i] = 0; continue; }
      const kn = r * cols + (closed ? (k + 1) % cols : k + 1 < cols ? k + 1 : k - 1);
      const rn = (r > 0 ? r - 1 : r + 1) * cols + k;
      const ch = Math.max(0, dist(P.rest, i, kn) * S - dist(P.pos, i, kn));
      const cv = Math.max(0, dist(P.rest, i, rn) * S - dist(P.pos, i, rn));
      const wave = (k % 2 ? 1 : 0.2) * ch * 0.8 + (r % 2 ? 1 : 0.3) * cv * 0.8;
      // Só para fora, para a dobra não entrar no corpo
      f[i] = Math.min(0.03 * S, wave * P.f.fold);
    }
    return f;
  }

  dispose(): void { this.mesh.geometry.dispose(); }
}

const IDENTITY = new THREE.Quaternion();
const ZERO = new THREE.Vector3();

function transformAll(a: Float32Array, e: number[]): void {
  for (let i = 0; i < a.length; i += 3) {
    const x = a[i]!, y = a[i + 1]!, z = a[i + 2]!;
    a[i] = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!;
    a[i + 1] = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!;
    a[i + 2] = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
  }
}

function pushCapsule(p: Float32Array, o: number, a: THREE.Vector3, b: THREE.Vector3, r: number): void {
  const bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z;
  if (Math.abs(p[o]! - a.x - bx * 0.5) > r + Math.abs(bx) * 0.5 || Math.abs(p[o + 2]! - a.z - bz * 0.5) > r + Math.abs(bz) * 0.5) return;
  const px = p[o]! - a.x, py = p[o + 1]! - a.y, pz = p[o + 2]! - a.z;
  const t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz || 1)));
  const dx = px - bx * t, dy = py - by * t, dz = pz - bz * t;
  const d2 = dx * dx + dy * dy + dz * dz;
  if (d2 >= r * r || d2 < 1e-10) return;
  const s = r / Math.sqrt(d2) - 1;
  p[o] += dx * s; p[o + 1] += dy * s; p[o + 2] += dz * s;
}
