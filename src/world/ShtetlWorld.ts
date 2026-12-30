import { makeLake } from './lake';
import * as THREE from 'three';
import type { NpcId } from '../content/chapterFlow';
import { GameState } from '../state/GameState';
import { DynamicGrass, type GrassPlayerState } from './DynamicGrass';
import { bakeSurfaces, pbrEnv, placeholder, tag, type Surface } from './pbr';
import { EnvironmentLighting, SkyDome, type LightEnv } from './lighting';
import { DayNightCycle } from './dayNight';
import { NightLights, nightEnv, withNightLighting, type Emitter } from './nightLights';
import { CityScape, roadRects } from './cityScape';
import { cobblePath } from './cobblestone';
import type { PersonStyle } from './characters/cast';
import { CLOTH_RANGE, makePerson, CharacterRig, type MakePersonOpts } from './characters/CharacterRig';
import { updateWind, type Obstacle } from './characters/cloth';
import { QuadRig, SPECS, type Gait } from './animals/quadruped';
import { quadGeometry, quadMaterial } from './animals/quadMesh';

export type PersonRig = CharacterRig;

/** Avança a animação do personagem: caminhada, corrida ou repouso. */
export function applyWalkCycle(
  rig: PersonRig,
  moving: boolean,
  dt: number,
  phaseRef: { value: number },
  opts?: { run?: boolean; speed?: number },
): void {
  rig.locomote(moving, dt, phaseRef, opts);
}

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
import { buildProceduralBuilding, rollBuilding, type BuildingOptions, type BuildingStyle } from './proceduralBuildings';
import { buildOutskirts, northTrailRoute, roadClearRects, type HamletWalker, type PastureSpot } from './outskirts';
import { buildWings, wingCartRoutes, wingClearRects } from './wings';
import { RouteCartTraffic } from './horseCarts';
import { Rng } from './InstancedBatch';

export interface Collider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Colisão circular — melhor para móveis e NPCs. */
export interface CircleSolid {
  x: number;
  z: number;
  r: number;
}

export interface WorldNpc {
  id: NpcId;
  name: string;
  mesh: THREE.Object3D;
  position: THREE.Vector3;
  /** Raio de colisão no chão. */
  radius: number;
  /** Rig para animação de caminhada (moradores que patrulham). */
  rig?: PersonRig;
  patrol?: {
    points: { x: number; z: number }[];
    index: number;
    wait: number;
    speed: number;
    phase: { value: number };
    /** 1 = avançar pontos, -1 = voltar. */
    dir: 1 | -1;
    /** Tempo restante andando livre (após bater em parede/pessoa). */
    freeLeft: number;
    /** Direção livre (ângulo Y, mesmo que mesh.rotation.y). */
    heading: number;
  };
}

export interface Interactable {
  id: NpcId;
  name: string;
  position: THREE.Vector3;
  radius: number;
}

type GrazingCow = {
  mesh: THREE.Group;
  rig: QuadRig;
  points: { x: number; z: number }[];
  index: number;
  wait: number;
  speed: number;
  radius: number;
  lie: number;
  lieT: number;
};

type PaddockHorse = {
  mesh: THREE.Group;
  rig: QuadRig;
  home: THREE.Vector3;
  target: THREE.Vector3;
  wait: number;
  speed: number;
  circle: CircleSolid;
  range?: { minX: number; maxX: number; minZ: number; maxZ: number };
};

type HamletPerson = HamletWalker & {
  rig: PersonRig;
  index: number;
  wait: number;
  phase: { value: number };
  circle: CircleSolid;
  radius: number;
};

/** Cavalo que o jogador pode montar. */
export type RideableHorse = {
  mesh: THREE.Group;
  rig: QuadRig;
  mounted: boolean;
  phase: number;
  radius: number;
};

const COLORS = {
  grass: 0x6f8048,
  grassDark: 0x66763f,
  wall: 0xe8dcc4,
  wallShade: 0xd8c8ac,
  roof: 0x9a4a38,
  wood: 0x8a5c3a,
  woodLight: 0xa87a50,
  stone: 0xa8a296,
  stoneDark: 0x847e74,
  leaf: 0x5a7a3a,
  gold: 0xd8b060,
  cream: 0xf0e6d0,
};

const LAMP_WARM = new THREE.Color(0xffc890);
const BACKDROP = { shul: 0x3a2e26, school: 0xb8a888, library: 0x30241c };

/** Superfície padrão de cada cor usada nos objetos do cenário. */
const SURFACE_OF = new Map<number, Surface>();
const assign = (s: Surface, ...cs: number[]) => cs.forEach((c) => SURFACE_OF.set(c, s));
assign('metal', COLORS.gold, 0xe8c860, 0xc9a227);
assign('masonry', COLORS.stone);
assign('stone', COLORS.stoneDark, 0x6a5a4a, 0x5a4a3a);
assign('lamp', 0xffc14a, 0xfff0a0, 0xffb060, 0xffe080, 0xffe8a8);
assign('glass', 0x4a6a9a, 0x7eb6a0, 0x7eb6d9, 0x6a9ad4);
assign('roof', 0x2f5f9a, 0x2f5f4a, 0x244a3a, 0x2f4f8a, 0x243a6a);
assign('plaster', COLORS.wallShade, COLORS.cream, 0xe8dcc8, 0xe0d4bc, 0xd4c8b0, 0xf5ecd8, 0xe8dcc0, 0xefe4ce, 0xfff4e4);
assign('paper', 0xf5f0e6, 0xf0ebe0, 0xe8d9b8, 0xd8c8a0);
assign('heavyWool', 0x6a1a2a, 0x8a3a3a, 0x6a3a55, 0x3a5a6a);
assign('canvas', 0xc45c3a, 0xe8e0d0, 0xe0d8c8);
assign('ceramic', 0x2a2a32, 0x3a6a5a);
assign('foliage', COLORS.leaf, 0x3a8a4a, 0xc45c6a, 0xe8d45a, 0x7a9e4a, 0x3a6a38, 0x4a7a40, 0xe08030, 0x6a3a8a);
assign('matte', 0xd4a060, 0xc49050, 0xe0b070, 0xe8c888, 0xd4a860, 0x3a3a38);
assign('leather', 0x2a1a12, 0x6b3a55, 0x3a6a8a, 0x5a3a2a, 0x5a3020, 0x3a2418, 0x2a1a10);
assign('water', 0x4a7a9a, 0x3a6a82, 0x2a4a62, 0x6a9aaa);
assign('dirt', 0x8a7850);
assign('timber', 0x6b4a2e, 0x4a2e18, 0x5a3a1e);

/** Superfície forçada durante a montagem de um grupo de peças. */
let forced: Surface | null = null;
const surfaceOf = (c: number): Surface => forced ?? SURFACE_OF.get(c) ?? 'wood';

function box(
  w: number,
  h: number,
  d: number,
  color: number,
  x: number,
  y: number,
  z: number,
  surface?: Surface,
): THREE.Mesh {
  const mesh = tag(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), placeholder), color, surface ?? surfaceOf(color));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function cyl(
  rTop: number,
  rBot: number,
  h: number,
  color: number,
  x: number,
  y: number,
  z: number,
  segments = 10,
  surface?: Surface,
): THREE.Mesh {
  const mesh = tag(new THREE.Mesh(
    new THREE.CylinderGeometry(rTop, rBot, h, Math.max(segments, rBot > 0.3 ? 24 : 10)),
    placeholder,
  ), color, surface ?? surfaceOf(color));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makeBench(x: number, z: number, rotY = 0): THREE.Group {
  const g = new THREE.Group();
  // Assento com ripas
  g.add(box(2.0, 0.1, 0.58, COLORS.woodLight, 0, 0.5, 0));
  g.add(box(2.0, 0.04, 0.12, COLORS.wood, 0, 0.56, 0.18));
  g.add(box(2.0, 0.04, 0.12, COLORS.wood, 0, 0.56, -0.05));
  // Encosto com ripas
  g.add(box(2.0, 0.12, 0.08, COLORS.wood, 0, 0.7, -0.28));
  g.add(box(2.0, 0.12, 0.08, COLORS.wood, 0, 0.95, -0.28));
  g.add(box(0.1, 0.7, 0.1, COLORS.wood, -0.9, 0.85, -0.28));
  g.add(box(0.1, 0.7, 0.1, COLORS.wood, 0.9, 0.85, -0.28));
  // Pernas
  for (const [px, pz] of [
    [-0.85, 0.2],
    [0.85, 0.2],
    [-0.85, -0.2],
    [0.85, -0.2],
  ] as [number, number][]) {
    g.add(box(0.1, 0.5, 0.1, COLORS.wood, px, 0.25, pz));
  }
  g.add(box(1.7, 0.06, 0.06, COLORS.wood, 0, 0.18, 0));
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

/** Estante alta cheia de sefarim (livros) — estrutura oca, livros à vista. */
function makeBookcase(x: number, z: number, width = 4.2): THREE.Group {
  const g = new THREE.Group();
  const depth = 0.42;
  const height = 2.55;
  const shelves = 4;
  const side = 0.08;
  const bookColors = [
    0x8b3a2a, 0x2a4a7a, 0x3a6a3a, 0x6a3a1a, 0x5a2a5a, 0x1a1a22, 0x7a5030, 0x1a4a5a,
    0xa05030, 0x3a3a6a,
  ];
  const spineColors = [0xcbbd9c, 0xbfae8a, 0xc9a227, 0xb5a482, 0xc8b898];

  // Fundo fino (não preenche o volume)
  g.add(box(width - side * 2, height - 0.12, 0.05, 0x4a3424, 0, height / 2, depth / 2 - 0.03));
  // Laterais, topo e base
  g.add(box(side, height, depth, COLORS.wood, -width / 2 + side / 2, height / 2, 0));
  g.add(box(side, height, depth, COLORS.wood, width / 2 - side / 2, height / 2, 0));
  g.add(box(width, 0.1, depth, COLORS.woodLight, 0, height - 0.05, 0));
  g.add(box(width, 0.1, depth, COLORS.wood, 0, 0.05, 0));
  // Divisor vertical no meio
  g.add(box(0.06, height - 0.2, depth - 0.04, COLORS.wood, 0, height / 2, 0));

  const colW = (width - side * 2 - 0.06) / 2;
  const shelfStep = (height - 0.28) / shelves;

  for (let col = 0; col < 2; col++) {
    const colCenter = col === 0 ? -colW / 2 - 0.03 : colW / 2 + 0.03;
    for (let s = 0; s < shelves; s++) {
      const shelfY = 0.14 + s * shelfStep;
      g.add(box(colW, 0.05, depth - 0.06, COLORS.woodLight, colCenter, shelfY, 0));

      let bx = colCenter - colW / 2 + 0.06;
      let i = 0;
      while (bx < colCenter + colW / 2 - 0.08) {
        const thick = 0.08 + (i % 4) * 0.018;
        const bh = Math.min(0.22 + ((i * 3 + s + col) % 5) * 0.055, shelfStep - 0.12);
        const c = bookColors[(i + s * 3 + col * 4) % bookColors.length]!;
        const spine = spineColors[i % spineColors.length]!;
        const by = shelfY + 0.03 + bh / 2;
        // Lombada voltada para a sala (−Z)
        g.add(box(thick, bh, depth - 0.14, c, bx, by, -0.02, 'leather'));
        // Etiqueta ou filete dourado na lombada
        const gilt = spine === 0xc9a227;
        g.add(box(thick * (gilt ? 0.9 : 0.65), gilt ? 0.02 : bh * 0.22, 0.025, spine, bx, by - bh * 0.18, -depth / 2 + 0.04, gilt ? 'metal' : 'paper'));
        if (i % 4 === 0) {
          g.add(box(thick * 0.85, 0.03, 0.025, COLORS.gold, bx, by + bh * 0.12, -depth / 2 + 0.05));
        }
        bx += thick + 0.01;
        i++;
      }
    }
  }

  g.position.set(x, 0, z);
  return g;
}

function makeWell(x: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.add(cyl(0.95, 1.05, 0.95, COLORS.stone, 0, 0.48, 0, 12));
  g.add(cyl(0.7, 0.7, 0.2, COLORS.stoneDark, 0, 0.95, 0, 12));
  // Postes e travessa
  g.add(box(0.12, 1.3, 0.12, COLORS.wood, -0.7, 1.4, 0));
  g.add(box(0.12, 1.3, 0.12, COLORS.wood, 0.7, 1.4, 0));
  g.add(box(1.6, 0.12, 0.12, COLORS.wood, 0, 2.05, 0));
  // Balde
  g.add(cyl(0.18, 0.2, 0.28, COLORS.woodLight, 0, 1.5, 0, 8));
  g.position.set(x, 0, z);
  return g;
}

/** Menorá grande da praça central (7 braços). */
function makePlazaMenorah(x: number, z: number): THREE.Group {
  const g = new THREE.Group();
  // Pedestal de pedra
  g.add(cyl(1.35, 1.45, 0.28, COLORS.stoneDark, 0, 0.14, 0, 18));
  g.add(cyl(1.15, 1.2, 0.35, COLORS.stone, 0, 0.42, 0, 18));
  g.add(box(1.6, 0.18, 0.7, COLORS.stoneDark, 0, 0.68, 0, 'stone'));
  // Base dourada
  g.add(box(1.5, 0.22, 0.55, COLORS.gold, 0, 0.88, 0));
  g.add(box(1.3, 0.1, 0.45, 0xe8c860, 0, 1.02, 0));
  // Haste central
  g.add(cyl(0.12, 0.16, 1.7, COLORS.gold, 0, 1.9, 0, 10));
  g.add(cyl(0.22, 0.2, 0.18, COLORS.gold, 0, 2.75, 0, 10));
  // Travessa principal
  g.add(box(3.2, 0.12, 0.12, COLORS.gold, 0, 2.85, 0));
  // Braços curvados (aproximação em degraus)
  const arms = [-1.4, -0.95, -0.5, 0, 0.5, 0.95, 1.4];
  for (const ax of arms) {
    const h = 0.55 + Math.abs(ax) * 0.08;
    g.add(cyl(0.07, 0.07, h, COLORS.gold, ax, 2.85 + h / 2, 0, 8));
    g.add(cyl(0.1, 0.09, 0.12, COLORS.gold, ax, 2.85 + h + 0.05, 0, 8));
    // Chama
    const flame = tag(new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), placeholder), 0xffc14a, surfaceOf(0xffc14a));
    flame.position.set(ax, 2.85 + h + 0.22, 0);
    flame.scale.set(0.85, 1.35, 0.85);
    g.add(flame);
    const tip = tag(new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), placeholder), 0xfff0a0, surfaceOf(0xfff0a0));
    tip.position.set(ax, 2.85 + h + 0.34, 0);
    g.add(tip);
  }
  // Detalhe estrela no pedestal
  const star = makeStarOfDavid(0.35, COLORS.gold);
  star.position.set(0, 0.55, 0.62);
  g.add(star);
  g.position.set(x, 0, z);
  return g;
}

function makeCart(x: number, z: number, rotY = 0): THREE.Group {
  const g = new THREE.Group();
  g.add(box(1.8, 0.7, 1.1, COLORS.wood, 0, 0.7, 0));
  g.add(box(1.9, 0.12, 1.2, COLORS.woodLight, 0, 1.1, 0));
  g.add(box(1.5, 0.5, 0.9, 0xc9a227, 0, 1.45, 0, 'straw'));
  const wheelGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.15, 12);
  const w1 = tag(new THREE.Mesh(wheelGeo, placeholder), 0x2a1c14, 'wood');
  w1.rotation.z = Math.PI / 2;
  w1.position.set(-0.7, 0.4, 0.65);
  g.add(w1);
  const w2 = w1.clone();
  w2.position.set(-0.7, 0.4, -0.65);
  g.add(w2);
  const w3 = w1.clone();
  w3.position.set(0.7, 0.4, 0.65);
  g.add(w3);
  const w4 = w1.clone();
  w4.position.set(0.7, 0.4, -0.65);
  g.add(w4);
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

/** Estrela de Davi (dois triângulos). */
function makeStarOfDavid(size = 0.9, color: number = COLORS.gold): THREE.Group {
  const g = new THREE.Group();
  const h = (size * Math.sqrt(3)) / 2;

  const makeTri = (flip: boolean) => {
    const shape = new THREE.Shape();
    if (!flip) {
      shape.moveTo(0, h * 0.65);
      shape.lineTo(-size / 2, -h * 0.35);
      shape.lineTo(size / 2, -h * 0.35);
    } else {
      shape.moveTo(0, -h * 0.65);
      shape.lineTo(-size / 2, h * 0.35);
      shape.lineTo(size / 2, h * 0.35);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.06,
      bevelEnabled: false,
    });
    const mesh = tag(new THREE.Mesh(geo, placeholder), color, color === COLORS.gold ? 'metal' : 'stone');
    mesh.castShadow = true;
    return mesh;
  };

  g.add(makeTri(false));
  g.add(makeTri(true));
  return g;
}

/** Mezuzá na ombreira da porta. */
function makeBlackboardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1a3a2a';
  ctx.fillRect(0, 0, 512, 256);
  // Quadro um pouco gasto
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.015 + Math.random() * 0.02})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 256, 20 + Math.random() * 40, 2);
  }
  ctx.fillStyle = '#e8f0e0';
  ctx.font = '28px Georgia, serif';
  ctx.fillText('ikh  du  er  zi', 40, 70);
  ctx.fillText('mir  ir  zey', 40, 115);
  ctx.font = '24px Georgia, serif';
  ctx.fillText('1 eyns   2 tsvey   3 dray', 40, 175);
  ctx.fillText('zayn · geyn · redn', 40, 220);
  // Linha de giz
  ctx.strokeStyle = 'rgba(230,240,220,0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(40, 135);
  ctx.lineTo(420, 135);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMezuzah(x: number, y: number, z: number): THREE.Mesh {
  const m = box(0.08, 0.35, 0.08, COLORS.woodLight, x, y, z);
  m.rotation.z = -0.35;
  return m;
}

/** Placa com letra hebraica (ש). */
function makeHebrewPlaque(
  x: number,
  y: number,
  z: number,
  letter: string,
): THREE.Group {
  const g = new THREE.Group();
  g.add(box(0.7, 0.55, 0.08, COLORS.wood, 0, 0, 0));
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#6b4a2e';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#c9a227';
  ctx.font = 'bold 72px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, 64, 70);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  // Mapa de emissão: a letra dourada recebe a luz do lampião
  const em = document.createElement('canvas');
  em.width = em.height = 128;
  const e = em.getContext('2d')!;
  const wash = e.createRadialGradient(64, 0, 0, 64, 30, 120);
  wash.addColorStop(0, '#6a5a48'); wash.addColorStop(1, '#1a140e');
  e.fillStyle = wash; e.fillRect(0, 0, 128, 128);
  e.fillStyle = '#fff'; e.font = ctx.font; e.textAlign = 'center'; e.textBaseline = 'middle';
  e.fillText(letter, 64, 70);
  const emTex = new THREE.CanvasTexture(em);
  emTex.colorSpace = THREE.SRGBColorSpace;
  const mat = withNightLighting(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75, emissive: 0xffc070, emissiveMap: emTex, emissiveIntensity: 0 }));
  mat.userData.nightSign = true;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.45), mat);
  plane.position.z = 0.05;
  g.add(plane);
  g.position.set(x, y, z);
  return g;
}

