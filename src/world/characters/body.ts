import * as THREE from 'three';
import type { Look } from './cast';
import type { Surface } from '../pbr';
import { FABRICS, fabricSurface, type ClothSpec, type FabricName } from './cloth';
import { J, SIDES, sign, type BoneName, type Build, type Side } from './skeleton';
import { SkinBuilder, smooth, type Bind, type Ring, type WeightFn, type Weights } from './skinBuilder';

const LINEN = 0xeee6d2;
const GOLD = 0xc9a227;
const LEATHER = 0x4a3020;
const TALLIT = 0xf2ede4;

export function tint(c: number, amt: number): number {
  const col = new THREE.Color(c);
  const hsl = { h: 0, s: 0, l: 0 };
  col.getHSL(hsl, THREE.SRGBColorSpace);
  col.setHSL(hsl.h, hsl.s, Math.min(1, Math.max(0, hsl.l + amt)), THREE.SRGBColorSpace);
  return col.getHex();
}
const mix = (a: number, b: number, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();

export function buildOf(l: Look): Build {
  const girth = l.girth ?? 1;
  return { female: !!l.female, girth, belly: l.belly ?? 0, shoulder: (l.female ? 0.185 : 0.215) + (girth - 1) * 0.12, hip: l.female ? 0.1 : 0.105 };
}

export const hasSkirt = (l: Look) => !!l.female || ((l.garment === 'jacket' || l.garment === 'kapote' || l.garment === 'frock') && (l.hem ?? 1) < 0.9) || l.apron != null;

const torsoW: WeightFn = (_x, y) => {
  const a = smooth(1.0, 1.14, y), b = smooth(1.18, 1.34, y);
  return [['hips', 1 - a], ['spine', a * (1 - b)], ['chest', b]];
};
const neckW: WeightFn = (_x, y) => {
  const a = smooth(1.5, 1.56, y), b = smooth(1.57, 1.64, y);
  return [['chest', 1 - a], ['neck', a * (1 - b)], ['head', b]];
};
const skirtW: WeightFn = (x, y, z) => {
  const down = smooth(1.06, 0.86, y);
  const left = smooth(-0.07, 0.07, x);
  const low = smooth(0.6, 0.44, y);
  const back = smooth(-0.05, -0.2, z) * 0.15;
  const w = down * (1 - back);
  return [['hips', 1 - down], ['skirtBack', down * back],
    ['skirtL', w * left * (1 - low)], ['hemL', w * left * low],
    ['skirtR', w * (1 - left) * (1 - low)], ['hemR', w * (1 - left) * low]];
};
const legW = (s: Side): WeightFn => (_x, y) => {
  const top = smooth(0.9, 1.02, y) * 0.6;
  const k = smooth(0.58, 0.46, y);
  const f = smooth(0.14, 0.07, y);
  return [['hips', top], [`thigh${s}`, (1 - top) * (1 - k)], [`shin${s}`, k * (1 - f)], [`foot${s}`, f]];
};
const armW = (s: Side): WeightFn => (_x, y) => {
  const e = J.shoulder - J.upperArm, w = e - J.forearm;
  const top = smooth(J.shoulder - 0.04, J.shoulder + 0.07, y) * 0.45;
  const k = smooth(e + 0.05, e - 0.05, y);
  const h = smooth(w + 0.03, w - 0.03, y);
  return [[`clavicle${s}`, top], [`upperArm${s}`, (1 - top) * (1 - k)], [`forearm${s}`, k * (1 - h)], [`hand${s}`, h]];
};

type Profile = [number, number, number][]; // y, rx, rz (de cima para baixo)
function sample(p: Profile, y: number): [number, number] {
  if (y >= p[0]![0]) return [p[0]![1], p[0]![2]];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i]!, b = p[i + 1]!;
    if (y <= a[0] && y >= b[0]) {
      const t = (a[0] - y) / (a[0] - b[0]);
      return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    }
  }
  const l = p[p.length - 1]!;
  return [l[1], l[2]];
}

/** Tecidos de cada peça conforme o figurino. */
export function fabricsOf(l: Look): { top: FabricName; sleeve: FabricName; lower: FabricName; apron: FabricName } {
  const formal = l.garment === 'kapote' || l.garment === 'frock';
  switch (l.garment) {
    case 'dress': return { top: 'wool', sleeve: 'wool', lower: 'wool', apron: 'cotton' };
    case 'blouse': return { top: 'worsted', sleeve: 'linen', lower: 'wool', apron: 'cotton' };
    case 'vest': return { top: 'worsted', sleeve: 'linen', lower: 'wool', apron: 'canvas' };
    case 'suspenders': return { top: 'linen', sleeve: 'linen', lower: 'wool', apron: 'canvas' };
    default: {
      const top: FabricName = l.prop === 'torah' ? 'silk' : formal ? (l.garment === 'frock' ? 'worsted' : 'heavyWool') : 'wool';
      return { top, sleeve: top, lower: top, apron: 'canvas' };
    }
  }
}
const fit = (n: FabricName): [number, number] => {
  const f = FABRICS[n];
  return [Math.min(1.2, 220 / f.weight) * (1.2 - f.stiffness * 0.6), f.fold * (0.85 + f.elasticity * 4)];
};

