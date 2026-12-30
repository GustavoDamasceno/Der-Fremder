import * as THREE from 'three';

/**
 * Esqueleto, malha e animação de quadrúpedes (vacas e cavalos).
 * O animal olha para +X; o lado esquerdo fica em +Z. Não usa o rig humano.
 */

export type Species = 'cow' | 'horse';
export type QuadBone =
  | 'pelvis' | 'spine' | 'chest'
  | 'neck1' | 'neck2' | 'head' | 'jaw' | 'earL' | 'earR'
  | 'tail1' | 'tail2' | 'tail3'
  | 'scapL' | 'armL' | 'foreL' | 'cannonL' | 'hoofL'
  | 'scapR' | 'armR' | 'foreR' | 'cannonR' | 'hoofR'
  | 'thighL' | 'shinL' | 'hockL' | 'hindL'
  | 'thighR' | 'shinR' | 'hockR' | 'hindR';

const ORDER: QuadBone[] = [
  'pelvis', 'spine', 'chest', 'neck1', 'neck2', 'head', 'jaw', 'earL', 'earR', 'tail1', 'tail2', 'tail3',
  'scapL', 'armL', 'foreL', 'cannonL', 'hoofL', 'scapR', 'armR', 'foreR', 'cannonR', 'hoofR',
  'thighL', 'shinL', 'hockL', 'hindL', 'thighR', 'shinR', 'hockR', 'hindR',
];

export const QUAD_INDEX = Object.fromEntries(ORDER.map((n, i) => [n, i])) as Record<QuadBone, number>;

type V3 = [number, number, number];
type Layout = Record<QuadBone, { parent: QuadBone | null; p: V3 }>;

/** Medidas tiradas dos modelos originais, em unidades do mundo. */
export type Spec = {
  species: Species;
  layout: Layout;
  bodyY: number;
  bodyR: number;
  bodyLen: number;
  legR: number;
  hoof: number;
  /** Comprimento de um ciclo de passada na caminhada. */
  stride: number;
  walk: number;
  trot: number;
  gallop: number;
  /** Distância máxima que o corpo avança com o casco apoiado. */
  plant: number;
};

const L = (parent: QuadBone | null, x: number, y: number, z: number) => ({ parent, p: [x, y, z] as V3 });

function horseLayout(): Layout {
  const m = {} as Layout;
  m.pelvis = L(null, -0.28, 1.02, 0);
  m.spine = L('pelvis', -0.02, 1.08, 0);
  m.chest = L('spine', 0.28, 1.12, 0);
  m.neck1 = L('chest', 0.46, 1.2, 0);
  m.neck2 = L('neck1', 0.68, 1.42, 0);
  m.head = L('neck2', 0.9, 1.5, 0);
  m.jaw = L('head', 0.98, 1.38, 0);
  m.earL = L('head', 0.86, 1.66, 0.1);
  m.earR = L('head', 0.86, 1.66, -0.1);
  m.tail1 = L('pelvis', -0.62, 1.08, 0);
  m.tail2 = L('tail1', -0.76, 0.92, 0);
  m.tail3 = L('tail2', -0.86, 0.7, 0);
  for (const s of [1, -1] as const) {
    const side = s > 0 ? 'L' : 'R';
    const z = s * 0.18;
    m[`scap${side}`] = L('chest', 0.3, 1.08, z);
    m[`arm${side}`] = L(`scap${side}`, 0.34, 0.78, z);
    m[`fore${side}`] = L(`arm${side}`, 0.36, 0.46, z);
    m[`cannon${side}`] = L(`fore${side}`, 0.36, 0.16, z);
    m[`hoof${side}`] = L(`cannon${side}`, 0.36, 0.05, z);
    m[`thigh${side}`] = L('pelvis', -0.32, 0.9, z);
    m[`shin${side}`] = L(`thigh${side}`, -0.28, 0.52, z);
    m[`hock${side}`] = L(`shin${side}`, -0.34, 0.28, z);
    m[`hind${side}`] = L(`hock${side}`, -0.34, 0.05, z);
  }
  return m;
}

