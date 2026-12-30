import * as THREE from 'three';
import { pigment, surfaceId, type Surface } from '../pbr';
import { boneIndex } from './skeleton';

export type Weights = [string, number][];
export type WeightFn = (x: number, y: number, z: number) => Weights;
export type Bind = string | WeightFn;

export type Ring = { y: number; rx: number; rz: number; x?: number; z?: number; /** Volume extra só na frente. */ front?: number };

export type LoftOpts = {
  seg?: number;
  /** Faixa angular; 0 = frente (+Z). */
  arc?: [number, number];
  /** Cor por faixa (entre anel i e i+1) e por ângulo. */
  color: number | ((band: number, angle: number) => number);
  capTop?: boolean;
  capBottom?: boolean;
  /** Ondulação de pregas. */
  folds?: number;
  /** Desloca a borda inferior conforme o ângulo (0..1 ao longo do loft). */
  warp?: (angle: number, t: number) => number;
  square?: number;
};

const _c = new THREE.Color();
const _m = new THREE.Matrix4();
const _n = new THREE.Matrix3();
const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();

const sphere = new THREE.SphereGeometry(1, 12, 8);
const lowSphere = new THREE.SphereGeometry(1, 8, 6);
const cube = new THREE.BoxGeometry(1, 1, 1);
const cylinder = new THREE.CylinderGeometry(1, 1, 1, 12);

export const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Acumula geometria no espaço de repouso e gera uma única malha com pesos. */
export class SkinBuilder {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private idx: number[] = [];
  private si: number[] = [];
  private sw: number[] = [];
  /** Transformação opcional aplicada a tudo que for adicionado (ex.: escala da cabeça). */
  xform: THREE.Matrix4 | null = null;
  /** Tecido justo das próximas peças: [folga, pregas]. */
  fabric: [number, number] | null = null;
  private fab: number[] = [];
  private surf: number[] = [];
  /** Superfície PBR das próximas peças. */
  surface: Surface = 'wool';
  /** Exceções por cor (pele, cabelo, metal...). */
  readonly byColor = new Map<number, Surface>();
  private curId = 0;
  /** Índice de cada osso no esqueleto que vai deformar a malha. */
  constructor(private readonly index: Readonly<Record<string, number>> = boneIndex) {}
  private paint(c: number): void {
    const s = this.byColor.get(c) ?? this.surface;
    this.curId = surfaceId(s);
    _c.setHex(pigment(c, s));
  }

