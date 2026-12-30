import type { PoseName } from './poses';

export type PersonStyle =
  | 'rivke' | 'yankev' | 'tsipe' | 'shloyme' | 'player' | 'mendl' | 'khaye' | 'berl' | 'sora' | 'leib' | 'dina'
  | 'hazan' | 'baal' | 'rav' | 'soyker' | 'rokhel' | 'feldsher' | 'melamed' | 'shnayder' | 'freyde' | 'motl'
  | 'yankl' | 'hinde' | 'noteh' | 'peshe' | 'fayvl' | 'zelde'
  | 'kalmen' | 'gitl' | 'yoysef' | 'bashe' | 'alter'
  | 'elye' | 'toybe' | 'mine' | 'sheyne' | 'henekh' | 'mortkhe';

export type Headwear = 'kasket' | 'kippah' | 'brim' | 'mitznefet' | 'tichel' | 'kerchief';
export type Garment = 'jacket' | 'kapote' | 'frock' | 'vest' | 'suspenders' | 'dress' | 'blouse';
export type Prop = 'basket' | 'jug' | 'crate' | 'cloth' | 'medbag' | 'book' | 'torah' | 'none';

export type Look = {
  coat: number; accent: number; hair: number; skin: number; iris: number; lip: number; pants: number;
  female?: boolean;
  scale?: number;
  girth?: number; belly?: number;
  stoop?: number; energy?: number; smile?: number; stern?: number;
  garment: Garment;
  /** Altura da barra do casaco ou da saia. */
  hem?: number;
  shirt?: number; vest?: number; skirt?: number;
  head: Headwear; headColor: number; band?: number;
  beard?: 'short' | 'full' | 'long'; beardColor?: number; payot?: number;
  apron?: number; bib?: boolean;
  shawl?: number; scarf?: number; tallit?: number; tzitzit?: boolean;
  boots?: boolean; shoes?: number; rolled?: boolean;
  extras?: ('satchel' | 'purse' | 'watch' | 'tape' | 'glasses' | 'cravat' | 'gartel' | 'belt' | 'flowers' | 'braid' | 'brooch' | 'keys' | 'patch' | 'goldButtons')[];
  prop?: Prop; propSide?: 'L' | 'R';
  /** Poses de repouso alternadas em cena. */
  idle: PoseName[];
  talk?: PoseName;
  /** Reação a uma boa resposta. */
  pleased?: PoseName;
};

const LINEN = 0xece4d0;

