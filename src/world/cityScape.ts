import * as THREE from 'three';
import { cobblePath } from './cobblestone';
import { isOnWingRoad } from './wings';
import { InstancedBatch, Rng, shade } from './InstancedBatch';
import { addParkedCart, skipParkedCart, CART_LENGTH, CART_WIDTH, CartTraffic } from './horseCarts';
import { buildProceduralBuilding, rollBuilding, type BuildingSpec, type BuildingStyle } from './proceduralBuildings';

export type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };

/** Rua alinhada a um eixo. `at` é a coordenada fixa; `from`/`to` o trecho. */
type Road = { axis: 'x' | 'z'; at: number; from: number; to: number; half: number; walk: number };

const ROADS: Road[] = [
  { axis: 'x', at: 0, from: -62, to: 66, half: 2.9, walk: 1.5 },
  { axis: 'z', at: 0, from: -20.2, to: 25.2, half: 2.9, walk: 1.5 },
  { axis: 'z', at: 56, from: -31.2, to: 0, half: 2.7, walk: 1.4 },
  // Avenida norte e ligação leste
  { axis: 'x', at: 59.5, from: -110, to: 110, half: 3, walk: 1.4 },
  { axis: 'z', at: 46, from: 0, to: 59.5, half: 2.9, walk: 1.5 },
  { axis: 'z', at: -46, from: 0, to: 59.5, half: 2.9, walk: 1.5 },
];

const ROAD_Y = 0.04;
const WALK_H = 0.1;
const FLAGSTONES = [0xb4a890, 0xaca088, 0xbcb09a, 0xa69a84, 0xb0a48c];
/** A pedra da avenida norte termina na borda do shtetl; o restante vira terra. */
const VILLAGE_PAVE = 63;

function pavedSpan(r: Road): [number, number] {
  if (r.axis === 'x' && r.at === 59.5) return [Math.max(r.from, -VILLAGE_PAVE), Math.min(r.to, VILLAGE_PAVE)];
  return [r.from, r.to];
}
const LEAVES = [0x5a7a3a, 0x4c6e3a, 0x6a8440, 0x44663e, 0x76883e];

export interface CityHost {
  isBlocked(x: number, z: number, r: number): boolean;
  addBox(x: number, z: number, w: number, d: number): void;
  addCircle(x: number, z: number, r: number): void;
  /** True se o ponto fica sobre a rota de algum morador. */
  onRoute(x: number, z: number, r: number): boolean;
}

function roadRect(r: Road, pad: number): Rect {
  const h = r.half + pad;
  return r.axis === 'x'
    ? { minX: r.from, maxX: r.to, minZ: r.at - h, maxZ: r.at + h }
    : { minX: r.at - h, maxX: r.at + h, minZ: r.from, maxZ: r.to };
}
const inRect = (x: number, z: number, r: Rect, pad = 0) =>
  x > r.minX - pad && x < r.maxX + pad && z > r.minZ - pad && z < r.maxZ + pad;
const overlaps = (a: Rect, b: Rect, pad = 0) =>
  a.minX < b.maxX + pad && a.maxX > b.minX - pad && a.minZ < b.maxZ + pad && a.maxZ > b.minZ - pad;
