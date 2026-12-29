import * as THREE from 'three';
import { J, SIDES, sign, type Build, type Side } from './skeleton';

export const POSES = [
  'idle', 'walk', 'run',
  'talk', 'gesture', 'listen', 'think', 'nod', 'shake', 'suspicious',
  'surprise', 'fear', 'sad', 'joy', 'wave',
  'interact', 'give', 'pickUp', 'work', 'sew', 'count', 'offer',
  'armsCrossed', 'handsOnHips', 'handsBehind', 'handsClasped',
  'read', 'pray', 'chant', 'holdTorah', 'teach',
  'sit', 'sitPray', 'study', 'raiseHand', 'ride',
] as const;
export type PoseName = (typeof POSES)[number];

export const SEATED: ReadonlySet<PoseName> = new Set(['sit', 'sitPray', 'study', 'raiseHand']);

type V3 = [number, number, number];
/** Braço: `fk` em ângulos anatômicos ou `at` (alvo do pulso no espaço do peito, x espelhado para fora). */
type Arm = {
  fwd?: number; out?: number; twist?: number; elbow?: number;
  at?: V3; pole?: V3;
  /** Pulso: flexão, desvio e giro da palma. */
  wrist?: V3;
  shrug?: number;
};
type Leg = { fwd?: number; out?: number; knee?: number; ankle?: number };

export type Pose = {
  drop: number; lift: number; shift: number;
  hips: V3; spine: V3; chest: V3; neck: V3; head: V3;
  arm: Record<Side, Arm>;
  leg: Record<Side, Leg>;
  /** Sobrancelha: altura e inclinação (+ = preocupação, − = braveza). */
  brow: [number, number];
  eye: number;
  mouth: [number, number];
  grounded: boolean;
  /** Mostra o objeto de cena (livro, carta). */
  prop: boolean;
  /** 0..1 quanto a saia acompanha as pernas. */
  drape: number;
};

export type Temper = {
  /** Curvatura das costas (idade). */
  stoop: number;
  /** Energia dos gestos. */
  energy: number;
  /** Sorriso de repouso 0..1. */
  smile: number;
  stern: number;
  female: boolean;
};

const v = (x = 0, y = 0, z = 0): V3 => [x, y, z];
const S = Math.sin, C = Math.cos;

function base(t: number, k: Temper): Pose {
  const br = S(t * 1.7);
  const sway = S(t * 0.6);
  return {
    drop: 0, lift: 0, shift: sway * 0.012,
    hips: v(0, 0, sway * 0.015),
    spine: v(k.stoop * 0.5 + br * 0.008, 0, -sway * 0.012),
    chest: v(k.stoop * 0.6 - br * 0.015),
    neck: v(-k.stoop * 0.5),
    head: v(-k.stoop * 0.4, S(t * 0.37) * 0.12, 0),
    arm: { L: { out: 0.1 + br * 0.01, elbow: 0.18 }, R: { out: 0.1 + br * 0.01, elbow: 0.18 } },
    leg: { L: { out: 0.03, knee: 0.04 }, R: { out: 0.03, knee: 0.04 } },
    brow: [0, -k.stern * 0.18],
    eye: 1,
    mouth: [0.85 + k.smile * 0.4, 1],
    grounded: true, prop: false, drape: 0.6,
  };
}

const both = (p: Pose, a: Arm) => { p.arm.L = { ...a }; p.arm.R = { ...a }; };
const legs = (p: Pose, l: Leg) => { p.leg.L = { ...l }; p.leg.R = { ...l }; };
const talkMouth = (p: Pose, t: number) => {
  const o = Math.max(0, S(t * 13) * 0.6 + S(t * 7.3) * 0.5) * (S(t * 1.3) > -0.6 ? 1 : 0);
  p.mouth = [0.9, 1 + o * 2.2];
};
const lean = (p: Pose, a: number) => { p.spine[0] += a * 0.5; p.chest[0] += a * 0.5; };

