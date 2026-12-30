import * as THREE from 'three';
import { pbrMaterial } from '../pbr';
import { SkinBuilder, smooth, type WeightFn } from '../characters/skinBuilder';
import { QUAD_INDEX, SPECS, type QuadBone, type Spec, type Species } from './quadruped';

const DARK = 0x1a1410;
const cache = new Map<string, THREE.BufferGeometry>();

function blend(a: QuadBone, b: QuadBone, t: number): [QuadBone, number][] {
  const k = THREE.MathUtils.clamp(t, 0, 1);
  return k <= 0.001 ? [[a, 1]] : k >= 0.999 ? [[b, 1]] : [[a, 1 - k], [b, k]];
}

/** Peso ao longo de uma cadeia de ossos, medido em X (corpo) ou Y (perna). */
function along(axis: 'x' | 'y', stops: [number, QuadBone][]): WeightFn {
  return (x, y) => {
    const v = axis === 'x' ? x : y;
    if (v <= stops[0]![0]) return [[stops[0]![1], 1]];
    for (let i = 0; i < stops.length - 1; i++) {
      const [a, ba] = stops[i]!;
      const [b, bb] = stops[i + 1]!;
      if (v <= b) return blend(ba, bb, (v - a) / (b - a || 1));
    }
    return [[stops[stops.length - 1]![1], 1]];
  };
}

function legBind(spec: Spec, side: 'L' | 'R', front: boolean): WeightFn {
  const y = (name: QuadBone) => spec.layout[name].p[1];
  if (front) {
    return along('y', [
      [y(`hoof${side}`), `hoof${side}`],
      [y(`cannon${side}`), `cannon${side}`],
      [y(`fore${side}`), `fore${side}`],
      [y(`arm${side}`), `arm${side}`],
      [y(`scap${side}`), `scap${side}`],
    ]);
  }
  return along('y', [
    [y(`hind${side}`), `hind${side}`],
    [y(`hock${side}`), `hock${side}`],
    [y(`shin${side}`), `shin${side}`],
    [y(`thigh${side}`), `thigh${side}`],
  ]);
}

/** Perna em anéis, para o joelho, o jarrete e o casco dobrarem sem esticar a malha. */
function addLeg(
  g: SkinBuilder,
  spec: Spec,
  side: 'L' | 'R',
  front: boolean,
  color: number,
): void {
  const horse = spec.species === 'horse';
  const z = (side === 'L' ? 1 : -1) * (horse ? 0.2 : 0.22);
  const hoofName: QuadBone = front ? `hoof${side}` : `hind${side}`;
  const topName: QuadBone = front ? `scap${side}` : `thigh${side}`;
  const x = spec.layout[hoofName].p[0];
  const y0 = 0.02;
  const y1 = spec.layout[topName].p[1] - 0.02;
  const bind = legBind(spec, side, front);
  const rings = [];
  const steps = 7;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = y0 + (y1 - y0) * t;
    const joint = front
      ? Math.min(Math.abs(y - spec.layout[`fore${side}`].p[1]), Math.abs(y - spec.layout[`cannon${side}`].p[1]))
      : Math.min(Math.abs(y - spec.layout[`shin${side}`].p[1]), Math.abs(y - spec.layout[`hock${side}`].p[1]));
    const r = spec.legR * (joint < 0.05 ? 1.08 : 1);
    rings.push({ y, rx: r, rz: r * 1.05, x, z });
  }
  g.loft(rings, bind, { seg: 6, color, capTop: true, capBottom: true });
  const hoofY = spec.layout[hoofName].p[1];
  if (horse) g.box(DARK, hoofName, x, hoofY, z, 0.12, 0.08, 0.18);
  else g.box(DARK, hoofName, x, hoofY, z + 0.02, 0.14, 0.08, 0.16);
}