export function buildBody(l: Look, b: Build, child: boolean): { geo: THREE.BufferGeometry; cloth: ClothSpec[] } {
  const g = new SkinBuilder();
  const cloth: ClothSpec[] = [];
  const fab = fabricsOf(l);
  const has = (e: NonNullable<Look['extras']>[number]) => !!l.extras?.includes(e);
  const G = b.girth;
  const use = (s: Surface) => { g.surface = s; };
  const wear = (f: FabricName) => use(fabricSurface(f));
  g.byColor.set(GOLD, 'metal').set(LEATHER, 'leather').set(l.skin, 'skin');
  const shirt = l.shirt ?? LINEN;
  const vest = l.vest ?? tint(l.coat, -0.06);
  const coated = l.garment === 'jacket' || l.garment === 'kapote' || l.garment === 'frock';
  const open = coated && l.vest != null;

  // ——— Tronco ———
  const raw: Profile = b.female
    ? [[1.55, 0.07, 0.065], [1.515, 0.13, 0.09], [1.46, 0.18, 0.11], [1.38, 0.18, 0.13], [1.3, 0.165, 0.125], [1.16, 0.135, 0.105], [1.06, 0.16, 0.12], [0.95, 0.19, 0.135], [0.86, 0.15, 0.1]]
    : [[1.555, 0.075, 0.07], [1.52, 0.14, 0.1], [1.465, 0.21, 0.125], [1.38, 0.21, 0.14], [1.28, 0.195, 0.135], [1.14, 0.175, 0.125], [1.04, 0.18, 0.128], [0.95, 0.185, 0.13], [0.86, 0.14, 0.1]];
  const torso: Profile = raw.map(([y, rx, rz]) => [y, rx * (y > 1.5 ? 1 + (G - 1) * 0.5 : G), rz * G]);
  const bellyAt = (y: number) => b.belly * Math.max(0, 1 - Math.abs(y - 1.15) / 0.22) + (b.female && !child ? 0.018 * Math.max(0, 1 - Math.abs(y - 1.36) / 0.1) : 0);
  const ring = (y: number, pad = 0): Ring => {
    const [rx, rz] = sample(torso, y);
    return { y, rx: rx + pad, rz: rz + pad, front: bellyAt(y) };
  };
  const shell = (ys: number[], pad: number) => ys.map((y) => ring(y, pad));
  /** Ponto na frente do tronco. */
  const fz = (x: number, y: number, pad = 0) => {
    const r = ring(y, pad);
    return (r.rz + (r.front ?? 0)) * Math.sqrt(Math.max(0.05, 1 - (x / r.rx) ** 2));
  };
  const bz = (x: number, y: number, pad = 0) => {
    const r = ring(y, pad);
    return -r.rz * Math.sqrt(Math.max(0.05, 1 - (x / r.rx) ** 2));
  };
  const all = torso.map((t) => t[0]);
  const upper = [1.545, 1.52, 1.49, 1.465, 1.38, 1.3, 1.22, 1.14, 1.06];

  const topColor = b.female ? (l.garment === 'blouse' ? shirt : l.coat) : coated ? l.coat : shirt;
  g.fabric = fit(fab.top);
  wear(fab.top);
  g.loft(shell(all, 0), torsoW, { seg: 16, capBottom: true, color: (i) => (all[i]! <= 1.06 && !b.female ? l.pants : topColor) });

  // Pescoço
  g.fabric = null;
  g.loft([{ y: 1.68, rx: 0.055, rz: 0.058 }, { y: 1.58, rx: 0.055, rz: 0.058 }, { y: 1.5, rx: 0.065, rz: 0.065 }], neckW, { seg: 10, color: l.skin });

  const strip = (c: number, x0: number, x1: number, y0: number, y1: number, pad: number, back = false, bind: Bind = torsoW) => {
    const n = 6;
    for (let i = 0; i < n; i++) {
      const ta = i / n, tb = (i + 1) / n;
      const xa = x0 + (x1 - x0) * ta, xb = x0 + (x1 - x0) * tb, ya = y0 + (y1 - y0) * ta, yb = y0 + (y1 - y0) * tb;
      const f = back ? bz : fz;
      g.rod(c, bind, [xa, ya, f(xa, ya, pad)], [xb, yb, f(xb, yb, pad)], 0.014);
    }
  };
  const buttons = (c: number, x: number, ys: number[], pad: number) => {
    const prev = g.surface;
    use(c === GOLD || has('watch') || l.garment === 'frock' ? 'metal' : 'ceramic');
    for (const y of ys) g.ball(c, torsoW, x, y, fz(x, y, pad) + 0.004, 0.014, 0.014, 0.01);
    use(prev);
  };
  const collar = (c: number) => {
    g.loft([{ y: 1.585, rx: 0.068, rz: 0.07 }, { y: 1.52, rx: 0.085, rz: 0.085 }], torsoW, { seg: 12, color: c });
    for (const k of [-1, 1]) g.box(c, 'chest', k * 0.04, 1.515, 0.085, 0.05, 0.05, 0.015, -0.5, 0, k * 0.6);
  };
  const vNeck = (c: number, depth: number, pad: number, width = 0.55) => {
    const n = 12;
    for (let i = 0; i < n; i++) {
      const w = width * (1 - i / (n + 0.5));
      g.loft(shell([1.55 - ((1.55 - depth) * i) / n, 1.55 - ((1.55 - depth) * (i + 1)) / n], pad), torsoW, { seg: 6, arc: [-w, w], color: c });
    }
  };

  // ——— Pernas e calçados ———
  const shoe = l.shoes ?? 0x221a14;
  for (const s of SIDES) {
    const x = sign(s) * b.hip;
    const w = legW(s);
    const lg = b.female ? 0.85 : 1 + (G - 1) * 0.6;
    const R = (y: number, r: number, dz = 1.05, z = 0): Ring => ({ y, x, z, rx: r * lg, rz: r * lg * dz });
    const legC = b.female ? 0x3a3236 : l.pants;
    const bootTop = l.boots ? 0.4 : 0.16;
    g.fabric = b.female ? null : fit('wool');
    use(b.female ? 'knit' : 'wool');
    // Sob saia longa, só a parte de baixo da perna fica visível
    if (b.female) g.loft([R(0.6, 0.07), R(0.55, 0.07), R(0.52, 0.07), R(0.49, 0.068), R(0.3, 0.062), R(0.16, 0.058)], w, { seg: 10, color: legC });
    else g.loft([R(1.0, 0.085), R(0.92, 0.098), R(0.75, 0.088), R(0.6, 0.074), R(0.55, 0.072), R(0.52, 0.072), R(0.49, 0.07), R(0.45, 0.07),
      ...(l.boots ? [R(bootTop, 0.074)] : [R(0.3, 0.064), R(0.16, 0.06)])], w, { seg: 10, color: legC, capBottom: true });
    g.fabric = null;
    use('leather');
    g.loft(l.boots
      ? [R(bootTop + 0.01, 0.07), R(0.34, 0.068, 1.1, -0.005), R(0.16, 0.054), R(0.11, 0.054), R(0.07, 0.056)]
      : [R(0.18, 0.05), R(0.12, 0.05), R(0.07, 0.052)], w, { seg: 10, color: shoe });
    const foot: BoneName = `foot${s}`;
    const fw = b.female ? 0.85 : 1;
    g.ball(shoe, foot, x, 0.055, 0.06, 0.062 * fw, 0.055, 0.14 * fw);
    g.box(tint(shoe, -0.05), foot, x, 0.012, 0.055, 0.1 * fw, 0.024, 0.22 * fw);
    g.box(tint(shoe, -0.05), foot, x, 0.02, -0.03, 0.08 * fw, 0.04, 0.07);
    use('canvas');
    if (has('patch') && s === 'L') g.box(tint(l.pants, 0.12), `shin${s}`, x + 0.01, 0.47, 0.075, 0.06, 0.07, 0.012);
  }

  // ——— Saia / abas do casaco ———
  const hem = l.hem ?? (b.female ? 0.1 : 0.8);
  const skirtC = l.skirt ?? l.coat;
  const flare = b.female ? 0.37 : 0.3;
  const skirtAt = (y: number, pad = 0): Ring => {
    const top = b.female ? 1.14 : 1.06;
    const [rx0, rz0] = sample(torso, top);
    const t = Math.min(1, Math.max(0, (top - y) / (top - hem)));
    const hipF = smooth(0, 0.3, t);
    const rx = rx0 + 0.012 + (b.female ? 0.07 : 0.035) * hipF + (flare * G - rx0 - 0.07) * t;
    const rz = rz0 + 0.012 + (b.female ? 0.06 : 0.03) * hipF + (flare * 0.9 * G - rz0 - 0.06) * t;
    return { y, rx: rx + pad, rz: rz + pad, front: bellyAt(y) };
  };
  const onRing = (r: Ring, a: number, k = 1): [number, number, number] => {
    const c = Math.cos(a);
    return [Math.sin(a) * r.rx * k, r.y, c * (r.rz + (c > 0 ? (r.front ?? 0) : 0)) * k];
  };
  const skirtCloth = (fabric: FabricName, from: number, to: number, pad: number, gap: number, cols: number, color: number, trim: number, over?: number) => {
    const rows = Math.max(5, Math.round((from - to) / 0.1) + 1);
    const folds = 0.012 + FABRICS[fabric].fold * 0.015;
    cloth.push({
      fabric, cols, rows, closed: gap === 0, bind: skirtW, over,
      // Saias têm anágua por baixo; abas de casaco são forradas
      tune: b.female ? { weight: FABRICS[fabric].weight * (child ? 0.8 : 1.1), shape: 0.06 } : { thickness: FABRICS[fabric].thickness * 1.3, stiffness: Math.min(0.9, FABRICS[fabric].stiffness + 0.08) },
      slack: 0.06 + (from - to) * 0.16,
      at: (u, v) => onRing(skirtAt(from + (to - from) * v, pad), gap + (Math.PI * 2 - gap * 2) * u, 1 + folds * v * (Math.round(u * (gap === 0 ? cols : cols - 1)) % 2 ? 1 : -1)),
      color: (r) => (r === rows - 2 ? trim : color),
    });
    return cloth.length - 1;
  };
  let skirtIdx: number | undefined;
  g.fabric = fit(fab.top);
  wear(fab.top);

  if (b.female) {
    skirtIdx = skirtCloth(fab.lower, 1.14, hem, 0, 0, 24, skirtC, tint(skirtC, -0.08));
    g.loft(shell([1.16, 1.11], 0.022), torsoW, { seg: 16, color: l.accent });
    if (l.garment === 'blouse') {
      g.loft(shell([1.47, 1.38, 1.3, 1.22, 1.14], 0.012), torsoW, { seg: 16, color: vest });
      for (const k of [-1, 1]) strip(vest, k * 0.1, k * 0.1, 1.46, 1.515, 0.005);
      buttons(l.accent, 0, [1.42, 1.34, 1.26, 1.19], 0.014);
    } else {
      buttons(tint(l.coat, 0.2), 0, [1.44, 1.37, 1.3, 1.23], 0.002);
      g.loft(shell([1.55, 1.515, 1.49], 0.012), torsoW, { seg: 14, color: LINEN });
    }
    collar(LINEN);
    if (has('brooch')) g.ball(GOLD, 'chest', 0, 1.49, fz(0, 1.49, 0.02), 0.02);
  } else {
    collar(shirt);
    if (coated) {
      skirtIdx = skirtCloth(fab.lower, 1.07, hem, 0, open ? 0.32 : 0.06, 21, l.coat, tint(l.coat, -0.03));
      if (open) {
        g.loft(shell(upper, 0.008), torsoW, { seg: 8, arc: [-0.5, 0.5], color: vest });
        vNeck(shirt, 1.36, 0.016, 0.4);
        for (const k of [-1, 1]) strip(tint(l.coat, 0.07), k * 0.06, k * 0.1, 1.52, 1.2, 0.012);
        buttons(tint(vest, 0.25), 0, [1.32, 1.24, 1.16], 0.01);
      } else {
        vNeck(shirt, 1.4, 0.01, 0.35);
        for (const k of [-1, 1]) strip(tint(l.coat, 0.08), k * 0.07, k * 0.01, 1.52, 1.38, 0.012);
        buttons(has('goldButtons') ? GOLD : tint(l.coat, 0.15), 0.03, [1.34, 1.25, 1.16], 0.004);
        if (l.garment === 'kapote' && !has('goldButtons')) buttons(tint(l.coat, 0.15), -0.06, [1.34, 1.25, 1.16], 0.004);
      }
    } else if (l.garment === 'vest') {
      g.loft(shell([1.5, 1.47, 1.38, 1.3, 1.22, 1.14, 1.02], 0.012), torsoW, { seg: 16, color: vest, warp: (a, t) => (t === 1 ? -0.04 * Math.max(0, Math.cos(a)) : 0) });
      vNeck(shirt, 1.33, 0.02, 0.5);
      buttons(l.accent, 0, [1.3, 1.22, 1.14, 1.07], 0.014);
    } else {
      for (const k of [-1, 1]) {
        strip(vest, k * 0.11, k * 0.1, 1.52, 1.04, 0.008);
        strip(vest, k * 0.11, k * 0.03, 1.52, 1.04, 0.008, true);
        g.rod(vest, 'chest', [k * 0.11, 1.535, 0.07], [k * 0.11, 1.535, -0.07], 0.014);
      }
      buttons(tint(shirt, -0.25), 0, [1.44, 1.34, 1.24], 0.002);
    }
  }

  g.fabric = null;
  use('leather');
  if (has('belt')) {
    g.loft(shell([1.06, 1.01], 0.02), torsoW, { seg: 16, color: 0x3a2a18 });
    g.box(GOLD, 'hips', 0, 1.035, fz(0, 1.035, 0.024), 0.05, 0.045, 0.015);
  }
  use('silk');
  if (has('gartel')) g.loft(shell([1.1, 1.05], 0.02), torsoW, { seg: 16, color: tint(l.coat, 0.1) });
  if (has('cravat')) {
    g.box(l.accent, 'chest', 0, 1.49, fz(0, 1.49, 0.03), 0.1, 0.035, 0.02);
    g.box(l.accent, 'chest', 0, 1.44, fz(0, 1.44, 0.03), 0.035, 0.08, 0.015);
  }
  if (has('watch')) strip(GOLD, 0, 0.09, 1.2, 1.24, 0.02);
  g.byColor.delete(GOLD);
  use('canvas');
  if (has('tape')) for (const k of [-1, 1]) {
    const end = k > 0 ? 1.18 : 1.26;
    for (let i = 0; i < 8; i++) {
      const y = 1.5 - ((1.5 - end) * (i + 0.5)) / 8;
      g.box(i % 2 ? 0x8a7020 : GOLD, torsoW, k * 0.09, y, fz(k * 0.09, y, 0.03), 0.03, (1.5 - end) / 8 + 0.005, 0.012);
    }
  }
  g.byColor.set(GOLD, 'metal');
  use('leather');
  if (has('satchel')) {
    strip(LEATHER, 0.12, -0.16, 1.5, 1.05, 0.012);
    strip(LEATHER, 0.12, -0.16, 1.5, 1.05, 0.004, true);
    g.box(0x6a4428, 'hips', -0.2, 0.98, -0.17, 0.2, 0.18, 0.09, 0, 0.7);
    g.box(LEATHER, 'hips', -0.23, 1.02, -0.205, 0.21, 0.1, 0.015, 0, 0.7);
  }
  if (has('purse')) {
    const r = skirtAt(0.98);
    g.ball(LEATHER, 'hips', r.rx * 0.75, 0.97, r.rz * 0.8, 0.07, 0.08, 0.05);
    g.ball(GOLD, 'hips', r.rx * 0.75 + 0.02, 0.99, r.rz * 0.8 + 0.045, 0.018);
  }
  use('metal');
  if (has('keys')) for (let i = 0; i < 3; i++) g.box(0x8a8070, 'hips', -0.17 - i * 0.012, 1.03 - (i % 2) * 0.02, 0.12, 0.012, 0.09, 0.012);

  wear(fab.apron);
  if (l.apron != null) {
    const low = b.female ? hem + 0.14 : 0.45;
    const top = b.female ? 1.13 : 1.08, pad = skirtIdx != null ? 0.035 : 0.005, rows = 8;
    const ap = l.apron;
    cloth.push({ fabric: fab.apron, cols: 9, rows, closed: false, bind: skirtW, over: skirtIdx, slack: 0.14,
      tune: b.female ? { weight: 160, stiffness: 0.22 } : { weight: 420, thickness: 1.4 },
      at: (u, v) => onRing(skirtAt(top + (low - top) * v, pad), -0.85 + 1.7 * u),
      color: (r) => (r === rows - 2 && b.female ? tint(ap, -0.08) : ap) });
    if (!b.female) g.loft(shell([1.1, 1.06], 0.025), torsoW, { seg: 16, color: tint(l.apron, -0.1) });
    if (l.bib) {
      g.fabric = fit(fab.top);
      g.loft(shell([1.42, 1.38, 1.3, 1.22, 1.14, 1.08], 0.025), torsoW, { seg: 8, arc: [-0.6, 0.6], color: l.apron });
      g.fabric = null;
      for (const k of [-1, 1]) strip(l.apron, k * 0.1, k * 0.06, 1.42, 1.54, 0.02);
    }
  }
  const cord = (x: number, y: number, z: number, len: number, bind: BoneName | WeightFn, c: number, hangFrom?: number) =>
    cloth.push({ fabric: 'cord', cols: 1, rows: 5, closed: false, cord: true, bind, hangFrom, support: 0.3, slack: len * 0.8, at: (_u, v) => [x, y - len * v, z], color: () => c });
  if (l.tzitzit) for (const s of SIDES) for (const zz of [0.1, -0.1]) for (let i = 0; i < 2; i++) {
    cord(sign(s) * (0.215 * G), 1.02, zz + i * 0.025, 0.24, `skirt${s}`, 0xf4f0e6);
  }

  // ——— Xales ———
  const drape = (c: number, stripe: number | null, low: number, gap: number, shawl: boolean) => {
    const ys = [1.56, 1.53, 1.49, 1.44, 1.36, 1.28, 1.2, 1.14, 1.1, 1.07, low];
    const rs: Ring[] = ys.map((y, i) => {
      const [rx, rz] = sample(torso, Math.max(y, 1.3));
      const pad = i === 0 ? 0.015 : 0.035 + i * 0.002;
      const over = [0.09, 0.18, b.shoulder + 0.075, b.shoulder + 0.095, b.shoulder + 0.09, rx + pad + 0.03][i];
      return { y: y + (i < 3 ? 0.012 : 0), rx: over ?? rx + pad + 0.01, rz: rz + pad + 0.02, front: bellyAt(y) };
    });
    const w: WeightFn = (x, y, z) => {
      if (y <= 1.3) return torsoW(x, y, z);
      const a = smooth(b.shoulder - 0.06, b.shoulder + 0.06, Math.abs(x)) * 0.55;
      return [['chest', 1 - a], [x > 0 ? 'upperArmL' : 'upperArmR', a]];
    };
    const arc: [number, number] = [gap, Math.PI * 2 - gap];
    const warp = (a: number, t: number) => (shawl ? t * 0.3 * (0.5 + 0.5 * Math.cos(a)) : 0);
    // Pala presa aos ombros; o restante cai livre
    use(shawl ? 'knit' : 'wool');
    g.loft(rs.slice(0, 5).map((r, i) => (i === 4 ? { ...r, rx: r.rx - 0.012, rz: r.rz - 0.012 } : r)), w, { seg: 18, arc, warp: (a, t) => warp(a, t * 0.4), color: c });
    const rows = 8;
    const point = (a: number, v: number): [number, number, number] => {
      const i = 3 + Math.round(v * (rows - 1));
      const p = onRing(rs[i]!, a);
      p[1] += warp(a, i / 10);
      return p;
    };
    const host = cloth.length;
    cloth.push({ fabric: shawl ? 'knit' : 'wool', cols: 19, rows, closed: false, bind: w, slack: 0.08,
      tune: shawl ? { weight: 300, shape: 0.05 } : { weight: 340, thickness: 1.3, stiffness: 0.4, shape: 0.06 },
      at: (u, v) => point(gap + (arc[1] - gap) * u, v),
      color: (r) => (stripe != null && (r === 4 || r === 6) ? stripe : shawl && r === 6 ? tint(c, -0.1) : c) });
    if (stripe != null) for (const k of [-1, 1]) for (const a of [gap + 0.05, Math.PI - 0.6]) {
      const r = rs[rs.length - 1]!;
      cord(k * Math.sin(a) * r.rx, low, Math.cos(a) * r.rz, 0.16, 'spine', c, host);
    }
  };
  if (l.tallit != null) drape(TALLIT, l.tallit, 1.02, 0.45, false);
  if (l.shawl != null) drape(l.shawl, null, 1.08, 0.25, true);
  if (l.scarf != null) {
    use('knit');
    g.loft([{ y: 1.59, rx: 0.08, rz: 0.08 }, { y: 1.55, rx: 0.11, rz: 0.11 }, { y: 1.5, rx: 0.1, rz: 0.1 }], 'chest', { seg: 12, color: l.scarf });
    const sc = l.scarf;
    cloth.push({ fabric: 'knit', cols: 3, rows: 6, closed: false, bind: torsoW, slack: 0.1, support: 0.4, tune: { weight: 280, thickness: 4 },
      at: (u, v) => { const x = 0.04 + u * 0.065, y = 1.52 - v * 0.26; return [x, y, Math.max(fz(x, y, 0.045), v === 0 ? 0.1 : 0) + v * 0.01]; },
      color: (r) => (r === 4 ? tint(sc, -0.1) : sc) });
  }

  // ——— Braços e mãos ———
  const sleeve = b.female ? topColor : coated ? l.coat : shirt;
  for (const s of SIDES) {
    const k = sign(s), x = k * b.shoulder;
    const w = armW(s);
    const e = J.shoulder - J.upperArm, wr = e - J.forearm;
    const th = (b.female ? 0.85 : 1) * (1 + (G - 1) * 0.5);
    const R = (y: number, r: number): Ring => ({ y, x, rx: r * th, rz: r * th * 1.05 });
    const puff = b.female && l.garment === 'dress' ? 1.2 : 1;
    const cuff = l.rolled ? e - 0.06 : wr + 0.03;
    g.fabric = fit(fab.sleeve);
    wear(fab.sleeve);
    g.loft([R(J.shoulder + 0.055, 0.02), R(J.shoulder + 0.04, 0.048), R(J.shoulder + 0.01, 0.066 * puff), R(J.shoulder - 0.08, 0.064 * puff), R(e + 0.1, 0.056),
      R(e + 0.04, 0.053), R(e, 0.052), R(e - 0.04, 0.051), ...(l.rolled ? [R(cuff, 0.056)] : [R(wr + 0.12, 0.048), R(cuff, 0.045)])],
      w, { seg: 10, capBottom: true, color: (i) => (i < 3 && l.tallit != null ? TALLIT : i < 3 && l.shawl != null ? l.shawl : sleeve) });
    g.fabric = null;
    if (l.rolled) g.loft([R(cuff + 0.01, 0.043), R(wr + 0.02, 0.034), R(wr - 0.01, 0.033)], w, { seg: 8, color: l.skin });
    else {
      if (coated || b.female) use('linen');
      g.loft([R(cuff + 0.025, 0.049), R(cuff - 0.005, 0.048)], w, { seg: 10, color: coated ? shirt : b.female ? LINEN : tint(sleeve, -0.08) });
      g.loft([R(cuff, 0.034), R(wr - 0.01, 0.033)], w, { seg: 8, color: l.skin });
    }
    const hand: BoneName = `hand${s}`;
    const hs = b.female ? 0.9 : 1;
    g.ball(l.skin, hand, x, wr - 0.055, 0, 0.026 * hs, 0.06 * hs, 0.046 * hs);
    g.ball(l.skin, hand, x - k * 0.006, wr - 0.115, 0.004, 0.022 * hs, 0.045 * hs, 0.04 * hs, 0, 0, -k * 0.2);
    g.ball(l.skin, hand, x - k * 0.012, wr - 0.06, 0.048, 0.016, 0.036, 0.016, -0.4);
  }

  // ——— Cabeça ———
  const F = J.face;
  // Cabeça levemente ampliada para o rosto continuar legível de longe
  const sc = child ? 1.25 : 1.1;
  {
    g.xform = new THREE.Matrix4().makeTranslation(0, J.head, 0).multiply(new THREE.Matrix4().makeScale(sc, sc, sc)).multiply(new THREE.Matrix4().makeTranslation(0, -J.head, 0));
  }
  const jaw = b.female ? 0.9 : 1 + (G - 1) * 0.6;
  const H = (dy: number, rx: number, rz: number, z = 0): Ring => ({ y: F + dy, rx, rz, z });
  g.loft([H(0.185, 0.02, 0.02), H(0.17, 0.08, 0.085), H(0.13, 0.125, 0.135), H(0.07, 0.145, 0.155), H(0.0, 0.145, 0.155), H(-0.06, 0.135 * jaw, 0.148, 0.005),
    H(-0.12, 0.11 * jaw, 0.125, 0.015), H(-0.16, 0.07 * jaw, 0.085, 0.03), H(-0.175, 0.02, 0.03, 0.035)], 'head', { seg: 18, color: l.skin, square: 0.85 });
  const skinD = tint(l.skin, -0.06);
  g.byColor.set(skinD, 'skin').set(mix(l.skin, 0xd87868, 0.25), 'skin').set(l.lip, 'skin')
    .set(0xf5f0e8, 'eye').set(l.iris, 'eye').set(0x140e0c, 'eye').set(0x6a5a40, 'metal');
  use('hair');
  for (const s of SIDES) {
    const k = sign(s);
    g.ball(skinD, 'head', k * 0.145, F - 0.01, -0.005, 0.022, 0.04, 0.028);
    g.ball(0xf5f0e8, 'eyes', k * 0.056, F + 0.012, 0.146, 0.027, 0.02, 0.012);
    g.ball(l.iris, 'eyes', k * 0.055, F + 0.012, 0.155, 0.016, 0.018, 0.008);
    g.ball(0x140e0c, 'eyes', k * 0.055, F + 0.012, 0.161, 0.008, 0.01, 0.005);
    g.box(tint(l.hair, l.stern ? -0.05 : 0), `brow${s}`, k * 0.058, F + 0.055 - (l.stern ?? 0) * 0.01, 0.153, 0.058, b.female ? 0.011 : 0.017, 0.016, 0, k * 0.25);
    g.ball(mix(l.skin, 0xd87868, 0.25), 'head', k * 0.085, F - 0.045, 0.128, 0.025, 0.018, 0.012, 0, k * 0.5);
    if (has('glasses')) {
      g.geo(new THREE.TorusGeometry(0.03, 0.005, 4, 12), 0x6a5a40, 'head', k * 0.056, F + 0.01, 0.168);
      if (k > 0) g.box(0x6a5a40, 'head', 0, F + 0.015, 0.17, 0.05, 0.007, 0.007);
    }
  }
  g.ball(skinD, 'head', 0, F - 0.025, 0.16, 0.02, b.female ? 0.03 : 0.038, 0.028, -0.15);
  g.ball(l.lip, 'mouth', 0, F - 0.085, 0.15, 0.032, 0.009, 0.012);

  // Barba
  const bc = l.beardColor ?? l.hair;
  if (l.beard) {
    for (const k of [-1, 1]) g.ball(bc, 'head', k * 0.035, F - 0.062, 0.158, 0.042, 0.016, 0.02, 0, 0, -k * 0.25);
    const len = l.beard === 'short' ? 0.06 : l.beard === 'full' ? 0.17 : 0.32;
    const bw: WeightFn = (_x, y): Weights => { const t = smooth(F - 0.2, F - 0.5, y) * 0.6; return [['head', 1 - t], ['chest', t]]; };
    const vol = l.beard === 'short' ? 0.008 : 0.02;
    g.loft([H(-0.02, 0.15, 0.158), H(-0.07, 0.14 * jaw + vol, 0.152 + vol, 0.005), H(-0.12, 0.118 * jaw + vol, 0.135 + vol, 0.02), H(-0.16, 0.09 + vol, 0.1 + vol, 0.05),
      H(-0.16 - len * 0.5, 0.075 + vol, 0.07, 0.1 + len * 0.2), H(-0.16 - len, 0.025, 0.025, 0.12 + len * 0.3)], bw,
      { seg: 14, arc: [-1.75, 1.75], color: bc, warp: (a, t) => (t < 0.3 ? -0.085 * (1 - t / 0.3) * Math.max(0, 1 - Math.abs(a) / 1.1) : 0) });
  }
  if (l.payot) for (const k of [-1, 1]) {
    const n = Math.round(l.payot / 0.03);
    for (let i = 0; i < n; i++) g.ball(l.hair, 'head', k * (0.15 + (i % 2) * 0.008), F + 0.06 - i * 0.028, 0.06 + (i % 2 ? 0.008 : -0.004), 0.02, 0.022, 0.02);
  }

  // Cabelo e cobertura
  const hc = l.headColor;
  const headS: Surface = ({ kasket: 'wool', kippah: 'silk', mitznefet: 'silk', brim: 'heavyWool', tichel: 'cotton', kerchief: 'linen' } as Record<string, Surface>)[l.head] ?? 'wool';
  g.byColor.set(l.hair, 'hair');
  use(headS);
  const hairCap = () => g.dome(l.hair, 'head', 0, F + 0.03, -0.015, 0.158, 0.17, 0.168, 0.62, -0.55);
  switch (l.head) {
    case 'kasket':
      hairCap();
      g.loft([H(0.25, 0.03, 0.03, 0.02), H(0.235, 0.13, 0.14, 0.03), H(0.19, 0.185, 0.2, 0.035), H(0.14, 0.16, 0.172, 0.01), H(0.1, 0.158, 0.17, 0.005)], 'head',
        { seg: 16, color: (i) => (i === 3 ? tint(hc, -0.06) : hc) });
      g.cyl(tint(hc, -0.08), 'head', 0, F + 0.105, 0.17, 0.12, 0.018, 0.09, 0.15);
      break;
    case 'kippah':
      hairCap();
      g.dome(hc, 'head', 0, F + 0.07, -0.03, 0.155, 0.15, 0.165, 0.36, -0.25);
      break;
    case 'mitznefet':
      hairCap();
      g.loft([H(0.32, 0.03, 0.03), H(0.3, 0.09, 0.09), H(0.23, 0.135, 0.14), H(0.11, 0.15, 0.16)], 'head', { seg: 12, color: hc });
      break;
    case 'brim':
      hairCap();
      g.cyl(hc, 'head', 0, F + 0.11, 0, 0.27, 0.025);
      g.loft([H(0.31, 0.01, 0.01), H(0.305, 0.13, 0.14), H(0.28, 0.155, 0.165), H(0.16, 0.16, 0.17), H(0.11, 0.162, 0.172)], 'head', { seg: 16, color: (i) => (i === 3 ? 0x34343a : hc) });
      break;
    case 'tichel':
    case 'kerchief': {
      const full = l.head === 'tichel';
      const tilt = full ? -0.6 : -0.55, cover = full ? 0.56 : 0.46;
      if (!full) hairCap();
      else for (const k of [-1, 1]) g.ball(l.hair, 'head', k * 0.125, F + 0.0, 0.06, 0.03, 0.05, 0.035);
      g.dome(hc, 'head', 0, F + 0.03, -0.015, 0.175, 0.185, 0.188, cover, tilt);
      const th = Math.PI * cover, rr = Math.sin(th);
      const edge = new THREE.Vector3(0, Math.cos(th) * 0.185, 0).applyAxisAngle(new THREE.Vector3(1, 0, 0), tilt);
      g.geo(new THREE.TorusGeometry(0.172 * rr, 0.02, 6, 24), l.band ?? l.accent, 'head', 0, F + 0.03 + edge.y, -0.015 + edge.z, 1, 1.07, 1, Math.PI / 2 + tilt);
      g.ball(hc, 'head', 0, F - 0.04, -0.18, 0.05);
      const tail = full ? 0.2 : 0.13;
      cloth.push({ fabric: full ? 'cotton' : 'linen', cols: 5, rows: 5, closed: false, bind: 'head', slack: 0.1, support: 0.4, tune: { weight: full ? 130 : 150, shape: 0.03 },
        at: (u, v) => {
          const half = 0.05 + Math.sin(v * Math.PI * 0.8) * 0.04;
          return [((0.5 - u) * 2 * half) * sc, J.head + (F - 0.03 - v * tail - J.head) * sc, (-0.2 - v * 0.03 - (Math.round(u * 4) % 2) * 0.012) * sc];
        },
        color: (r) => (r === 3 ? (l.band ?? l.accent) : hc) });
      if (has('flowers')) for (let i = 0; i < 9; i++) {
        const a = i * 2.4, el = 0.5 + (i % 3) * 0.3;
        const p = new THREE.Vector3(Math.cos(a) * Math.cos(el) * 0.175, Math.sin(el) * 0.185, Math.sin(a) * Math.cos(el) * 0.188).applyAxisAngle(new THREE.Vector3(1, 0, 0), tilt);
        g.ball(i % 2 ? 0xfff0c0 : 0xf8f8f0, 'head', p.x, F + 0.03 + p.y, -0.015 + p.z, 0.018);
      }
      if (has('braid')) {
        for (let i = 0; i < 7; i++) g.ball(l.hair, i < 3 ? 'head' : 'chest', (i % 2 ? 0.01 : -0.01), F - 0.1 - i * 0.05, -0.17 - Math.min(i, 3) * 0.0, 0.04 - i * 0.002, 0.04, 0.035);
        g.ball(l.accent, 'chest', 0, F - 0.43, -0.17, 0.03, 0.02, 0.03);
      }
      break;
    }
  }
  g.xform = null;
  g.byColor.clear();
  g.byColor.set(GOLD, 'metal');
  const props: [Surface, ...number[]][] = [
    ['heavyWool', 0x1a2a6a], ['wool', 0x7a3a3a], ['wood', 0xc4a882, 0x8a6a40, 0x6a4e2c],
    ['leather', 0x5a2a20, 0x3a2418, 0x2a1a10], ['paper', 0xf5f0e6, 0xf0e8d8],
    ['produce', 0xc45c3a, 0xd8a030], ['ceramic', 0xf0e6d0, 0xd8ccb0], ['matte', 0xc88a40],
  ];
  for (const [s, ...cs] of props) for (const c of cs) g.byColor.set(c, s);

  // ——— Objetos ———
  // Livro ou carta de cena, preso ao peito
  const pz = 0.36 + (G - 1) * 0.16 + b.belly;
  if (l.prop === 'torah') {
    const y = 1.08, z = pz + 0.06, B: BoneName = 'propChest';
    g.box(0x1a2a6a, B, 0, y, z, 0.4, 0.62, 0.22);
    g.box(GOLD, B, 0, y + 0.24, z, 0.42, 0.05, 0.24);
    g.box(GOLD, B, 0, y - 0.22, z, 0.42, 0.04, 0.24);
    for (const r of [0, Math.PI]) g.geo(new THREE.TorusGeometry(0.09, 0.012, 3, 3), GOLD, B, 0, y, z + 0.115, 1, 1, 1, 0, 0, Math.PI / 2 + r);
    for (const k of [-1, 1]) {
      g.cyl(0xc4a882, B, k * 0.12, y, z, 0.035, 0.86);
      g.cyl(GOLD, B, k * 0.12, y + 0.45, z, 0.055, 0.08);
      g.cyl(GOLD, B, k * 0.12, y - 0.45, z, 0.05, 0.07);
    }
  } else {
    const B: BoneName = 'propChest', y = 1.2, z = pz + 0.02;
    for (const k of [-1, 1]) {
      g.box(0x5a2a20, B, k * 0.07, y, z, 0.14, 0.015, 0.19, -0.6, 0, k * 0.2);
      g.box(0xf5f0e6, B, k * 0.065, y + 0.014, z - 0.01, 0.125, 0.015, 0.17, -0.6, 0, k * 0.2);
    }
  }

  if (l.prop && l.prop !== 'none' && l.prop !== 'torah') {
    const s = l.propSide ?? 'L', k = sign(s);
    const B: BoneName = `prop${s}`;
    // Modelado com o antebraço na horizontal: no espaço de repouso, "frente" = −Y e "cima" = +Z.
    const ox = k * b.shoulder, oy = J.shoulder - J.upperArm - J.forearm - 0.08, oz = 0.02;
    const P = (dx: number, up: number, fw: number): [number, number, number] => [ox + k * dx, oy - fw, oz + up];
    const bx = (c: number, dx: number, up: number, fw: number, w: number, h: number, d: number) => g.box(c, B, ...P(dx, up, fw), w, d, h);
    const bl = (c: number, dx: number, up: number, fw: number, w: number, h = w, d = w) => g.ball(c, B, ...P(dx, up, fw), w, d, h);
    switch (l.prop) {
      case 'basket':
      case 'jug':
        bx(0x8a6a40, 0.04, -0.02, -0.04, 0.26, 0.16, 0.32);
        bx(0x6a4e2c, 0.04, 0.06, -0.04, 0.28, 0.03, 0.34);
        if (l.prop === 'basket') for (let i = 0; i < 6; i++) bl(i % 3 ? 0xc45c3a : 0xd8a030, 0.0 + (i % 2) * 0.09, 0.09, -0.14 + Math.floor(i / 2) * 0.1, 0.055);
        else { bl(0xf0e6d0, 0.04, 0.12, -0.04, 0.08, 0.1, 0.08); bl(0xd8ccb0, 0.04, 0.23, -0.04, 0.05, 0.03, 0.05); }
        break;
      case 'crate':
        bx(0x8a6a40, 0.0, 0.06, -0.06, 0.3, 0.22, 0.38);
        for (const u of [0.0, 0.12]) bx(0x6a4e2c, 0.0, u, -0.06, 0.31, 0.03, 0.39);
        for (let i = 0; i < 3; i++) bl(0xc88a40, 0, 0.18, -0.17 + i * 0.11, 0.1, 0.05, 0.06);
        break;
      case 'cloth':
        bx(0x7a3a3a, 0, 0.06, -0.1, 0.24, 0.06, 0.3);
        bx(0x7a3a3a, 0.1, -0.08, -0.1, 0.03, 0.28, 0.3);
        bx(GOLD, 0.1, -0.2, -0.1, 0.035, 0.03, 0.305);
        break;
      case 'book':
        bx(0x5a2a20, -0.03, 0.06, -0.08, 0.06, 0.26, 0.2);
        bx(0xf0e8d8, -0.03, 0.06, -0.075, 0.045, 0.265, 0.2);
        break;
      case 'medbag':
        // Pendurada na mão com o braço estendido
        g.box(0x3a2418, B, ox + k * 0.03, oy - 0.16, oz, 0.14, 0.2, 0.34);
        g.box(0x2a1a10, B, ox + k * 0.03, oy - 0.03, oz, 0.03, 0.06, 0.14);
        g.box(GOLD, B, ox + k * 0.105, oy - 0.1, oz, 0.01, 0.03, 0.05);
        break;
    }
  }
  return { geo: g.build(), cloth };
}