  private vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, bind: Bind): number {
    const w: Weights = typeof bind === 'string' ? [[bind, 1]] : bind(x, y, z);
    const top = w.filter((e) => e[1] > 0.001).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = top.reduce((a, e) => a + e[1], 0) || 1;
    for (let i = 0; i < 4; i++) {
      const e = top[i];
      this.si.push(e ? (this.index[e[0]] ?? 0) : 0);
      this.sw.push(e ? e[1] / sum : 0);
    }
    if (this.xform) {
      _v.set(x, y, z).applyMatrix4(this.xform);
      this.pos.push(_v.x, _v.y, _v.z);
    } else this.pos.push(x, y, z);
    this.nor.push(nx, ny, nz);
    this.col.push(_c.r, _c.g, _c.b);
    this.surf.push(this.curId, 0.6, 0.37);
    this.fab.push(this.fabric ? this.fabric[0] : 0, this.fabric ? this.fabric[1] : 0);
    return this.pos.length / 3 - 1;
  }

  /** Superfície contínua passando por anéis elípticos, de cima para baixo. */
  loft(rings: Ring[], bind: Bind, o: LoftOpts): void {
    const seg = o.seg ?? 14;
    const [a0, a1] = o.arc ?? [0, Math.PI * 2];
    const closed = !o.arc;
    const sq = o.square ?? 1;
    const n = rings.length;
    const P: THREE.Vector3[][] = rings.map((r, i) => {
      const row: THREE.Vector3[] = [];
      for (let j = 0; j <= seg; j++) {
        const a = a0 + ((a1 - a0) * j) / seg;
        let s = Math.sin(a), c = Math.cos(a);
        if (sq !== 1) { s = Math.sign(s) * Math.abs(s) ** sq; c = Math.sign(c) * Math.abs(c) ** sq; }
        const t = n > 1 ? i / (n - 1) : 0;
        const f = o.folds ? 1 + o.folds * t * (j % 2 ? 1 : -1) : 1;
        const rz = r.rz + (c > 0 ? (r.front ?? 0) : 0);
        row.push(new THREE.Vector3((r.x ?? 0) + s * r.rx * f, r.y + (o.warp ? o.warp(a, t) : 0), (r.z ?? 0) + c * rz * f));
      }
      return row;
    });
    const N: THREE.Vector3[][] = P.map((row, i) => row.map((p, j) => {
      const jp = j > 0 ? j - 1 : closed ? seg - 1 : 0;
      const jn = j < seg ? j + 1 : closed ? 1 : seg;
      const du = new THREE.Vector3().subVectors(row[jn]!, row[jp]!);
      const dv = new THREE.Vector3().subVectors(P[Math.min(n - 1, i + 1)]![j]!, P[Math.max(0, i - 1)]![j]!);
      const nn = new THREE.Vector3().crossVectors(dv, du);
      if (nn.lengthSq() < 1e-12) nn.set(p.x - (rings[i]!.x ?? 0), i === 0 ? 1 : -1, p.z - (rings[i]!.z ?? 0));
      return nn.normalize();
    }));
    for (let i = 0; i < n - 1; i++) {
      for (let j = 0; j < seg; j++) {
        const a = a0 + ((a1 - a0) * (j + 0.5)) / seg;
        this.paint(typeof o.color === 'number' ? o.color : o.color(i, a));
        const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([r, c]) => {
          const p = P[r!]![c!]!, nn = N[r!]![c!]!;
          return this.vert(p.x, p.y, p.z, nn.x, nn.y, nn.z, bind);
        });
        this.idx.push(q[0]!, q[1]!, q[2]!, q[0]!, q[2]!, q[3]!);
      }
    }
    const cap = (i: number, up: boolean) => {
      this.paint(typeof o.color === 'number' ? o.color : o.color(up ? 0 : n - 2, (a0 + a1) / 2));
      const r = rings[i]!;
      const ny = up ? 1 : -1;
      const c = this.vert(r.x ?? 0, r.y, r.z ?? 0, 0, ny, 0, bind);
      const base = this.pos.length / 3;
      for (const p of P[i]!) this.vert(p.x, p.y, p.z, 0, ny, 0, bind);
      for (let j = 0; j < seg; j++) {
        if (up) this.idx.push(c, base + j, base + j + 1);
        else this.idx.push(c, base + j + 1, base + j);
      }
    };
    if (o.capTop) cap(0, true);
    if (o.capBottom) cap(n - 1, false);
  }

  geo(g: THREE.BufferGeometry, color: number, bind: Bind, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0): void {
    this.paint(color);
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz));
    _n.getNormalMatrix(_m);
    const pa = g.attributes.position!, na = g.attributes.normal!;
    const base = this.pos.length / 3;
    for (let i = 0; i < pa.count; i++) {
      _v.fromBufferAttribute(pa, i).applyMatrix4(_m);
      const { x: px, y: py, z: pz } = _v;
      _v.fromBufferAttribute(na, i).applyMatrix3(_n).normalize();
      this.vert(px, py, pz, _v.x, _v.y, _v.z, bind);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.getX(i));
    else for (let i = 0; i < pa.count; i++) this.idx.push(base + i);
  }

  ball(c: number, b: Bind, x: number, y: number, z: number, sx: number, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0): void {
    this.geo(Math.max(sx, sy, sz) < 0.05 ? lowSphere : sphere, c, b, x, y, z, sx, sy, sz, rx, ry, rz);
  }
  box(c: number, b: Bind, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0): void {
    this.geo(cube, c, b, x, y, z, sx, sy, sz, rx, ry, rz);
  }
  cyl(c: number, b: Bind, x: number, y: number, z: number, r: number, h: number, rz = r, rx = 0, ry = 0, rotZ = 0): void {
    this.geo(cylinder, c, b, x, y, z, r, h, rz, rx, ry, rotZ);
  }
  /** Bastão entre dois pontos. */
  rod(c: number, b: Bind, from: [number, number, number], to: [number, number, number], r: number): void {
    const A = new THREE.Vector3(...from), B = new THREE.Vector3(...to);
    const d = new THREE.Vector3().subVectors(B, A);
    const len = d.length();
    const g = cylinder.clone().applyMatrix4(new THREE.Matrix4().compose(
      A.clone().lerp(B, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(r, len, r)));
    this.geo(g, c, b, 0, 0, 0);
  }
  /** Calota esférica. */
  dome(c: number, b: Bind, x: number, y: number, z: number, sx: number, sy: number, sz: number, cover = 0.5, rx = 0): void {
    const g = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI * cover);
    this.geo(g, c, b, x, y, z, sx, sy, sz, rx);
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    g.setAttribute('aSurf', new THREE.Float32BufferAttribute(this.surf, 3));
    g.setAttribute('aRest', g.attributes.position!);
    g.setAttribute('fabric', new THREE.Float32BufferAttribute(this.fab, 2));
    g.setIndex(this.idx);
    return g;
  }
}
