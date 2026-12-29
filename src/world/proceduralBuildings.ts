import { Rng, shade, type Frame, type InstancedBatch } from './InstancedBatch';
import { ageOf, type Surface } from './pbr';

export type BuildingStyle =
  | 'cottage'
  | 'timber'
  | 'townhouse'
  | 'shop'
  | 'brick'
  | 'classic'
  | 'landmark'
  | 'sanctuary';

type RoofKind = 'gable' | 'gableFront' | 'hip' | 'flat';

type StyleDef = {
  walls: number[];
  roofs: number[];
  trims: number[];
  accents: number[];
  roof: RoofKind;
  pitch: number;
  floorH: number;
  winW: number;
  winH: number;
  spacing: number;
  shutters?: boolean;
  flowers?: boolean;
  chimney?: boolean;
  timber?: boolean;
  balcony?: boolean;
  awning?: boolean;
  columns?: boolean;
  bands?: boolean;
  rooftop?: boolean;
  heights: [number, number];
};

const STYLES: Record<BuildingStyle, StyleDef> = {
  cottage: {
    walls: [0xfff1d0, 0xffd9a8, 0xcdeccf, 0xc8e2f5, 0xf6cfc4],
    roofs: [0xe05040, 0xd9783a, 0x4f8a5b, 0x8a5a3c],
    trims: [0xfff8e8, 0x8a5a36],
    accents: [0x3f7d5a, 0x3a6aa0, 0xb8453a, 0x8a5a36],
    roof: 'gable', pitch: 0.42, floorH: 3, winW: 0.9, winH: 0.95, spacing: 2.1,
    shutters: true, flowers: true, chimney: true, heights: [3, 4.4],
  },
  timber: {
    walls: [0xf7ecd2, 0xf2dcb4, 0xe9e2d0],
    roofs: [0x7a4a32, 0x9c4a36, 0x5b6472],
    trims: [0x6e4428, 0x5a3824],
    accents: [0x7a4a2c, 0x3f6a50, 0x8c3a30],
    roof: 'gableFront', pitch: 0.5, floorH: 2.9, winW: 0.8, winH: 1.0, spacing: 1.9,
    timber: true, chimney: true, flowers: true, heights: [3.2, 6.2],
  },
  townhouse: {
    walls: [0xf2c48d, 0xa9cbe0, 0xe7a9a0, 0xc9dca0, 0xd8c3e6, 0xf5dc8c],
    roofs: [0x4a5a78, 0x7a4a50, 0x3f6a64],
    trims: [0xfff8ec],
    accents: [0x2f4a6e, 0x7a2f3a, 0x2f5f4a, 0x5a3a6a],
    roof: 'hip', pitch: 0.3, floorH: 2.8, winW: 0.85, winH: 1.3, spacing: 1.8,
    balcony: true, bands: true, chimney: true, heights: [5.6, 8.6],
  },
  shop: {
    walls: [0xffe0b0, 0xbfe3dc, 0xf7c6c0, 0xd6dcf5],
    roofs: [0x6a6f7a, 0x8a6a58],
    trims: [0xfff8e8],
    accents: [0xd84a3a, 0x2f8a6a, 0x3a6ac0, 0xe0902a, 0x8a4aa0],
    roof: 'flat', pitch: 0, floorH: 3, winW: 1.1, winH: 1.1, spacing: 2.0,
    awning: true, bands: true, rooftop: true, heights: [3.4, 6.4],
  },
  brick: {
    walls: [0xc8664a, 0xb85a48, 0xd08a5a, 0xa86a58],
    roofs: [0x5a5e68, 0x6a6058],
    trims: [0xf0e2c8, 0xd8cbb4],
    accents: [0x2f4a3e, 0x3a3f55, 0x5a3020],
    roof: 'flat', pitch: 0, floorH: 2.9, winW: 0.9, winH: 1.25, spacing: 1.9,
    bands: true, rooftop: true, heights: [5.8, 9],
  },
  classic: {
    walls: [0xf4ecd8, 0xe6dcc6, 0xdfe6ea],
    roofs: [0x3f6a8a, 0x4a7a62, 0x8a5040],
    trims: [0xffffff],
    accents: [0x5a3a22, 0x2f4a6e],
    roof: 'hip', pitch: 0.28, floorH: 3.3, winW: 0.95, winH: 1.6, spacing: 2.1,
    columns: true, bands: true, heights: [3.6, 6.8],
  },
  /** Prédios da história: centro da fachada livre para placas e símbolos. */
  landmark: {
    walls: [0xfff1d0],
    roofs: [0xd8503c],
    trims: [0xa86a3a],
    accents: [0x9a5a30],
    roof: 'gable', pitch: 0.26, floorH: 3.4, winW: 0.95, winH: 1.0, spacing: 2.4,
    shutters: true, chimney: true, heights: [3.2, 4],
  },
  sanctuary: {
    walls: [0xfff6e0],
    roofs: [0xc04838],
    trims: [0xe8d8b8],
    accents: [0x8a5a30],
    roof: 'flat', pitch: 0, floorH: 4.8, winW: 1.0, winH: 2.2, spacing: 2.6,
    columns: true, heights: [4.8, 4.8],
  },
};