function build(species: Species, color: number): THREE.BufferGeometry {
  const spec = SPECS[species];
  const g = new SkinBuilder(QUAD_INDEX);
  g.surface = 'fur';
  const horse = species === 'horse';
  const torso = along('x', [
    [-0.55, 'pelvis'],
    [-0.15, 'spine'],
    [0.22, 'chest'],
    [0.5, 'neck1'],
  ]);

  // Tronco: cápsula deitada, como no modelo original
  const body = new THREE.CapsuleGeometry(spec.bodyR, spec.bodyLen, 6, 16);
  body.rotateZ(Math.PI / 2);
  g.geo(body, color, torso, 0, spec.bodyY, 0);

  if (!horse) {
    g.surface = 'fur';
    g.box(0xf0ebe0, torso, 0.15, 0.95, 0.28, 0.35, 0.28, 0.22);
    g.box(0xf0ebe0, torso, -0.25, 0.88, -0.25, 0.25, 0.22, 0.18);
    g.box(0xe8d0c0, 'pelvis', -0.15, 0.55, 0, 0.22, 0.14, 0.18);
  }

  // Pescoço e cabeça
  const neck: WeightFn = (x) => blend('neck1', 'neck2', smooth(0.42, 0.72, x));
  if (horse) {
    g.box(color, neck, 0.55, 1.25, 0, 0.28, 0.55, 0.28, 0, 0, -0.5);
    g.box(color, 'head', 0.95, 1.45, 0, 0.45, 0.28, 0.25);
    g.box(DARK, 'head', 1.15, 1.5, 0.08, 0.12, 0.1, 0.08);
    g.box(DARK, 'head', 1.15, 1.5, -0.08, 0.12, 0.1, 0.08);
    g.box(DARK, 'neck2', 0.5, 1.45, 0, 0.12, 0.4, 0.08);
    g.box(color, 'earL', 0.85, 1.65, 0.1, 0.08, 0.18, 0.06);
    g.box(color, 'earR', 0.85, 1.65, -0.1, 0.08, 0.18, 0.06);
    g.box(DARK, 'jaw', 1.08, 1.34, 0, 0.16, 0.08, 0.16);
  } else {
    g.box(color, neck, 0.55, 1.05, 0, 0.28, 0.4, 0.28);
    g.box(color, 'head', 0.85, 1.15, 0, 0.42, 0.28, 0.28);
    g.box(DARK, 'head', 1.05, 1.2, 0.1, 0.1, 0.08, 0.06);
    g.box(DARK, 'head', 1.05, 1.2, -0.1, 0.1, 0.08, 0.06);
    g.box(color, 'earL', 0.75, 1.35, 0.14, 0.08, 0.14, 0.06);
    g.box(color, 'earR', 0.75, 1.35, -0.14, 0.08, 0.14, 0.06);
    g.cyl(0xe8d9b8, 'head', 0.72, 1.42, 0.12, 0.03, 0.18, 0.025);
    g.cyl(0xe8d9b8, 'head', 0.72, 1.42, -0.12, 0.03, 0.18, 0.025);
    g.box(0xd8b0a0, 'jaw', 0.98, 1.02, 0, 0.14, 0.08, 0.16);
  }

  // Cauda
  if (horse) {
    g.box(DARK, along('y', [[1.1, 'tail1'], [0.9, 'tail2'], [0.65, 'tail3']]), -0.7, 1.0, 0, 0.08, 0.5, 0.08);
  } else {
    g.box(0x3a2a1a, along('y', [[1.05, 'tail1'], [0.78, 'tail2'], [0.6, 'tail3']]), -0.65, 0.95, 0, 0.06, 0.45, 0.06);
    g.box(0x2a1a10, 'tail3', -0.65, 0.7, 0, 0.1, 0.12, 0.1);
  }

  for (const side of ['L', 'R'] as const) {
    addLeg(g, spec, side, true, color);
    addLeg(g, spec, side, false, color);
  }
  return g.build();
}

export function quadGeometry(species: Species, color: number): THREE.BufferGeometry {
  const key = `${species}:${color}`;
  let geo = cache.get(key);
  if (!geo) {
    geo = build(species, color);
    cache.set(key, geo);
  }
  return geo;
}

let animalMat: THREE.MeshStandardMaterial | null = null;
export function quadMaterial(): THREE.MeshStandardMaterial {
  if (!animalMat) animalMat = pbrMaterial('body');
  return animalMat;
}