function gait(p: Pose, ph: number, run: boolean, k: Temper) {
  const amp = (run ? 0.78 : 0.48) * (k.female ? 0.82 : 1);
  for (const s of SIDES) {
    const a = ph + (s === 'L' ? 0 : Math.PI);
    // No início do meio ciclo (a = 0) a perna L toca o chão à frente.
    const fwd = C(a) * amp + (run ? 0.12 : 0);
    const swing = Math.max(0, -S(a + 0.35));
    const knee = (run ? 0.25 : 0.08) + swing * (run ? 1.35 : 0.75);
    p.leg[s] = { fwd, out: 0.02, knee, ankle: -fwd + knee * 0.6 - Math.max(0, -C(a)) * 0.2 };
    p.arm[s] = run
      ? { fwd: -C(a) * 0.75, out: 0.12, elbow: 1.45, twist: 0.15 }
      : { fwd: -C(a) * 0.4 * (0.7 + k.energy * 0.3), out: 0.1, elbow: 0.25 + Math.max(0, -C(a)) * 0.3 };
  }
  const tw = C(ph);
  p.hips = v(run ? 0.08 : 0.02, -tw * 0.1, S(ph) * 0.03);
  p.chest[1] = tw * (run ? 0.28 : 0.18);
  p.head = v(p.head[0] - (run ? 0.2 : 0.03), -tw * 0.1, 0);
  p.shift = S(ph) * (run ? 0.01 : 0.02);
  lean(p, run ? 0.22 : 0.05);
  if (run) p.lift = Math.max(0, C(ph * 2)) * 0.06;
  p.drape = 0.85;
}

function seat(p: Pose) {
  p.grounded = false;
  p.shift = 0;
  p.hips = v();
  legs(p, { fwd: 1.5, out: 0.1, knee: 1.45, ankle: -0.05 });
  both(p, { at: [0.14, 1.1, 0.26], pole: [0.6, -0.3, -1], wrist: [0, 0, -1.2] });
  p.drape = 1;
}