export const RANDOM_STYLES: BuildingStyle[] = ['cottage', 'timber', 'townhouse', 'shop', 'brick', 'classic'];

export type BuildingSpec = {
  width: number;
  height: number;
  depth: number;
  style: BuildingStyle;
  wall: number;
  roof: number;
  trim: number;
  accent: number;
  seed: number;
};

export type BuildingOptions = Partial<Omit<BuildingSpec, 'width' | 'height' | 'style'>> & {
  x: number;
  z: number;
  /** Rotação Y; 0 = fachada voltada para +Z. */
  rotY?: number;
  /** Meia-largura livre no centro da fachada (sem janelas). */
  clearCenter?: number;
  noChimney?: boolean;
};

function palette(style: BuildingStyle, rng: Rng) {
  const s = STYLES[style];
  return { wall: rng.pick(s.walls), roof: rng.pick(s.roofs), trim: rng.pick(s.trims), accent: rng.pick(s.accents) };
}

/** Sorteia medidas e estilo garantindo diferença visível em relação ao vizinho. */
export function rollBuilding(
  rng: Rng,
  neighbor: BuildingSpec | null,
  limits: { width?: [number, number]; height?: [number, number]; depth?: [number, number]; styles?: BuildingStyle[] } = {},
): BuildingSpec {
  const [w0, w1] = limits.width ?? [5, 8.5];
  const [h0, h1] = limits.height ?? [3, 8.5];
  const [d0, d1] = limits.depth ?? [5, 6.5];
  const pool = (limits.styles ?? RANDOM_STYLES).filter((s) => STYLES[s].heights[0] <= h1 && STYLES[s].heights[1] >= h0);
  const styles = pool.length ? pool : (limits.styles ?? RANDOM_STYLES);

  let best: BuildingSpec | null = null;
  for (let i = 0; i < 40; i++) {
    const style = rng.pick(styles);
    const [s0, s1] = STYLES[style].heights;
    const lo = Math.max(h0, Math.min(s0, h1));
    const hi = Math.max(lo, Math.min(h1, s1));
    const spec: BuildingSpec = {
      width: rng.range(w0, w1),
      height: rng.range(lo, hi),
      depth: rng.range(d0, d1),
      style,
      ...palette(style, rng),
      seed: rng.int(1, 1e9),
    };
    best = spec;
    if (!neighbor) break;
    const dh = Math.abs(spec.height - neighbor.height);
    const dw = Math.abs(spec.width - neighbor.width);
    const minDh = Math.min(0.9, (h1 - h0) * 0.3);
    const minDw = Math.min(0.8, (w1 - w0) * 0.25);
    if (spec.style !== neighbor.style && spec.wall !== neighbor.wall && dh >= minDh && dw >= minDw) break;
  }
  return best!;
}