const rectOf = (x: number, z: number, w: number, d: number): Rect => ({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
const along = (r: Road, t: number, o: number): [number, number] => (r.axis === 'x' ? [t, r.at + o] : [r.at + o, t]);

/** Áreas que precisam ficar livres (mercado, pasto, lago, acessos). */
const RESERVED: Rect[] = [
  rectOf(0, 36, 16, 12), // mercado
  rectOf(0, 33.5, 58, 6), // rua do mercado
  rectOf(36, -17.7, 24, 18), // pasto
  rectOf(-6, -41, 22, 19), // lago e vacas
  rectOf(-46, -6, 9, 7), // acesso da escola
  rectOf(52, -31, 16, 11), // acesso da biblioteca
  rectOf(0, -16, 14, 8), // frente da hospedaria
  rectOf(11, -14, 8, 7), // poço
  rectOf(-20, -7, 8, 6), // acesso da sinagoga
  rectOf(-20, 14, 12, 6), // frente da padaria
  rectOf(20, 14, 12, 6), // frente da casa da Tsipe
  rectOf(-30, 24, 8, 6),
  rectOf(30, 24, 8, 6),
];

export function isOnRoad(x: number, z: number, pad = 0): boolean {
  return ROADS.some((r) => inRect(x, z, roadRect(r, r.walk), pad));
}

export function roadRects(): Rect[] {
  return ROADS.map((r) => roadRect(r, r.walk));
}

export class CityScape {
  readonly batch = new InstancedBatch();
  readonly rng = new Rng(20261229);
  private readonly placed: { x: number; z: number; spec: BuildingSpec }[] = [];
  private readonly props: { x: number; z: number; r: number }[] = [];
  private readonly cartRng = new Rng(1890);
  private traffic: CartTraffic | null = null;

  constructor(private readonly host: CityHost) {}

  /** Registra um prédio já existente como vizinho para o sorteio. */
  remember(x: number, z: number, spec: BuildingSpec): void {
    this.placed.push({ x, z, spec });
  }

  nearest(x: number, z: number): BuildingSpec | null {
    let best: BuildingSpec | null = null;
    let bd = Infinity;
    for (const p of this.placed) {
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < bd) { bd = d; best = p.spec; }
    }
    return best;
  }

  private free(x: number, z: number, r: number): boolean {
    if (this.host.isBlocked(x, z, r) || this.host.onRoute(x, z, r)) return false;
    return !this.props.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + r);
  }

  private rectFree(rc: Rect, pad: number): boolean {
    if (RESERVED.some((r) => overlaps(rc, r, 0.5))) return false;
    if (roadRects().some((r) => overlaps(rc, r, 0.8))) return false;
    const nx = Math.ceil((rc.maxX - rc.minX) / 1.5);
    const nz = Math.ceil((rc.maxZ - rc.minZ) / 1.5);
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      const x = rc.minX + ((rc.maxX - rc.minX) * i) / nx;
      const z = rc.minZ + ((rc.maxZ - rc.minZ) * j) / nz;
      if (this.host.isBlocked(x, z, pad)) return false;
    }
    return true;
  }

  // ——— Prédios ———

  /** Fileira de prédios com a fachada alinhada em `front`. */
  private row(
    from: number, to: number, front: number,
    limits: { width?: [number, number]; height?: [number, number]; depth?: [number, number]; styles?: BuildingStyle[] },
    outside = false,
    pad = 2.2,
  ): void {
    let x = from;
    while (x < to - (limits.width?.[0] ?? 5)) {
      const spec = rollBuilding(this.rng, this.nearest(x + 3, front - 3), limits);
      if (x + spec.width > to) break;
      const cx = x + spec.width / 2;
      const cz = front - spec.depth / 2;
      if (!outside && !this.rectFree(rectOf(cx, cz, spec.width, spec.depth), pad)) {
        x += 1;
        continue;
      }
      buildProceduralBuilding(this.batch, spec.width, spec.height, spec.style, { ...spec, x: cx, z: cz });
      this.remember(cx, cz, spec);
      if (!outside) this.host.addBox(cx, cz, spec.width + 0.5, spec.depth + 0.5);
      x += spec.width + (outside ? this.rng.range(1.2, 2.5) : this.rng.range(3, 4.2));
    }
  }

  private buildRows(): void {
    const low: BuildingStyle[] = ['cottage', 'shop', 'classic'];
    // Lado de trás da rua principal (fachadas de frente para a câmera)
    this.row(-62, -54, -7, { width: [5.5, 7.5], height: [3.2, 6.5] });
    this.row(-38, -28, -7.5, { width: [5.5, 7], height: [3.4, 6.6] });
    this.row(15.5, 29, -5.6, { width: [5, 6.5], height: [3, 4.2], depth: [4, 4.4], styles: low }, false, 1.5);
    // Lado da câmera: prédios baixos para não esconder a rua
    this.row(-62, -51.5, 14, { width: [5, 7], height: [3, 4.2], depth: [4.5, 5.5], styles: low });
    this.row(-41, -29, 14, { width: [5, 7], height: [3, 4.2], depth: [4.5, 5.5], styles: low });
    this.row(27, 41, 14, { width: [5, 6.5], height: [3, 4.2], depth: [4.5, 5.5], styles: low });
    this.row(51.5, 63, 14, { width: [5, 7], height: [3, 4.2], depth: [4.5, 5.5], styles: low });
    // Miolo
    this.row(-62, -51.5, 28, { width: [5, 7.5], height: [3.2, 7] });
    this.row(51.5, 63, 28, { width: [5, 7.5], height: [3.2, 7] });
    this.row(-40, -24, 24, { width: [5, 6], height: [3, 5], depth: [4, 4.5] });
    this.row(-62, -51.5, 41, { width: [5, 7.5], height: [3.2, 7] });
    this.row(51.5, 63, 41, { width: [5, 7.5], height: [3.2, 7] });
    // Avenida norte
    for (const [a, b] of [[-62, -51.5], [-40.5, 40.5], [51.5, 63]] as const) {
      this.row(a, b, 54, { width: [5.5, 9], height: [3.4, 9], depth: [5, 6] }, false, 2.4);
    }
    // Fundo sul
    this.row(-60, -18, -30, { width: [5.5, 8.5], height: [3.4, 8] });
    this.row(5, 17, -23, { width: [5, 6.5], height: [3.2, 6] });
    this.row(-60, -18, -46, { width: [5.5, 9], height: [4, 9] });
    this.row(6, 42, -46, { width: [5.5, 9], height: [4, 9] });
    // Horizonte fora da área jogável
    this.row(-90, 90, -70, { width: [7, 11], height: [6, 14], depth: [7, 9], styles: ['townhouse', 'brick', 'shop', 'classic'] }, true);
  }

  // ——— Ruas ———

  private strip(r: Road, t: number, o: number, len: number, wid: number, y: number, h: number, color: number): void {
    const [x, z] = along(r, t, o);
    if (r.axis === 'x') this.batch.add('box', color, x, y, z, len, h, wid, 0, 0, 0, 'flat');
    else this.batch.add('box', color, x, y, z, wid, h, len, 0, 0, 0, 'flat');
  }

  private crossings(r: Road): number[] {
    return ROADS.filter((o) => o.axis !== r.axis && o.at >= r.from - 0.1 && o.at <= r.to + 0.1 && r.at >= o.from - 0.1 && r.at <= o.to + 0.1).map((o) => o.at);
  }

  private buildRoads(): void {
    const y = ROAD_Y + 0.005;
    const deco = new Rng(77);
    for (const r of ROADS) {
      const cross = this.crossings(r);
      const [paveFrom, paveTo] = pavedSpan(r);

      // Sarjetas de pedra escura junto ao meio-fio
      for (let t = paveFrom + 0.4; t < paveTo - 0.4; t += 0.8) {
        if (cross.some((c) => Math.abs(t - c) < 3.3)) continue;
        for (const s of [-1, 1]) {
          if (r.axis === 'x' && r.at === 59.5 && s > 0 && Math.abs(t) < 3.5) continue;
          this.strip(r, t, s * (r.half - 0.2), 0.74, 0.36, y, 0.02, deco.pick([0x8e7e6c, 0x84756a, 0x978874]));
        }
      }

      // Calçada em lajotas + meio-fio, recortada exatamente nos cruzamentos
      for (const s of [-1, 1]) {
        const o = s * (r.half + r.walk / 2);
        const fixed = r.at + o;
        let spans: [number, number][] = [[paveFrom, paveTo]];
        for (const q of ROADS) {
          if (q.axis === r.axis || fixed < q.from - 0.01 || fixed > q.to + 0.01) continue;
          // Nos cantos, só a rua leste–oeste desenha a calçada
          const cut = q.half + (r.axis === 'z' ? q.walk : 0);
          spans = spans.flatMap(([a, b]): [number, number][] => {
            const c0 = q.at - cut, c1 = q.at + cut;
            if (c1 <= a || c0 >= b) return [[a, b]];
            return ([[a, c0], [c1, b]] as [number, number][]).filter(([u, v]) => v - u > 0.3);
          });
        }
        for (const [a, b] of spans) {
          const count = Math.max(1, Math.round((b - a) / 1.2));
          const tl = (b - a) / count;
          const inner = r.walk - 0.28;
          for (let i = 0; i < count; i++) {
            const t = a + tl * (i + 0.5);
            const [x, z] = along(r, t, o);
            if (r.axis === 'x' && r.at === 59.5 && s > 0 && Math.abs(t) < 3.5) continue;
            if (Math.abs(x) < 64 && this.host.isBlocked(x, z, 0.3)) continue;
            this.strip(r, t, o, tl, r.walk, (WALK_H - 0.015) / 2, WALK_H - 0.015, 0x9a8a72);
            // Lajes irregulares em duas fiadas
            const split = deco.range(0.35, 0.65) * inner;
            this.strip(r, t, s * (r.half + 0.28 + split / 2), tl - 0.06, split - 0.06, WALK_H / 2, WALK_H, deco.pick(FLAGSTONES));
            this.strip(r, t, s * (r.half + 0.28 + (split + inner) / 2), tl - 0.06, inner - split - 0.06, WALK_H / 2, WALK_H, deco.pick(FLAGSTONES));
            this.strip(r, t, s * (r.half + 0.14), tl - 0.05, 0.28, WALK_H / 2 + 0.01, WALK_H + 0.02, deco.pick([0xa89a84, 0x9c8e7a, 0xb0a28c]));
          }
        }
      }
    }
    // Rosácea de pedra em volta da menorá
    for (let ring = 0; ring < 2; ring++) {
      const n = 20 + ring * 8;
      const rad = 2.75 + ring * 0.7;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        this.batch.add('box', (i + ring) % 2 ? 0xd8c4a0 : 0x8e7a64, Math.cos(a) * rad, y, Math.sin(a) * rad, 0.6, 0.02, ((Math.PI * 2 * rad) / n) * 0.85, -a, 0, 0, 'flat');
      }
    }
    this.batch.add('cyl', 0xa89a84, 0, 0.06, 0, 4.6, 0.12, 4.6, 0, 0, 0, 'flat');
    this.batch.add('cyl', 0xd8c49a, 0, 0.07, 0, 4.2, 0.13, 4.2, 0, 0, 0, 'flat');
  }

  // ——— Lampiões, árvores, carroças ———

  /** Lampião antigo de ferro fundido. */
  lamp(x: number, z: number, rotY: number): void {
    const f = this.batch.frame(x, z, rotY, WALK_H);
    const iron = 0x2c3a34;
    this.batch.surface = 'metal';
    f.put('taper', iron, 0, 0.35, 0, 0.46, 0.7, 0.46);
    f.put('cyl', iron, 0, 1.9, 0, 0.15, 2.8, 0.15);
    f.put('cyl', iron, 0, 0.8, 0, 0.26, 0.1, 0.26);
    f.box(iron, 0, 2.95, 0, 0.6, 0.06, 0.06);
    f.box(iron, 0, 3.3, 0, 0.34, 0.08, 0.34);
    f.put('box', 0xffd98a, 0, 3.6, 0, 0.36, 0.52, 0.36, 0, 0, 0, 'glow');
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) f.box(iron, sx * 0.19, 3.6, sz * 0.19, 0.05, 0.54, 0.05);
    f.put('hip', iron, 0, 3.86, 0, 0.62, 0.32, 0.62);
    f.put('ball', iron, 0, 4.24, 0, 0.14, 0.14, 0.14);
    this.batch.surface = 'stone';
  }

  tree(x: number, z: number, scale = 1, collide = true): void {
    const rng = this.rng;
    const s = scale * rng.range(0.85, 1.2);
    const f = this.batch.frame(x, z, rng.range(0, Math.PI * 2));
    const leaf = rng.pick(LEAVES);
    const kind = rng.int(0, 2);
    f.put('taper', 0x6e5440, 0, 0.9 * s, 0, 0.5 * s, 1.8 * s, 0.5 * s, 0, 0, 0, 'solid', 'straw');
    this.batch.surface = 'foliage';
    if (kind === 0) {
      f.put('cone', shade(leaf, -0.12), 0, 2.2 * s, 0, 2.6 * s, 2.2 * s, 2.6 * s);
      f.put('cone', shade(leaf, -0.06), 0, 3.3 * s, 0, 1.9 * s, 1.9 * s, 1.9 * s);
    } else if (kind === 1) {
      f.put('ball', leaf, 0, 2.6 * s, 0, 2.6 * s, 2.4 * s, 2.6 * s);
      f.put('ball', shade(leaf, 0.08), 0.7 * s, 2.4 * s, 0.3 * s, 1.6 * s, 1.5 * s, 1.6 * s);
      f.put('ball', shade(leaf, 0.04), -0.5 * s, 3.3 * s, -0.2 * s, 1.5 * s, 1.4 * s, 1.5 * s);
    } else {
      f.put('ball', leaf, 0, 2.9 * s, 0, 1.9 * s, 3.0 * s, 1.9 * s);
      f.put('ball', shade(leaf, 0.08), 0.2 * s, 3.9 * s, 0.2 * s, 1.2 * s, 1.4 * s, 1.2 * s);
    }
    this.batch.surface = 'stone';
    this.props.push({ x, z, r: 0.8 });
    if (collide) this.host.addCircle(x, z, 0.45);
  }

  private parkedCart(x: number, z: number, rotY: number): void {
    const f = this.batch.frame(x, z, rotY, ROAD_Y);
    addParkedCart(f, this.cartRng);
    const sideways = Math.abs(Math.sin(rotY)) > 0.5;
    this.host.addBox(x, z, sideways ? CART_LENGTH : CART_WIDTH, sideways ? CART_WIDTH : CART_LENGTH);
    this.props.push({ x, z, r: 2.6 });
  }

  private buildStreetFurniture(): void {
    for (const r of ROADS) {
      const cross = this.crossings(r);
      let i = 0;
      for (let t = Math.max(r.from + 4, -60); t < Math.min(r.to - 2, 62); t += 7, i++) {
        if (cross.some((c) => Math.abs(t - c) < 8)) continue;
        const s = i % 2 ? 1 : -1;
        const [x, z] = along(r, t, s * (r.half + 0.45));
        if (!this.free(x, z, 1.2)) continue;
        if (Math.hypot(x - 31.5, z + 0.6) < 4 || (x > 29 && x < 39 && z < 0 && z > -6)) continue;
        const rot = r.axis === 'x' ? (s > 0 ? Math.PI : 0) : (s > 0 ? -Math.PI / 2 : Math.PI / 2);
        this.lamp(x, z, rot);
        this.host.addCircle(x, z, 0.22);
        this.props.push({ x, z, r: 0.6 });
      }
      // Árvores logo atrás da calçada
      for (let t = r.from + 7.5; t < r.to - 2; t += 9) {
        for (const s of [-1, 1]) {
          const [x, z] = along(r, t, s * (r.half + r.walk + 1.3));
          if (Math.abs(x) > 63 || Math.abs(z) > 63) continue;
          if (r.axis === 'x' && s > 0) continue; // lado da câmera fica livre
          if (isOnRoad(x, z, 1) || RESERVED.some((q) => inRect(x, z, q, 1))) continue;
          if (Math.abs(x) < 9 && Math.abs(z) < 9) continue;
          if (!this.free(x, z, 1.6)) continue;
          this.tree(x, z, 0.9);
        }
      }
    }

    // Carroças paradas junto ao meio-fio, fora das rotas centrais
    // Vagas vazias ainda consomem o sorteio, para manter iguais as demais carroças
    const spots: [number, number, number, boolean?][] = [
      [-34, 1.8, Math.PI / 2, true], [-27, -1.8, -Math.PI / 2], [-57.5, -1.8, -Math.PI / 2],
      [13, 1.8, Math.PI / 2], [38.5, 1.8, Math.PI / 2], [23, -1.8, -Math.PI / 2, true],
      [-1.8, 17.5, Math.PI],
      [57.6, -11, 0], [54.4, -20, Math.PI],
      [-47.8, 22, Math.PI, true], [-44.2, 38, 0], [47.8, 24, 0], [44.2, 42, Math.PI, true],
    ];
    for (const [x, z, rot, used] of spots) {
      const clear = [-1.8, 0, 1.8].every((o) => {
        const px = x + Math.sin(rot) * o, pz = z + Math.cos(rot) * o;
        return !this.host.isBlocked(px, pz, 1) && !this.host.onRoute(px, pz, 1);
      });
      if (!clear) continue;
      if (used) this.parkedCart(x, z, rot);
      else skipParkedCart(this.cartRng);
    }

    // Bosque nas bordas
    for (let i = 0; i < 160; i++) {
      const a = this.rng.range(0, Math.PI * 2);
      const d = this.rng.range(67, 95);
      const k = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
      const x = (Math.cos(a) / k) * d;
      const z = (Math.sin(a) / k) * d;
      if (z < -68 || (z > 60 && Math.abs(x) < 75) || isOnRoad(x, z, 2) || isOnWingRoad(x, z, 6.2)) continue;
      this.tree(x, z, 1.3, false);
    }
    for (let i = 0, n = 0; i < 400 && n < 40; i++) {
      const x = this.rng.range(-62, 62);
      const z = this.rng.range(-62, 62);
      if (isOnRoad(x, z, 2) || RESERVED.some((q) => inRect(x, z, q, 2))) continue;
      if (Math.abs(x) < 16 && Math.abs(z) < 12) continue;
      if (!this.free(x, z, 3)) continue;
      this.tree(x, z);
      n++;
    }
  }

  build(): THREE.Group {
    this.buildRoads();
    this.buildRows();
    this.buildStreetFurniture();
    const group = this.batch.build('city');
    for (const r of ROADS) {
      const [paveFrom, paveTo] = pavedSpan(r);
      const paved: Road = { ...r, from: paveFrom, to: paveTo };
      const rc = roadRect(paved, 0);
      // Leve diferença de altura evita cintilação nos cruzamentos
      group.add(cobblePath(rc.maxX - rc.minX, rc.maxZ - rc.minZ, (rc.minX + rc.maxX) / 2, ROAD_Y + (r.axis === 'z' ? 0.004 : 0), (rc.minZ + rc.maxZ) / 2));
    }
    this.traffic = new CartTraffic(this.cartRng, ROAD_Y, 59.5, 58);
    group.add(this.traffic.group);
    return group;
  }

  update(dt: number, player?: { x: number; z: number }): void {
    this.traffic?.update(dt, player);
  }
}