/** Lanterna de parede ou pendurada. */
function addLantern(parent: THREE.Object3D, x: number, y: number, z: number, s = 0.24, frame = 0x2c3a34): void {
  parent.add(box(s, s * 1.2, s, 0xffe080, x, y, z, 'lamp'));
  parent.add(box(s * 1.3, s * 0.25, s * 1.3, frame, x, y + s * 0.7, z, 'metal'));
  parent.add(box(s * 1.2, s * 0.2, s * 1.2, frame, x, y - s * 0.7, z, 'metal'));
}

export class ShtetlWorld {
  /** Relógio único, compartilhado pela rua e por todos os interiores. */
  readonly dayNight = new DayNightCycle();
  readonly nightLights = new NightLights();
  private readonly sky = new SkyDome();
  private renderer: THREE.WebGLRenderer | null = null;
  private lightEnv: LightEnv = 'outdoor';
  private readonly roomLights: { light: THREE.Light; power: number; color: THREE.Color; fill: boolean }[] = [];
  private readonly backdrop = new THREE.Color();
  /** Intensidade do bloom pedida pelo momento do dia. */
  bloom = 0;
  readonly scene = new THREE.Scene();
  readonly colliders: Collider[] = [];
  readonly circles: CircleSolid[] = [];
  readonly npcs: WorldNpc[] = [];
  readonly interactables: Interactable[] = [];
  private photoMesh: THREE.Object3D | null = null;
  private shloyme: WorldNpc | null = null;
  private readonly pupils: PersonRig[] = [];
  private talker: { npc: WorldNpc; home: number } | null = null;
  private readonly returning = new Map<WorldNpc, number>();