function cowLayout(): Layout {
  const m = {} as Layout;
  m.pelvis = L(null, -0.26, 0.92, 0);
  m.spine = L('pelvis', 0.0, 0.96, 0);
  m.chest = L('spine', 0.28, 0.98, 0);
  m.neck1 = L('chest', 0.46, 1.02, 0);
  m.neck2 = L('neck1', 0.62, 1.1, 0);
  m.head = L('neck2', 0.82, 1.16, 0);
  m.jaw = L('head', 0.92, 1.04, 0);
  m.earL = L('head', 0.74, 1.32, 0.16);
  m.earR = L('head', 0.74, 1.32, -0.16);
  m.tail1 = L('pelvis', -0.58, 0.98, 0);
  m.tail2 = L('tail1', -0.68, 0.78, 0);
  m.tail3 = L('tail2', -0.7, 0.62, 0);
  for (const s of [1, -1] as const) {
    const side = s > 0 ? 'L' : 'R';
    const z = s * 0.22;
    m[`scap${side}`] = L('chest', 0.3, 0.92, z);
    m[`arm${side}`] = L(`scap${side}`, 0.34, 0.62, z);
    m[`fore${side}`] = L(`arm${side}`, 0.35, 0.34, z);
    m[`cannon${side}`] = L(`fore${side}`, 0.35, 0.14, z);
    m[`hoof${side}`] = L(`cannon${side}`, 0.36, 0.04, z);
    m[`thigh${side}`] = L('pelvis', -0.3, 0.78, z);
    m[`shin${side}`] = L(`thigh${side}`, -0.26, 0.42, z);
    m[`hock${side}`] = L(`shin${side}`, -0.32, 0.22, z);
    m[`hind${side}`] = L(`hock${side}`, -0.32, 0.04, z);
  }
  return m;
}

export const SPECS: Record<Species, Spec> = {
  horse: {
    species: 'horse', layout: horseLayout(),
    bodyY: 0.95, bodyR: 0.35, bodyLen: 0.9, legR: 0.075, hoof: 0.07,
    stride: 1.35, walk: 1.7, trot: 3.4, gallop: 7.2, plant: 0.52,
  },
  cow: {
    species: 'cow', layout: cowLayout(),
    bodyY: 0.85, bodyR: 0.38, bodyLen: 0.85, legR: 0.085, hoof: 0.065,
    stride: 1.05, walk: 1.15, trot: 2.2, gallop: 3.4, plant: 0.4,
  },
};