const GLASS = [0x7eb8e0, 0x8cc4e8, 0x6aa6d4];

/**
 * Monta um prédio procedural a partir de largura, altura e estilo.
 * Todas as peças vão para o lote instanciado.
 */
export function buildProceduralBuilding(
  batch: InstancedBatch,
  width: number,
  height: number,
  style: BuildingStyle,
  opts: BuildingOptions,
): BuildingSpec {
  const def = STYLES[style];
  const seed = opts.seed ?? Math.floor(Math.abs(opts.x * 73.1 + opts.z * 19.7) * 100) + 7;
  const rng = new Rng(seed);
  const depth = opts.depth ?? Math.max(4.5, Math.min(8, width * 0.8));
  const spec: BuildingSpec = { width, height, depth, style, seed, ...palette(style, rng) };
  if (opts.wall != null) spec.wall = opts.wall;
  if (opts.roof != null) spec.roof = opts.roof;
  if (opts.trim != null) spec.trim = opts.trim;
  if (opts.accent != null) spec.accent = opts.accent;
  const { wall, roof, trim, accent } = spec;

  const f = batch.frame(opts.x, opts.z, opts.rotY ?? 0);
  const floors = Math.max(1, Math.round(height / def.floorH));
  const fh = height / floors;
  const landmark = style === 'landmark' || style === 'sanctuary';

  // Materiais de cada parte do prédio
  const wallS: Surface = style === 'brick' ? 'brick' : 'plaster';
  const masonryTrim = !!(def.columns || def.bands);
  const trimS: Surface = masonryTrim ? 'stone' : 'timber';
  const kinds = new Map<number, Surface>([
    [shade(roof, -0.1), 'roof'], [shade(roof, -0.06), 'roof'], [shade(accent, 0.1), 'timber'],
    [shade(wall, -0.08), wallS], [roof, 'roof'], [accent, 'timber'], [trim, trimS], [wall, wallS],
    [0x8a5a36, 'timber'], [0xffd040, 'metal'], [0x3a3f48, 'metal'], [0xb8b4aa, 'stone'], [0xe09858, 'wood'],
    [0xa8604a, 'brick'], [0x6a5048, 'stone'], [0x5a4a40, 'timber'], [0x9a6a48, 'planks'],
    [0x8a6450, 'brick'], [0x7a5a4a, 'brick'], [0xfff3d6, 'wood'],
  ]);
  for (const g of GLASS) kinds.set(g, 'glass');
  batch.surface = (c) => kinds.get(c) ?? 'foliage';
  batch.age = ageOf((seed % 997) / 997, landmark ? -0.15 : 0.1);

  // Corpo, embasamento e faixas entre andares
  f.box(wall, 0, height / 2, 0, width, height, depth, wallS);
  f.box(shade(wall, -0.18), 0, 0.2, 0, width + 0.12, 0.4, depth + 0.12, 'masonry');
  if (def.bands || def.timber) {
    for (let i = 1; i < floors; i++) f.box(trim, 0, i * fh, 0, width + 0.14, 0.16, depth + 0.14);
  }
  if (def.timber) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      f.box(trim, sx * (width / 2 - 0.05), height / 2, sz * (depth / 2 - 0.05), 0.22, height, 0.22);
    }
    f.box(trim, 0, height - 0.1, 0, width + 0.12, 0.2, depth + 0.12);
  }

  const winH = Math.min(def.winH, fh * 0.55);
  const window = (face: Frame, u: number, v: number, ww: number, wh: number, fancy: boolean) => {
    face.box(trim, u, v, 0.04, ww + 0.18, wh + 0.18, 0.1);
    // Mantém a sequência do sorteio para não alterar o restante do prédio
    const keep = rng.chance(0.18);
    face.box(0x2a2420, u, v, 0.075, ww, wh, 0.05, 'matte');
    face.box(keep ? GLASS[0]! : rng.pick(GLASS), u, v, 0.08, ww, wh, 0.08, 'glass');
    face.box(trim, u, v - wh / 2 - 0.1, 0.12, ww + 0.32, 0.1, 0.26);
    if (!fancy) return;
    face.box(trim, u, v, 0.13, 0.06, wh, 0.04, 'timber');
    face.box(trim, u, v + wh * 0.1, 0.13, ww, 0.06, 0.04, 'timber');
    if (def.shutters) {
      for (const s of [-1, 1]) face.box(accent, u + s * (ww / 2 + 0.24), v, 0.06, 0.28, wh + 0.1, 0.08);
    }
    if (def.flowers && rng.chance(0.6)) {
      face.box(0x8a5a36, u, v - wh / 2 - 0.26, 0.2, ww + 0.1, 0.22, 0.3);
      const bloom = rng.pick([0xe85a6a, 0xffc83a, 0xb06ad0, 0xff8a4a]);
      for (let k = -1; k <= 1; k++) face.put('ball', bloom, u + k * ww * 0.32, v - wh / 2 - 0.1, 0.22, 0.24, 0.2, 0.24);
    }
  };

  const front = f.child(0, depth / 2);
  const doorW = style === 'sanctuary' ? 1.8 : def.columns ? 1.4 : 1.15;
  const doorH = Math.min(fh - 0.5, style === 'sanctuary' ? 2.5 : 2.1);
  const cols = Math.max(2, Math.floor((width - 0.8) / def.spacing));
  const step = (width - 0.8) / cols;
  const doorX = landmark || cols % 2 === 1 || def.columns || rng.chance(0.6) ? 0 : -step / 2 * (rng.chance(0.5) ? 1 : -1);
  const clear = opts.clearCenter ?? doorW / 2 + 0.35;

  // Porta
  front.box(trim, doorX, doorH / 2 + 0.05, 0.05, doorW + 0.3, doorH + 0.1, 0.12);
  front.box(accent, doorX, doorH / 2, 0.1, doorW, doorH, 0.1, 'planks');
  front.box(shade(accent, 0.1), doorX, doorH * 0.68, 0.16, doorW * 0.6, doorH * 0.3, 0.04);
  front.box(0xffd040, doorX + doorW * 0.32, doorH * 0.48, 0.18, 0.1, 0.1, 0.08);
  front.box(0xb8b4aa, doorX, 0.07, 0.3, doorW + 0.5, 0.14, 0.5);
  // Mezuzá
  front.put('box', 0xe09858, doorX + doorW / 2 + 0.1, doorH * 0.78, 0.14, 0.08, 0.32, 0.08, 0, 0, -0.35);

  if (def.columns && style !== 'sanctuary') {
    for (const s of [-1, 1]) front.put('cyl', trim, doorX + s * (doorW / 2 + 0.4), doorH / 2, 0.45, 0.3, doorH, 0.3);
    front.box(trim, doorX, doorH + 0.1, 0.35, doorW + 1.4, 0.22, 0.75);
    front.put('gable', roof, doorX, doorH + 0.2, 0.35, doorW + 1.4, 0.6, 0.7);
  } else if (!def.awning && !landmark) {
    front.box(roof, doorX, doorH + 0.25, 0.3, doorW + 0.6, 0.12, 0.6);
  }

  if (def.awning) {
    const aw = width - 0.6;
    const n = Math.max(4, Math.round(aw / 0.6));
    const sw = aw / n;
    const ay = Math.min(fh - 0.55, 2.55);
    for (let i = 0; i < n; i++) {
      const c = i % 2 ? 0xfff8e8 : accent;
      const u = -aw / 2 + sw * (i + 0.5);
      front.put('box', c, u, ay, 0.5, sw, 0.08, 1.1, 0, 0.3, 0, 'solid', 'canvas');
      front.box(c, u, ay - 0.26, 1.02, sw, 0.2, 0.06, 'canvas');
    }
    front.box(accent, 0, fh - 0.22, 0.1, Math.min(width * 0.6, 3.6), 0.42, 0.14);
    front.box(0xfff3d6, 0, fh - 0.22, 0.18, Math.min(width * 0.6, 3.6) - 0.3, 0.24, 0.04, 'sign');
  }

  // Janelas da fachada
  const keepOut = clear + (def.columns && !landmark ? 0.5 : 0);
  for (let fl = 0; fl < floors; fl++) {
    const v = fl * fh + fh * (fl === 0 ? 0.52 : 0.5);
    const balcony = def.balcony && fl > 0 && rng.chance(0.75);
    const shopWin = !!def.awning && fl === 0;
    const extra = def.shutters ? 0.4 : 0.1;
    let ww = shopWin ? Math.min(step - 0.4, 1.6) : Math.max(0.6, Math.min(def.winW, step - extra * 2 - 0.3));
    let slots: number[] = [];
    for (let c = 0; c < cols; c++) slots.push(-width / 2 + 0.4 + step * (c + 0.5));
    if (fl === 0 || landmark) {
      slots = slots.filter((u) => Math.abs(u - doorX) >= keepOut + ww / 2 + extra);
      if (slots.length < 2) {
        // Redistribui as janelas nos vãos livres ao lado da porta
        slots = [];
        const spans: [number, number][] = [
          [-width / 2 + 0.3, doorX - keepOut],
          [doorX + keepOut, width / 2 - 0.3],
        ];
        for (const [a, b] of spans) {
          const len = b - a;
          if (len < 0.7 + extra * 2) continue;
          ww = Math.min(ww, len - extra * 2);
        }
        for (const [a, b] of spans) {
          const len = b - a;
          if (len < ww + extra * 2 - 0.01) continue;
          const n = Math.max(1, Math.floor(len / (ww + extra * 2 + 0.5)));
          for (let k = 0; k < n; k++) slots.push(a + (len / n) * (k + 0.5));
        }
      }
    }
    for (let c = 0; c < slots.length; c++) {
      const u = slots[c]!;
      const wh = shopWin ? Math.min(1.4, fh * 0.5) : winH;
      window(front, u, shopWin ? 1.35 : v, ww, wh, true);
      if (balcony && (c + fl) % 2 === 0) {
        const by = v - wh / 2 - 0.2;
        front.box(trim, u, by, 0.35, ww + 0.7, 0.12, 0.7);
        front.box(0x3a3f48, u, by + 0.6, 0.68, ww + 0.7, 0.07, 0.07);
        for (let k = 0; k <= 4; k++) front.box(0x3a3f48, u - (ww + 0.6) / 2 + (k * (ww + 0.6)) / 4, by + 0.32, 0.68, 0.05, 0.55, 0.05);
      }
    }
    if (def.timber) {
      for (let c = 1; c < cols; c++) {
        const u = -width / 2 + 0.4 + step * c;
        if (fl === 0 && Math.abs(u - doorX) < clear + 0.1) continue;
        front.box(trim, u, fl * fh + fh / 2, 0.04, 0.14, fh, 0.08);
      }
    }
  }
  // Laterais e fundos
  const sides: [Frame, number, boolean][] = [
    [f.child(width / 2, 0, Math.PI / 2), depth, true],
    [f.child(-width / 2, 0, -Math.PI / 2), depth, true],
    [f.child(0, -depth / 2, Math.PI), width, false],
  ];
  for (const [face, span, fancy] of sides) {
    const n = Math.max(1, Math.floor((span - 1) / (def.spacing + 0.6)));
    for (let fl = 0; fl < floors; fl++) {
      for (let c = 0; c < n; c++) {
        const u = -span / 2 + (span / n) * (c + 0.5);
        window(face, u, fl * fh + fh * 0.52, def.winW, winH, fancy && !def.flowers);
      }
    }
  }

  // Telhado
  let roofH = 0;
  if (def.roof === 'gable' || def.roof === 'gableFront') {
    const alongX = def.roof === 'gable';
    const span = alongX ? depth : width;
    const len = alongX ? width : depth;
    roofH = Math.min(3, span * def.pitch * rng.range(0.85, 1.1));
    const r = f.child(0, 0, alongX ? Math.PI / 2 : 0);
    r.put('gable', wall, 0, height, 0, span, roofH, len);
    const half = span / 2;
    const ang = Math.atan2(roofH, half);
    const slope = Math.hypot(half, roofH) + 0.45;
    for (const s of [-1, 1]) {
      const off = 0.12;
      r.put('box', roof, s * (half / 2 + Math.cos(ang) * 0.15 + Math.sin(ang) * off), height + roofH / 2 - Math.sin(ang) * 0.15 + Math.cos(ang) * off, 0, slope, 0.2, len + 0.6, 0, 0, -s * ang);
    }
    r.box(shade(roof, -0.1), 0, height + roofH + 0.12, 0, 0.3, 0.22, len + 0.65);
    if (!alongX) {
      front.put('cyl', trim, 0, height + roofH * 0.38, 0.05, 0.8, 0.1, 0.8, 0, Math.PI / 2);
      front.put('cyl', GLASS[0]!, 0, height + roofH * 0.38, 0.09, 0.6, 0.1, 0.6, 0, Math.PI / 2);
    } else if (width > 6 && !landmark && rng.chance(0.7)) {
      // Mansarda
      const dz = depth * 0.22;
      const dy = height + roofH * 0.56;
      f.box(wall, 0, (height + dy + 0.55) / 2, dz, 1.4, dy + 0.55 - height, 1.4);
      f.box(GLASS[1]!, 0, dy + 0.1, dz + 0.72, 0.8, 0.65, 0.06);
      f.put('gable', shade(roof, -0.06), 0, dy + 0.55, dz, 1.7, 0.6, 1.6);
    }
  } else if (def.roof === 'hip') {
    roofH = Math.min(2.4, Math.min(width, depth) * def.pitch * rng.range(0.9, 1.2));
    f.box(trim, 0, height + 0.1, 0, width + 0.5, 0.25, depth + 0.5);
    f.put('hip', roof, 0, height + 0.2, 0, width + 0.7, roofH, depth + 0.7);
  } else {
    f.box(trim, 0, height + 0.1, 0, width + 0.35, 0.25, depth + 0.35);
    f.box(roof, 0, height + 0.25, 0, width - 0.1, 0.1, depth - 0.1);
    const par = shade(wall, -0.08);
    for (const s of [-1, 1]) {
      f.box(par, 0, height + 0.45, s * (depth / 2 - 0.1), width, 0.45, 0.22);
      f.box(par, s * (width / 2 - 0.1), height + 0.45, 0, 0.22, 0.45, depth - 0.44);
    }
    if (style === 'brick') f.box(par, 0, height + 0.9, depth / 2 - 0.1, width * 0.4, 0.5, 0.24);
    if (def.rooftop) {
      if (rng.chance(0.5)) {
        const tx = rng.range(-width / 4, width / 4);
        f.box(0x5a4a40, tx, height + 0.6, -0.6, 1.1, 0.6, 1.1);
        f.put('cyl', 0x9a6a48, tx, height + 1.5, -0.6, 1.5, 1.3, 1.5);
        f.put('cone', 0x5a4a40, tx, height + 2.45, -0.6, 1.7, 0.6, 1.7);
      } else {
        // Chaminés de alvenaria
        f.box(0x8a6450, width * 0.2, height + 0.9, -depth * 0.15, 0.9, 1.2, 0.7);
        f.box(0x7a5a4a, -width * 0.22, height + 1.0, -depth * 0.1, 0.8, 1.4, 0.8);
      }
    }
  }

  if (def.chimney && !opts.noChimney) {
    const cx = (rng.chance(0.5) ? 1 : -1) * width * 0.28;
    const cz = -depth * 0.15;
    const top = height + roofH + 0.5;
    f.box(0xa8604a, cx, (height + top) / 2, cz, 0.6, top - height, 0.6);
    f.box(0x6a5048, cx, top, cz, 0.78, 0.16, 0.78);
  }

  batch.surface = 'stone';
  batch.age = undefined;
  return spec;
}
