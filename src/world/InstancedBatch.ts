import * as THREE from 'three';
import { ageOf, emitterKind, hash01, pbrMaterial, pigment, surfaceId, type Surface } from './pbr';
import { makeEmitter, type Emitter } from './nightLights';

export type Shape = 'box' | 'cyl' | 'cone' | 'ball' | 'gable' | 'hip' | 'taper' | 'ring' | 'arch';
export type Layer = 'solid' | 'flat' | 'glow';

/** Gerador pseudoaleatório com semente — o mapa fica igual a cada visita. */
export class Rng {
  private s: number;
  constructor(seed: number) {
    this.s = seed >>> 0 || 1;
  }
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number): number {
    return a + (b - a) * this.next();
  }
  int(a: number, b: number): number {
    return a + Math.floor(this.next() * (b - a + 1));
  }
  chance(p: number): boolean {
    return this.next() < p;
  }
  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)]!;
  }
}

export function shade(color: number, amount: number): number {
  const c = new THREE.Color(color);
  c.offsetHSL(0, 0, amount);
  return c.getHex();
}

/** Prisma triangular: base 1×1 em y=0, cumeeira em y=1 ao longo de Z. */
function makeGable(): THREE.BufferGeometry {
  const a = [-0.5, 0, 0.5], b = [0.5, 0, 0.5], c = [0, 1, 0.5];
  const d = [-0.5, 0, -0.5], e = [0.5, 0, -0.5], f = [0, 1, -0.5];
  const tris = [
    [a, b, c], [e, d, f],
    [b, e, f], [b, f, c],
    [d, a, c], [d, c, f],
    [a, d, e], [a, e, b],
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(2), 3));
  g.computeVertexNormals();
  return g;
}

export function makeGeometry(shape: Shape): THREE.BufferGeometry {
  switch (shape) {
    case 'ring':
      // Aro de roda no plano YZ
      return new THREE.TorusGeometry(0.44, 0.06, 6, 16).rotateY(Math.PI / 2);
    case 'arch': {
      // Meia-cúpula cilíndrica ao longo de Z, base em y=0
      const g = new THREE.CylinderGeometry(0.5, 0.5, 1, 12, 1, false, -Math.PI / 2, Math.PI);
      g.rotateX(-Math.PI / 2);
      g.scale(1, 2, 1);
      return g;
    }
    case 'box':
      return new THREE.BoxGeometry(1, 1, 1);
    case 'cyl':
      return new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
    case 'taper':
      return new THREE.CylinderGeometry(0.36, 0.5, 1, 8);
    case 'cone':
      return new THREE.ConeGeometry(0.5, 1, 10);
    case 'ball':
      return new THREE.SphereGeometry(0.5, 12, 8);
    case 'gable':
      return makeGable();
    case 'hip': {
      const g = new THREE.CylinderGeometry(0.18, Math.SQRT1_2, 1, 4, 1);
      g.rotateY(Math.PI / 4);
      g.translate(0, 0.5, 0);
      const flat = g.toNonIndexed();
      flat.computeVertexNormals();
      return flat;
    }
  }
}

type Bucket = { shape: Shape; layer: Layer; glass: boolean; matrices: number[]; colors: number[]; surf: number[]; emit: { i: number; e: Emitter }[] };

/** Material PBR adequado a um lote instanciado. */
export const batchMaterial = (shape: Shape, glass = false) => pbrMaterial(shape === 'box' ? 'instancedBox' : 'instanced', glass);

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

/**
 * Acumula peças primitivas e desenha cada formato com um único InstancedMesh.
 * A cor vai por instância, então um formato serve para todas as cores.
 */
export class InstancedBatch {
  private readonly buckets = new Map<string, Bucket>();
  /** Superfície das próximas peças: fixa ou escolhida pela cor. */
  surface: Surface | ((color: number) => Surface) = 'stone';
  /** Desgaste das próximas peças; sem valor, varia por peça. */
  age: number | undefined;
  /** Fontes de luz encontradas ao montar o lote. */
  readonly emitters: Emitter[] = [];