export function createQuadSkeleton(spec: Spec): { bones: Record<QuadBone, THREE.Bone>; list: THREE.Bone[] } {
  const bones = {} as Record<QuadBone, THREE.Bone>;
  for (const name of ORDER) {
    const def = spec.layout[name];
    const bone = new THREE.Bone();
    bone.name = name;
    const p = def.parent ? spec.layout[def.parent].p : [0, 0, 0];
    bone.position.set(def.p[0] - p[0], def.p[1] - p[1], def.p[2] - p[2]);
    if (def.parent) bones[def.parent].add(bone);
    bones[name] = bone;
  }
  return { bones, list: ORDER.map((n) => bones[n]) };
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _d = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _e = new THREE.Euler();
const _pole = new THREE.Vector3();

/** Orienta o osso para que o filho em repouso aponte na direção desejada. */
function aim(bone: THREE.Bone, restChild: THREE.Vector3, worldDir: THREE.Vector3): void {
  const parent = bone.parent;
  if (parent) {
    parent.getWorldQuaternion(_q2);
    _d.copy(worldDir).applyQuaternion(_q2.invert());
  } else _d.copy(worldDir);
  _q.setFromUnitVectors(_a.copy(restChild).normalize(), _d.normalize());
  bone.quaternion.copy(_q);
}

/**
 * Cadeia de duas articulações no plano do animal.
 * `pole` é a direção para onde o joelho/jarrete deve apontar.
 */
function solveChain(
  root: THREE.Vector3,
  target: THREE.Vector3,
  l1: number,
  l2: number,
  pole: THREE.Vector3,
  mid: THREE.Vector3,
): THREE.Vector3 {
  _a.subVectors(target, root);
  const raw = _a.length() || 1e-4;
  const dist = THREE.MathUtils.clamp(raw, Math.abs(l1 - l2) + 0.002, l1 + l2 - 0.002);
  _a.multiplyScalar(1 / raw);
  const reach = root.clone().addScaledVector(_a, dist);
  const cos = THREE.MathUtils.clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1);
  const ang = Math.acos(cos);
  _b.crossVectors(pole, _a);
  if (_b.lengthSq() < 1e-8) _b.set(0, 0, 1);
  _b.normalize();
  _c.copy(_a).applyAxisAngle(_b, ang);
  _d.copy(_a).applyAxisAngle(_b, -ang);
  const plus = root.clone().addScaledVector(_c, l1);
  const minus = root.clone().addScaledVector(_d, l1);
  const along = root.clone().addScaledVector(_a, l1 * cos);
  mid.copy(plus.clone().sub(along).dot(pole) >= minus.clone().sub(along).dot(pole) ? plus : minus);
  return reach;
}

export type Gait = 'idle' | 'walk' | 'trot' | 'gallop';

type LegId = 'FL' | 'FR' | 'HL' | 'HR';
const LEGS: LegId[] = ['FL', 'FR', 'HL', 'HR'];

type Leg = {
  id: LegId;
  front: boolean;
  side: 1 | -1;
  bones: QuadBone[];
  rest: THREE.Vector3[];
  plant: THREE.Vector3;
  from: THREE.Vector3;
  to: THREE.Vector3;
  swing: number;
  grounded: boolean;
  /** Tempo do passo de correção no repouso. */
  stepT: number;
};

export type Drive = {
  /** Velocidade no chão, unidades/s. */
  speed: number;
  gait?: Gait;
  graze: number;
  lookYaw: number;
  lookPitch: number;
  lie: number;
  alert: number;
  chew: number;
};

/** Quadrúpede articulado com passada plantada no chão. */
export class QuadRig {
  readonly root = new THREE.Group();
  readonly bones: Record<QuadBone, THREE.Bone>;
  readonly mesh: THREE.SkinnedMesh;
  readonly spec: Spec;
  phase = 0;
  /** Altura extra do dorso, para o cavaleiro. */
  bob = 0;
  private readonly legs: Leg[] = [];
  private readonly restChild = new Map<QuadBone, THREE.Vector3>();
  private time = Math.random() * 30;
  private earT = 1 + Math.random() * 3;
  private tailT = 2 + Math.random() * 4;
  private ear = 0;
  private tail = 0;
  private shift = 0;
  private shiftT = 3 + Math.random() * 4;
  private drive: Drive = { speed: 0, graze: 0, lookYaw: 0, lookPitch: 0, lie: 0, alert: 0, chew: 0 };
  private lie = 0;
  private planted = false;