  private readonly outdoor = new THREE.Group();
  private readonly shulInterior = new THREE.Group();
  private readonly schoolInterior = new THREE.Group();
  private readonly libraryInterior = new THREE.Group();
  private inShul = false;
  private inSchool = false;
  private inLibrary = false;
  private readonly outdoorColliders: Collider[] = [];
  private readonly outdoorCircles: CircleSolid[] = [];
  private readonly shulColliders: Collider[] = [];
  private readonly shulCircles: CircleSolid[] = [];
  private readonly schoolColliders: Collider[] = [];
  private readonly schoolCircles: CircleSolid[] = [];
  private readonly libraryColliders: Collider[] = [];
  private readonly libraryCircles: CircleSolid[] = [];
  private outdoorInteractables: Interactable[] = [];
  private readonly shulInteractables: Interactable[] = [];
  private readonly schoolInteractables: Interactable[] = [];
  private readonly libraryInteractables: Interactable[] = [];
  private buildingShul = false;
  private buildingSchool = false;
  private buildingLibrary = false;
  private outdoorHemi!: THREE.HemisphereLight;
  private outdoorSun!: THREE.DirectionalLight;
  private shulLight!: THREE.PointLight;
  private shulFill!: THREE.HemisphereLight;
  private schoolLight!: THREE.PointLight;
  private schoolFill!: THREE.HemisphereLight;
  private libraryLight!: THREE.PointLight;
  private libraryFill!: THREE.HemisphereLight;
  private readonly cows: GrazingCow[] = [];
  private readonly paddock: PaddockHorse[] = [];
  private paddockBox = { minX: 0, maxX: 0, minZ: 0, maxZ: 0 };
  private readonly hamletFolk: HamletPerson[] = [];
  private outskirtsEmitters: Emitter[] = [];
  private wingsEmitters: Emitter[] = [];
  private routeTraffic: RouteCartTraffic | null = null;
  private grass: DynamicGrass | null = null;
  private readonly city = new CityScape({
    isBlocked: (x, z, r) => this.collidesSolid(x, z, r),
    addBox: (x, z, w, d) => this.addCollider(x, z, w, d),
    addCircle: (x, z, r) => this.addCircle(x, z, r),
    onRoute: (x, z, r) => {
      const npcs = this.shloyme ? [...this.npcs, this.shloyme] : this.npcs;
      return npcs.some((n) => {
        const pts = n.patrol?.points ?? [n.position];
        return pts.some((a, i) => {
          const b = pts[(i + 1) % pts.length]!;
          const dx = b.x - a.x, dz = b.z - a.z;
          const l2 = dx * dx + dz * dz;
          const t = l2 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2)) : 0;
          return Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t)) < r + 0.6;
        });
      });
    },
  });
  /** Fachada da escola (mundo aberto) — para spawn ao sair. */
  private schoolDoorPos = new THREE.Vector3(-46, 0, -6);
  private libraryDoorPos = new THREE.Vector3(44, 0, -18);
  /** Cavalo montável do celeiro. */
  private rideable: RideableHorse | null = null;
  private rideableInteractable: Interactable | null = null;

  private static readonly SHUL_NPCS = new Set<NpcId>([
    'hazan',
    'rav',
    'yosl',
    'avrom',
    'meyer',
    'shmuel',
    'velvl',
    'berish',
    'dovid',
    'khayim',
  ]);

  private static readonly SCHOOL_NPCS = new Set<NpcId>(['leyzer']);

  constructor() {
    this.outdoorHemi = new THREE.HemisphereLight(0xdfe8f2, 0x7a6e58, 0.35);
    this.scene.add(this.outdoorHemi);
    this.outdoorSun = new THREE.DirectionalLight(0xfff0dc, 3.0);
    this.outdoorSun.position.copy(this.dayNight.state.lightDir).multiplyScalar(80);
    this.outdoorSun.castShadow = true;
    this.outdoorSun.shadow.mapSize.set(2048, 2048);
    this.outdoorSun.shadow.radius = 4;
    this.outdoorSun.shadow.bias = -0.0004;
    this.outdoorSun.shadow.normalBias = 0.04;
    this.outdoorSun.shadow.camera.near = 5;
    this.outdoorSun.shadow.camera.far = 170;
    // A área de sombra acompanha o jogador, o que dá sombras mais nítidas
    const ext = 34;
    this.outdoorSun.shadow.camera.left = -ext;
    this.outdoorSun.shadow.camera.right = ext;
    this.outdoorSun.shadow.camera.top = ext;
    this.outdoorSun.shadow.camera.bottom = -ext;
    this.scene.add(this.outdoorSun, this.outdoorSun.target);
    this.outdoor.add(this.sky.mesh);
    this.scene.add(this.nightLights.shadowLight);

    this.scene.add(this.outdoor);
    this.scene.add(this.shulInterior);
    this.scene.add(this.schoolInterior);
    this.scene.add(this.libraryInterior);
    this.shulInterior.visible = false;
    this.schoolInterior.visible = false;
    this.libraryInterior.visible = false;

    const lamp = (color: number, power: number, range: number, y: number) => {
      const l = new THREE.PointLight(color, power, range, 1.6);
      l.position.set(0, y, 0);
      l.castShadow = true;
      l.shadow.mapSize.set(1024, 1024);
      l.shadow.radius = 5;
      l.shadow.bias = -0.002;
      l.shadow.normalBias = 0.03;
      l.shadow.camera.near = 0.3;
      l.visible = false;
      this.scene.add(l);
      this.roomLights.push({ light: l, power, color: new THREE.Color(color), fill: false });
      return l;
    };
    this.shulLight = lamp(0xffdcae, 45, 32, 4.6);
    this.shulFill = new THREE.HemisphereLight(0xfff0d8, 0x4a3a28, 0.3);
    this.schoolLight = lamp(0xfff0dc, 48, 34, 4.6);
    this.schoolFill = new THREE.HemisphereLight(0xfff8e8, 0x8a7a58, 0.3);
    this.libraryLight = lamp(0xffe2c0, 70, 50, 5.6);
    this.libraryFill = new THREE.HemisphereLight(0xfff4e0, 0x5a4030, 0.3);
    for (const l of [this.shulFill, this.schoolFill, this.libraryFill]) {
      l.visible = false;
      this.scene.add(l);
      this.roomLights.push({ light: l, power: l.intensity, color: l.color.clone(), fill: true });
    }
    // Luz rebatida dos lustres laterais
    for (const [lx, lz] of [[-8, 6], [8, 6], [-8, -6], [8, -6]] as const) {
      const l = new THREE.PointLight(0xffdcae, 30, 26, 1.6);
      l.position.set(lx, 5.8, lz);
      this.libraryInterior.add(l);
      this.roomLights.push({ light: l, power: l.intensity, color: l.color.clone(), fill: false });
    }

    this.buildGround();
    this.buildBuildings();
    this.buildJewishDetails();
    this.buildProps();
    this.buildNpcs();
    this.scene.add(this.city.build());
    this.buildOutskirtsRegion();
    this.buildWingsRegion();
    this.buildExpansionNpcs();
    this.buildRouteTraffic();

    // Empacota o shtetl num grupo (cenário separado da sinagoga / escola)
    this.packOutdoor();
    this.outdoorInteractables = [...this.interactables];
    this.outdoorColliders.push(...this.colliders);
    this.outdoorCircles.push(...this.circles);

    this.buildSynagogueInterior();
    this.buildSchoolInterior();
    this.buildLibraryInterior();
    bakeSurfaces(this.outdoor, this.nightLights.emitters);
    this.nightLights.emitters.push(...this.city.batch.emitters);
    this.nightLights.emitters.push(...this.outskirtsEmitters);
    this.nightLights.emitters.push(...this.wingsEmitters);
    this.outdoor.traverse((o) => {
      const mat = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (mat?.userData?.nightSign) this.nightLights.signs.push({ mat, power: 1.2, pos: o.getWorldPosition(new THREE.Vector3()) });
    });
    this.nightLights.build();
    for (const g of [this.shulInterior, this.schoolInterior, this.libraryInterior]) bakeSurfaces(g);
    this.setSynagogueMode(false);
    CharacterRig.surroundings = (rig, out) => this.clothSurroundings(rig, out);
  }

  private envLight: EnvironmentLighting | null = null;

  /** Prepara a iluminação indireta baseada no ambiente. */
  initLighting(renderer: THREE.WebGLRenderer): void {
    this.renderer = renderer;
    this.envLight = new EnvironmentLighting(renderer, this.scene);
    this.applyOutdoorVisibility();
  }

  private clothFocus = { x: 0, z: 0 };
  private readonly horseBody = { kind: 'capsule' as const, a: new THREE.Vector3(), b: new THREE.Vector3(), r: 0.36 };

  /** Paredes, objetos e outros personagens que o tecido pode tocar. */
  private clothSurroundings(rig: CharacterRig, out: Obstacle[]): boolean {
    const { x, z } = rig.root.position;
    const f = this.clothFocus;
    const dist = Math.hypot(x - f.x, z - f.z);
    rig.clothFar = dist > 12;
    if (dist > CLOTH_RANGE) return false;
    if (rig.pose === 'ride') {
      const a = rig.root.rotation.y, fx = Math.sin(a) * 0.45, fz = Math.cos(a) * 0.45;
      const y = 0.95 + this.getRideBob();
      this.horseBody.a.set(x - fx, y, z - fz);
      this.horseBody.b.set(x + fx, y, z + fz);
      out.push(this.horseBody);
      return true;
    }
    const R = 0.9;
    // Os colisores de jogo são um pouco maiores que os objetos visíveis
    for (const c of this.colliders) {
      const m = 0.15;
      if (x < c.minX - R || x > c.maxX + R || z < c.minZ - R || z > c.maxZ + R) continue;
      if (c.maxX - c.minX < 1 || c.maxZ - c.minZ < 1) continue;
      const nx = Math.max(c.minX, Math.min(x, c.maxX)), nz = Math.max(c.minZ, Math.min(z, c.maxZ));
      if (Math.hypot(x - nx, z - nz) < 0.3) continue;
      out.push({ kind: 'box', minX: c.minX + m, maxX: c.maxX - m, minZ: c.minZ + m, maxZ: c.maxZ - m });
    }
    for (const c of this.circles) {
      const d = Math.hypot(x - c.x, z - c.z);
      if (d < c.r + R && d > c.r + 0.2) out.push({ kind: 'cyl', x: c.x, z: c.z, r: c.r * 0.8 });
    }
    for (const n of this.npcs) {
      if (n.rig === rig || !n.mesh.visible) continue;
      if (Math.abs(n.position.x - x) > 1.6 || Math.abs(n.position.z - z) > 1.6 || !this.npcInCurrentScene(n)) continue;
      out.push({ kind: 'cyl', x: n.position.x, z: n.position.z, r: 0.3, maxY: 1.8 });
    }
    if (Math.hypot(x - f.x, z - f.z) > 0.3 && Math.hypot(x - f.x, z - f.z) < 1.6) out.push({ kind: 'cyl', x: f.x, z: f.z, r: 0.3, maxY: 1.8 });
    return true;
  }

  /** Move tudo que não é luz / grupos de cena para o grupo outdoor. */
  private packOutdoor(): void {
    for (const child of [...this.scene.children]) {
      if (
        child === this.outdoor ||
        child === this.shulInterior ||
        child === this.schoolInterior ||
        child === this.libraryInterior
      ) {
        continue;
      }
      if ((child as THREE.Light).isLight || child === this.outdoorSun.target) continue;
      this.outdoor.add(child);
    }
  }

  private addCollider(x: number, z: number, w: number, d: number): void {
    const c = {
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
    };
    if (this.buildingShul) this.shulColliders.push(c);
    else if (this.buildingSchool) this.schoolColliders.push(c);
    else if (this.buildingLibrary) this.libraryColliders.push(c);
    else this.colliders.push(c);
  }

  private addCircle(x: number, z: number, r: number): CircleSolid {
    const c = { x, z, r };
    if (this.buildingShul) this.shulCircles.push(c);
    else if (this.buildingSchool) this.schoolCircles.push(c);
    else if (this.buildingLibrary) this.libraryCircles.push(c);
    else this.circles.push(c);
    return c;
  }

  /** Caixa alinhada ao mundo, expandida se o objeto estiver rotacionado. */
  private addOrientedBox(
    x: number,
    z: number,
    w: number,
    d: number,
    rotY = 0,
  ): void {
    const c = Math.abs(Math.cos(rotY));
    const s = Math.abs(Math.sin(rotY));
    const aw = w * c + d * s;
    const ad = w * s + d * c;
    this.addCollider(x, z, aw + 0.15, ad + 0.15);
  }

  /** Estrada de terra, campos e a segunda vila, ao norte da avenida. */
  private buildOutskirtsRegion(): void {
    const built = buildOutskirts({
      addBox: (x, z, w, d) => this.addCollider(x, z, w, d),
      addCircle: (x, z, r) => this.addCircle(x, z, r),
      isBlocked: (x, z, r) => this.collidesSolid(x, z, r),
    });
    this.scene.add(built.group);
    this.outskirtsEmitters = built.emitters;
    for (const spot of built.animals) this.addPastureAnimal(spot);
    for (const walker of built.walkers) this.addHamletPerson(walker);
  }

  /** Campos, estradas de terra e propriedades a leste e a oeste do mapa. */
  private buildWingsRegion(): void {
    const built = buildWings({
      addBox: (x, z, w, d) => this.addCollider(x, z, w, d),
      addCircle: (x, z, r) => this.addCircle(x, z, r),
      isBlocked: (x, z, r) => this.collidesSolid(x, z, r),
    });
    this.scene.add(built.group);
    this.wingsEmitters = built.emitters;
    for (const spot of built.animals) this.addPastureAnimal(spot);
    for (const walker of built.walkers) this.addHamletPerson(walker);
  }

  /** Carroças com viajantes entre as alas, a avenida norte e a segunda vila. */
  private buildRouteTraffic(): void {
    // As 10 carroças da avenida norte seguem até as alas e voltam, sem teleporte no fim do calçamento.
    this.routeTraffic = new RouteCartTraffic(
      new Rng(2044),
      [...wingCartRoutes(), northTrailRoute()],
      0.04,
      [2, 10, 2],
    );
    this.scene.add(this.routeTraffic.group);
  }

  private addHamletPerson(walker: HamletWalker): void {
    const rig = makePerson(walker.style);
    rig.root.position.set(walker.x, 0, walker.z);
    this.scene.add(rig.root);
    const radius = 0.55;
    this.hamletFolk.push({
      ...walker,
      rig,
      index: 1,
      wait: 0.6,
      phase: { value: 0 },
      circle: this.addCircle(walker.x, walker.z, radius),
      radius,
    });
  }

  private addPastureAnimal(spot: PastureSpot): void {
    const rig = this.makeQuad(spot.kind, spot.color);
    rig.root.position.set(spot.x, 0, spot.z);
    rig.root.rotation.y = spot.rot;
    this.scene.add(rig.root);
    if (spot.kind === 'cow') {
      this.cows.push({
        mesh: rig.root,
        rig,
        points: spot.points,
        index: 1,
        wait: 1.1,
        speed: 0.78,
        radius: 0.75,
        lie: 0,
        lieT: 10,
      });
      return;
    }
    const circle = this.addCircle(spot.x, spot.z, 0.85);
    this.paddock.push({
      mesh: rig.root,
      rig,
      home: new THREE.Vector3(spot.x, 0, spot.z),
      target: new THREE.Vector3(spot.x, 0, spot.z),
      wait: 0.8,
      speed: 0.7,
      circle,
      range: spot.range,
    });
  }

  private updateHamlet(dt: number, paused: boolean, playerPos?: { x: number; z: number }): void {
    for (const person of this.hamletFolk) {
      const hold = () => {
        person.circle.x = person.rig.root.position.x;
        person.circle.z = person.rig.root.position.z;
        applyWalkCycle(person.rig, false, dt, person.phase);
      };
      if (paused) {
        hold();
        continue;
      }
      if (person.wait > 0) {
        person.wait -= dt;
        hold();
        continue;
      }
      const target = person.points[person.index]!;
      const dx = target.x - person.rig.root.position.x;
      const dz = target.z - person.rig.root.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.35) {
        person.index = (person.index + 1) % person.points.length;
        person.wait = 1.4;
        hold();
        continue;
      }
      const step = Math.min(dist, 1.35 * dt);
      const nx = person.rig.root.position.x + (dx / dist) * step;
      const nz = person.rig.root.position.z + (dz / dist) * step;
      const hitPlayer = !!playerPos && (nx - playerPos.x) ** 2 + (nz - playerPos.z) ** 2 < (person.radius + 0.55) ** 2;
      const hitFolk = this.hamletFolk.some((other) => {
        if (other === person) return false;
        const ox = other.rig.root.position.x;
        const oz = other.rig.root.position.z;
        return (nx - ox) ** 2 + (nz - oz) ** 2 < (person.radius + other.radius) ** 2;
      });
      if (!hitPlayer && !hitFolk && !this.collidesSolid(nx, nz, 0.4, person.circle)) {
        person.rig.root.position.x = nx;
        person.rig.root.position.z = nz;
        person.rig.root.rotation.y = Math.atan2(dx, dz);
        person.circle.x = nx;
        person.circle.z = nz;
        applyWalkCycle(person.rig, true, dt, person.phase, { speed: 1.35 });
      } else {
        person.wait = 0.8;
        hold();
      }
    }
  }

  private buildGround(): void {
    this.grass = new DynamicGrass(this.scene);
    this.grass.clearAreas(roadRects());
    this.grass.clearAreas(roadClearRects());
    this.grass.clearAreas(wingClearRects());
    this.scene.add(this.grass.ground(480));

    const addPath = (w: number, d: number, x: number, z: number, y = 0.034) => {
      this.scene.add(cobblePath(w, d, x, y, z));
    };

    // As ruas principais são calçadas pelo CityScape; aqui ficam as ruelas de pedestre.
    addPath(7, 22.4, 0, 34.8, 0.036);
    // Travessa até a praça da biblioteca
    addPath(14, 6.5, 52, -28, 0.034);
    // Rua transversal no fundo norte
    addPath(56, 6.5, 0, 34, 0.033);
    // Travessas laterais no norte
    addPath(6, 20, -18, 30, 0.035);
    addPath(6, 20, 18, 30, 0.035);

  }

  private building(
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    label?: string,
    style: BuildingStyle = 'landmark',
    opts: Partial<BuildingOptions> = {},
  ): void {
    const spec = buildProceduralBuilding(this.city.batch, w, h, style, {
      x, z, depth: d, clearCenter: 1.3, ...opts,
    });
    this.city.remember(x, z, spec);
    const doorZ = z + d / 2 + 0.12;
    this.addCollider(x, z, w + 0.7, d + 0.7);

    if (label === 'inn') {
      this.scene.add(box(0.35, 0.35, 0.08, COLORS.gold, x, 2.4, doorZ + 0.05));
      const star = makeStarOfDavid(0.45, COLORS.gold);
      star.position.set(x, 2.85, doorZ + 0.08);
      this.scene.add(star);
      this.wallLantern(x - 1.05, 2.2, z + d / 2);
      this.interactables.push({
        id: 'inn',
        name: 'Hospedaria',
        position: new THREE.Vector3(x, 0, z + d / 2 + 1.2),
        radius: 2.2,
      });
    }
  }

  private wallLantern(x: number, y: number, wallZ: number): void {
    this.scene.add(box(0.05, 0.05, 0.4, 0x2c3a34, x, y + 0.22, wallZ + 0.2, 'metal'));
    addLantern(this.scene, x, y, wallZ + 0.38);
  }

  /**
   * Fachada da sinagoga no shtetl (sólida) — interior é outro cenário.
   */
  private buildSynagogue(): void {
    const cx = -20;
    const cz = -16;
    const w = 12;
    const d = 12;
    const h = 4.8;

    this.building(cx, cz, w, d, h, undefined, 'sanctuary', { clearCenter: 2 });

    // Cúpula
    const dome = tag(new THREE.Mesh(new THREE.SphereGeometry(2.3, 32, 20), placeholder), 0x2f5f9a, surfaceOf(0x2f5f9a));
    dome.position.set(cx, h + 0.9, cz);
    dome.castShadow = true;
    this.scene.add(dome);
    this.scene.add(cyl(0.18, 0.22, 0.4, COLORS.gold, cx, h + 3.1, cz, 8));

    const doorZ = cz + d / 2 + 0.06;
    const bigStar = makeStarOfDavid(1.4, COLORS.gold);
    bigStar.position.set(cx, 3.6, doorZ + 0.3);
    this.scene.add(bigStar);
    for (const sx of [-1.6, 1.6]) this.wallLantern(cx + sx, 2.3, cz + d / 2);

    this.interactables.push({
      id: 'synagogue',
      name: 'Sinagoga',
      position: new THREE.Vector3(cx, 0, doorZ + 1.3),
      radius: 2.6,
    });
  }

  /** Salão interno — cenário próprio (shtetl fica oculto). */
  private buildSynagogueInterior(): void {
    this.buildingShul = true;
    const add = (o: THREE.Object3D) => this.shulInterior.add(o);

    const w = 14;
    const d = 14;
    const h = 6.5;
    const t = 0.5;

    // Piso + teto (sala fechada) — topo do piso em y=0 para os pés não enterrarem
    const floor = box(w, 0.12, d, 0xa88858, 0, -0.06, 0, 'planks');
    add(floor);
    const ceiling = box(w, 0.2, d, 0x5a4a38, 0, h, 0, 'planks');
    add(ceiling);

    // Quatro paredes opacas (DoubleSide evita “buraco cinza” se a câmera encostar)
    const wallS = box(w, h, t, 0xe8dcc8, 0, h / 2, -d / 2 + t / 2);
    const wallN = box(w, h, t, 0xe8dcc8, 0, h / 2, d / 2 - t / 2);
    const wallW = box(t, h, d, 0xe0d4bc, -w / 2 + t / 2, h / 2, 0);
    const wallE = box(t, h, d, 0xe0d4bc, w / 2 - t / 2, h / 2, 0);
    for (const wall of [wallS, wallN, wallW, wallE]) {
      add(wall);
    }
    // Casca externa — se a câmera passar um pouco da parede, ainda vê madeira (não o void)
    add(box(w + 0.6, h + 0.2, 0.35, 0xd4c8b0, 0, h / 2, d / 2 + 0.2));
    add(box(w + 0.6, h + 0.2, 0.35, 0xd4c8b0, 0, h / 2, -d / 2 - 0.2));
    add(box(0.35, h + 0.2, d + 0.6, 0xd4c8b0, w / 2 + 0.2, h / 2, 0));
    add(box(0.35, h + 0.2, d + 0.6, 0xd4c8b0, -w / 2 - 0.2, h / 2, 0));

    this.addCollider(0, -d / 2 + t / 2, w + 0.4, t + 0.7);
    this.addCollider(0, d / 2 - t / 2, w + 0.4, t + 0.7);
    this.addCollider(-w / 2 + t / 2, 0, t + 0.7, d + 0.4);
    this.addCollider(w / 2 - t / 2, 0, t + 0.7, d + 0.4);

    // Faixa de madeira
    add(box(w - 0.2, 0.15, 0.08, COLORS.wood, 0, 1.0, d / 2 - t - 0.05));
    add(box(w - 0.2, 0.15, 0.08, COLORS.wood, 0, 1.0, -d / 2 + t + 0.05));

    // Estante de sefarim na parede norte (oposta à porta)
    const bookcaseZ = d / 2 - t - 0.45;
    add(makeBookcase(0, bookcaseZ, 4.4));
    this.addOrientedBox(0, bookcaseZ, 4.6, 0.7, 0);

    // Janelas internas (vitral) — só decoração, parede continua fechada
    for (const wz of [-3, 3] as const) {
      add(box(0.08, 1.4, 1.0, 0x4a6a9a, -w / 2 + t + 0.06, 2.4, wz));
      add(box(0.08, 1.4, 1.0, 0x4a6a9a, w / 2 - t - 0.06, 2.4, wz));
    }

    // Aron Kodesh (leste)
    const aronX = w / 2 - t - 0.7;
    add(box(0.85, 3.4, 2.8, COLORS.wood, aronX, 1.8, 0));
    add(box(0.55, 2.8, 2.2, 0x5a3a22, aronX - 0.2, 1.7, 0, 'wood'));
    add(box(0.14, 2.4, 1.9, 0x6a1a2a, aronX - 0.42, 1.6, 0));
    add(box(0.1, 0.18, 1.9, COLORS.gold, aronX - 0.45, 2.75, 0));
    const aronStar = makeStarOfDavid(0.4, COLORS.gold);
    aronStar.position.set(aronX - 0.5, 2.3, 0);
    aronStar.rotation.y = Math.PI / 2;
    add(aronStar);
    add(cyl(0.14, 0.14, 1.2, 0xe8d9b8, aronX - 0.1, 1.55, -0.4, 8));
    add(cyl(0.14, 0.14, 1.2, 0xe8d9b8, aronX - 0.1, 1.55, 0.4, 8));
    add(cyl(0.06, 0.06, 0.22, COLORS.gold, aronX - 0.1, 2.25, -0.4, 6));
    add(cyl(0.06, 0.06, 0.22, COLORS.gold, aronX - 0.1, 2.25, 0.4, 6));
    this.addOrientedBox(aronX, 0, 1.0, 3.0, 0);

    // Ner tamid
    add(cyl(0.07, 0.07, 0.55, COLORS.gold, aronX - 0.85, 3.6, 0, 6));
    const flame = tag(new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 6), placeholder), 0xffc14a, surfaceOf(0xffc14a));
    flame.position.set(aronX - 0.85, 4.0, 0);
    add(flame);

    // Estrela no teto / centro
    const ceilStar = makeStarOfDavid(0.9, COLORS.gold);
    ceilStar.position.set(0, h - 0.35, 0);
    ceilStar.rotation.x = Math.PI / 2;
    add(ceilStar);

    // Bimá + estante (amud) com siddur — altura do peito de quem está em cima
    const bimahTopY = 0.55;
    add(box(3.2, 0.4, 2.6, COLORS.wood, 0, 0.28, 0));
    add(box(3.0, 0.1, 2.4, COLORS.woodLight, 0, 0.5, 0));
    // Amud / estante voltada ao Aron (+X)
    const amudX = 0.72;
    const amudDeskY = bimahTopY + 1.15;
    add(box(0.14, 0.95, 0.14, COLORS.wood, amudX, bimahTopY + 0.5, 0));
    add(box(0.95, 0.1, 0.55, COLORS.wood, amudX, amudDeskY, 0));
    add(box(0.9, 0.04, 0.08, COLORS.wood, amudX, amudDeskY + 0.12, -0.22));
    // Siddur aberto apoiado na estante
    add(box(0.38, 0.05, 0.3, 0x2a1a12, amudX, amudDeskY + 0.06, 0.02));
    add(box(0.17, 0.02, 0.26, 0xf5f0e6, amudX - 0.1, amudDeskY + 0.1, 0.02));
    add(box(0.17, 0.02, 0.26, 0xf0ebe0, amudX + 0.1, amudDeskY + 0.1, 0.02));
    add(box(0.02, 0.015, 0.22, 0xc9a227, amudX, amudDeskY + 0.11, 0.02));
    this.addOrientedBox(0, 0, 3.0, 2.4, 0);

    // Bancos
    for (const bz of [-4, -2, 2, 4] as const) {
      const bench = makeBench(-3.8, bz, Math.PI / 2);
      add(bench);
      this.addOrientedBox(-3.8, bz, 2.2, 0.9, Math.PI / 2);
    }

    // Porta de saída (parede sul)
    add(box(2.2, 2.1, 0.12, COLORS.wood, 0, 1.05, -d / 2 + t + 0.05, 'planks'));
    add(box(0.1, 0.1, 0.1, COLORS.gold, 0.7, 1.05, -d / 2 + t + 0.15));
    this.shulInteractables.push({
      id: 'synagogue',
      name: 'Saída',
      position: new THREE.Vector3(0, 0, -d / 2 + 1.8),
      radius: 2.5,
    });

    // Hazan sobre a bimá, de frente ao Aron (+X), lendo o siddur no amud
    const hazan = this.addNpc('hazan', 'Hazan Hersh', 'hazan', 0.1, 0, true, undefined, this.shulInterior);
    hazan.mesh.position.y = bimahTopY;
    hazan.position.y = bimahTopY;
    hazan.mesh.rotation.y = Math.PI / 2; // olha para o Aron (leste)
    hazan.radius = 0.85;

    const rav = this.addNpc('rav', 'Reb Yankl', 'rav', 4.4, 0.8, true, undefined, this.shulInterior);
    // De costas para o Aron (+X), de frente para os bancos (−X)
    rav.mesh.rotation.y = -Math.PI / 2;
    rav.radius = 0.9;

    // Miniã: alguns nos bancos, outros em pé ( + hazan + rav = 10 )
    const congregants: {
      id: NpcId;
      name: string;
      x: number;
      z: number;
      rotY: number;
      radius?: number;
    }[] = [
      // Nos bancos (oeste), voltados ao Aron
      { id: 'yosl', name: 'Yosl', x: -3.8, z: -4, rotY: Math.PI / 2, radius: 0.55 },
      { id: 'meyer', name: 'Meyer', x: -3.8, z: -2, rotY: Math.PI / 2, radius: 0.55 },
      { id: 'avrom', name: 'Avrom', x: -3.8, z: 2, rotY: Math.PI / 2, radius: 0.55 },
      { id: 'khayim', name: 'Khayim', x: -3.8, z: 4, rotY: Math.PI / 2, radius: 0.55 },
      // Em pé — laterais da bimá
      { id: 'shmuel', name: 'Shmuel', x: 1.6, z: -2.4, rotY: Math.PI / 2 },
      { id: 'velvl', name: 'Velvl', x: 1.6, z: 2.4, rotY: Math.PI / 2 },
      // Em pé — perto da entrada / fundo
      { id: 'berish', name: 'Berish', x: -1.2, z: -5.2, rotY: Math.PI * 0.15 },
      { id: 'dovid', name: 'Dovid', x: -2.4, z: 4.2, rotY: Math.PI * 0.85 },
    ];
    congregants.forEach((c, i) => {
      const npc = this.addNpc(c.id, c.name, 'baal', c.x, c.z, true, undefined, this.shulInterior, { variant: i });
      npc.mesh.rotation.y = c.rotY;
      npc.radius = c.radius ?? 0.65;
      if (c.radius && npc.rig) {
        npc.rig.seatHeight = 0.56;
        npc.rig.localObstacles = [
          { kind: 'box', minX: c.x - 0.29, maxX: c.x + 0.29, minZ: c.z - 1, maxZ: c.z + 1, minY: 0.45, maxY: 0.56 },
          { kind: 'box', minX: c.x - 0.4, maxX: c.x - 0.24, minZ: c.z - 1, maxZ: c.z + 1, minY: 0.5, maxY: 1.0 },
        ];
        npc.rig.setRoutine(['sitPray', 'sitPray', 'sit']);
      } else if (c.id === 'berish' || c.id === 'dovid') {
        npc.rig?.setRoutine(['read', 'pray', 'handsBehind']);
      }
    });

    this.buildingShul = false;
  }

  private isAnyIndoor(): boolean {
    return this.inShul || this.inSchool || this.inLibrary;
  }

  private refreshModeSets(): void {
    this.colliders.length = 0;
    this.circles.length = 0;
    this.interactables.length = 0;
    if (this.inShul) {
      this.colliders.push(...this.shulColliders);
      this.circles.push(...this.shulCircles);
      this.interactables.push(...this.shulInteractables);
    } else if (this.inSchool) {
      this.colliders.push(...this.schoolColliders);
      this.circles.push(...this.schoolCircles);
      this.interactables.push(...this.schoolInteractables);
    } else if (this.inLibrary) {
      this.colliders.push(...this.libraryColliders);
      this.circles.push(...this.libraryCircles);
      this.interactables.push(...this.libraryInteractables);
    } else {
      this.colliders.push(...this.outdoorColliders);
      this.circles.push(...this.outdoorCircles);
      this.interactables.push(...this.outdoorInteractables);
    }
  }

  isInSynagogueScene(): boolean {
    return this.inShul;
  }

  isInSchoolScene(): boolean {
    return this.inSchool;
  }

  isInLibraryScene(): boolean {
    return this.inLibrary;
  }

  private applyOutdoorVisibility(): void {
    const indoor = this.isAnyIndoor();
    this.outdoor.visible = !indoor;
    this.outdoorHemi.visible = !indoor;
    this.outdoorSun.visible = !indoor;
    this.shulInterior.visible = this.inShul;
    this.schoolInterior.visible = this.inSchool;
    this.libraryInterior.visible = this.inLibrary;
    this.shulLight.visible = this.inShul;
    this.shulFill.visible = this.inShul;
    this.schoolLight.visible = this.inSchool;
    this.schoolFill.visible = this.inSchool;
    this.libraryLight.visible = this.inLibrary;
    this.libraryFill.visible = this.inLibrary;
    const env: LightEnv = this.inShul ? 'shul' : this.inSchool ? 'school' : this.inLibrary ? 'library' : 'outdoor';
    this.lightEnv = env;
    this.envLight?.apply(env);
    if (env !== 'outdoor') this.backdrop.setHex(BACKDROP[env]);
    pbrEnv.uPbrIndoor.value = indoor ? 1 : 0;
    const room = { shul: [6.5, 6.5, 6.4], school: [9.6, 8.6, 5.7], library: [15.55, 13.55, 7.87], outdoor: [999, 999, 999] }[env];
    pbrEnv.uPbrRoom.value.set(room[0]!, room[1]!, room[2]!);
  }

  private applyNpcVisibility(): void {
    for (const npc of this.npcs) {
      if (npc.id === 'shloyme') continue; // refreshChapterVisibility
      const isShulNpc = ShtetlWorld.SHUL_NPCS.has(npc.id);
      const isSchoolNpc = ShtetlWorld.SCHOOL_NPCS.has(npc.id);
      if (this.inShul) npc.mesh.visible = isShulNpc;
      else if (this.inSchool) npc.mesh.visible = isSchoolNpc;
      else if (this.inLibrary) npc.mesh.visible = false; // vazia — sem personagens
      else npc.mesh.visible = !isShulNpc && !isSchoolNpc;
    }
  }

  private applyOutdoorSky(): void {
    this.scene.background = new THREE.Color();
    this.scene.fog = new THREE.Fog(0xffffff, 72, 268);
  }

  /** Avança o relógio e aplica o estado de iluminação ao cenário atual. */
  updateDayNight(dt: number, advance: boolean): void {
    const s = this.dayNight.advance(advance ? dt : 0);
    const indoor = this.lightEnv !== 'outdoor';
    const f = this.clothFocus;
    this.nightLights.update(dt, s.artificial, !indoor, f.x, f.z);
    const bg = this.scene.background as THREE.Color, fog = this.scene.fog as THREE.Fog;

    if (!indoor) {
      this.sky.apply(s, dt);
      const sun = this.outdoorSun;
      sun.color.copy(s.lightColor);
      sun.intensity = s.lightIntensity;
      sun.shadow.intensity = s.shadowStrength;
      sun.shadow.radius = s.shadowSoftness;
      sun.shadow.normalBias = 0.04 + (1 - s.lightDir.y) * 0.04;
      sun.position.copy(sun.target.position).addScaledVector(s.lightDir, 80);
      this.outdoorHemi.color.copy(s.ambientSky);
      this.outdoorHemi.groundColor.copy(s.ambientGround);
      this.outdoorHemi.intensity = s.ambientIntensity;
      nightEnv.uEnvTint.value.copy(s.envTint);
      bg.copy(s.horizon); fog.color.copy(s.horizon);
      this.grass?.setDaylight(s.daylight);
      if (this.renderer) this.renderer.toneMappingExposure = s.exposure;
      this.bloom = 0.16 * s.bloom;
      return;
    }

    // Nos interiores, a luz natural diminui e as lâmpadas ganham presença
    const night = 1 - s.daylight;
    const warm = 1 - Math.abs(s.daylight * 2 - 1);
    nightEnv.uEnvTint.value.setRGB(1 - night * 0.38 + warm * 0.05, 1 - night * 0.45 - warm * 0.06, 1 - night * 0.52 - warm * 0.18);
    nightEnv.uSkyLight.value.copy(s.horizon).lerp(s.zenith, 0.3).multiplyScalar(0.35 + s.daylight * 0.65);
    pbrEnv.uIndoorLamp.value = s.artificial * 0.6;
    for (const { light, power, color, fill } of this.roomLights) {
      if (fill) {
        light.intensity = power * (1 - night * 0.4);
        light.color.copy(color).lerp(s.ambientSky, 0.35 * night + 0.3 * warm);
      } else {
        light.intensity = power * (0.9 + s.artificial * 0.2);
        light.color.copy(color).lerp(LAMP_WARM, s.artificial * 0.6);
      }
    }
    bg.copy(this.backdrop).multiplyScalar(1 - night * 0.55);
    fog.color.copy(bg);
    if (this.renderer) this.renderer.toneMappingExposure = 1 + night * 0.08;
    this.bloom = 0.08 * s.bloom;
  }

  setSynagogueMode(inside: boolean): void {
    this.inShul = inside;
    if (inside) {
      this.inSchool = false;
      this.inLibrary = false;
    }
    this.applyOutdoorVisibility();

    if (inside) {
      this.scene.background = new THREE.Color(BACKDROP.shul);
      this.scene.fog = new THREE.Fog(BACKDROP.shul, 12, 28);
    } else if (!this.isAnyIndoor()) {
      this.applyOutdoorSky();
    }

    this.updateDayNight(0, false);
    this.applyNpcVisibility();
    this.refreshModeSets();
    this.refreshChapterVisibility();
  }

  setSchoolMode(inside: boolean): void {
    this.inSchool = inside;
    if (inside) {
      this.inShul = false;
      this.inLibrary = false;
    }
    this.applyOutdoorVisibility();

    if (inside) {
      this.scene.background = new THREE.Color(BACKDROP.school);
      this.scene.fog = new THREE.Fog(BACKDROP.school, 14, 32);
    } else if (!this.isAnyIndoor()) {
      this.applyOutdoorSky();
    }

    this.updateDayNight(0, false);
    this.applyNpcVisibility();
    this.refreshModeSets();
    this.refreshChapterVisibility();
  }

  setLibraryMode(inside: boolean): void {
    this.inLibrary = inside;
    if (inside) {
      this.inShul = false;
      this.inSchool = false;
    }
    this.applyOutdoorVisibility();

    if (inside) {
      this.scene.background = new THREE.Color(BACKDROP.library);
      this.scene.fog = new THREE.Fog(BACKDROP.library, 18, 42);
    } else if (!this.isAnyIndoor()) {
      this.applyOutdoorSky();
    }

    this.updateDayNight(0, false);
    this.applyNpcVisibility();
    this.refreshModeSets();
    this.refreshChapterVisibility();
  }

  spawnInsideSchool(): THREE.Vector3 {
    // Corredor central, perto da porta — longe das carteiras
    return new THREE.Vector3(0, 0, -7.4);
  }

  spawnOutsideSchool(): THREE.Vector3 {
    return this.schoolDoorPos.clone();
  }

  spawnInsideLibrary(): THREE.Vector3 {
    return new THREE.Vector3(0, 0, -11.5);
  }

  /** Grupo do interior da biblioteca (avatares remotos / labels). */
  getLibraryInterior(): THREE.Group {
    return this.libraryInterior;
  }

  spawnOutsideLibrary(): THREE.Vector3 {
    return this.libraryDoorPos.clone();
  }

  /** Casa decorativa com medidas e estilo sorteados. */
  private randomHouse(x: number, z: number, maxW: number, maxH: number): void {
    const spec = rollBuilding(this.city.rng, this.city.nearest(x, z), {
      width: [maxW - 1.6, maxW],
      height: [3, maxH],
      depth: [4.6, 5.6],
    });
    this.building(x, z, spec.width, spec.depth, spec.height, undefined, spec.style, { ...spec, clearCenter: undefined });
  }

  /** Padaria do Yankev — toldo, vitrine de pães, placa. */
  private buildBakery(
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
  ): void {
    this.building(x, z, w, d, h, undefined, 'landmark', {
      wall: 0xffe2b8, roof: 0xb8503a, accent: 0x8a4a2a, noChimney: true, clearCenter: 2.4,
    });
    const doorZ = z + d / 2 + 0.08;

    // Toldo listrado
    this.scene.add(box(w * 0.85, 0.08, 1.4, 0xc45c3a, x, 2.35, doorZ + 0.85));
    this.scene.add(box(w * 0.85, 0.06, 1.4, 0xe8d9b8, x, 2.28, doorZ + 0.85, 'canvas'));
    // Suportes do toldo
    this.scene.add(box(0.08, 0.9, 0.08, COLORS.wood, x - w * 0.35, 1.85, doorZ + 1.4));
    this.scene.add(box(0.08, 0.9, 0.08, COLORS.wood, x + w * 0.35, 1.85, doorZ + 1.4));

    // Placa "BROYT"
    this.scene.add(box(2.2, 0.55, 0.12, COLORS.wood, x, 3.05, doorZ + 0.15));
    this.scene.add(box(1.9, 0.35, 0.08, 0xf0e6d0, x, 3.05, doorZ + 0.22, 'signBlank'));
    // Letras simples (blocos)
    for (const [lx, lw] of [
      [-0.7, 0.18],
      [-0.35, 0.18],
      [0, 0.22],
      [0.4, 0.18],
      [0.75, 0.18],
    ] as [number, number][]) {
      this.scene.add(box(lw, 0.22, 0.06, 0x6e4228, x + lx, 3.05, doorZ + 0.28));
    }

    // Vitrine / balcão na frente (pães)
    this.scene.add(box(2.8, 0.9, 0.7, COLORS.wood, x + 1.6, 0.5, doorZ + 1.1));
    this.scene.add(box(2.6, 0.08, 0.55, COLORS.woodLight, x + 1.6, 0.98, doorZ + 1.1));
    // Pães
    for (const px of [-0.7, -0.2, 0.3, 0.8] as const) {
      this.scene.add(
        cyl(0.16, 0.14, 0.55, 0xd4a060, x + 1.6 + px, 1.15, doorZ + 1.05, 8),
      );
    }
    this.scene.add(box(0.35, 0.2, 0.35, 0xc9a227, x + 2.4, 1.12, doorZ + 1.15, 'matte')); // challah-ish
    this.addOrientedBox(x + 1.6, doorZ + 1.1, 2.9, 0.85, 0);

    // Sacos de farinha na lateral
    this.scene.add(box(0.55, 0.7, 0.45, 0xe8e0d0, x - 3.6, 0.4, doorZ + 0.9));
    this.scene.add(box(0.5, 0.55, 0.4, 0xe0d8c8, x - 3.6, 0.95, doorZ + 0.9));
    this.addCircle(x - 3.6, doorZ + 0.9, 0.55);

    // Janela quente (forno) — brilho âmbar
    this.scene.add(box(0.9, 0.7, 0.08, COLORS.wood, x - 1.8, 1.7, doorZ + 0.08));
    this.scene.add(box(0.7, 0.5, 0.06, 0xffb060, x - 1.8, 1.7, doorZ + 0.12));

    // Chaminé
    this.scene.add(box(0.7, 2.6, 0.7, 0x6a5a4a, x + 2.2, h + 1.3, z - 1.2));
    this.scene.add(box(0.85, 0.15, 0.85, 0x5a4a3a, x + 2.2, h + 2.65, z - 1.2));
  }

  /** Mercado do shtetl — barracas abertas com mercadorias. */
  private buildMarket(x: number, z: number): void {
    this.scene.add(cobblePath(14, 10, x, 0.03, z, 0xf0dcc8));

    const stalls: { sx: number; sz: number; awning: number; kind: 'fruit' | 'books' | 'goods' }[] = [
      { sx: x - 4.2, sz: z + 1.2, awning: 0xc45c3a, kind: 'fruit' },
      { sx: x, sz: z + 1.5, awning: 0x3a6a8a, kind: 'books' },
      { sx: x + 4.2, sz: z + 1.2, awning: 0x6a5a3a, kind: 'goods' },
    ];

    for (const stall of stalls) {
      const { sx, sz, awning, kind } = stall;
      // Estrutura da tenda
      this.scene.add(box(3.2, 0.12, 2.4, COLORS.wood, sx, 1.15, sz));
      this.scene.add(box(3.4, 0.08, 2.6, awning, sx, 2.35, sz + 0.2, 'canvas'));
      this.scene.add(box(0.1, 1.2, 0.1, COLORS.wood, sx - 1.4, 1.7, sz + 1.1));
      this.scene.add(box(0.1, 1.2, 0.1, COLORS.wood, sx + 1.4, 1.7, sz + 1.1));
      this.scene.add(box(0.1, 1.2, 0.1, COLORS.wood, sx - 1.4, 1.7, sz - 0.9));
      this.scene.add(box(0.1, 1.2, 0.1, COLORS.wood, sx + 1.4, 1.7, sz - 0.9));
      // Lanterna pendurada sob o toldo
      this.scene.add(box(0.03, 0.2, 0.03, 0x2c3a34, sx, 2.22, sz + 1.2, 'metal'));
      addLantern(this.scene, sx, 2.0, sz + 1.2, 0.18);
      // Caixotes de base
      this.scene.add(box(0.85, 0.4, 0.65, 0x8a6a48, sx - 0.95, 1.42, sz + 0.15));
      this.scene.add(box(0.85, 0.4, 0.65, 0x7a5a38, sx + 0.95, 1.42, sz + 0.15));
      this.scene.add(box(0.7, 0.35, 0.55, 0x6a4a30, sx, 1.4, sz - 0.55));

      if (kind === 'fruit') { forced = 'produce'; this.fillFruitStall(sx, sz); }
      else if (kind === 'books') this.fillBookStall(sx, sz);
      else this.fillGoodsStall(sx, sz);
      forced = null;

      this.addOrientedBox(sx, sz, 3.3, 2.5, 0);
    }

    this.scene.add(box(2.4, 0.5, 0.1, COLORS.wood, x, 3.0, z + 3.2));
    this.scene.add(box(2.1, 0.32, 0.06, 0xf0e6d0, x, 3.0, z + 3.28, 'sign'));
  }

  /** Frutas e legumes na barraca. */
  private fillFruitStall(sx: number, sz: number): void {
    const y = 1.55;
    // Maçãs
    for (const [ox, oz] of [
      [-1.1, 0.1],
      [-0.95, 0.25],
      [-0.8, 0.05],
      [-1.0, -0.05],
      [-0.85, 0.15],
    ] as const) {
      this.scene.add(cyl(0.09, 0.1, 0.1, 0xb83c2a, sx + ox, y + 0.08, sz + oz, 8));
      this.scene.add(box(0.02, 0.06, 0.02, 0x3a5a28, sx + ox, y + 0.16, sz + oz));
    }
    // Laranjas / cidras
    for (const [ox, oz] of [
      [-0.35, 0.2],
      [-0.2, 0.05],
      [-0.05, 0.18],
      [-0.25, -0.1],
      [-0.1, 0.0],
    ] as const) {
      this.scene.add(cyl(0.1, 0.11, 0.1, 0xe08030, sx + ox, y + 0.08, sz + oz, 8));
    }
    // Uvas (cacho)
    for (let i = 0; i < 8; i++) {
      const gx = sx + 0.35 + (i % 3) * 0.07;
      const gz = sz + 0.05 + Math.floor(i / 3) * 0.08;
      this.scene.add(cyl(0.045, 0.05, 0.05, 0x5a2a6a, gx, y + 0.06 + (i % 2) * 0.04, gz, 6));
    }
    // Pêras
    for (const [ox, oz] of [
      [0.85, 0.15],
      [1.0, 0.0],
      [1.15, 0.2],
      [0.95, 0.25],
    ] as const) {
      this.scene.add(cyl(0.08, 0.1, 0.14, 0xc4c060, sx + ox, y + 0.1, sz + oz, 8));
      this.scene.add(box(0.02, 0.05, 0.02, 0x3a5a28, sx + ox, y + 0.2, sz + oz));
    }
    // Cebolas / beterrabas no caixote de trás
    for (const [ox, oz, c] of [
      [-0.2, -0.55, 0x8a5a3a],
      [0.0, -0.5, 0x7a3a4a],
      [0.2, -0.58, 0x9a6a40],
      [-0.1, -0.65, 0x6a2a3a],
    ] as const) {
      this.scene.add(cyl(0.09, 0.1, 0.09, c, sx + ox, y + 0.02, sz + oz, 8));
    }
    // Melancia
    this.scene.add(cyl(0.22, 0.24, 0.28, 0x2a6a3a, sx + 0.55, y + 0.12, sz - 0.55, 10));
    this.scene.add(box(0.35, 0.02, 0.08, 0x3a8a4a, sx + 0.55, y + 0.2, sz - 0.55));
  }

  /** Livros / seforim na barraca. */
  private fillBookStall(sx: number, sz: number): void {
    const y = 1.52;
    const bookColors = [0x6e2e22, 0x2a3a5a, 0x3a5a3a, 0x5a3a2a, 0x4a2a4a, 0x2a2a28];
    // Pilhas de livros deitados
    let stackY = y;
    for (let i = 0; i < 5; i++) {
      const c = bookColors[i % bookColors.length]!;
      this.scene.add(box(0.38, 0.06, 0.28, c, sx - 1.0, stackY, sz + 0.1, 'leather'));
      this.scene.add(box(0.04, 0.05, 0.26, 0xe8d9b8, sx - 1.0 - 0.17, stackY, sz + 0.1));
      stackY += 0.07;
    }
    stackY = y;
    for (let i = 0; i < 4; i++) {
      const c = bookColors[(i + 2) % bookColors.length]!;
      this.scene.add(box(0.32, 0.055, 0.24, c, sx - 0.45, stackY, sz + 0.2, 'leather'));
      this.scene.add(box(0.03, 0.045, 0.22, 0xf0e6d0, sx - 0.45 - 0.14, stackY, sz + 0.2, 'paper'));
      stackY += 0.06;
    }
    // Livros em pé (como em prateleira)
    for (let i = 0; i < 6; i++) {
      const c = bookColors[i % bookColors.length]!;
      const bx = sx + 0.55 + i * 0.12;
      const h = 0.28 + (i % 3) * 0.04;
      this.scene.add(box(0.1, h, 0.22, c, bx, y + h / 2 - 0.02, sz + 0.05, 'leather'));
      this.scene.add(box(0.02, h * 0.9, 0.2, 0xe8d9b8, bx - 0.04, y + h / 2 - 0.02, sz + 0.05));
    }
    // Sefer maior no centro (capa dourada)
    this.scene.add(box(0.42, 0.12, 0.32, 0x3a2a18, sx + 0.1, y + 0.08, sz - 0.45, 'leather'));
    this.scene.add(box(0.36, 0.04, 0.26, 0xc9a227, sx + 0.1, y + 0.16, sz - 0.45));
    this.scene.add(box(0.08, 0.02, 0.08, COLORS.gold, sx + 0.1, y + 0.19, sz - 0.45));
    // Pergaminhos enrolados
    this.scene.add(cyl(0.06, 0.06, 0.32, 0xe8d9b8, sx - 0.7, y + 0.08, sz - 0.5, 8));
    this.scene.add(cyl(0.055, 0.055, 0.28, 0xd8c8a0, sx - 0.5, y + 0.08, sz - 0.55, 8));
    // Tinteiro
    this.scene.add(cyl(0.07, 0.08, 0.1, 0x2a2a32, sx + 0.9, y + 0.08, sz - 0.5, 8));
    this.scene.add(box(0.02, 0.18, 0.02, 0x5a4030, sx + 1.05, y + 0.12, sz - 0.5));
  }

  /** Tecidos, velas, pães e miudezas. */
  private fillGoodsStall(sx: number, sz: number): void {
    const y = 1.52;
    // Rolos de tecido
    this.scene.add(cyl(0.12, 0.12, 0.55, 0x6a3a55, sx - 1.05, y + 0.1, sz + 0.1, 10, 'wool'));
    this.scene.add(cyl(0.11, 0.11, 0.5, 0x3a5a6a, sx - 0.75, y + 0.1, sz + 0.2, 10));
    this.scene.add(cyl(0.1, 0.1, 0.48, 0xc45c3a, sx - 0.9, y + 0.22, sz + 0.05, 10, 'linen'));
    // Velas
    for (let i = 0; i < 5; i++) {
      const cx = sx - 0.15 + i * 0.12;
      this.scene.add(cyl(0.035, 0.04, 0.22, 0xf0e6d0, cx, y + 0.14, sz + 0.15, 6, 'matte'));
      this.scene.add(box(0.015, 0.05, 0.015, 0x3a2a18, cx, y + 0.28, sz + 0.15));
    }
    // Pães
    this.scene.add(cyl(0.14, 0.16, 0.12, 0xd4a060, sx + 0.7, y + 0.08, sz + 0.1, 8));
    this.scene.add(cyl(0.12, 0.14, 0.1, 0xc49050, sx + 0.95, y + 0.08, sz + 0.2, 8));
    this.scene.add(cyl(0.13, 0.15, 0.11, 0xe0b070, sx + 1.15, y + 0.08, sz + 0.05, 8));
    // Chalá trançada (aproximação)
    this.scene.add(box(0.45, 0.12, 0.18, 0xe8c888, sx + 0.9, y + 0.1, sz - 0.5));
    this.scene.add(box(0.4, 0.06, 0.1, 0xd4a860, sx + 0.9, y + 0.18, sz - 0.5));
    // Ovos em cesta
    this.scene.add(box(0.35, 0.12, 0.28, 0x8a6a40, sx - 0.1, y + 0.04, sz - 0.5, 'straw'));
    this.scene.add(cyl(0.05, 0.055, 0.07, 0xf5ecd8, sx - 0.18, y + 0.14, sz - 0.52, 6, 'matte'));
    this.scene.add(cyl(0.05, 0.055, 0.07, 0xf0e6d0, sx - 0.05, y + 0.14, sz - 0.45, 6, 'matte'));
    this.scene.add(cyl(0.05, 0.055, 0.07, 0xf5ecd8, sx + 0.08, y + 0.14, sz - 0.52, 6, 'matte'));
    // Garrafa / jarro
    this.scene.add(cyl(0.08, 0.1, 0.22, 0x3a6a5a, sx + 0.35, y + 0.14, sz + 0.2, 8));
    this.scene.add(cyl(0.04, 0.05, 0.08, 0x3a6a5a, sx + 0.35, y + 0.28, sz + 0.2, 6));
  }

  /** Shpitol — pequena clínica do shtetl. */
  private buildClinic(x: number, z: number): void {
    const w = 9;
    const d = 6.5;
    const h = 4;
    this.building(x, z, w, d, h, undefined, 'landmark', { wall: 0xf4f6f8, roof: 0x8a3a2e, trim: 0x6a8aa8, accent: 0x4a7aa0 });
    const doorZ = z + d / 2 + 0.14;
    this.scene.add(box(0.7, 0.18, 0.08, 0xa83c3c, x, 2.7, doorZ + 0.05));
    this.scene.add(box(0.18, 0.7, 0.08, 0xa83c3c, x, 2.7, doorZ + 0.05));
    this.scene.add(box(2.0, 0.45, 0.1, COLORS.wood, x, 3.55, doorZ + 0.1));
    this.scene.add(box(1.7, 0.28, 0.06, 0xf0e6d0, x, 3.55, doorZ + 0.16, 'sign'));
  }

  /** Cheder — escola do shtetl. */
  private buildCheder(x: number, z: number): void {
    const w = 8;
    const d = 6;
    const h = 3.6;
    this.building(x, z, w, d, h, undefined, 'landmark', { wall: 0xe4f0d8, roof: 0x3f7a5a, accent: 0x2f5f4a });
    const doorZ = z + d / 2 + 0.06;
    this.scene.add(box(2.3, 0.5, 0.1, 0x2a4a3a, x, 3.15, doorZ + 0.12));
    this.scene.add(box(2.0, 0.32, 0.06, 0xe8d9b8, x, 3.15, doorZ + 0.18, 'sign'));
    this.scene.add(box(2.0, 0.12, 0.55, COLORS.woodLight, x + 2.2, 0.55, doorZ + 1.3));
    this.scene.add(box(0.12, 0.5, 0.12, COLORS.wood, x + 1.4, 0.28, doorZ + 1.5));
    this.scene.add(box(0.12, 0.5, 0.12, COLORS.wood, x + 3.0, 0.28, doorZ + 1.5));
    this.addOrientedBox(x + 2.2, doorZ + 1.3, 2.1, 0.7, 0);
    this.scene.add(box(0.35, 0.12, 0.28, 0x6b3a55, x + 2.0, 0.72, doorZ + 1.25));
    this.scene.add(box(0.32, 0.1, 0.26, 0x3a6a8a, x + 2.0, 0.84, doorZ + 1.25));
  }

  /**
   * Fachada da escola do Reb Leyzer — entrada ornada (estilo da biblioteca).
   * Interior é cenário próprio (como a sinagoga).
   */
  private buildLeyzerSchool(x: number, z: number): void {
    const w = 12;
    const d = 10;
    const h = 5.0;

    // Base de pedra + corpo creme
    this.scene.add(box(w + 1.1, 0.5, d + 1.1, COLORS.stone, x, 0.25, z));
    this.scene.add(box(w, h, d, 0xf5ecd8, x, h / 2 + 0.5, z));
    // Cantoneiras
    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        this.scene.add(
          box(0.4, h + 0.25, 0.4, 0xe8dcc0, x + sx * (w / 2 - 0.12), h / 2 + 0.5, z + sz * (d / 2 - 0.12)),
        );
      }
    }
    // Faixa dourada
    this.scene.add(box(w + 0.15, 0.16, d + 0.15, COLORS.gold, x, 2.05, z, 'stone'));
    // Telhado verde do kheyder
    this.scene.add(box(w + 1.2, 0.42, d + 1.2, 0x2f5f4a, x, h + 0.7, z));
    this.scene.add(box(w * 0.4, 0.5, d + 0.4, 0x244a3a, x, h + 1.05, z));
    this.scene.add(box(w * 0.14, 0.18, d + 0.15, COLORS.gold, x, h + 1.32, z, 'roof'));
    this.addCollider(x, z, w + 0.9, d + 0.9);

    const doorZ = z + d / 2 + 0.08;
    // Escadaria (só visual — sem collider, pra não travar o spawn ao sair)
    this.scene.add(box(4.8, 0.26, 1.5, COLORS.stone, x, 0.18, doorZ + 0.85));
    this.scene.add(box(4.0, 0.26, 1.0, COLORS.stoneDark, x, 0.42, doorZ + 0.4));

    // Colunas da entrada
    for (const sx of [-1.5, 1.5] as const) {
      this.scene.add(cyl(0.2, 0.24, 3.2, 0xf5ecd8, x + sx, 2.2, doorZ + 0.12, 10, 'stone'));
      this.scene.add(box(0.5, 0.16, 0.5, COLORS.gold, x + sx, 3.85, doorZ + 0.12));
      this.scene.add(box(0.5, 0.16, 0.5, COLORS.stone, x + sx, 0.65, doorZ + 0.12));
    }
    // Frontão + estrela
    this.scene.add(box(4.2, 0.22, 0.65, 0x2f5f4a, x, 4.15, doorZ + 0.08));
    this.scene.add(box(3.3, 0.65, 0.14, 0xfff8e8, x, 4.55, doorZ + 0.18));
    const star = makeStarOfDavid(0.48, COLORS.gold);
    star.position.set(x, 4.55, doorZ + 0.3);
    this.scene.add(star);

    // Porta dupla ornamentada
    this.scene.add(box(1.9, 2.55, 0.14, 0x5a3a22, x, 1.75, doorZ, 'planks'));
    this.scene.add(box(0.08, 2.35, 0.06, COLORS.gold, x, 1.75, doorZ + 0.08));
    this.scene.add(box(0.14, 0.14, 0.1, COLORS.gold, x + 0.65, 1.75, doorZ + 0.1));
    this.scene.add(box(0.14, 0.14, 0.1, COLORS.gold, x - 0.65, 1.75, doorZ + 0.1));
    this.scene.add(makeMezuzah(x + 1.1, 2.55, doorZ + 0.06));

    // Janelas com vitral + floreiras
    for (const sx of [-3.8, 3.8] as const) {
      this.scene.add(box(1.9, 2.0, 0.12, COLORS.wood, x + sx, 2.45, doorZ));
      this.scene.add(box(1.6, 1.7, 0.08, 0x7eb6a0, x + sx, 2.45, doorZ + 0.05));
      this.scene.add(box(0.08, 1.7, 0.06, COLORS.gold, x + sx, 2.45, doorZ + 0.1));
      this.scene.add(box(1.6, 0.08, 0.06, COLORS.gold, x + sx, 2.45, doorZ + 0.1));
      this.scene.add(box(2.0, 0.32, 0.5, COLORS.woodLight, x + sx, 1.25, doorZ + 0.22));
      this.scene.add(cyl(0.07, 0.08, 0.11, 0xc45c3a, x + sx - 0.35, 1.48, doorZ + 0.22, 6, 'foliage'));
      this.scene.add(cyl(0.07, 0.08, 0.11, 0xe08030, x + sx, 1.48, doorZ + 0.22, 6));
      this.scene.add(cyl(0.07, 0.08, 0.11, 0x6a3a8a, x + sx + 0.35, 1.48, doorZ + 0.22, 6));
    }

    // Placa Kheyder
    this.scene.add(box(3.6, 0.65, 0.12, 0x2a4a3a, x, 3.4, doorZ + 0.18));
    this.scene.add(box(3.2, 0.42, 0.08, 0xf0e6d0, x, 3.4, doorZ + 0.24, 'sign'));

    // Lanternas
    for (const sx of [-2.4, 2.4] as const) {
      this.scene.add(cyl(0.06, 0.06, 1.3, COLORS.wood, x + sx, 1.4, doorZ + 1.4, 6));
      addLantern(this.scene, x + sx, 2.2, doorZ + 1.4, 0.26, COLORS.gold);
    }

    // Caminho até a rua horizontal (z≈0)
    this.scene.add(cobblePath(7.5, 14, x, 0.021, doorZ + 6.5));

    // Spawn/interação no caminho, longe da fachada e das colunas
    this.schoolDoorPos.set(x, 0, doorZ + 3.2);
    this.interactables.push({
      id: 'school',
      name: 'Escola (Kheyder)',
      position: this.schoolDoorPos.clone(),
      radius: 2.8,
    });
  }

  /** Sala de aula — cenário interno amplo, com corredor central. */
  private buildSchoolInterior(): void {
    this.buildingSchool = true;
    const add = (o: THREE.Object3D) => this.schoolInterior.add(o);

    const w = 20;
    const d = 18;
    const h = 5.8;
    const t = 0.4;

    add(box(w, 0.12, d, 0x9a7c58, 0, -0.06, 0, 'planks'));
    // Tapete do corredor
    add(box(3.2, 0.04, d - 1.2, 0x6e4034, 0, 0.01, 0, 'heavyWool'));
    add(box(w, 0.2, d, 0xe8dcc8, 0, h, 0));

    add(box(w, h, t, 0xf5ecd8, 0, h / 2, -d / 2 + t / 2));
    add(box(w, h, t, 0xf0e6d0, 0, h / 2, d / 2 - t / 2, 'plaster'));
    add(box(t, h, d, 0xefe4ce, -w / 2 + t / 2, h / 2, 0));
    add(box(t, h, d, 0xefe4ce, w / 2 - t / 2, h / 2, 0));
    this.addCollider(0, -d / 2 + t / 2, w + 0.3, t + 0.35);
    this.addCollider(0, d / 2 - t / 2, w + 0.3, t + 0.35);
    this.addCollider(-w / 2 + t / 2, 0, t + 0.35, d + 0.3);
    this.addCollider(w / 2 - t / 2, 0, t + 0.35, d + 0.3);

    // —— Lousa (norte) ——
    const boardZ = d / 2 - t - 0.2;
    add(box(7.2, 3.0, 0.14, COLORS.wood, 0, 2.55, boardZ));
    const boardTex = makeBlackboardTexture();
    const boardMat = new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.9 });
    const board = new THREE.Mesh(new THREE.BoxGeometry(6.6, 2.6, 0.1), boardMat);
    board.position.set(0, 2.55, boardZ - 0.12);
    add(board);
    add(box(1.2, 0.1, 0.28, COLORS.woodLight, 0, 1.15, boardZ - 0.55));
    add(box(0.32, 0.06, 0.1, 0xf5f0e6, -0.3, 1.24, boardZ - 0.55));
    add(box(0.24, 0.08, 0.14, 0x3a3a38, 0.35, 1.25, boardZ - 0.55));

    // Mesa do professor (à frente, sem bloquear o corredor)
    const teachZ = boardZ - 2.4;
    add(box(2.6, 0.12, 1.15, COLORS.wood, 0, 0.95, teachZ));
    add(box(0.12, 0.9, 0.12, COLORS.wood, -1.1, 0.45, teachZ + 0.4));
    add(box(0.12, 0.9, 0.12, COLORS.wood, 1.1, 0.45, teachZ + 0.4));
    add(box(0.12, 0.9, 0.12, COLORS.wood, -1.1, 0.45, teachZ - 0.4));
    add(box(0.12, 0.9, 0.12, COLORS.wood, 1.1, 0.45, teachZ - 0.4));
    add(box(0.5, 0.06, 0.38, 0x3a2a18, -0.4, 1.05, teachZ, 'leather'));
    add(box(0.44, 0.04, 0.32, 0xf0e6d0, -0.4, 1.1, teachZ, 'paper'));
    add(cyl(0.06, 0.07, 0.1, 0x2a2a32, 0.55, 1.08, teachZ + 0.15, 8));
    this.addOrientedBox(0, teachZ, 2.4, 1.0, 0);

    // —— Estantes de livros (paredes laterais + cantos) ——
    const bookColors = [0x6e2e22, 0x2a3a5a, 0x3a5a3a, 0x5a3a2a, 0x4a2a4a, 0x2a2a28, 0x8a5030];
    const placeCase = (x: number, z: number, rotY: number, width = 4.2) => {
      const g = makeBookcase(0, 0, width);
      g.position.set(x, 0, z);
      g.rotation.y = rotY;
      add(g);
      const c = Math.abs(Math.cos(rotY));
      const s = Math.abs(Math.sin(rotY));
      this.addOrientedBox(x, z, 0.55 * c + width * s, width * c + 0.55 * s, 0);
    };
    // makeBookcase: lombadas olham para −Z local → girar para apontar ao centro da sala
    placeCase(-w / 2 + t + 0.55, 4.5, -Math.PI / 2, 4.5); // oeste → +X
    placeCase(-w / 2 + t + 0.55, -1.5, -Math.PI / 2, 4.0);
    placeCase(-w / 2 + t + 0.55, -6.5, -Math.PI / 2, 3.6);
    placeCase(w / 2 - t - 0.55, 4.5, Math.PI / 2, 4.5); // leste → −X
    placeCase(w / 2 - t - 0.55, -1.5, Math.PI / 2, 4.0);
    placeCase(w / 2 - t - 0.55, -6.5, Math.PI / 2, 3.6);
    // Pilhas extras no chão / aparador
    this.addSchoolBookPiles(add, -7.2, 7.2, bookColors);
    this.addSchoolBookPiles(add, 7.2, 7.2, bookColors);

    // —— Carteiras nas laterais (corredor central livre |x| < 2) ——
    const deskPositions: [number, number][] = [
      [-5.2, 2.2],
      [5.2, 2.2],
      [-5.2, -0.8],
      [5.2, -0.8],
      [-5.2, -3.8],
      [5.2, -3.8],
    ];
    for (const [dx, dz] of deskPositions) {
      this.addSchoolDesk(add, dx, dz);
      this.addOrientedBox(dx, dz, 1.25, 1.05, 0);
    }

    // Porta de saída (sul)
    add(box(2.2, 2.3, 0.12, COLORS.wood, 0, 1.15, -d / 2 + t + 0.05, 'planks'));
    add(box(0.1, 0.1, 0.1, COLORS.gold, 0.7, 1.15, -d / 2 + t + 0.15));
    this.schoolInteractables.push({
      id: 'school',
      name: 'Saída',
      position: new THREE.Vector3(0, 0, -d / 2 + 2.2),
      radius: 2.6,
    });

    // Reb Leyzer — à frente da turma, corredor acessível
    const leyzer = this.addNpc(
      'leyzer',
      'Reb Leyzer',
      'melamed',
      0.2,
      teachZ - 1.35,
      true,
      undefined,
      this.schoolInterior,
    );
    leyzer.mesh.rotation.y = Math.PI;
    leyzer.radius = 0.65;
    leyzer.rig?.setRoutine(['teach', 'teach', 'read']);

    // Alunos sentados nas carteiras laterais
    const pupils: { style: PersonStyle; x: number; z: number }[] = [
      { style: 'motl', x: -5.2, z: 1.75 },
      { style: 'berl', x: 5.2, z: 1.75 },
      { style: 'leib', x: -5.2, z: -1.25 },
      { style: 'mendl', x: 5.2, z: -1.25 },
      { style: 'dina', x: -5.2, z: -4.25 },
      { style: 'freyde', x: 5.2, z: -4.25 },
    ];
    for (const p of pupils) {
      const rig = makePerson(p.style, { child: true });
      rig.root.position.set(p.x, 0, p.z);
      rig.root.rotation.y = 0;
      rig.seatHeight = 0.46;
      rig.localObstacles = [
        { kind: 'box', minX: p.x - 0.25, maxX: p.x + 0.25, minZ: p.z - 0.3, maxZ: p.z + 0.15, minY: 0.38, maxY: 0.46 },
        { kind: 'box', minX: p.x - 0.25, maxX: p.x + 0.25, minZ: p.z - 0.4, maxZ: p.z - 0.23, minY: 0.45, maxY: 0.95 },
        { kind: 'box', minX: p.x - 0.62, maxX: p.x + 0.62, minZ: p.z + 0.13, maxZ: p.z + 0.77, minY: 0.74, maxY: 0.82 },
      ];
      rig.setRoutine(['study', 'study', 'sit', 'raiseHand']);
      this.pupils.push(rig);
      add(rig.root);
      this.addCircle(p.x, p.z, 0.38);
    }

    this.buildingSchool = false;
  }

  private addSchoolBookPiles(
    add: (o: THREE.Object3D) => void,
    x: number,
    z: number,
    colors: number[],
  ): void {
    add(box(1.1, 0.7, 0.55, COLORS.wood, x, 0.35, z));
    let y = 0.78;
    for (let i = 0; i < 5; i++) {
      const c = colors[i % colors.length]!;
      add(box(0.55, 0.07, 0.4, c, x, y, z, 'leather'));
      y += 0.08;
    }
    for (let i = 0; i < 4; i++) {
      const c = colors[(i + 2) % colors.length]!;
      const bh = 0.32 + (i % 2) * 0.06;
      add(box(0.1, bh, 0.22, c, x - 0.35 + i * 0.18, 0.78 + bh / 2, z + 0.05, 'leather'));
    }
    this.addOrientedBox(x, z, 1.2, 0.7, 0);
  }

  private addSchoolDesk(
    add: (o: THREE.Object3D) => void,
    x: number,
    z: number,
  ): void {
    add(box(1.25, 0.08, 0.65, COLORS.woodLight, x, 0.78, z));
    add(box(0.08, 0.72, 0.08, COLORS.wood, x - 0.5, 0.36, z - 0.22));
    add(box(0.08, 0.72, 0.08, COLORS.wood, x + 0.5, 0.36, z - 0.22));
    add(box(0.08, 0.72, 0.08, COLORS.wood, x - 0.5, 0.36, z + 0.22));
    add(box(0.08, 0.72, 0.08, COLORS.wood, x + 0.5, 0.36, z + 0.22));
    add(box(0.3, 0.03, 0.22, 0xf5f0e6, x - 0.12, 0.84, z + 0.05));
    add(box(0.18, 0.05, 0.14, 0x5a3a2a, x + 0.28, 0.84, z));
    add(box(0.5, 0.08, 0.45, COLORS.wood, x, 0.42, z - 0.52));
    add(box(0.5, 0.5, 0.08, COLORS.wood, x, 0.7, z - 0.72));
    add(box(0.07, 0.4, 0.07, COLORS.wood, x - 0.18, 0.2, z - 0.38));
    add(box(0.07, 0.4, 0.07, COLORS.wood, x + 0.18, 0.2, z - 0.38));
    add(box(0.07, 0.4, 0.07, COLORS.wood, x - 0.18, 0.2, z - 0.65));
    add(box(0.07, 0.4, 0.07, COLORS.wood, x + 0.18, 0.2, z - 0.65));
  }

  /**
   * A casa mais bela do shtetl — biblioteca de sefarim.
   * Fachada ornada; interior é cenário próprio (sem NPCs).
   */
  private buildGrandLibrary(x: number, z: number): void {
    const w = 14;
    const d = 11;
    const h = 5.4;

    // Base de pedra
    this.scene.add(box(w + 1.2, 0.55, d + 1.2, COLORS.stone, x, 0.28, z));
    // Corpo creme
    this.scene.add(box(w, h, d, 0xfff4e4, x, h / 2 + 0.55, z));
    // Pilares / cantoneiras
    for (const sx of [-1, 1] as const) {
      for (const sz of [-1, 1] as const) {
        this.scene.add(
          box(0.45, h + 0.3, 0.45, 0xf0e0c8, x + sx * (w / 2 - 0.15), h / 2 + 0.55, z + sz * (d / 2 - 0.15)),
        );
      }
    }
    // Faixa dourada
    this.scene.add(box(w + 0.2, 0.18, d + 0.2, COLORS.gold, x, 2.2, z, 'stone'));
    // Telhado azul-ardósia com cumeeira dourada
    this.scene.add(box(w + 1.4, 0.45, d + 1.4, 0x2f4f8a, x, h + 0.75, z));
    this.scene.add(box(w * 0.4, 0.55, d + 0.5, 0x243a6a, x, h + 1.15, z));
    this.scene.add(box(w * 0.15, 0.2, d + 0.2, COLORS.gold, x, h + 1.45, z, 'roof'));
    // Mansardas
    for (const sx of [-3.2, 3.2] as const) {
      this.scene.add(box(2.2, 1.1, 1.4, 0x2f4f8a, x + sx, h + 0.55, z + d / 2 - 0.4));
      this.scene.add(box(1.2, 0.9, 0.1, 0x7eb6d9, x + sx, h + 0.5, z + d / 2 + 0.35));
    }

    this.addCollider(x, z, w + 1.0, d + 1.0);

    const doorZ = z + d / 2 + 0.08;
    // Escadaria (só visual — sem collider pra não travar ao sair)
    this.scene.add(box(5.2, 0.28, 1.6, COLORS.stone, x, 0.2, doorZ + 0.9));
    this.scene.add(box(4.4, 0.28, 1.1, COLORS.stoneDark, x, 0.45, doorZ + 0.45));

    // Colunas da entrada
    for (const sx of [-1.6, 1.6] as const) {
      this.scene.add(cyl(0.22, 0.26, 3.4, 0xf5ecd8, x + sx, 2.3, doorZ + 0.15, 10, 'stone'));
      this.scene.add(box(0.55, 0.18, 0.55, COLORS.gold, x + sx, 4.05, doorZ + 0.15));
      this.scene.add(box(0.55, 0.18, 0.55, COLORS.stone, x + sx, 0.7, doorZ + 0.15));
    }
    // Frontão
    this.scene.add(box(4.6, 0.25, 0.7, 0x2f4f8a, x, 4.35, doorZ + 0.1));
    this.scene.add(box(3.6, 0.7, 0.15, 0xfff8e8, x, 4.75, doorZ + 0.2));
    const star = makeStarOfDavid(0.55, COLORS.gold);
    star.position.set(x, 4.75, doorZ + 0.32);
    this.scene.add(star);

    // Porta dupla ornamentada
    this.scene.add(box(2.0, 2.7, 0.14, 0x5a3a22, x, 1.9, doorZ, 'planks'));
    this.scene.add(box(0.08, 2.5, 0.06, COLORS.gold, x, 1.9, doorZ + 0.08));
    this.scene.add(box(0.14, 0.14, 0.1, COLORS.gold, x + 0.7, 1.9, doorZ + 0.1));
    this.scene.add(box(0.14, 0.14, 0.1, COLORS.gold, x - 0.7, 1.9, doorZ + 0.1));
    this.scene.add(makeMezuzah(x + 1.15, 2.7, doorZ + 0.06));

    // Janelas com vitral + floreiras
    for (const sx of [-4.2, 4.2] as const) {
      this.scene.add(box(2.0, 2.2, 0.12, COLORS.wood, x + sx, 2.6, doorZ));
      this.scene.add(box(1.7, 1.9, 0.08, 0x6a9ad4, x + sx, 2.6, doorZ + 0.05));
      this.scene.add(box(0.08, 1.9, 0.06, COLORS.gold, x + sx, 2.6, doorZ + 0.1));
      this.scene.add(box(1.7, 0.08, 0.06, COLORS.gold, x + sx, 2.6, doorZ + 0.1));
      this.scene.add(box(2.1, 0.35, 0.55, COLORS.woodLight, x + sx, 1.35, doorZ + 0.25));
      this.scene.add(cyl(0.08, 0.09, 0.12, 0xc45c3a, x + sx - 0.4, 1.6, doorZ + 0.25, 6, 'foliage'));
      this.scene.add(cyl(0.08, 0.09, 0.12, 0xe08030, x + sx, 1.6, doorZ + 0.25, 6));
      this.scene.add(cyl(0.08, 0.09, 0.12, 0x6a3a8a, x + sx + 0.4, 1.6, doorZ + 0.25, 6));
    }

    // Placa
    this.scene.add(box(3.8, 0.7, 0.12, 0x2a3a5a, x, 3.55, doorZ + 0.18));
    this.scene.add(box(3.4, 0.45, 0.08, 0xf0e6d0, x, 3.55, doorZ + 0.24, 'sign'));

    // Lanternas
    for (const sx of [-2.6, 2.6] as const) {
      this.scene.add(cyl(0.06, 0.06, 1.4, COLORS.wood, x + sx, 1.5, doorZ + 1.5, 6));
      addLantern(this.scene, x + sx, 2.38, doorZ + 1.5, 0.28, COLORS.gold);
    }

    // Jardim / caminho
    this.scene.add(cobblePath(7, 10, x, 0.021, doorZ + 4.5));
    for (const [ox, oz] of [
      [-4.5, 3],
      [4.5, 3],
      [-5, 6],
      [5, 6],
    ] as const) {
      this.scene.add(cyl(0.55, 0.65, 0.7, 0x3a8a4a, x + ox, 0.35, doorZ + oz, 8));
    }

    this.libraryDoorPos.set(x, 0, doorZ + 3.2);
    this.interactables.push({
      id: 'library',
      name: 'Biblioteca',
      position: this.libraryDoorPos.clone(),
      radius: 2.8,
    });
  }

  /** Interior da biblioteca — salão amplo e aberto (reuniões), sem NPCs. */
  private buildLibraryInterior(): void {
    this.buildingLibrary = true;
    const add = (o: THREE.Object3D) => this.libraryInterior.add(o);

    const w = 32;
    const d = 28;
    const h = 8;
    const t = 0.45;

    add(box(w, 0.14, d, 0x7a5c40, 0, -0.07, 0, 'planks'));
    // Um único tapete central — espaço livre para andar
    add(box(10, 0.05, 14, 0x6a3230, 0, 0.02, 0, 'heavyWool'));
    add(box(w, 0.25, d, 0x5a4030, 0, h, 0, 'planks'));

    add(box(w, h, t, 0xf0e6d0, 0, h / 2, -d / 2 + t / 2, 'plaster'));
    add(box(w, h, t, 0xe8dcc8, 0, h / 2, d / 2 - t / 2));
    add(box(t, h, d, 0xefe4ce, -w / 2 + t / 2, h / 2, 0));
    add(box(t, h, d, 0xefe4ce, w / 2 - t / 2, h / 2, 0));
    this.addCollider(0, -d / 2 + t / 2, w + 0.4, t + 0.45);
    this.addCollider(0, d / 2 - t / 2, w + 0.4, t + 0.45);
    this.addCollider(-w / 2 + t / 2, 0, t + 0.45, d + 0.4);
    this.addCollider(w / 2 - t / 2, 0, t + 0.45, d + 0.4);

    const placeCase = (x: number, z: number, rotY: number, width: number) => {
      const g = makeBookcase(0, 0, width);
      g.position.set(x, 0, z);
      g.rotation.y = rotY;
      add(g);
      const c = Math.abs(Math.cos(rotY));
      const s = Math.abs(Math.sin(rotY));
      this.addOrientedBox(x, z, 0.6 * c + width * s, width * c + 0.6 * s, 0);
    };

    // Poucas estantes só nas paredes — centro livre
    placeCase(-9, d / 2 - t - 0.55, 0, 8);
    placeCase(9, d / 2 - t - 0.55, 0, 8);
    placeCase(-10, -d / 2 + t + 0.55, Math.PI, 7);
    placeCase(10, -d / 2 + t + 0.55, Math.PI, 7);
    placeCase(-w / 2 + t + 0.55, 4, -Math.PI / 2, 8);
    placeCase(-w / 2 + t + 0.55, -6, -Math.PI / 2, 7);
    placeCase(w / 2 - t - 0.55, 4, Math.PI / 2, 8);
    placeCase(w / 2 - t - 0.55, -6, Math.PI / 2, 7);

    // Lustres
    for (const [lx, lz] of [
      [0, 0],
      [-8, 6],
      [8, 6],
      [-8, -6],
      [8, -6],
    ] as const) {
      add(cyl(0.05, 0.05, 1.4, COLORS.gold, lx, h - 0.8, lz, 6));
      add(box(0.75, 0.15, 0.75, COLORS.gold, lx, h - 1.5, lz));
      add(box(0.55, 0.22, 0.55, 0xffe8a8, lx, h - 1.5, lz));
    }

    // Porta de saída
    add(box(2.4, 2.5, 0.14, 0x5a3a22, 0, 1.25, -d / 2 + t + 0.05, 'planks'));
    add(box(0.12, 0.12, 0.1, COLORS.gold, 0.75, 1.25, -d / 2 + t + 0.15));
    this.libraryInteractables.push({
      id: 'library',
      name: 'Saída',
      position: new THREE.Vector3(0, 0, -d / 2 + 2.4),
      radius: 2.8,
    });

    this.buildingLibrary = false;
  }

  /** Oficina / alfaiate do shtetl. */
  private buildWorkshop(x: number, z: number): void {
    const w = 7;
    const d = 5.5;
    const h = 3.3;
    this.building(x, z, w, d, h, undefined, 'landmark', { wall: 0xe0ccb0, roof: 0x6a4a38, accent: 0x6a3a55 });
    const doorZ = z + d / 2 + 0.12;
    this.scene.add(box(1.6, 0.08, 0.9, 0x6a3a55, x + 2.2, 0.85, doorZ + 1.0));
    this.scene.add(cyl(0.22, 0.22, 1.1, 0x3a5a6a, x + 2.2, 1.05, doorZ + 1.0, 8));
    this.addOrientedBox(x + 2.2, doorZ + 1.0, 1.7, 1.0, 0);
    this.scene.add(box(1.6, 0.4, 0.08, COLORS.wood, x, 2.85, doorZ + 0.08));
  }

  /** Celeiro menor + pastos amplos com cavalos. */
  private buildBarn(x: number, z: number): void {
    const w = 6;
    const d = 5;
    const h = 3.2;

    // Celeiro compacto
    this.scene.add(box(w, h, d, 0x6b4a2e, x, h / 2, z, 'planks'));
    this.addCollider(x, z, w + 0.7, d + 0.7);

    const roofL = box(w / 2 + 0.3, 0.28, d + 0.5, 0x5a3a22, x - w / 4, h + 0.45, z, 'roof');
    roofL.rotation.z = 0.38;
    this.scene.add(roofL);
    const roofR = box(w / 2 + 0.3, 0.28, d + 0.5, 0x5a3a22, x + w / 4, h + 0.45, z, 'roof');
    roofR.rotation.z = -0.38;
    this.scene.add(roofR);
    this.scene.add(box(0.3, 0.9, d + 0.2, 0x4a2e18, x, h + 0.85, z));

    const doorZ = z + d / 2 + 0.05;
    this.scene.add(box(2.2, 2.2, 0.12, 0x5a3a1e, x, 1.15, doorZ, 'planks'));
    this.scene.add(box(0.1, 2.2, 0.06, COLORS.woodLight, x, 1.15, doorZ + 0.06));
    this.scene.add(box(1.8, 0.1, 0.06, COLORS.woodLight, x, 1.5, doorZ + 0.08));
    this.scene.add(box(1.8, 0.1, 0.06, COLORS.woodLight, x, 0.85, doorZ + 0.08));
    this.scene.add(box(0.8, 0.6, 0.08, 0xc9a227, x + 1.8, 2.5, doorZ, 'straw'));

    // Um único pasto grande ao sul do celeiro
    const pw = 22;
    const pd = 16;
    const pcx = x + 2;
    const pcz = z - d / 2 - pd / 2 - 1.2;
    this.addPaddock(pcx, pcz, pw, pd);
    this.paddockBox = { minX: pcx - pw / 2 + 1.4, maxX: pcx + pw / 2 - 1.4, minZ: pcz - pd / 2 + 1.4, maxZ: pcz + pd / 2 - 1.4 };

    const horses: [number, number, number, number][] = [
      [pcx - 7, pcz - 4, 0.4, 0x5a4030],
      [pcx - 3, pcz - 1, -1.0, 0x2a2218],
      [pcx + 1, pcz - 5, 1.8, 0x8a6a48],
      [pcx + 5, pcz - 2, 0.2, 0x4a3020],
      [pcx + 8, pcz + 1, -0.9, 0x6a5040],
      [pcx - 5, pcz + 3, 1.3, 0x3a2818],
      [pcx + 2, pcz + 4, -2.0, 0x7a5a38],
      [pcx - 1, pcz + 1, 2.4, 0x4a3828],
      [pcx + 6, pcz - 4.5, -1.5, 0x9a7a58],
      [pcx - 8, pcz + 0.5, 0.8, 0x3a2a1a],
    ];
    for (const [hx, hz, rot, col] of horses) {
      this.addHorse(hx, hz, rot, col);
    }

    // Cavalo montável — fora do cerco, perto da porta do celeiro
    this.spawnRideableHorse(x - 2.5, doorZ + 2.8, Math.PI * 0.15, 0x6a4830);

    // Bebedouros e feno dentro do cerco
    this.scene.add(box(1.4, 0.5, 0.7, COLORS.wood, pcx - 6, 0.28, pcz + 5));
    this.scene.add(box(1.2, 0.12, 0.5, 0x4a7a9a, pcx - 6, 0.52, pcz + 5));
    this.addCircle(pcx - 6, pcz + 5, 0.85);
    this.scene.add(box(1.4, 0.5, 0.7, COLORS.wood, pcx + 7, 0.28, pcz - 5));
    this.scene.add(box(1.2, 0.12, 0.5, 0x4a7a9a, pcx + 7, 0.52, pcz - 5));
    this.addCircle(pcx + 7, pcz - 5, 0.85);
    this.scene.add(box(1.5, 0.45, 1.1, 0xc9a227, pcx + 1, 0.25, pcz + 1, 'straw'));
    this.addCircle(pcx + 1, pcz + 1, 0.9);
    this.scene.add(box(1.3, 0.4, 1.0, 0xc9a227, pcx - 4, 0.22, pcz - 3, 'straw'));
    this.addCircle(pcx - 4, pcz - 3, 0.85);
  }

  private addPaddock(cx: number, cz: number, pw: number, pd: number): void {
    const postsX = Math.max(8, Math.floor(pw / 1.6));
    const postsZ = Math.max(6, Math.floor(pd / 1.6));
    for (let i = 0; i <= postsX; i++) {
      const fx = cx - pw / 2 + (i * pw) / postsX;
      this.scene.add(box(0.09, 0.95, 0.09, COLORS.wood, fx, 0.48, cz - pd / 2));
      this.scene.add(box(0.09, 0.95, 0.09, COLORS.wood, fx, 0.48, cz + pd / 2));
    }
    for (let i = 0; i <= postsZ; i++) {
      const fz = cz - pd / 2 + (i * pd) / postsZ;
      this.scene.add(box(0.09, 0.95, 0.09, COLORS.wood, cx - pw / 2, 0.48, fz));
      this.scene.add(box(0.09, 0.95, 0.09, COLORS.wood, cx + pw / 2, 0.48, fz));
    }
    this.scene.add(box(pw, 0.07, 0.07, COLORS.wood, cx, 0.65, cz - pd / 2));
    this.scene.add(box(pw, 0.07, 0.07, COLORS.wood, cx, 0.65, cz + pd / 2));
    this.scene.add(box(0.07, 0.07, pd, COLORS.wood, cx - pw / 2, 0.65, cz));
    this.scene.add(box(0.07, 0.07, pd, COLORS.wood, cx + pw / 2, 0.65, cz));

  }

  private makeQuad(species: 'cow' | 'horse', color: number): QuadRig {
    return new QuadRig(SPECS[species], quadGeometry(species, color), quadMaterial());
  }

  /** Sela, manta e rédeas presas ao dorso, como no cavalo montável original. */
  private addSaddle(rig: QuadRig): void {
    const chest = rig.bones.chest;
    const base = SPECS.horse.layout.chest.p;
    const put = (w: number, h: number, d: number, color: number, x: number, y: number, z: number, surface: 'leather' | 'wool' = 'leather') => {
      const m = tag(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), placeholder), color, surface);
      m.position.set(x - base[0], y - base[1], z - base[2]);
      m.castShadow = true;
      chest.add(m);
    };
    put(0.55, 0.14, 0.5, 0x5a3020, 0.05, 1.22, 0);
    put(0.5, 0.08, 0.12, 0xc9a227, 0.05, 1.3, 0, 'wool');
    put(0.08, 0.35, 0.08, 0x3a2418, 0.05, 1.05, 0.32);
    put(0.08, 0.35, 0.08, 0x3a2418, 0.05, 1.05, -0.32);
    put(0.04, 0.04, 0.55, 0x2a1a10, 0.55, 1.35, 0);
    // As peças da sela ainda precisam do material final
    chest.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && mesh.userData.pbr) {
        const t = mesh.userData.pbr as { color: number; surface: 'leather' | 'wool' };
        mesh.material = new THREE.MeshStandardMaterial({ color: t.color, roughness: 0.8 });
        delete mesh.userData.pbr;
      }
    });
  }

  private addHorse(x: number, z: number, rotY: number, color: number): void {
    const rig = this.makeQuad('horse', color);
    rig.root.position.set(x, 0, z);
    rig.root.rotation.y = rotY;
    this.scene.add(rig.root);
    const circle = this.addCircle(x, z, 0.85);
    const b = this.paddockBox;
    this.paddock.push({
      mesh: rig.root,
      rig,
      home: new THREE.Vector3(x, 0, z),
      target: new THREE.Vector3(
        THREE.MathUtils.clamp(x + (Math.random() - 0.5) * 3, b.minX, b.maxX),
        0,
        THREE.MathUtils.clamp(z + (Math.random() - 0.5) * 3, b.minZ, b.maxZ),
      ),
      wait: Math.random() * 2,
      speed: 0.68 + Math.random() * 0.1,
      circle,
    });
  }

  private spawnRideableHorse(x: number, z: number, rotY: number, color: number): void {
    const rig = this.makeQuad('horse', color);
    this.addSaddle(rig);
    rig.root.position.set(x, 0, z);
    rig.root.rotation.y = rotY;
    this.scene.add(rig.root);
    this.rideable = { mesh: rig.root, rig, mounted: false, phase: 0, radius: 0.9 };
    this.rideableInteractable = {
      id: 'horse',
      name: 'Cavalo (sela)',
      position: rig.root.position,
      radius: 2.4,
    };
    this.interactables.push(this.rideableInteractable);
  }

  isMounted(): boolean {
    return !!this.rideable?.mounted;
  }

  /** Fase do galope/passo — para som dos cascos. */
  getRidePhase(): number {
    return this.rideable?.rig.hoofPhase() ?? 0;
  }

  getRideBob(): number {
    return this.rideable?.rig.bob ?? 0;
  }

  mountHorse(): boolean {
    if (!this.rideable || this.rideable.mounted) return false;
    if (this.isAnyIndoor()) return false;
    this.rideable.mounted = true;
    return true;
  }

  /** Desce do cavalo ao lado. Retorna a posição do jogador no chão. */
  dismountHorse(): THREE.Vector3 | null {
    if (!this.rideable?.mounted) return null;
    const h = this.rideable.mesh;
    this.rideable.mounted = false;
    const side = new THREE.Vector3(-Math.sin(h.rotation.y), 0, -Math.cos(h.rotation.y));
    return new THREE.Vector3(h.position.x + side.x * 1.4, 0, h.position.z + side.z * 1.4);
  }

  /** Mantém cavalo + sela sincronizados com o jogador enquanto montado. */
  updateRide(
    dt: number,
    player: { x: number; z: number; facing: number; moving: boolean; sprinting?: boolean },
  ): void {
    const h = this.rideable;
    if (!h) return;
    if (h.mounted) {
      h.mesh.position.x = player.x;
      h.mesh.position.z = player.z;
      h.mesh.rotation.y = player.facing - Math.PI / 2;
      const speed = player.moving ? (player.sprinting ? 13 * 1.4 : 13) : 0;
      const gait: Gait = !player.moving ? 'idle' : player.sprinting ? 'gallop' : 'trot';
      h.rig.setDrive({ speed, gait, graze: 0, lookYaw: 0, lookPitch: 0, lie: 0, alert: player.moving ? 0.3 : 0.1, chew: player.moving ? 0 : 0.3 });
      h.rig.update(dt);
      h.phase = h.rig.phase;
      return;
    }
    // Parado perto do celeiro: observa, mastiga e às vezes pasta
    h.rig.setDrive({
      speed: 0, gait: 'idle', graze: 0.15, lookYaw: 0, lookPitch: 0, lie: 0, alert: 0.15,
      chew: 0.45 + Math.sin(performance.now() * 0.001) * 0.2,
    });
    h.rig.update(dt);
  }

  /** Olhar do animal para um ponto, em ângulo relativo ao corpo. */
  private lookAtAnimal(mesh: THREE.Object3D, x: number, z: number): { yaw: number; pitch: number; dist: number } {
    const dx = x - mesh.position.x;
    const dz = z - mesh.position.z;
    const dist = Math.hypot(dx, dz);
    // O modelo olha para +X
    const rel = Math.atan2(-dz, dx) - mesh.rotation.y;
    const yaw = Math.atan2(Math.sin(rel), Math.cos(rel));
    return { yaw: THREE.MathUtils.clamp(yaw, -1.1, 1.1), pitch: 0, dist };
  }

  /** Lago irregular no fundo sul + vacas pastando no gramado em volta. */
  private buildLakeAndCows(): void {
    const cx = -6;
    const cz = -41;

    this.scene.add(makeLake(cx, cz));

    this.addCircle(cx, cz, 4.2);
    this.addCircle(cx + 1.8, cz - 0.6, 2.4);
    this.addCircle(cx - 2.0, cz + 0.8, 2.3);

    const ringR = 7.5;
    const cowColors = [0x6a5040, 0x4a3828, 0x8a6a48, 0x3a2a1c, 0x7a5a38];
    for (let i = 0; i < 5; i++) {
      const margin = (i % 3) * 0.55;
      const points: { x: number; z: number }[] = [];
      const steps = 12;
      const start = (i / 5) * Math.PI * 2;
      for (let s = 0; s < steps; s++) {
        const a = start + (s / steps) * Math.PI * 2;
        const r = ringR + margin;
        points.push({
          x: cx + Math.cos(a) * r,
          z: cz + Math.sin(a) * r * 0.85,
        });
      }
      const rig = this.makeQuad('cow', cowColors[i]!);
      rig.root.position.set(points[0]!.x, 0, points[0]!.z);
      rig.root.rotation.y = Math.atan2(points[1]!.x - points[0]!.x, points[1]!.z - points[0]!.z) - Math.PI / 2;
      this.scene.add(rig.root);
      this.cows.push({
        mesh: rig.root,
        rig,
        points,
        index: 1,
        wait: 1.2 + i * 0.4,
        speed: 0.82 + (i % 3) * 0.08,
        radius: 0.75,
        lie: 0,
        lieT: 8 + i * 3,
      });
    }
  }

  private buildBuildings(): void {
    // Hospedaria (sul)
    this.building(0, -24, 10, 7.5, 4.2, 'inn');

    // Sinagoga — fachada no shtetl; interior é cenário separado
    this.buildSynagogue();

    // Padaria (Yankev) e casa leste (Tsipe)
    this.buildBakery(-20, 8, 8, 6.5, 3.5);
    this.building(20, 8, 8, 6.5, 3.9, undefined, 'landmark', { wall: 0xd8eaf6, roof: 0x4a6aa0, accent: 0x3a5a8a });

    // Escola do Reb Leyzer — oeste e um pouco atrás da rua (z=0)
    this.buildLeyzerSchool(-46, -14);

    // Casa norte + casas extras (espaçadas)
    this.randomHouse(0, 28, 8, 3.8);
    this.randomHouse(21, -31, 7, 6.5); // longe do lago sul
    // (sem casas em ±30,22 — ficavam grudadas nos prédios perto de Yankev/Tsipe)

    // Fundo norte — serviços do shtetl (espaçados, não só casa)
    this.buildMarket(0, 36);
    this.buildClinic(-22, 38);
    this.buildCheder(22, 38);
    this.buildWorkshop(-34, 28);
    this.randomHouse(34, 28, 7, 6);
    this.randomHouse(-12, 41, 6.5, 5.5);
    this.randomHouse(12, 41, 6.5, 5.5);

    // Celeiro com cavalos — afastado a leste
    this.buildBarn(34, -6);

    // Biblioteca — isolada ao sul do pasto do celeiro (sem sobrepor a cerca)
    this.buildGrandLibrary(52, -42);

    // Lago + vacas no fundo sul (longe das ruas)
    this.buildLakeAndCows();


    // Sul e norte fecham o território; leste e oeste abrem as novas regiões rurais.
    this.addCollider(0, -65, 400, 2);
    this.addCollider(-189, 68, 2, 270);
    this.addCollider(189, 68, 2, 270);
    this.addCollider(0, 201, 400, 2);
  }

  /** Símbolos e detalhes judaicos — sempre no gramado, fora das paredes. */
  private buildJewishDetails(): void {
    const plaqueSh = makeHebrewPlaque(-20, 3.1, -16 + 6 - 0.2, 'ש');
    this.scene.add(plaqueSh);
    const plaqueCh = makeHebrewPlaque(20, 2.7, 8 + 3.3, 'ח');
    this.scene.add(plaqueCh);

    const starHouse = makeStarOfDavid(0.45, COLORS.gold);
    starHouse.position.set(20, 3.5, 8 + 3.3);
    this.scene.add(starHouse);

    const starInnSide = makeStarOfDavid(0.4, 0xe8d9b8);
    starInnSide.position.set(0, 3.5, -24 + 3.9);
    this.scene.add(starInnSide);

    // Cerca no gramado oeste da sinagoga
    for (let i = 0; i < 6; i++) {
      const fx = -28 + i * 0.55;
      this.scene.add(box(0.08, 0.7, 0.08, COLORS.wood, fx, 0.35, -16));
    }
    this.scene.add(box(3.2, 0.08, 0.06, COLORS.wood, -26.6, 0.55, -16));
  }

  private buildProps(): void {
    // Menorá grande no círculo central da praça
    const plazaMenorah = makePlazaMenorah(0, 0);
    this.scene.add(plazaMenorah);
    this.addCircle(0, 0, 1.6);

    // Poço no gramado (sudeste da praça)
    const well = makeWell(11, -14);
    this.scene.add(well);
    this.addCircle(11, -14, 1.35);

    // Banco só na frente da casa da Tsipe (padaria sem cadeira/banco na rua)
    const bench2 = makeBench(20, 13.5, Math.PI);
    this.scene.add(bench2);
    this.addOrientedBox(20, 13.5, 2.2, 0.9, Math.PI);

    // Carroça no quintal oeste da padaria
    const cart = makeCart(-27, 8, 0.2);
    this.scene.add(cart);
    this.addOrientedBox(-27, 8, 2.2, 1.5, 0.2);
    this.addCircle(-27, 8, 1.4);

    // Floreiras ao lado das portas
    this.scene.add(box(0.8, 0.35, 0.4, COLORS.wood, 23, 0.2, 12.2));
    this.scene.add(box(0.7, 0.25, 0.3, 0xc45c6a, 23, 0.45, 12.2));
    this.scene.add(box(0.15, 0.35, 0.15, COLORS.leaf, 22.85, 0.7, 12.2));
    this.scene.add(box(0.15, 0.4, 0.15, 0xe8d45a, 23.15, 0.72, 12.2));
    this.addCircle(23, 12.2, 0.65);

    this.scene.add(box(0.8, 0.35, 0.4, COLORS.wood, -23, 0.2, 12.2));
    this.scene.add(box(0.7, 0.25, 0.3, 0x7a9e4a, -23, 0.45, 12.2));
    this.addCircle(-23, 12.2, 0.65);

    // Barril perto da hospedaria
    this.scene.add(cyl(0.35, 0.4, 0.7, COLORS.wood, 5.5, 0.35, -18, 10));
    this.addCircle(5.5, -18, 0.55);

    // Foto perto do poço
    const photo = box(0.55, 0.7, 0.08, COLORS.cream, 12.5, 0.55, -13, 'paper');
    const frame = box(0.65, 0.8, 0.05, COLORS.wood, 12.5, 0.55, -13.05);
    photo.visible = false;
    frame.visible = false;
    this.scene.add(frame);
    this.scene.add(photo);
    this.photoMesh = photo;
    (photo as THREE.Mesh & { frame?: THREE.Object3D }).frame = frame;
  }

  private addNpc(
    id: NpcId,
    name: string,
    style: PersonStyle,
    x: number,
    z: number,
    visible = true,
    patrolPoints?: { x: number; z: number }[],
    parent?: THREE.Object3D,
    look?: MakePersonOpts,
  ): WorldNpc {
    const rig = makePerson(style, look);
    const mesh = rig.root;
    mesh.position.set(x, 0, z);
    mesh.visible = visible;
    (parent ?? this.scene).add(mesh);
    const npc: WorldNpc = {
      id,
      name,
      mesh,
      position: mesh.position,
      radius: 0.72,
      rig,
    };
    if (patrolPoints && patrolPoints.length > 1) {
      npc.patrol = {
        points: patrolPoints,
        index: 0,
        wait: 0.5 + Math.random() * 1.5,
        speed: 1.6 + Math.random() * 0.6,
        phase: { value: Math.random() * Math.PI * 2 },
        dir: 1,
        freeLeft: 0,
        heading: 0,
      };
    }
    if (visible) this.npcs.push(npc);
    return npc;
  }

  private buildNpcs(): void {
    // Rivke: em frente à hospedaria
    const rivke = this.addNpc('rivke', 'Rivke', 'rivke', -4.5, -18.5);
    rivke.mesh.rotation.y = Math.PI;
    // Yankev: em frente à padaria
    const yankev = this.addNpc('yankev', 'Yankev', 'yankev', -18.5, 14.2);
    yankev.mesh.rotation.y = Math.PI / 2;
    // Tsipe: em frente à casa leste
    const tsipe = this.addNpc('tsipe', 'Tsipe', 'tsipe', 20, 13);
    tsipe.mesh.rotation.y = -Math.PI / 2;
    // Shloyme: junto ao poço
    this.shloyme = this.addNpc('shloyme', 'Reb Shloyme', 'shloyme', 9, -14, false);
    this.shloyme.mesh.rotation.y = -Math.PI * 0.65;

    // Moradores que andam pelas ruas (não alteram a história)
    this.addNpc('mendl', 'Mendl', 'mendl', 0, 18, true, [
      { x: 0, z: 18 },
      { x: 0, z: 8 },
      { x: 10, z: 0 },
      { x: 0, z: -8 },
      { x: -10, z: 0 },
      { x: 0, z: 8 },
    ]);
    this.addNpc('khaye', 'Khaye', 'khaye', 16, 0, true, [
      { x: 16, z: 0 },
      { x: 8, z: 0 },
      { x: 0, z: 0 },
      { x: -8, z: 0 },
      { x: -16, z: 0 },
      { x: -8, z: 0 },
      { x: 0, z: 0 },
      { x: 8, z: 0 },
    ]);
    this.addNpc('berl', 'Berl', 'berl', -6, 6, true, [
      { x: -6, z: 6 },
      { x: 6, z: 6 },
      { x: 6, z: -6 },
      { x: -6, z: -6 },
    ]);
    this.addNpc('sora', 'Sora', 'sora', 4, -16, true, [
      { x: 4, z: -16 },
      { x: 0, z: -12 },
      { x: -4, z: -16 },
      { x: 0, z: -20 },
    ]);
    this.addNpc('leib', 'Leib', 'leib', 0, -6, true, [
      { x: 0, z: -6 },
      { x: 0, z: 12 },
      { x: 0, z: 24 },
      { x: 0, z: 12 },
      { x: 0, z: -12 },
      { x: 0, z: -22 },
    ]);
    this.addNpc('dina', 'Dina', 'dina', -14, -4, true, [
      { x: -14, z: -4 },
      { x: -8, z: 0 },
      { x: 0, z: 4 },
      { x: 8, z: 0 },
      { x: 14, z: -4 },
      { x: 8, z: -8 },
      { x: 0, z: -4 },
      { x: -8, z: -8 },
    ]);

    // Norte — rotas na praça aberta (entre a casa z=28 e as barracas z≈37)
    this.addNpc('soyker', 'Itsik der Soykher', 'soyker', -5, 33, true, [
      { x: -7, z: 33 },
      { x: -3, z: 34 },
      { x: 3, z: 34 },
      { x: 7, z: 33 },
      { x: 3, z: 32.5 },
      { x: -3, z: 32.5 },
    ]);
    this.addNpc('rokhel', 'Rokhel', 'rokhel', 10, 33, true, [
      { x: 8, z: 33 },
      { x: 12, z: 32.5 },
      { x: 14, z: 34 },
      { x: 10, z: 34.5 },
      { x: 6, z: 33.5 },
    ]);
    this.addNpc('feldsher', 'Dr. Moyshe', 'feldsher', -22, 33, true, [
      { x: -22, z: 33 },
      { x: -18, z: 32.5 },
      { x: -26, z: 32.5 },
      { x: -24, z: 34 },
    ]);
    this.addNpc('melamed', 'Reb Aron', 'melamed', 22, 33, true, [
      { x: 22, z: 33 },
      { x: 18, z: 32.5 },
      { x: 26, z: 32.5 },
      { x: 24, z: 34 },
    ]);
    this.addNpc('shnayder', 'Hershl der Shnayder', 'shnayder', -32, 23, true, [
      { x: -32, z: 23 },
      { x: -28, z: 23 },
      { x: -28, z: 26 },
      { x: -32, z: 25 },
    ]);
    this.addNpc('freyde', 'Freyde', 'freyde', 32, 23, true, [
      { x: 32, z: 23 },
      { x: 28, z: 23 },
      { x: 28, z: 26 },
      { x: 32, z: 25 },
    ]);
    this.addNpc('motl', 'Motl', 'motl', -9, 33, true, [
      { x: -9, z: 33 },
      { x: -5, z: 34 },
      { x: 0, z: 34.5 },
      { x: 4, z: 33 },
      { x: -2, z: 32.5 },
    ]);

    // Perto da escola (−46,−14) — praticam números / verbos
    this.addNpc('itsik', 'Itsik', 'motl', -42, -4, true, [
      { x: -42, z: -4 },
      { x: -38, z: -2 },
      { x: -44, z: 0 },
      { x: -50, z: -2 },
      { x: -48, z: -6 },
      { x: -42, z: -6 },
    ], undefined, { child: true });
    this.addNpc('golde', 'Golde', 'sora', -50, -2, true, [
      { x: -50, z: -2 },
      { x: -54, z: 0 },
      { x: -48, z: 2 },
      { x: -42, z: 0 },
      { x: -44, z: -4 },
      { x: -50, z: -6 },
    ], undefined, { child: true });

    // Reb Leyzer vive dentro da escola (buildSchoolInterior)
  }

  /** Moradores novos das expansões — todos conversáveis, sem alterar o elenco antigo. */
  private buildExpansionNpcs(): void {
    const place = (
      id: NpcId,
      name: string,
      style: PersonStyle,
      x: number,
      z: number,
      patrol?: { x: number; z: number }[],
      look?: MakePersonOpts,
      routine?: Parameters<CharacterRig['setRoutine']>[0],
      seat?: number,
    ) => {
      const npc = this.addNpc(id, name, style, x, z, true, patrol, undefined, look);
      if (routine) npc.rig?.setRoutine(routine);
      if (seat != null && npc.rig) npc.rig.seatHeight = seat;
      return npc;
    };

    place('yankl', 'Yankl', 'yankl', -16, 80, undefined, undefined, ['work', 'handsOnHips']);
    place('hinde', 'Hinde', 'hinde', -12, 104, undefined, undefined, ['work', 'idle']);
    place('noteh', 'Noteh', 'noteh', 16, 122, undefined, undefined, ['handsOnHips', 'count']);
    place('peshe', 'Peshe', 'peshe', 2, 78, [
      { x: 2, z: 78 }, { x: -1, z: 98 }, { x: -3, z: 118 }, { x: 2, z: 138 }, { x: 3, z: 154 }, { x: 0, z: 120 },
    ]);
    place('fayvl', 'Fayvl', 'fayvl', -6.2, 166.2, [
      { x: -6.2, z: 166.2 }, { x: -2.4, z: 169.4 }, { x: 1.6, z: 166.8 }, { x: -3.8, z: 163.6 },
    ], { child: true });
    place('zelde', 'Zelde', 'zelde', -3.1, 168.5, undefined, undefined, ['sit'], 0.42);

    place('kalmen', 'Kalmen', 'kalmen', 148, 16, undefined, undefined, ['work', 'armsCrossed']);
    place('gitl', 'Gitl', 'gitl', 124.5, -10.2, undefined, undefined, ['sew', 'think']);
    place('yoysef', 'Yoysef', 'yoysef', 128, 8, [
      { x: 128, z: 8 }, { x: 132, z: 12 }, { x: 126, z: 16 }, { x: 122, z: 10 },
    ], { child: true });
    place('bashe', 'Bashe', 'bashe', 138, -36, undefined, undefined, ['idle', 'work']);
    place('alter', 'Alter', 'alter', 131.2, -17.4, undefined, undefined, ['sit'], 0.42);
    place('mortkhe', 'Mortkhe', 'mortkhe', 86, 4, [
      { x: 86, z: 4 }, { x: 112, z: 5 }, { x: 138, z: 3 }, { x: 112, z: 1 }, { x: 86, z: 2 },
    ]);

    place('elye', 'Elye', 'elye', -146, 14, undefined, undefined, ['work', 'handsOnHips']);
    place('toybe', 'Toybe', 'toybe', -116, 22, undefined, undefined, ['offer', 'count']);
    place('mine', 'Mine', 'mine', -124, 32, [
      { x: -124, z: 32 }, { x: -120, z: 36 }, { x: -128, z: 34 }, { x: -126, z: 28 },
    ], { child: true });
    place('sheyne', 'Sheyne', 'sheyne', -136, -32, undefined, undefined, ['work', 'handsClasped']);
    place('henekh', 'Henekh', 'henekh', -129.2, 21.8, undefined, undefined, ['sit'], 0.42);
  }

  private static readonly NPC_SOLID_R = 0.72;

  /** Vento / interação da grama — chamar todo frame. */
  updateGrass(dt: number, player?: GrassPlayerState): void {
    this.grass?.update(dt, player);
    pbrEnv.uPbrTime.value += dt;
    if (player) {
      // Passos fixos evitam tremulação das sombras
      const t = this.outdoorSun.target.position;
      t.set(Math.round(player.x / 4) * 4, 0, Math.round(player.z / 4) * 4 - 8);
    }
    updateWind(dt, this.isAnyIndoor());
    if (player) { this.clothFocus.x = player.x; this.clothFocus.z = player.z; }
    if (!this.isAnyIndoor()) {
      this.routeTraffic?.update(dt, player);
    }
  }

  /** Começa uma conversa: o morador se vira para o jogador. */
  beginConversation(id: string): PersonRig | null {
    this.endConversation();
    const npc = this.npcs.find((n) => n.id === id && n.mesh.visible && this.npcInCurrentScene(n));
    if (!npc?.rig) return null;
    this.talker = { npc, home: this.returning.get(npc) ?? npc.mesh.rotation.y };
    this.returning.delete(npc);
    return npc.rig;
  }

  endConversation(): void {
    if (!this.talker) return;
    const { npc, home } = this.talker;
    npc.rig?.relax();
    if (!npc.patrol) this.returning.set(npc, home);
    this.talker = null;
  }

  private animateCharacters(dt: number, playerPos?: { x: number; z: number }): void {
    if (this.inSchool) for (const p of this.pupils) p.update(dt);
    for (const npc of this.npcs) {
      const rig = npc.rig;
      if (!rig || !npc.mesh.visible || !this.npcInCurrentScene(npc)) continue;
      const talking = this.talker?.npc === npc;
      const dx = playerPos ? playerPos.x - npc.position.x : 99;
      const dz = playerPos ? playerPos.z - npc.position.z : 99;
      const dist = Math.hypot(dx, dz);
      const rel = wrapAngle(Math.atan2(dx, dz) - npc.mesh.rotation.y);
      if (talking) {
        if (rig.seated) rig.lookYaw = THREE.MathUtils.clamp(rel, -1.3, 1.3);
        else npc.mesh.rotation.y += rel * Math.min(1, dt * 6);
      } else {
        const home = this.returning.get(npc);
        if (home != null) {
          const d = wrapAngle(home - npc.mesh.rotation.y);
          npc.mesh.rotation.y += d * Math.min(1, dt * 3);
          if (Math.abs(d) < 0.01) this.returning.delete(npc);
        }
        // Moradores parados acompanham o jogador com o olhar
        const busy = rig.pose === 'pray' || rig.pose === 'sitPray' || rig.pose === 'chant' || rig.pose === 'walk';
        rig.lookYaw = !busy && dist < 4.5 && Math.abs(rel) < 1.8 ? THREE.MathUtils.clamp(rel, -1, 1) : null;
      }
      // Quem patrulha ao ar livre é animado pela própria patrulha
      if (npc.patrol) continue;
      if (dist < 45) rig.update(dt);
    }
  }

  /** Atualiza patrulha e animação dos moradores ambulantes. */
  updateVillagers(
    dt: number,
    paused = false,
    playerPos?: { x: number; z: number },
  ): void {
    this.animateCharacters(dt, playerPos);
    if (this.isAnyIndoor()) return;
    this.updateHamlet(dt, paused, playerPos);
    const playerR = 0.55;

    for (const npc of this.npcs) {
      const patrol = npc.patrol;
      const rig = npc.rig;
      if (!patrol || !rig || !npc.mesh.visible) continue;

      if (paused) {
        applyWalkCycle(rig, false, dt, patrol.phase);
        continue;
      }

      this.unstickNpc(npc);

      if (patrol.wait > 0) {
        patrol.wait -= dt;
        applyWalkCycle(rig, false, dt, patrol.phase);
        continue;
      }

      const stepLen = patrol.speed * dt;

      // Modo livre: virou após bater e anda sem alvo fixo
      if (patrol.freeLeft > 0) {
        patrol.freeLeft -= dt;
        const mx = Math.sin(patrol.heading) * stepLen;
        const mz = Math.cos(patrol.heading) * stepLen;
        if (this.tryNpcStepFull(npc, mx, mz, playerPos, playerR)) {
          npc.mesh.rotation.y = patrol.heading;
          applyWalkCycle(rig, true, dt, patrol.phase, { speed: patrol.speed });
        } else {
          const clear = this.pickClearNpcHeading(npc, patrol.heading, playerPos, playerR);
          if (clear != null) {
            patrol.heading = clear;
            npc.mesh.rotation.y = clear;
            this.tryNpcStepFull(
              npc,
              Math.sin(clear) * stepLen,
              Math.cos(clear) * stepLen,
              playerPos,
              playerR,
            );
            applyWalkCycle(rig, true, dt, patrol.phase, { speed: patrol.speed });
          } else {
            patrol.freeLeft = 0;
            patrol.wait = 0.5 + Math.random() * 0.6;
            applyWalkCycle(rig, false, dt, patrol.phase);
          }
        }
        if (patrol.freeLeft <= 0) this.retargetNpcPatrol(npc);
        continue;
      }

      const target = patrol.points[patrol.index]!;
      const dx = target.x - npc.position.x;
      const dz = target.z - npc.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.45) {
        const n = patrol.points.length;
        patrol.index = (patrol.index + patrol.dir + n) % n;
        patrol.wait = 1.2 + Math.random() * 2.2;
        applyWalkCycle(rig, false, dt, patrol.phase);
        continue;
      }

      const facing = Math.atan2(dx, dz);
      const mx = (dx / dist) * stepLen;
      const mz = (dz / dist) * stepLen;

      if (this.tryNpcStepFull(npc, mx, mz, playerPos, playerR)) {
        npc.mesh.rotation.y = facing;
        applyWalkCycle(rig, true, dt, patrol.phase, { speed: patrol.speed });
      } else {
        // Qualquer bloqueio (parede ou pessoa): vira e anda livre — sem deslizar na parede
        this.beginNpcFreeWalk(npc, facing, playerPos, playerR);
        applyWalkCycle(rig, patrol.freeLeft > 0, dt, patrol.phase, { speed: patrol.speed });
      }
    }

    this.updateCows(dt, paused, playerPos);
  }

  /** Empurra NPC para fora se nasceu / ficou dentro de sólido. */
  private unstickNpc(npc: WorldNpc): void {
    const r = ShtetlWorld.NPC_SOLID_R;
    if (!this.collidesSolid(npc.position.x, npc.position.z, r)) return;
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ];
    for (let dist = 0.4; dist <= 3.2; dist += 0.4) {
      for (const [sx, sz] of dirs) {
        const nx = npc.position.x + sx * dist;
        const nz = npc.position.z + sz * dist;
        if (!this.collidesSolid(nx, nz, r)) {
          npc.position.x = nx;
          npc.position.z = nz;
          return;
        }
      }
    }
  }

  private npcBlockedAt(
    x: number,
    z: number,
    npc: WorldNpc,
    playerPos: { x: number; z: number } | undefined,
    playerR: number,
  ): boolean {
    return (
      this.collidesSolid(x, z, ShtetlWorld.NPC_SOLID_R) ||
      this.hitsActor(x, z, npc.radius, playerPos, playerR, npc) ||
      this.hitsOtherNpc(x, z, npc)
    );
  }

  /** Passo completo (sem deslizar no eixo) — evita andar colado na parede. */
  private tryNpcStepFull(
    npc: WorldNpc,
    mx: number,
    mz: number,
    playerPos: { x: number; z: number } | undefined,
    playerR: number,
  ): boolean {
    const nx = npc.position.x + mx;
    const nz = npc.position.z + mz;
    if (this.npcBlockedAt(nx, nz, npc, playerPos, playerR)) return false;
    npc.position.x = nx;
    npc.position.z = nz;
    return true;
  }

  /** Inicia caminhada livre após colisão — vira e escolhe direção aberta. */
  private beginNpcFreeWalk(
    npc: WorldNpc,
    blockedFacing: number,
    playerPos: { x: number; z: number } | undefined,
    playerR: number,
  ): void {
    const patrol = npc.patrol;
    if (!patrol) return;
    const heading = this.pickClearNpcHeading(npc, blockedFacing, playerPos, playerR);
    if (heading == null) {
      patrol.dir = patrol.dir === 1 ? -1 : 1;
      this.retargetNpcPatrol(npc);
      patrol.wait = 0.4 + Math.random() * 0.5;
      return;
    }
    patrol.heading = heading;
    patrol.freeLeft = 2.2 + Math.random() * 2.5;
    patrol.dir = patrol.dir === 1 ? -1 : 1;
    npc.mesh.rotation.y = heading;
    const step = patrol.speed * (1 / 30);
    this.tryNpcStepFull(
      npc,
      Math.sin(heading) * step,
      Math.cos(heading) * step,
      playerPos,
      playerR,
    );
  }

  /** Escolhe ângulo livre, preferindo virar (~180°) em relação à direção bloqueada. */
  private pickClearNpcHeading(
    npc: WorldNpc,
    blockedFacing: number,
    playerPos: { x: number; z: number } | undefined,
    playerR: number,
  ): number | null {
    const probe = 1.15;
    const offsets = [
      Math.PI,
      Math.PI * 0.85,
      -Math.PI * 0.85,
      Math.PI * 0.65,
      -Math.PI * 0.65,
      Math.PI * 0.5,
      -Math.PI * 0.5,
      Math.PI * 0.35,
      -Math.PI * 0.35,
      Math.PI * 1.15,
      -Math.PI * 1.15,
      Math.PI * 0.25,
      -Math.PI * 0.25,
    ];
    for (let i = offsets.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const a = offsets[i]!;
      offsets[i] = offsets[j]!;
      offsets[j] = a;
    }
    offsets.unshift(Math.PI);

    for (const off of offsets) {
      const angle = blockedFacing + off;
      const nx = npc.position.x + Math.sin(angle) * probe;
      const nz = npc.position.z + Math.cos(angle) * probe;
      if (!this.npcBlockedAt(nx, nz, npc, playerPos, playerR)) return angle;
    }
    return null;
  }

  /** Após desvio livre, aponta para o ponto de patrulha mais próximo no sentido atual. */
  private retargetNpcPatrol(npc: WorldNpc): void {
    const patrol = npc.patrol;
    if (!patrol || patrol.points.length === 0) return;
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < patrol.points.length; i++) {
      const p = patrol.points[i]!;
      const d = Math.hypot(p.x - npc.position.x, p.z - npc.position.z);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    const n = patrol.points.length;
    patrol.index = (best + patrol.dir + n) % n;
  }

  private updateCows(
    dt: number,
    paused: boolean,
    playerPos?: { x: number; z: number },
  ): void {
    for (const cow of this.cows) {
      let moving = false;
      let graze = 1;
      let alert = 0;
      let yaw = 0;
      if (!paused) {
        cow.lieT -= dt;
        if (cow.lie < 0.5 && cow.lieT <= 0 && cow.wait > 0.6) {
          cow.lie = 1;
          cow.lieT = 8 + Math.random() * 7;
        } else if (cow.lie > 0.5 && cow.lieT <= 0) {
          cow.lie = 0;
          cow.lieT = 16 + Math.random() * 10;
        }
        if (playerPos) {
          const look = this.lookAtAnimal(cow.mesh, playerPos.x, playerPos.z);
          if (look.dist < 5.5) {
            alert = THREE.MathUtils.clamp(1 - look.dist / 5.5, 0, 1);
            yaw = look.yaw;
            graze = Math.min(graze, 1 - alert);
            if (look.dist < 2.2) cow.lie = 0;
          }
        }
        if (cow.lie > 0.5) {
          /* deitada: só anima */
        } else if (cow.wait > 0) {
          cow.wait -= dt;
        } else {
          const target = cow.points[cow.index]!;
          const dx = target.x - cow.mesh.position.x;
          const dz = target.z - cow.mesh.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.5) {
            cow.index = (cow.index + 1) % cow.points.length;
            cow.wait = 2.2 + Math.random() * 3.5;
          } else {
            const step = (cow.speed * dt) / dist;
            const nx = cow.mesh.position.x + dx * step;
            const nz = cow.mesh.position.z + dz * step;
            const blocked = !!playerPos && (nx - playerPos.x) ** 2 + (nz - playerPos.z) ** 2 < (cow.radius + 0.55) ** 2;
            if (blocked) cow.wait = 0.6 + Math.random() * 0.8;
            else if (this.collidesSolid(nx, nz, 0.5)) {
              cow.index = (cow.index + 1) % cow.points.length;
              cow.wait = 0.5;
            } else {
              cow.mesh.position.x = nx;
              cow.mesh.position.z = nz;
              const want = Math.atan2(dx, dz) - Math.PI / 2;
              let turn = want - cow.mesh.rotation.y;
              turn = Math.atan2(Math.sin(turn), Math.cos(turn));
              cow.mesh.rotation.y += turn * Math.min(1, dt * 2.2);
              moving = true;
              graze = 0;
            }
          }
        }
      }
      cow.rig.setDrive({
        speed: moving ? cow.speed : 0,
        gait: moving ? 'walk' : 'idle',
        graze: moving ? 0 : graze,
        lookYaw: yaw,
        lookPitch: 0,
        lie: cow.lie,
        alert,
        chew: moving ? 0.2 : 0.9,
      });
      cow.rig.update(dt);
    }
    this.updatePaddock(dt, paused, playerPos);
  }

  private updatePaddock(dt: number, paused: boolean, playerPos?: { x: number; z: number }): void {
    const b = this.paddockBox;
    for (const h of this.paddock) {
      let moving = false;
      let gait: Gait = 'idle';
      let yaw = 0;
      let alert = 0.12;
      let graze = 0.3;
      let speed = 0;
      if (!paused) {
        if (playerPos) {
          const look = this.lookAtAnimal(h.mesh, playerPos.x, playerPos.z);
          if (look.dist < 7) {
            alert = THREE.MathUtils.clamp(1.15 - look.dist / 7, 0.2, 1);
            yaw = look.yaw;
            graze = 0;
          }
        }
        if (h.wait > 0) h.wait -= dt;
        else {
          const dx = h.target.x - h.mesh.position.x;
          const dz = h.target.z - h.mesh.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.45) {
            h.wait = 1.2 + Math.random() * 2.8;
            const range = h.range ?? b;
            h.target.set(
              THREE.MathUtils.clamp(h.home.x + (Math.random() - 0.5) * 6, range.minX, range.maxX),
              0,
              THREE.MathUtils.clamp(h.home.z + (Math.random() - 0.5) * 5, range.minZ, range.maxZ),
            );
          } else {
            speed = dist > 5.2 ? 1.9 : dist > 3.2 ? 1.12 : h.speed;
            const step = (speed * dt) / dist;
            const nx = h.mesh.position.x + dx * step;
            const nz = h.mesh.position.z + dz * step;
            if (!this.collidesSolid(nx, nz, 0.7)) {
              h.mesh.position.x = nx;
              h.mesh.position.z = nz;
              h.circle.x = nx;
              h.circle.z = nz;
              const want = Math.atan2(dx, dz) - Math.PI / 2;
              let turn = want - h.mesh.rotation.y;
              turn = Math.atan2(Math.sin(turn), Math.cos(turn));
              h.mesh.rotation.y += turn * Math.min(1, dt * 3.6);
              moving = true;
              gait = speed > 1.7 ? 'gallop' : speed > 1.05 ? 'trot' : 'walk';
              graze = 0;
            } else h.wait = 0.4;
          }
        }
      }
      h.rig.setDrive({
        speed: moving ? speed : 0,
        gait,
        graze: moving ? 0 : graze,
        lookYaw: yaw,
        lookPitch: alert > 0.45 ? 0.18 : 0,
        lie: 0,
        alert,
        chew: moving ? 0 : 0.2,
      });
      h.rig.update(dt);
    }
  }

  private hitsActor(
    x: number,
    z: number,
    radius: number,
    actor: { x: number; z: number } | undefined,
    actorR: number,
    _self: WorldNpc,
  ): boolean {
    if (!actor) return false;
    const dx = x - actor.x;
    const dz = z - actor.z;
    const min = radius + actorR;
    return dx * dx + dz * dz < min * min;
  }

  private hitsOtherNpc(x: number, z: number, self: WorldNpc): boolean {
    for (const other of this.npcs) {
      if (other === self || !other.mesh.visible) continue;
      const dx = x - other.position.x;
      const dz = z - other.position.z;
      const min = self.radius + other.radius;
      if (dx * dx + dz * dz < min * min) return true;
    }
    return false;
  }

  /** Colisão só com prédios / props (sem NPCs) — para patrulha. */
  private collidesSolid(x: number, z: number, radius: number, ignore?: CircleSolid): boolean {
    for (const c of this.colliders) {
      const nearestX = Math.max(c.minX, Math.min(x, c.maxX));
      const nearestZ = Math.max(c.minZ, Math.min(z, c.maxZ));
      const dx = x - nearestX;
      const dz = z - nearestZ;
      if (dx * dx + dz * dz < radius * radius) return true;
    }
    for (const c of this.circles) {
      if (c === ignore) continue;
      const dx = x - c.x;
      const dz = z - c.z;
      const minDist = radius + c.r;
      if (dx * dx + dz * dz < minDist * minDist) return true;
    }
    return false;
  }

  refreshChapterVisibility(): void {
    if (this.shloyme) {
      const show = GameState.chapter >= 3;
      this.shloyme.mesh.visible = show;
      if (show && !this.npcs.includes(this.shloyme)) {
        this.npcs.push(this.shloyme);
      }
      if (!show) {
        const i = this.npcs.indexOf(this.shloyme);
        if (i >= 0) this.npcs.splice(i, 1);
      }
    }

    if (this.photoMesh) {
      const show =
        GameState.chapter === 4 && !GameState.flags.chapter4Photo;
      this.photoMesh.visible = show;
      const frame = (this.photoMesh as THREE.Mesh & { frame?: THREE.Object3D }).frame;
      if (frame) frame.visible = show;
      // Colisão só quando a foto está no mundo
      // (tratada em collides via posição)
    }
  }

  spawnPlayerNearInn(): THREE.Vector3 {
    return new THREE.Vector3(0, 0, -18);
  }

  spawnPlayerDefault(): THREE.Vector3 {
    return new THREE.Vector3(0, 0, 10);
  }

  /** Está no cenário interno da sinagoga? */
  isInsideSynagogue(_pos?: THREE.Vector3): boolean {
    return this.inShul;
  }

  spawnInsideSynagogue(): THREE.Vector3 {
    // Longe da bimá (centro) — perto da porta de saída/entrada
    return new THREE.Vector3(-2.5, 0, -4.2);
  }

  spawnOutsideSynagogue(): THREE.Vector3 {
    // Logo na frente da porta (sinagoga em -20,-16; porta em z ≈ -10)
    return new THREE.Vector3(-20, 0, -8.2);
  }

  private npcInCurrentScene(npc: WorldNpc): boolean {
    const isShul = ShtetlWorld.SHUL_NPCS.has(npc.id);
    const isSchool = ShtetlWorld.SCHOOL_NPCS.has(npc.id);
    if (this.inShul) return isShul;
    if (this.inSchool) return isSchool;
    if (this.inLibrary) return false;
    return !isShul && !isSchool;
  }

  collides(x: number, z: number, radius = 0.5): boolean {
    for (const c of this.colliders) {
      const nearestX = Math.max(c.minX, Math.min(x, c.maxX));
      const nearestZ = Math.max(c.minZ, Math.min(z, c.maxZ));
      const dx = x - nearestX;
      const dz = z - nearestZ;
      if (dx * dx + dz * dz < radius * radius) return true;
    }

    for (const c of this.circles) {
      const dx = x - c.x;
      const dz = z - c.z;
      const minDist = radius + c.r;
      if (dx * dx + dz * dz < minDist * minDist) return true;
    }

    for (const npc of this.npcs) {
      if (!npc.mesh.visible || !this.npcInCurrentScene(npc)) continue;
      const dx = x - npc.position.x;
      const dz = z - npc.position.z;
      const minDist = radius + npc.radius;
      if (dx * dx + dz * dz < minDist * minDist) return true;
    }

    if (!this.isAnyIndoor()) {
      for (const person of this.hamletFolk) {
        const dx = x - person.rig.root.position.x;
        const dz = z - person.rig.root.position.z;
        const minDist = radius + person.radius;
        if (dx * dx + dz * dz < minDist * minDist) return true;
      }
    }

    if (!this.isAnyIndoor()) {
      for (const cow of this.cows) {
        const dx = x - cow.mesh.position.x;
        const dz = z - cow.mesh.position.z;
        const minDist = radius + cow.radius;
        if (dx * dx + dz * dz < minDist * minDist) return true;
      }
      // Cavalo parado (quando montado, não colide consigo mesmo)
      if (this.rideable && !this.rideable.mounted) {
        const dx = x - this.rideable.mesh.position.x;
        const dz = z - this.rideable.mesh.position.z;
        const minDist = radius + this.rideable.radius;
        if (dx * dx + dz * dz < minDist * minDist) return true;
      }
    }

    if (
      this.photoMesh?.visible &&
      GameState.chapter === 4 &&
      !GameState.flags.chapter4Photo
    ) {
      const dx = x - this.photoMesh.position.x;
      const dz = z - this.photoMesh.position.z;
      if (dx * dx + dz * dz < (radius + 0.45) * (radius + 0.45)) return true;
    }

    return false;
  }

  nearestInteractable(
    pos: THREE.Vector3,
    maxDist = 2.8,
  ): Interactable | WorldNpc | null {
    let best: Interactable | WorldNpc | null = null;
    let bestD = maxDist;

    for (const npc of this.npcs) {
      if (!npc.mesh.visible || !this.npcInCurrentScene(npc)) continue;
      const d = pos.distanceTo(npc.position);
      if (d < bestD) {
        bestD = d;
        best = npc;
      }
    }

    if (
      this.photoMesh?.visible &&
      !this.inShul &&
      GameState.chapter === 4 &&
      !GameState.flags.chapter4Photo
    ) {
      const photoPos = this.photoMesh.position;
      const d = pos.distanceTo(photoPos);
      if (d < bestD) {
        bestD = d;
        best = {
          id: 'photo',
          name: 'Fotografia',
          position: photoPos.clone(),
          radius: 2,
        };
      }
    }

    for (const it of this.interactables) {
      const d = pos.distanceTo(it.position);
      if (d < Math.min(bestD, it.radius)) {
        bestD = d;
        best = it;
      }
    }

    return best;
  }
}

export { makePerson };