  add(
    shape: Shape,
    color: number,
    x: number, y: number, z: number,
    sx: number, sy: number, sz: number,
    ry = 0, rx = 0, rz = 0,
    layer: Layer = 'solid',
    surface?: Surface,
  ): void {
    const s: Surface = layer === 'glow' ? 'lamp' : surface ?? (typeof this.surface === 'string' ? this.surface : this.surface(color));
    const glass = s === 'glass';
    const key = `${layer}:${shape}${glass ? ':glass' : ''}`;
    let b = this.buckets.get(key);
    if (!b) {
      b = { shape, layer, glass, matrices: [], colors: [], surf: [], emit: [] };
      this.buckets.set(key, b);
    }
    _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ'));
    _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
    for (let i = 0; i < 16; i++) b.matrices.push(_m.elements[i]!);
    _c.setHex(pigment(color, s));
    b.colors.push(_c.r, _c.g, _c.b);
    const seed = hash01(x, y, z);
    b.surf.push(surfaceId(s), this.age ?? ageOf(seed), seed);
    const kind = emitterKind(s, shape === 'box');
    if (kind) {
      const axes = [new THREE.Vector3(sx / 2, 0, 0), new THREE.Vector3(0, sy / 2, 0), new THREE.Vector3(0, 0, sz / 2)].map((a) => a.applyQuaternion(_q));
      // Janelas e letreiros ficam na face +Z do referencial
      b.emit.push({ i: b.surf.length / 3 - 1, e: makeEmitter(kind, _p, axes, () => {}, new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry))) });
    }
  }

  frame(x: number, z: number, ry = 0, y = 0): Frame {
    return new Frame(this, x, y, z, ry);
  }

  build(name: string): THREE.Group {
    const group = new THREE.Group();
    group.name = name;
    for (const [key, b] of this.buckets) {
      const count = b.colors.length / 3;
      const geo = makeGeometry(b.shape);
      geo.setAttribute('aSurf', new THREE.InstancedBufferAttribute(new Float32Array(b.surf), 3));
      if (b.emit.length) {
        const attr = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
        geo.setAttribute('aEmit', attr);
        for (const { i, e } of b.emit) {
          e.write = (r, g, bl, on) => { attr.setXYZW(i, r, g, bl, on); attr.needsUpdate = true; };
          this.emitters.push(e);
        }
      }
      const mesh = new THREE.InstancedMesh(geo, batchMaterial(b.shape, b.glass), count);
      mesh.name = `${name}:${key}`;
      mesh.instanceMatrix.array.set(b.matrices);
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(b.colors), 3);
      mesh.castShadow = b.layer === 'solid' && !b.glass;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
    this.buckets.clear();
    return group;
  }
}

/** Referencial local (posição + rotação Y) para montar um objeto. */
export class Frame {
  private readonly cos: number;
  private readonly sin: number;
  constructor(
    readonly batch: InstancedBatch,
    readonly x: number,
    readonly y: number,
    readonly z: number,
    readonly ry: number,
  ) {
    this.cos = Math.cos(ry);
    this.sin = Math.sin(ry);
  }

  worldX(lx: number, lz: number): number {
    return this.x + lx * this.cos + lz * this.sin;
  }
  worldZ(lx: number, lz: number): number {
    return this.z - lx * this.sin + lz * this.cos;
  }

  child(lx: number, lz: number, ry = 0): Frame {
    return new Frame(this.batch, this.worldX(lx, lz), this.y, this.worldZ(lx, lz), this.ry + ry);
  }

  put(
    shape: Shape, color: number,
    lx: number, ly: number, lz: number,
    sx: number, sy: number, sz: number,
    ry = 0, rx = 0, rz = 0, layer: Layer = 'solid', surface?: Surface,
  ): void {
    this.batch.add(shape, color, this.worldX(lx, lz), this.y + ly, this.worldZ(lx, lz), sx, sy, sz, this.ry + ry, rx, rz, layer, surface);
  }

  box(color: number, lx: number, ly: number, lz: number, w: number, h: number, d: number, surface?: Surface): void {
    this.put('box', color, lx, ly, lz, w, h, d, 0, 0, 0, 'solid', surface);
  }
}