export const CAST: Record<PersonStyle, Look> = {
  // Jovem forasteiro: paletó de viagem, colete, cachecol e bolsa a tiracolo
  player: { coat: 0x8a3c3c, accent: 0x2f4a6e, hair: 0x1e1814, skin: 0xe0b890, iris: 0x3a5a4a, lip: 0x9a5a55, pants: 0x2a2a32,
    scale: 0.92, smile: 1, energy: 1.1, garment: 'jacket', hem: 0.78, vest: 0x2f4a6e, head: 'kasket', headColor: 0x2f4a6e,
    boots: true, shoes: 0x3a2618, extras: ['satchel', 'belt'], idle: ['idle'] },

  // Dona da hospedaria, desconfiada e prática
  rivke: { coat: 0x6b3a55, accent: 0xc4a882, hair: 0xb8b0a8, skin: 0xe2b890, iris: 0x4a6a4a, lip: 0xa85a5a, pants: 0x3a2a32,
    female: true, scale: 0.95, girth: 1.12, belly: 0.02, energy: 0.6, smile: 0.3, stern: 0.6,
    garment: 'dress', hem: 0.1, head: 'tichel', headColor: 0xf4ecd8, band: 0x6b3a55, apron: 0xc4a882, shawl: 0x4e3a40,
    extras: ['keys', 'brooch'], idle: ['handsOnHips', 'armsCrossed', 'work'], pleased: 'nod' },

  // Padeiro apressado, mangas arregaçadas
  yankev: { coat: 0x6e4228, accent: 0xd8c9a8, hair: 0x2a1c14, skin: 0xd4a878, iris: 0x3a4a6a, lip: 0x8a5048, pants: 0x2a2420,
    girth: 1.14, belly: 0.04, energy: 1.3, smile: 0.8, garment: 'suspenders', shirt: 0xd8c9a8, vest: 0x6e4228,
    head: 'kasket', headColor: 0x5a4030, beard: 'short', beardColor: 0x3a2a1c, payot: 0.16,
    apron: 0xf0e8d8, bib: true, rolled: true, idle: ['work', 'handsOnHips', 'work'], talk: 'gesture', pleased: 'joy' },

  // Jovem gentil e curiosa
  tsipe: { coat: 0x3a6a8a, accent: 0xc45c7a, hair: 0x3a2418, skin: 0xe8c4a0, iris: 0x4a5a8a, lip: 0xb85a68, pants: 0x2a2a32,
    female: true, scale: 0.94, girth: 0.95, energy: 0.9, smile: 0.8, garment: 'blouse', shirt: 0xf0e6d4, vest: 0x3a6a8a, hem: 0.1,
    head: 'kerchief', headColor: 0xc45c7a, band: 0xe8d9b8, apron: 0xe8dcc8, extras: ['flowers', 'braid'],
    idle: ['handsClasped', 'idle', 'sew'], pleased: 'joy' },

  // Velho estudioso
  shloyme: { coat: 0x242424, accent: 0xe8e4dc, hair: 0xdcd8d0, skin: 0xd8b090, iris: 0x3a3a4a, lip: 0x8a6a60, pants: 0x181818,
    stoop: 0.12, energy: 0.45, smile: 0.1, stern: 1, garment: 'kapote', hem: 0.3, head: 'brim', headColor: 0x1a1a1a,
    beard: 'long', payot: 0.24, extras: ['goldButtons', 'gartel'], idle: ['read', 'handsBehind', 'read'], pleased: 'nod' },

  // Idoso de cachecol
  mendl: { coat: 0x4a5a48, accent: 0xc4b08a, hair: 0xb0a898, skin: 0xd4a878, iris: 0x4a5a3a, lip: 0x8a6058, pants: 0x2a2a28,
    scale: 0.97, stoop: 0.14, energy: 0.6, smile: 0.1, stern: 1, garment: 'kapote', hem: 0.42, vest: 0x3a4034,
    head: 'kasket', headColor: 0x3a4a38, beard: 'full', payot: 0.18, scarf: 0xc4b08a, boots: true,
    idle: ['handsBehind', 'think'], pleased: 'nod' },
  khaye: { coat: 0x6a4a3a, accent: 0xd8c4a0, hair: 0x8a8078, skin: 0xe0b890, iris: 0x5a4a3a, lip: 0xa85a58, pants: 0x3a2a32,
    female: true, scale: 0.92, girth: 1.1, stoop: 0.12, energy: 0.7, smile: 0.3, stern: 0.5, garment: 'dress', hem: 0.1,
    head: 'tichel', headColor: 0xd8c4a0, band: 0x6a4a3a, apron: 0xe8dcc8, shawl: 0x8a6a4a,
    idle: ['handsClasped', 'idle'], pleased: 'nod' },
  // Rapaz alegre de colete
  berl: { coat: 0x3a5a6a, accent: 0xc9a227, hair: 0x2a1c14, skin: 0xe8c4a0, iris: 0x3a5a6a, lip: 0x9a5a55, pants: 0x2a2a32,
    scale: 0.86, girth: 0.95, energy: 1.2, smile: 1, garment: 'vest', vest: 0x3a5a6a, head: 'kippah', headColor: 0xc9a227,
    payot: 0.12, tzitzit: true, extras: ['belt'], idle: ['idle', 'handsOnHips'], talk: 'gesture', pleased: 'joy' },
  sora: { coat: 0x7a4a6a, accent: 0xe8c070, hair: 0x4a2a18, skin: 0xe8c8a8, iris: 0x5a6a4a, lip: 0xb85a68, pants: 0x2a2a32,
    female: true, scale: 0.86, girth: 0.95, energy: 1.2, smile: 1, garment: 'dress', hem: 0.16,
    head: 'kerchief', headColor: 0xe8c070, band: 0xe8d9b8, apron: 0xe8dcc8, extras: ['braid'],
    idle: ['idle', 'handsBehind'], pleased: 'joy' },
  // Trabalhador simples
  leib: { coat: 0x5a4a3a, accent: 0x8a7050, hair: 0x3a2a1c, skin: 0xd8b090, iris: 0x4a4a3a, lip: 0x8a6058, pants: 0x2a2420,
    scale: 1.02, girth: 1.06, energy: 0.9, smile: 0.8, garment: 'suspenders', shirt: 0xb8a888, vest: 0x5a4a3a,
    head: 'kasket', headColor: 0x4a3a2a, beard: 'short', payot: 0.15, boots: true, tzitzit: true, scarf: 0x8a7050,
    extras: ['patch', 'belt'], idle: ['armsCrossed', 'idle'] },
  dina: { coat: 0x5a6a5a, accent: 0xd4a080, hair: 0x5a3a28, skin: 0xe4c0a0, iris: 0x4a5a4a, lip: 0xa85a60, pants: 0x3a2a32,
    female: true, scale: 0.96, energy: 0.9, smile: 1, garment: 'dress', hem: 0.1,
    head: 'tichel', headColor: 0x5a6a5a, band: 0xd4a080, shawl: 0xd4a080, extras: ['purse', 'brooch'],
    idle: ['handsClasped', 'count'], pleased: 'joy' },

  hazan: { coat: 0x222222, accent: 0xf0ebe0, hair: 0x2a2a2a, skin: 0xd8b090, iris: 0x3a3a4a, lip: 0x8a6058, pants: 0x181818,
    scale: 1.02, energy: 0.7, smile: 0.1, garment: 'kapote', hem: 0.28, head: 'mitznefet', headColor: 0x161616,
    beard: 'full', beardColor: 0x3a3a3a, payot: 0.21, tallit: 0x1a2a6a, idle: ['chant'], pleased: 'nod' },
  baal: { coat: 0x3a3a48, accent: 0xf0ebe0, hair: 0x4a3a28, skin: 0xe0b890, iris: 0x4a5a4a, lip: 0x8a5a55, pants: 0x2a2a32,
    energy: 0.7, smile: 0.1, garment: 'kapote', hem: 0.4, head: 'kippah', headColor: 0x1a1a28,
    beard: 'short', beardColor: 0x3a2a1c, payot: 0.18, tallit: 0x2a2a2a, extras: ['gartel'], idle: ['pray'], pleased: 'nod' },
  rav: { coat: 0x1c1c1c, accent: 0xe8e4dc, hair: 0xd8d4cc, skin: 0xd4a878, iris: 0x3a3a4a, lip: 0x8a6a60, pants: 0x141414,
    girth: 1.08, energy: 0.5, smile: 0.1, stern: 1, garment: 'kapote', hem: 0.26, head: 'brim', headColor: 0x161616,
    beard: 'long', payot: 0.23, tallit: 0x1a3a5a, extras: ['goldButtons'], prop: 'torah', idle: ['holdTorah'], talk: 'holdTorah', pleased: 'holdTorah' },

  // Comerciante próspero
  soyker: { coat: 0x5a4030, accent: 0xc9a227, hair: 0x3a2a1c, skin: 0xd8b090, iris: 0x4a5a3a, lip: 0x8a6058, pants: 0x2a2420,
    girth: 1.18, belly: 0.07, energy: 1.2, smile: 1, garment: 'frock', hem: 0.55, vest: 0x9a7a2a,
    head: 'kasket', headColor: 0x5a4030, beard: 'short', beardColor: 0x3a2a1c, payot: 0.17, apron: 0xd8c9a8,
    extras: ['watch', 'purse'], idle: ['offer', 'count', 'handsOnHips'], talk: 'gesture', pleased: 'joy' },
  rokhel: { coat: 0x6a4a5a, accent: 0xd8c090, hair: 0x4a3a28, skin: 0xe4c0a0, iris: 0x5a4a3a, lip: 0xa85a60, pants: 0x3a2a32,
    female: true, scale: 0.95, girth: 1.1, energy: 1.1, smile: 0.8, garment: 'blouse', shirt: 0xe6dcc4, vest: 0x6a4a5a, hem: 0.12,
    head: 'tichel', headColor: 0xd8c090, band: 0x6a4a5a, apron: 0xe8dcc8, prop: 'basket', propSide: 'L',
    idle: ['offer', 'idle'], talk: 'gesture', pleased: 'joy' },
  // Feldsher: sobrecasaca clara de trabalho e maleta
  feldsher: { coat: 0xe8e0d0, accent: 0xa83c3c, hair: 0xb0a898, skin: 0xd4a878, iris: 0x3a4a5a, lip: 0x8a6058, pants: 0x3a3a40,
    energy: 0.7, smile: 0.1, garment: 'frock', hem: 0.5, vest: 0x5a5050, head: 'kippah', headColor: 0xe8e0d0,
    beard: 'short', payot: 0.14, extras: ['cravat', 'glasses'], prop: 'medbag', propSide: 'L', idle: ['think', 'idle'], pleased: 'nod' },
  melamed: { coat: 0x3a4a48, accent: 0xc4b08a, hair: 0xc8c0b0, skin: 0xd8b090, iris: 0x4a4a3a, lip: 0x8a6a60, pants: 0x2a2a28,
    girth: 0.95, stoop: 0.1, energy: 0.7, smile: 0.1, stern: 1, garment: 'kapote', hem: 0.36, vest: 0x2e3434,
    head: 'kasket', headColor: 0x2a3a38, beard: 'full', payot: 0.18, scarf: 0xc4b08a, extras: ['glasses'],
    prop: 'book', propSide: 'L', idle: ['read', 'handsBehind'], pleased: 'nod' },
  shnayder: { coat: 0x4a5a6a, accent: 0xc9a227, hair: 0x2a2a28, skin: 0xd4a878, iris: 0x3a4a5a, lip: 0x8a6058, pants: 0x2a3038,
    girth: 0.94, stoop: 0.08, energy: 0.8, smile: 0.1, stern: 1, garment: 'vest', vest: 0x4a5a6a,
    head: 'kasket', headColor: 0x4a5a6a, beard: 'short', payot: 0.17, tzitzit: true, extras: ['tape'],
    prop: 'cloth', propSide: 'L', idle: ['sew', 'think'], pleased: 'nod' },
  freyde: { coat: 0x5a3a48, accent: 0xd8b878, hair: 0x3a2a20, skin: 0xe0b898, iris: 0x4a3a2a, lip: 0xa85a58, pants: 0x3a2a30,
    female: true, scale: 0.95, energy: 0.9, smile: 0.8, garment: 'dress', hem: 0.1,
    head: 'tichel', headColor: 0xd8b878, band: 0x5a3a48, apron: 0xe8dcc8, shawl: 0x7a6a58, prop: 'jug', propSide: 'R',
    idle: ['idle', 'wave'] },
  motl: { coat: 0x3a5a48, accent: 0xc4a060, hair: 0x4a3a28, skin: 0xe0b898, iris: 0x4a5a3a, lip: 0x8a6058, pants: 0x2a3a32,
    scale: 0.96, energy: 1.2, smile: 1, garment: 'suspenders', shirt: LINEN, vest: 0x3a5a48,
    head: 'kasket', headColor: 0x3a5a48, beard: 'short', beardColor: 0x3a2a1c, payot: 0.15, rolled: true, boots: true,
    tzitzit: true, scarf: 0xc4a060, prop: 'crate', propSide: 'L', idle: ['handsOnHips', 'idle'], talk: 'gesture', pleased: 'joy' },

  // Expansões — agricultores, pastores, viajantes, crianças, artesãos e idosos
  yankl: { coat: 0x5a4a32, accent: 0xc4b08a, hair: 0x3a2a1c, skin: 0xd4a878, iris: 0x4a5a3a, lip: 0x8a6058, pants: 0x2a2420,
    girth: 1.08, energy: 0.95, smile: 0.6, garment: 'suspenders', shirt: 0xd8c9a8, vest: 0x5a4a32,
    head: 'kasket', headColor: 0x4a3a28, beard: 'short', payot: 0.14, rolled: true, boots: true, tzitzit: true,
    extras: ['belt'], idle: ['work', 'handsOnHips', 'work'], talk: 'gesture', pleased: 'nod' },
  hinde: { coat: 0x6a4a3a, accent: 0xd8c4a0, hair: 0x4a3020, skin: 0xe0b890, iris: 0x4a5a3a, lip: 0xa85a58, pants: 0x3a2a32,
    female: true, scale: 0.94, energy: 0.9, smile: 0.7, garment: 'dress', hem: 0.12,
    head: 'tichel', headColor: 0xd8c4a0, band: 0x6a4a3a, apron: 0xe8dcc8, shawl: 0x8a6a4a, prop: 'jug', propSide: 'R',
    idle: ['work', 'idle'], talk: 'gesture', pleased: 'joy' },
  noteh: { coat: 0x3a4a58, accent: 0xc9a227, hair: 0x2a1c14, skin: 0xd8b090, iris: 0x3a4a5a, lip: 0x8a6058, pants: 0x2a2a32,
    scale: 1.01, energy: 1.0, smile: 0.7, garment: 'vest', vest: 0x3a4a58, shirt: LINEN,
    head: 'kasket', headColor: 0x2a3a48, beard: 'short', payot: 0.15, boots: true, extras: ['belt'],
    idle: ['handsOnHips', 'count'], talk: 'gesture', pleased: 'joy' },
  peshe: { coat: 0x4a5a6a, accent: 0xd8c090, hair: 0x3a2418, skin: 0xe4c0a0, iris: 0x4a5a6a, lip: 0xb85a68, pants: 0x2a2a32,
    female: true, scale: 0.93, energy: 1.05, smile: 0.8, garment: 'blouse', shirt: 0xf0e6d4, vest: 0x4a5a6a, hem: 0.12,
    head: 'kerchief', headColor: 0x6a7a8a, band: 0xe8d9b8, extras: ['satchel', 'braid'],
    idle: ['idle', 'handsBehind'], talk: 'gesture', pleased: 'joy' },
  fayvl: { coat: 0x6a5a3a, accent: 0xc9a227, hair: 0x2a1c14, skin: 0xe8c4a0, iris: 0x3a5a4a, lip: 0x9a5a55, pants: 0x2a2a32,
    scale: 0.84, energy: 1.25, smile: 1, garment: 'vest', vest: 0x6a5a3a, head: 'kippah', headColor: 0x3a2a1c,
    payot: 0.12, tzitzit: true, idle: ['idle', 'wave'], talk: 'gesture', pleased: 'joy' },
  zelde: { coat: 0x5a3a48, accent: 0xd8c4a0, hair: 0xb0a898, skin: 0xd8b090, iris: 0x4a3a2a, lip: 0xa85a58, pants: 0x3a2a32,
    female: true, scale: 0.9, girth: 1.08, stoop: 0.14, energy: 0.5, smile: 0.4, garment: 'dress', hem: 0.08,
    head: 'tichel', headColor: 0xe8dcc8, band: 0x5a3a48, shawl: 0x7a6a58, extras: ['brooch'],
    idle: ['sit', 'handsClasped'], pleased: 'nod' },
  kalmen: { coat: 0x4a3a28, accent: 0xb8a070, hair: 0x2a2218, skin: 0xd4a878, iris: 0x3a4a3a, lip: 0x8a6058, pants: 0x242018,
    girth: 1.1, energy: 0.9, smile: 0.5, garment: 'suspenders', shirt: 0xc4b08a, vest: 0x4a3a28,
    head: 'kasket', headColor: 0x3a2a1c, beard: 'full', payot: 0.16, boots: true, rolled: true,
    idle: ['work', 'armsCrossed'], talk: 'gesture', pleased: 'nod' },
  gitl: { coat: 0x3a5a58, accent: 0xe8d9b8, hair: 0x4a2a18, skin: 0xe4c0a0, iris: 0x4a5a4a, lip: 0xa85a60, pants: 0x3a2a32,
    female: true, scale: 0.95, energy: 0.85, smile: 0.7, garment: 'blouse', shirt: 0xece4d0, vest: 0x3a5a58, hem: 0.14,
    head: 'tichel', headColor: 0xe8d9b8, band: 0x3a5a58, apron: 0xd8c9a8, prop: 'cloth', propSide: 'L', extras: ['tape'],
    idle: ['sew', 'think'], talk: 'gesture', pleased: 'joy' },
  yoysef: { coat: 0x3a4a6a, accent: 0xc4a060, hair: 0x3a2418, skin: 0xe8c8a8, iris: 0x3a5a6a, lip: 0x9a5a55, pants: 0x2a2a32,
    scale: 0.82, energy: 1.3, smile: 1, garment: 'jacket', hem: 0.8, head: 'kasket', headColor: 0x3a4a6a,
    payot: 0.11, tzitzit: true, idle: ['idle', 'count'], talk: 'talk', pleased: 'joy' },
  bashe: { coat: 0x5a4a58, accent: 0xd4a080, hair: 0x5a3a28, skin: 0xe0b898, iris: 0x4a3a2a, lip: 0xa85a58, pants: 0x3a2a32,
    female: true, scale: 0.96, energy: 0.95, smile: 0.8, garment: 'dress', hem: 0.12,
    head: 'kerchief', headColor: 0xd4a080, band: 0x5a4a58, shawl: 0x6a5a48, prop: 'basket', propSide: 'L',
    idle: ['idle', 'work'], talk: 'gesture', pleased: 'joy' },
  alter: { coat: 0x3a3a40, accent: 0xc4b08a, hair: 0xd0ccc4, skin: 0xd4a878, iris: 0x3a3a4a, lip: 0x8a6a60, pants: 0x1c1c20,
    scale: 0.96, stoop: 0.16, energy: 0.45, smile: 0.2, stern: 0.6, garment: 'kapote', hem: 0.4, vest: 0x2a2a30,
    head: 'kasket', headColor: 0x2a2a30, beard: 'long', payot: 0.2, scarf: 0xc4b08a, boots: true,
    idle: ['sit', 'think'], pleased: 'nod' },
  elye: { coat: 0x5a4634, accent: 0xd8c9a8, hair: 0x4a3020, skin: 0xd8b090, iris: 0x4a5a3a, lip: 0x8a6058, pants: 0x2a2420,
    girth: 1.06, energy: 1.0, smile: 0.7, garment: 'suspenders', shirt: LINEN, vest: 0x5a4634,
    head: 'brim', headColor: 0x5a4634, beard: 'short', payot: 0.14, boots: true, extras: ['patch'],
    idle: ['work', 'handsOnHips'], talk: 'gesture', pleased: 'joy' },
  toybe: { coat: 0x6a3a4a, accent: 0xe8c070, hair: 0x3a2418, skin: 0xe4c0a0, iris: 0x5a4a3a, lip: 0xb85a68, pants: 0x3a2a32,
    female: true, scale: 0.94, girth: 1.06, energy: 1.05, smile: 0.9, garment: 'dress', hem: 0.1,
    head: 'tichel', headColor: 0xe8c070, band: 0x6a3a4a, apron: 0xe8dcc8, prop: 'basket', propSide: 'R', extras: ['purse'],
    idle: ['offer', 'count'], talk: 'gesture', pleased: 'joy' },
  mine: { coat: 0x7a4a5a, accent: 0xe8c070, hair: 0x4a2a18, skin: 0xe8c8a8, iris: 0x5a6a4a, lip: 0xb85a68, pants: 0x2a2a32,
    female: true, scale: 0.82, energy: 1.25, smile: 1, garment: 'dress', hem: 0.18,
    head: 'kerchief', headColor: 0xe8c070, extras: ['braid', 'flowers'], idle: ['idle', 'wave'], pleased: 'joy' },
  sheyne: { coat: 0x4a5a48, accent: 0xd8c4a0, hair: 0x8a8078, skin: 0xe0b890, iris: 0x4a5a3a, lip: 0xa85a58, pants: 0x3a2a32,
    female: true, scale: 0.93, stoop: 0.08, energy: 0.75, smile: 0.6, garment: 'dress', hem: 0.1,
    head: 'tichel', headColor: 0xd8c4a0, band: 0x4a5a48, apron: 0xe8dcc8, shawl: 0x6a5a40, prop: 'jug', propSide: 'L',
    idle: ['work', 'handsClasped'], talk: 'gesture', pleased: 'nod' },
  henekh: { coat: 0x4a4038, accent: 0xc4b08a, hair: 0xc8c0b0, skin: 0xd4a878, iris: 0x4a4a3a, lip: 0x8a6a60, pants: 0x2a2a28,
    scale: 0.95, stoop: 0.15, energy: 0.5, smile: 0.3, stern: 0.5, garment: 'kapote', hem: 0.42,
    head: 'kasket', headColor: 0x3a342c, beard: 'full', payot: 0.18, scarf: 0xc4b08a, extras: ['glasses'],
    idle: ['sit', 'handsBehind'], pleased: 'nod' },
  mortkhe: { coat: 0x3a4a40, accent: 0xc9a227, hair: 0x2a1c14, skin: 0xd8b090, iris: 0x3a4a5a, lip: 0x8a6058, pants: 0x2a2a32,
    scale: 0.98, energy: 1.15, smile: 0.8, garment: 'jacket', hem: 0.7, vest: 0x3a4a40,
    head: 'kasket', headColor: 0x2a3a34, beard: 'short', payot: 0.14, boots: true, extras: ['satchel', 'belt'],
    idle: ['idle', 'handsOnHips'], talk: 'gesture', pleased: 'joy' },
};

