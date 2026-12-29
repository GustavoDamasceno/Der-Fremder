import * as THREE from 'three';

/** Medidas do corpo em unidades do modelo. O personagem olha para +Z; o lado L fica em +X. */
export type Build = {
  shoulder: number;
  hip: number;
  /** Largura geral do tronco. */
  girth: number;
  belly: number;
  female: boolean;
};

export const J = {
  ankle: 0.09,
  knee: 0.52,
  hip: 0.96,
  spine: 1.07,
  chest: 1.26,
  shoulder: 1.46,
  neck: 1.53,
  head: 1.61,
  /** Centro da cabeça. */
  face: 1.77,
  upperArm: 0.3,
  forearm: 0.27,
  thigh: 0.44,
  shin: 0.43,
};

export const BONES = [
  'hips', 'spine', 'chest', 'neck', 'head',
  'clavicleL', 'upperArmL', 'forearmL', 'handL',
  'clavicleR', 'upperArmR', 'forearmR', 'handR',
  'thighL', 'shinL', 'footL',
  'thighR', 'shinR', 'footR',
  'skirtL', 'hemL', 'skirtR', 'hemR', 'skirtBack',
  'browL', 'browR', 'eyes', 'mouth',
  'propL', 'propR', 'propChest',
] as const;
export type BoneName = (typeof BONES)[number];
export type Side = 'L' | 'R';
export const SIDES: Side[] = ['L', 'R'];
export const sign = (s: Side) => (s === 'L' ? 1 : -1);
export const boneIndex = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<BoneName, number>;

type Def = [BoneName | null, number, number, number];

export function boneLayout(b: Build): Record<BoneName, Def> {
  const L: Partial<Record<BoneName, Def>> = {
    hips: [null, 0, J.hip, 0],
    spine: ['hips', 0, J.spine, 0],
    chest: ['spine', 0, J.chest, 0],
    neck: ['chest', 0, J.neck, 0],
    head: ['neck', 0, J.head, 0],
    skirtBack: ['hips', 0, J.hip, 0],
    browL: ['head', 0.058, J.face + 0.055, 0.14],
    browR: ['head', -0.058, J.face + 0.055, 0.14],
    eyes: ['head', 0, J.face + 0.012, 0.14],
    mouth: ['head', 0, J.face - 0.085, 0.14],
    propChest: ['chest', 0, 1.2, 0.36],
  };
  for (const s of SIDES) {
    const k = sign(s);
    const sx = k * b.shoulder, hx = k * b.hip;
    L[`clavicle${s}`] = ['chest', k * 0.05, J.shoulder, 0];
    L[`upperArm${s}`] = [`clavicle${s}`, sx, J.shoulder, 0];
    L[`forearm${s}`] = [`upperArm${s}`, sx, J.shoulder - J.upperArm, 0];
    L[`hand${s}`] = [`forearm${s}`, sx, J.shoulder - J.upperArm - J.forearm, 0];
    L[`prop${s}`] = [`hand${s}`, sx, J.shoulder - J.upperArm - J.forearm - 0.08, 0.02];
    L[`thigh${s}`] = ['hips', hx, J.hip, 0];
    L[`shin${s}`] = [`thigh${s}`, hx, J.knee, 0];
    L[`foot${s}`] = [`shin${s}`, hx, J.ankle, 0];
    L[`skirt${s}`] = ['hips', hx, J.hip, 0];
    L[`hem${s}`] = [`skirt${s}`, hx, J.knee, 0];
  }
  return L as Record<BoneName, Def>;
}

export function createSkeleton(b: Build) {
  const layout = boneLayout(b);
  const bones = {} as Record<BoneName, THREE.Bone>;
  const rest = {} as Record<BoneName, THREE.Vector3>;
  for (const n of BONES) {
    const [parent, x, y, z] = layout[n];
    const bone = new THREE.Bone();
    bone.name = n;
    bone.position.set(x, y, z);
    if (parent) {
      const p = layout[parent];
      bone.position.sub(new THREE.Vector3(p[1], p[2], p[3]));
      bones[parent].add(bone);
    }
    bones[n] = bone;
    rest[n] = bone.position.clone();
  }
  return { bones, rest, list: BONES.map((n) => bones[n]) };
}