export function samplePose(name: PoseName, t: number, phase: number, k: Temper): Pose {
  const p = base(t, k);
  const e = k.energy;
  switch (name) {
    case 'idle':
      break;
    case 'walk': gait(p, phase, false, k); break;
    case 'run': gait(p, phase, true, k); break;

    case 'talk': {
      const g = S(t * 2.6);
      p.arm.R = { at: [0.2 + g * 0.03, 1.14 + g * 0.05 * e, 0.32], wrist: [-0.2, 0, 1.1] };
      p.arm.L = { at: [0.2, 1.06 + S(t * 2.1 + 1) * 0.03, 0.24], wrist: [0, 0, 0.8] };
      p.head = [p.head[0] + S(t * 3.1) * 0.05, S(t * 1.1) * 0.08, S(t * 0.9) * 0.05];
      p.chest[1] = S(t * 1.3) * 0.06;
      p.brow[0] = 0.006 + Math.max(0, g) * 0.006;
      talkMouth(p, t);
      break;
    }
    case 'gesture': {
      const g = S(t * 4.2), h = S(t * 3.3 + 1);
      p.arm.R = { at: [0.34 + g * 0.07, 1.3 + h * 0.1 * e, 0.3], wrist: [-0.3, 0, 1.3] };
      p.arm.L = { at: [0.32 - h * 0.06, 1.24 - g * 0.08 * e, 0.3], wrist: [-0.3, 0, 1.3] };
      p.chest[1] = S(t * 2) * 0.12;
      p.head = [p.head[0] + h * 0.07, g * 0.08, h * 0.06];
      p.brow[0] = 0.012;
      talkMouth(p, t * 1.3);
      break;
    }
    case 'listen':
      both(p, { at: [0.07, 1.0, 0.2], wrist: [0, 0, -0.3] });
      p.head = [p.head[0] + Math.max(0, S(t * 2.2)) * 0.08, 0, 0.08];
      break;
    case 'think':
      p.arm.R = { at: [0.04, 1.52, 0.2], pole: [0.2, -1, 0.2], wrist: [0.2, 0, 0] };
      p.arm.L = { at: [-0.06, 1.2, 0.22], wrist: [0, 0, 0] };
      p.head = [p.head[0] - 0.1, S(t) * 0.1, 0.14];
      p.brow = [0.01, 0.1];
      break;
    case 'nod':
      p.head[0] += S(t * 6) * 0.14 + 0.05;
      p.mouth = [1.4, 1.4];
      p.brow = [0.008, 0.05];
      p.arm.R = { at: [0.2, 1.12, 0.28], wrist: [0, 0, 1] };
      break;
    case 'shake':
      p.head[1] = S(t * 7) * 0.28;
      p.brow = [-0.006, -0.3];
      p.mouth = [0.8, 1];
      both(p, { at: [0.3, 1.1, 0.24], wrist: [0, 0, 1.4], shrug: 0.08 });
      break;
    case 'suspicious':
      p.arm.L = { at: [-0.1, 1.27, 0.22], pole: [1, -0.6, 0.1] };
      p.arm.R = { at: [-0.1, 1.22, 0.26], pole: [1, -0.6, 0.1] };
      lean(p, -0.06);
      p.chest[1] = 0.25;
      p.head = [p.head[0] + 0.1, -0.25, 0.1];
      p.brow = [-0.01, -0.32];
      p.eye = 0.7;
      p.mouth = [0.75, 0.9];
      break;

    case 'surprise':
      lean(p, -0.14);
      p.head[0] -= 0.1;
      both(p, { at: [0.3, 1.42, 0.24], wrist: [-0.4, 0, -1.4], shrug: 0.12 });
      p.leg.L = { fwd: -0.15, out: 0.05, knee: 0.1, ankle: 0.25 };
      p.leg.R = { fwd: 0.12, out: 0.05, knee: 0.12 };
      p.brow = [0.025, 0.12];
      p.eye = 1.3;
      p.mouth = [0.7, 4];
      break;
    case 'fear': {
      const tr = S(t * 30) * 0.006;
      lean(p, 0.12);
      p.chest[1] = 0.3;
      p.head = [0.05, -0.3, 0];
      both(p, { at: [0.13 + tr, 1.42, 0.27], pole: [0.3, -1, 0], wrist: [-0.5, 0, -1.3], shrug: 0.16 });
      legs(p, { fwd: 0.3, out: 0.06, knee: 0.55, ankle: 0.25 });
      p.leg.L.fwd = 0.15;
      p.brow = [0.018, 0.4];
      p.eye = 1.25;
      p.mouth = [1.1, 2.4];
      break;
    }
    case 'sad':
      lean(p, 0.2 + S(t * 1.2) * 0.02);
      p.neck[0] += 0.12;
      p.head = [0.22, 0, 0.05];
      both(p, { at: [0.06, 0.98, 0.2], shrug: -0.1 });
      p.brow = [0.004, 0.4];
      p.eye = 0.75;
      p.mouth = [0.7, 1];
      break;
    case 'joy': {
      const b = Math.abs(S(t * 5));
      const amp = 0.4 + e * 0.6;
      p.lift = b * 0.07 * amp;
      lean(p, -0.1);
      p.head = [-0.15, 0, S(t * 2.5) * 0.1];
      both(p, { at: [0.55, 1.4 + 0.3 * amp + b * 0.08, 0.18], pole: [1, -1, 0], wrist: [0, 0, -1.4] });
      legs(p, { fwd: 0.15 * (1 - b), out: 0.08, knee: 0.3 * (1 - b) + 0.05, ankle: 0.15 * (1 - b) });
      p.brow = [0.015, 0.1];
      p.mouth = [1.5, 2.8];
      break;
    }
    case 'wave':
      p.arm.R = { at: [0.48 + S(t * 8) * 0.08, 1.78, 0.12], pole: [1, -1, 0], wrist: [0, 0, -1.4] };
      p.head[2] = -0.08;
      p.mouth = [1.4, 2];
      p.brow[0] = 0.01;
      break;

    case 'interact':
      lean(p, 0.15);
      p.head[0] = 0.25;
      p.arm.R = { at: [0.14, 1.15 + S(t * 3) * 0.015, 0.5], wrist: [0.2, 0, -1.3] };
      break;
    case 'give':
      lean(p, 0.08);
      both(p, { at: [0.13, 1.19, 0.48], wrist: [0, 0, 0.6] });
      p.head[0] = 0.12;
      p.prop = true;
      break;
    case 'pickUp':
      p.hips[0] = 0.35;
      lean(p, 0.75);
      p.head[0] = -0.2;
      legs(p, { fwd: 1.45, out: 0.15, knee: 1.5, ankle: 0.4 });
      p.arm.R = { fwd: 1.25, out: 0.05, elbow: 0.15 };
      p.arm.L = { fwd: 0.9, out: 0.15, elbow: 0.5 };
      p.drape = 1;
      break;
    case 'work': {
      // Amassar / esfregar com as duas mãos
      const w = S(t * 4);
      lean(p, 0.25 + w * 0.06);
      p.head[0] = 0.3;
      both(p, { at: [0.12, 1.1 + w * 0.03, 0.4 + w * 0.07], wrist: [0, 0, -1.4] });
      legs(p, { fwd: 0.08, out: 0.08, knee: 0.12, ankle: 0.04 });
      break;
    }
    case 'sew': {
      const w = (S(t * 3) + 1) / 2;
      lean(p, 0.1);
      p.head[0] = 0.35;
      p.arm.L = { at: [0.08, 1.15, 0.32], wrist: [0, 0, 1] };
      p.arm.R = { at: [0.05 + w * 0.25, 1.2 + w * 0.2, 0.34 - w * 0.08], wrist: [0, 0, 0.3] };
      break;
    }
    case 'count':
      p.arm.L = { at: [0.1, 1.25, 0.32], wrist: [-0.3, 0, 1.3] };
      p.arm.R = { at: [0.0 + S(t * 5) * 0.03, 1.3 + Math.abs(S(t * 5)) * 0.04, 0.32], wrist: [0.3, 0, -1] };
      p.head[0] = 0.3;
      talkMouth(p, t * 0.6);
      break;
    case 'offer': {
      const w = S(t * 1.8);
      p.arm.R = { fwd: 0.5, out: 0.75 + w * 0.15, twist: 0.3, elbow: 0.4, wrist: [0, 0, 1.3] };
      p.arm.L = { at: [0.24, 1.08, 0.04], pole: [1, 0.2, -0.4] };
      p.head = [-0.05, -0.25 + w * 0.1, 0];
      p.mouth = [1.3, 1.8];
      break;
    }

    case 'armsCrossed':
      p.arm.L = { at: [-0.1, 1.27, 0.22], pole: [1, -0.6, 0.1] };
      p.arm.R = { at: [-0.1, 1.22, 0.26], pole: [1, -0.6, 0.1] };
      break;
    case 'handsOnHips':
      both(p, { at: [0.23, 1.1, 0.02], pole: [1, 0.2, -0.3], wrist: [0.3, 0, 0] });
      legs(p, { out: 0.08, knee: 0.04 });
      break;
    case 'handsBehind':
      both(p, { at: [0.06, 1.04, -0.22], pole: [1, 0, -0.5] });
      lean(p, 0.05);
      break;
    case 'handsClasped':
      both(p, { at: [0.065, 1.02, 0.21], pole: [0.8, -0.5, -0.6] });
      break;

    case 'read':
      both(p, { at: [0.13, 1.17, 0.3], wrist: [0, 0, 0.6] });
      p.head = [0.28, S(t * 0.8) * 0.06, 0];
      lean(p, 0.06);
      p.prop = true;
      break;
    case 'pray': {
      const sw = S(t * 3.2) * 0.5 + 0.5;
      lean(p, 0.04 + sw * 0.2);
      p.head[0] = 0.2 + sw * 0.1;
      both(p, { at: [0.12, 1.22, 0.3], wrist: [0, 0, 0.6] });
      p.eye = 0.6;
      talkMouth(p, t * 0.8);
      p.mouth[1] = 1 + (p.mouth[1] - 1) * 0.5;
      p.prop = true;
      break;
    }
    case 'chant': {
      const sw = S(t * 2.2);
      lean(p, 0.18 + sw * 0.06);
      p.head = [0.28 - Math.max(0, sw) * 0.15, 0, S(t * 1.1) * 0.06];
      both(p, { at: [0.17, 1.3, 0.5], wrist: [0.1, 0, -1.4] });
      p.eye = 0.55;
      p.brow = [0.01, 0.25];
      p.mouth = [0.9, 2 + S(t * 3) * 1];
      break;
    }
    case 'holdTorah':
      lean(p, -0.06 + S(t * 1.5) * 0.02);
      both(p, { at: [0.24, 1.14, 0.36], pole: [0.8, -1, -0.2], wrist: [0, 0, 0.2] });
      p.head = [p.head[0] + 0.05, S(t * 0.5) * 0.1, 0];
      break;
    case 'teach': {
      const w = S(t * 2.4);
      p.arm.R = { at: [0.3, 1.55 + w * 0.05, 0.38], pole: [1, -1, 0], wrist: [-0.2, 0, -0.8] };
      p.arm.L = { at: [0.12, 1.17, 0.3], wrist: [0, 0, 0.6] };
      p.head = [w * 0.05, S(t * 0.7) * 0.3, 0];
      p.brow[0] = 0.01;
      talkMouth(p, t);
      break;
    }

    case 'sit': seat(p); break;
    case 'sitPray': {
      seat(p);
      const sw = S(t * 2.8) * 0.5 + 0.5;
      lean(p, 0.05 + sw * 0.16);
      p.head[0] = 0.3;
      both(p, { at: [0.12, 1.2, 0.3], wrist: [0, 0, 0.6] });
      p.eye = 0.7;
      p.prop = true;
      break;
    }
    case 'study':
      seat(p);
      lean(p, 0.15);
      p.head = [0.2, S(t * 0.6) * 0.1, 0];
      p.arm.L = { at: [0.16, 1.38, 0.4], wrist: [0, 0, -1.4] };
      p.arm.R = { at: [0.1 + S(t * 6) * 0.02, 1.4, 0.42 + C(t * 4) * 0.015], wrist: [0.2, 0, -1] };
      break;
    case 'raiseHand':
      seat(p);
      p.arm.R = { fwd: 0.25, out: 2.6 + S(t * 6) * 0.08, elbow: 0.25 };
      p.head[0] = -0.1;
      p.brow[0] = 0.015;
      break;
    case 'ride':
      p.grounded = false;
      p.shift = 0;
      p.hips = v();
      legs(p, { fwd: 0.75, out: 0.62, knee: 0.85, ankle: 0.1 });
      lean(p, 0.15 + S(t * 2) * 0.02);
      p.head[0] = -0.12;
      both(p, { at: [0.12, 1.12, 0.42], wrist: [0, 0, 0] });
      p.drape = 1;
      break;
  }
  return p;
}