  constructor(spec: Spec, geo: THREE.BufferGeometry, mat: THREE.Material) {
    this.spec = spec;
    const sk = createQuadSkeleton(spec);
    this.bones = sk.bones;
    this.mesh = new THREE.SkinnedMesh(geo, mat);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.add(sk.bones.pelvis);
    this.root.add(this.mesh);
    this.root.name = `animal:${spec.species}`;
    this.root.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(sk.list));
    for (const name of ORDER) {
      const bone = this.bones[name];
      const child = bone.children.find((c) => (c as THREE.Bone).isBone) as THREE.Bone | undefined;
      if (child) this.restChild.set(name, child.position.clone());
    }
    for (const id of LEGS) {
      const front = id[0] === 'F';
      const side: 1 | -1 = id[1] === 'L' ? 1 : -1;
      const S = side > 0 ? 'L' : 'R';
      const bones: QuadBone[] = front
        ? [`scap${S}`, `arm${S}`, `fore${S}`, `cannon${S}`, `hoof${S}`]
        : [`thigh${S}`, `shin${S}`, `hock${S}`, `hind${S}`];
      const rest = bones.map((n) => new THREE.Vector3(...spec.layout[n].p));
      const plant = rest[rest.length - 1]!.clone();
      this.legs.push({
        id, front, side, bones, rest, plant, from: plant.clone(), to: plant.clone(), swing: 1, grounded: true, stepT: 0,
      });
    }
  }

  setDrive(d: Partial<Drive>): void {
    Object.assign(this.drive, d);
  }

  update(dt: number): void {
    const d = this.drive;
    const spec = this.spec;
    this.time += dt;
    this.lie += (d.lie - this.lie) * Math.min(1, dt * (spec.species === 'cow' ? 1.6 : 2.2));

    const gait: Gait = d.gait ?? (d.speed < 0.08 ? 'idle' : d.speed < spec.trot * 0.72 ? 'walk' : d.speed < spec.gallop * 0.7 ? 'trot' : 'gallop');
    const freq = this.cadence(gait, d.speed);
    const stride = d.speed > 0.08 ? d.speed / freq : spec.stride;
    if (gait !== 'idle' && this.lie < 0.35) this.phase = (this.phase + freq * dt) % 1;

    this.root.updateMatrixWorld(true);
    if (!this.planted) {
      for (const leg of this.legs) this.restHoof(leg, leg.plant);
      this.planted = true;
    }
    this.stepFeet(dt, gait, stride, d.speed);
    this.poseBody(dt, gait, d);
    this.solveLegs();
    this.foldLie();
    this.poseExtras(dt, d);
    this.bob = this.bones.chest.getWorldPosition(_a).y - spec.layout.chest.p[1];
  }

  /** Fase dos cascos, para o som da montaria. */
  hoofPhase(): number {
    return this.phase * Math.PI * 2;
  }

  private duty(gait: Gait): number {
    if (gait === 'gallop') return 0.36;
    if (gait === 'trot') return 0.46;
    return this.spec.species === 'cow' ? 0.5 : 0.48;
  }

  /** Ciclos por segundo. A caminhada fica lenta; a cadência não dispara com a velocidade. */
  private cadence(gait: Gait, speed: number): number {
    const horse = this.spec.species === 'horse';
    if (gait === 'idle' || speed < 0.08) return horse ? 0.9 : 0.66;
    const base = gait === 'gallop' ? (horse ? 1.65 : 1.15)
      : gait === 'trot' ? (horse ? 1.2 : 0.88)
      : (horse ? 0.9 : 0.98);
    const ref = gait === 'gallop' ? this.spec.gallop * 0.45
      : gait === 'trot' ? this.spec.trot * 0.55
      : this.spec.walk * 0.55;
    const scaled = base * THREE.MathUtils.clamp(speed / Math.max(0.25, ref), 0.92, 1.1);
    const cap = gait === 'gallop' ? (horse ? 2.05 : 1.35)
      : gait === 'trot' ? (horse ? 1.4 : 1.05)
      : (horse ? 1.02 : 1.08);
    return Math.min(cap, scaled);
  }

  /** Início do apoio de cada casco dentro do ciclo. */
  private touch(id: LegId, gait: Gait): number {
    if (gait === 'trot') return id === 'FL' || id === 'HR' ? 0 : 0.5;
    if (gait === 'gallop') {
      // Galope transversal: traseira, diagonal, dianteira, suspensão
      return { HR: 0, HL: 0.12, FR: 0.42, FL: 0.54 }[id];
    }
    // Caminhada em quatro tempos
    if (this.spec.species === 'cow') return { HL: 0, FL: 0.28, HR: 0.5, FR: 0.78 }[id];
    return { HL: 0, FL: 0.25, HR: 0.5, FR: 0.75 }[id];
  }

  private restHoof(leg: Leg, out: THREE.Vector3): THREE.Vector3 {
    const rest = leg.rest[leg.rest.length - 1]!;
    return out.set(rest.x, rest.y, rest.z).applyMatrix4(this.root.matrixWorld);
  }

  private beginSwing(leg: Leg, target: THREE.Vector3): void {
    leg.from.copy(leg.plant);
    leg.to.copy(target);
    leg.to.y = leg.rest[leg.rest.length - 1]!.y;
    leg.grounded = false;
    leg.swing = 0;
    leg.stepT = 0;
  }

  private swingTo(leg: Leg, u: number, lift: number): void {
    const s = u * u * (3 - 2 * u);
    leg.plant.lerpVectors(leg.from, leg.to, s);
    leg.plant.y = leg.rest[leg.rest.length - 1]!.y + Math.sin(u * Math.PI) * lift;
    leg.swing = u;
    if (u >= 1) {
      leg.plant.copy(leg.to);
      leg.plant.y = leg.rest[leg.rest.length - 1]!.y;
      leg.grounded = true;
      leg.swing = 1;
    }
  }

  private stepFeet(dt: number, gait: Gait, stride: number, speed: number): void {
    const duty = this.duty(gait);
    const horse = this.spec.species === 'horse';
    const lift = gait === 'gallop' ? (horse ? 0.2 : 0.12) : gait === 'trot' ? (horse ? 0.15 : 0.1) : horse ? 0.11 : 0.07;
    const reach = horse ? 0.5 : 0.5;
    const freq = this.cadence(gait, speed);
    const plantedTravel = duty * speed / Math.max(0.2, freq);
    const followBody = plantedTravel > reach;
    for (const leg of this.legs) {
      this.restHoof(leg, _a);
      if (this.lie > 0.45) {
        leg.plant.lerp(_a, Math.min(1, dt * 4));
        leg.grounded = true;
        leg.swing = 1;
        continue;
      }
      if (followBody && gait !== 'idle') {
        const t = (this.phase - this.touch(leg.id, gait) + 1) % 1;
        const swinging = t > duty;
        _b.set(Math.cos(this.root.rotation.y), 0, -Math.sin(this.root.rotation.y));
        if (!swinging) {
          leg.plant.copy(_a);
          leg.plant.y = leg.rest[leg.rest.length - 1]!.y;
          leg.grounded = true;
        } else {
          const u = (t - duty) / Math.max(0.05, 1 - duty);
          const sweep = Math.min(reach * 0.85, stride * 0.28);
          leg.from.copy(_a).addScaledVector(_b, -sweep);
          leg.to.copy(_a).addScaledVector(_b, sweep);
          this.swingTo(leg, u, lift);
        }
        continue;
      }
      if (gait === 'idle' || this.lie > 0.2) {
        const dx = leg.plant.x - _a.x;
        const dz = leg.plant.z - _a.z;
        const err = Math.hypot(dx, dz);
        if (leg.grounded && err > (horse ? 0.16 : 0.13)) this.beginSwing(leg, _a);
        if (!leg.grounded) {
          leg.stepT += dt / (horse ? 0.28 : 0.38);
          this.swingTo(leg, Math.min(1, leg.stepT), horse ? 0.07 : 0.045);
        } else {
          leg.plant.y = leg.rest[leg.rest.length - 1]!.y;
        }
        continue;
      }
      const t = (this.phase - this.touch(leg.id, gait) + 1) % 1;
      const swinging = t > duty;
      const drift = Math.hypot(leg.plant.x - _a.x, leg.plant.z - _a.z);
      if (!swinging && leg.grounded && drift > reach) {
        // O alcance acabou: antecipa o passo, sem um segundo balanço curto.
        _b.set(Math.cos(this.root.rotation.y), 0, -Math.sin(this.root.rotation.y));
        _c.copy(_a).addScaledVector(_b, Math.min(reach * 0.45, stride * 0.22));
        this.beginSwing(leg, _c);
      }
      if (!swinging && leg.grounded) {
        leg.plant.y = leg.rest[leg.rest.length - 1]!.y;
        continue;
      }
      if (swinging) {
        if (leg.grounded) {
          const lead = Math.min(reach * 0.42, stride * 0.22);
          _b.set(Math.cos(this.root.rotation.y), 0, -Math.sin(this.root.rotation.y));
          _c.copy(_a).addScaledVector(_b, lead);
          this.beginSwing(leg, _c);
        }
        const u = THREE.MathUtils.clamp((t - duty) / Math.max(0.05, 1 - duty), 0, 1);
        // Recalcula o destino enquanto o corpo avança, sem mover o casco já apoiado.
        const lead = Math.min(reach * 0.42, stride * 0.22);
        _b.set(Math.cos(this.root.rotation.y), 0, -Math.sin(this.root.rotation.y));
        leg.to.copy(_a).addScaledVector(_b, lead);
        leg.to.y = leg.rest[leg.rest.length - 1]!.y;
        this.swingTo(leg, u, lift);
      } else if (!leg.grounded) {
        leg.stepT += dt / ((1 - duty) / Math.max(0.4, freq));
        this.swingTo(leg, Math.min(1, leg.stepT), lift);
      }
    }
  }

  private poseBody(dt: number, gait: Gait, d: Drive): void {
    const B = this.bones;
    const horse = this.spec.species === 'horse';
    const moving = gait !== 'idle';
    const ph = this.phase * Math.PI * 2;
    const bounce = !moving ? 0
      : gait === 'gallop' ? Math.sin(ph) * (horse ? 0.07 : 0.045)
      : gait === 'trot' ? Math.abs(Math.sin(ph)) * (horse ? 0.045 : 0.03)
      : Math.sin(ph * 2) * (horse ? 0.018 : 0.012);
    const lieDrop = this.lie * (horse ? 0.5 : 0.52);
    B.pelvis.position.y = this.spec.layout.pelvis.p[1] + bounce - lieDrop;
    // Respiração e mudança de apoio
    this.shiftT -= dt;
    if (this.shiftT <= 0) { this.shift = (Math.random() - 0.5) * (horse ? 0.03 : 0.02); this.shiftT = 3.5 + Math.random() * 4; }
    this.shift += (0 - this.shift) * dt * 0.15;
    const breath = Math.sin(this.time * (horse ? 1.6 : 1.15)) * 0.008;

    const nod = moving ? Math.sin(ph) * (gait === 'gallop' ? 0.1 : gait === 'trot' ? 0.07 : 0.035) * (horse ? 1 : 0.55) : Math.sin(this.time * (horse ? 1.3 : 0.7)) * (horse ? 0.02 : 0.012);
    const graze = d.graze * (1 - this.lie * 0.35) * (1 - d.alert * 0.85);
    // O animal olha para +X: guinada em Y, inclinação em Z, rolagem em X.
    B.pelvis.rotation.set(this.shift, 0, moving ? Math.sin(ph) * (horse ? 0.03 : 0.018) : 0);
    B.spine.rotation.set(breath + this.shift * 0.4, 0, Math.sin(ph) * (moving ? (horse ? 0.035 : 0.02) : 0));
    B.chest.rotation.set(-breath, 0, (moving ? Math.sin(ph + 0.6) * 0.02 : 0) - graze * (horse ? 0.06 : 0.1));
    const swing = moving ? Math.sin(ph) * (horse ? 0.08 : 0.045) : 0;
    B.scapL.rotation.set(0, 0, swing);
    B.scapR.rotation.set(0, 0, -swing * 0.85);

    const neckDown = graze * (horse ? 0.42 : 0.82) + this.lie * 0.22;
    const alertUp = d.alert * (horse ? 0.28 : 0.1);
    const yaw = THREE.MathUtils.clamp(d.lookYaw, -1.05, 1.05);
    const pitch = d.lookPitch + alertUp;
    B.neck1.rotation.set(0, yaw * 0.28, (horse ? 0.06 : -0.02) - neckDown * 0.48 + pitch * 0.22 + nod * 0.25);
    B.neck2.rotation.set(0, yaw * 0.34, -neckDown * 0.58 + pitch * 0.32 + nod * 0.35);
    B.head.rotation.set(0, yaw * 0.38, -neckDown * 0.32 + pitch * 0.4 + nod * 0.25);
    const chewRate = horse ? 8.4 : 6.4;
    const chew = d.chew * Math.max(0, Math.sin(this.time * chewRate)) * (horse ? 0.055 : 0.11);
    B.jaw.rotation.set(0, 0, chew + graze * 0.05);
  }

  private flatHoof(bone: THREE.Bone): void {
    bone.parent!.getWorldQuaternion(_q);
    bone.quaternion.copy(_q.invert());
  }

  private solveLegs(): void {
    this.root.updateMatrixWorld(true);
    const yaw = this.root.rotation.y;
    for (const leg of this.legs) {
      const hoof = leg.plant.clone();
      if (this.lie > 0.02) {
        const rest = leg.rest[leg.rest.length - 1]!;
        const tuck = new THREE.Vector3(
          rest.x + (leg.front ? 0.16 : -0.05),
          rest.y + 0.1,
          rest.z + leg.side * (leg.front ? 0.02 : 0.1),
        ).applyMatrix4(this.root.matrixWorld);
        hoof.lerp(tuck, this.lie);
      }

      if (leg.front) {
        const arm = this.bones[leg.bones[1]!];
        const fore = this.bones[leg.bones[2]!];
        const cannon = this.bones[leg.bones[3]!];
        const hoofBone = this.bones[leg.bones[4]!];
        arm.parent!.updateMatrixWorld(true);
        const shoulder = arm.getWorldPosition(new THREE.Vector3());
        const carpus = hoof.clone().add(
          leg.rest[3]!.clone().sub(leg.rest[4]!).applyQuaternion(this.root.quaternion),
        );
        if (this.lie > 0.2) carpus.y = THREE.MathUtils.lerp(carpus.y, hoof.y + 0.08, this.lie);
        const l1 = leg.rest[1]!.distanceTo(leg.rest[2]!);
        const l2 = leg.rest[2]!.distanceTo(leg.rest[3]!);
        // Cotovelo aponta para trás.
        _pole.set(-Math.cos(yaw), 0.25, Math.sin(yaw));
        const elbow = new THREE.Vector3();
        const end = solveChain(shoulder, carpus, l1, l2, _pole, elbow);
        carpus.copy(end);
        aim(arm, this.restChild.get(leg.bones[1]!)!, _d.subVectors(elbow, shoulder));
        arm.updateMatrixWorld(true);
        aim(fore, this.restChild.get(leg.bones[2]!)!, _d.subVectors(carpus, elbow));
        fore.updateMatrixWorld(true);
        const cannonPos = cannon.getWorldPosition(new THREE.Vector3());
        aim(cannon, this.restChild.get(leg.bones[3]!)!, _d.subVectors(hoof, cannonPos));
        cannon.updateMatrixWorld(true);
        this.flatHoof(hoofBone);
        continue;
      }

      const thigh = this.bones[leg.bones[0]!];
      const shin = this.bones[leg.bones[1]!];
      const hock = this.bones[leg.bones[2]!];
      const hind = this.bones[leg.bones[3]!];
      thigh.parent!.updateMatrixWorld(true);
      const hip = thigh.getWorldPosition(new THREE.Vector3());
        const hockTarget = hoof.clone().add(
          leg.rest[2]!.clone().sub(leg.rest[3]!).applyQuaternion(this.root.quaternion),
        );
      const hl1 = leg.rest[0]!.distanceTo(leg.rest[1]!);
      const hl2 = leg.rest[1]!.distanceTo(leg.rest[2]!);
      // Soldra para a frente; o jarrete fica para trás.
      _pole.set(Math.cos(yaw), 0.15, -Math.sin(yaw));
      const stifle = new THREE.Vector3();
      const hend = solveChain(hip, hockTarget, hl1, hl2, _pole, stifle);
      hockTarget.copy(hend);
      aim(thigh, this.restChild.get(leg.bones[0]!)!, _d.subVectors(stifle, hip));
      thigh.updateMatrixWorld(true);
      aim(shin, this.restChild.get(leg.bones[1]!)!, _d.subVectors(hockTarget, stifle));
      shin.updateMatrixWorld(true);
      const hockPos = hock.getWorldPosition(new THREE.Vector3());
      aim(hock, this.restChild.get(leg.bones[2]!)!, _d.subVectors(hoof, hockPos));
      hock.updateMatrixWorld(true);
      this.flatHoof(hind);
    }
  }

  /** Deitada, as patas dobram sob o corpo em vez de ficarem esticadas. */
  private foldLie(): void {
    if (this.lie < 0.02) return;
    const k = this.lie;
    const horse = this.spec.species === 'horse';
    const set = (name: QuadBone, z: number) => {
      const bone = this.bones[name];
      _q.setFromEuler(_e.set(0, 0, z * k));
      bone.quaternion.slerp(_q, k);
    };
    for (const side of ['L', 'R'] as const) {
      set(`arm${side}`, horse ? 1.05 : 1.2);
      set(`fore${side}`, horse ? -1.35 : -1.55);
      set(`cannon${side}`, 0.35);
      set(`thigh${side}`, horse ? -0.85 : -1.0);
      set(`shin${side}`, horse ? 1.25 : 1.45);
      set(`hock${side}`, horse ? -0.7 : -0.85);
    }
  }

  private poseExtras(dt: number, d: Drive): void {
    const B = this.bones;
    const horse = this.spec.species === 'horse';
    this.earT -= dt;
    if (this.earT <= 0) {
      this.ear = (Math.random() > 0.45 ? 1 : -1) * (0.35 + Math.random() * 0.4);
      this.earT = (horse ? 1.2 : 2.4) + Math.random() * (horse ? 2.2 : 3.5);
    }
    this.ear += (0 - this.ear) * Math.min(1, dt * 4);
    const flick = this.ear + d.alert * 0.15;
    const pin = d.alert * (horse ? 0.45 : 0.18);
    B.earL.rotation.set(flick, d.alert * 0.2, -pin);
    B.earR.rotation.set(-flick, -d.alert * 0.2, -pin);

    this.tailT -= dt;
    if (this.tailT <= 0) {
      this.tail = 1;
      this.tailT = (horse ? 2.5 : 3.2) + Math.random() * 4;
    }
    this.tail = Math.max(0, this.tail - dt * 1.4);
    const swish = Math.sin(this.time * (horse ? 2.4 : 1.35)) * (horse ? 0.22 : 0.1) + Math.sin(this.time * 16) * this.tail * (horse ? 0.55 : 0.38);
    const lift = horse ? 0.12 + d.alert * 0.28 : -0.04 + this.lie * 0.2;
    B.tail1.rotation.set(0, swish * 0.35, lift);
    B.tail2.rotation.set(0, swish * 0.65, horse ? -0.08 : -0.18);
    B.tail3.rotation.set(0, swish, horse ? 0.04 : -0.12);
  }
}