/** Versão infantil do mesmo figurino, para alunos e crianças da escola. */
export function childLook(l: Look): Look {
  return {
    ...l, scale: 0.8, girth: 0.95, belly: 0, stoop: 0, energy: 1.2, smile: 0.9, stern: 0,
    hair: l.beard === 'full' ? 0x4a3020 : l.hair, beard: undefined,
    garment: l.female ? l.garment : l.garment === 'kapote' ? 'jacket' : l.garment,
    hem: l.female ? 0.2 : 0.82,
    head: l.female ? 'kerchief' : l.head, payot: l.female ? undefined : 0.14,
    extras: l.female ? ['braid'] : [], shawl: undefined, rolled: false, prop: 'none',
    tzitzit: !l.female, idle: l.female ? ['idle', 'think'] : ['count', 'idle'], talk: 'talk', pleased: 'joy',
  };
}

const VARIANTS: Partial<Look>[] = [
  {},
  { hair: 0x8a8478, beardColor: 0x9a948a, beard: 'full', girth: 1.1, belly: 0.03, stoop: 0.08 },
  { hair: 0x1e1814, beardColor: 0x241c16, beard: 'full', scale: 1.04, girth: 0.95 },
  { hair: 0x7a4a2a, beardColor: 0x7a4a2a, beard: 'short', scale: 0.96, coat: 0x40383a },
  { hair: 0xc0bab0, beardColor: 0xc8c2b8, beard: 'long', stoop: 0.12, scale: 0.97 },
  { hair: 0x3a2a1c, beardColor: 0x3a2a1c, beard: 'full', girth: 1.14, belly: 0.05, coat: 0x343c40 },
  { hair: 0x5a4030, beardColor: 0x6a5040, scale: 1.01, extras: ['gartel', 'glasses'] },
  { hair: 0x2a2420, beardColor: 0x2a2420, beard: 'long', girth: 1.02, coat: 0x2e2e38 },
];
export const variantLook = (l: Look, i: number): Look => ({ ...l, ...VARIANTS[i % VARIANTS.length] });