const _e = new THREE.Euler();

/** Rotação do ombro: primeiro giro no eixo, depois balanço à frente, depois abertura. */
export function limbQuat(out: THREE.Quaternion, s: Side, fwd: number, spread: number, twist = 0): THREE.Quaternion {
  const k = sign(s);
  // Ordem ZXY: Y (giro) → X (frente) → Z (abertura)
  return out.setFromEuler(_e.set(-fwd, -k * twist, k * spread, 'ZXY'));
}

const _d = new THREE.Vector3(), _pole = new THREE.Vector3(), _u = new THREE.Vector3(), _f = new THREE.Vector3();
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const _m = new THREE.Matrix4();

/** Resolve o braço e devolve rotações locais do braço e do antebraço. */
export function solveArm(a: Arm, s: Side, b: Build, upper: THREE.Quaternion, fore: THREE.Quaternion): void {
  const k = sign(s);
  if (!a.at) {
    limbQuat(upper, s, a.fwd ?? 0, a.out ?? 0.1, a.twist ?? 0);
    fore.setFromEuler(_e.set(-Math.max(0, Math.min(2.5, a.elbow ?? 0.15)), 0, 0));
    return;
  }
  const L1 = J.upperArm, L2 = J.forearm;
  const clear = (b.girth - 1) * 0.16 + b.belly;
  const tz = a.at[2] + (a.at[2] > 0.1 ? clear : a.at[2] < -0.1 ? -(b.girth - 1) * 0.14 : 0);
  const tx = a.at[0] + (a.at[0] > 0.18 ? (b.shoulder - 0.21) : 0);
  _d.set(k * (tx - b.shoulder), a.at[1] - J.shoulder, tz);
  const dist = Math.min(L1 + L2 - 0.005, Math.max(0.12, _d.length()));
  _d.normalize();
  const pole = a.pole ?? [0.5, -0.8, -0.6];
  _pole.set(k * pole[0], pole[1], pole[2]);
  _pole.addScaledVector(_d, -_pole.dot(_d)).normalize();
  const along = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(0, L1 * L1 - along * along));
  _u.copy(_d).multiplyScalar(along).addScaledVector(_pole, h).normalize();
  _f.copy(_d).multiplyScalar(dist).addScaledVector(_u, -L1).normalize();
  // Base do braço: −Y ao longo do braço, +Z para onde o antebraço dobra.
  _y.copy(_u).negate();
  _z.copy(_f).addScaledVector(_u, -_f.dot(_u));
  if (_z.lengthSq() < 1e-6) _z.copy(_pole).negate();
  _z.normalize();
  _x.crossVectors(_y, _z);
  upper.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
  fore.setFromEuler(_e.set(-Math.acos(Math.max(-1, Math.min(1, _u.dot(_f)))), 0, 0));
}

/** Altura do tornozelo em relação ao quadril. */
export function legDrop(l: Leg): number {
  const f = l.fwd ?? 0, kn = l.knee ?? 0;
  return (C(f) * J.thigh + C(f - kn) * J.shin) * C(l.out ?? 0);
}
