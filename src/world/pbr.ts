import * as THREE from 'three';
import { emissiveAtlas, injectNightLighting, makeEmitter, NIGHT_PARS, type Emitter, type EmitterKind } from './nightLights';

/** Faixa de roughness e metalness de cada superfície. */
type SurfaceDef = { rough: [number, number]; metal?: number; /** Quanto a cor original é suavizada (0..1). */ mute?: number };

export const SURFACES = {
  linen: { rough: [0.8, 0.9], mute: 0.15 },
  cotton: { rough: [0.84, 0.92], mute: 0.15 },
  wool: { rough: [0.88, 0.95], mute: 0.15 },
  heavyWool: { rough: [0.9, 0.95], mute: 0.15 },
  worsted: { rough: [0.78, 0.86], mute: 0.15 },
  silk: { rough: [0.75, 0.8], mute: 0.15 },
  knit: { rough: [0.9, 0.95], mute: 0.15 },
  canvas: { rough: [0.86, 0.95], mute: 0.3 },
  leather: { rough: [0.55, 0.8], mute: 0.25 },
  wood: { rough: [0.6, 0.9], mute: 0.35 },
  timber: { rough: [0.65, 0.9], mute: 0.4 },
  planks: { rough: [0.65, 0.9], mute: 0.4 },
  metal: { rough: [0.3, 0.6], metal: 1, mute: 0.2 },
  plaster: { rough: [0.8, 0.95], mute: 0.5 },
  brick: { rough: [0.8, 0.95], mute: 0.4 },
  stone: { rough: [0.75, 0.95], mute: 0.35 },
  masonry: { rough: [0.78, 0.95], mute: 0.35 },
  roof: { rough: [0.6, 0.92], mute: 0.45 },
  glass: { rough: [0.12, 0.24], mute: 0.4 },
  lamp: { rough: [0.3, 0.4] },
  sign: { rough: [0.7, 0.85], mute: 0.3 },
  signBlank: { rough: [0.7, 0.85], mute: 0.3 },
  skin: { rough: [0.55, 0.68] },
  hair: { rough: [0.6, 0.78] },
  eye: { rough: [0.3, 0.35] },
  fur: { rough: [0.7, 0.88], mute: 0.2 },
  foliage: { rough: [0.7, 0.9], mute: 0.45 },
  grass: { rough: [0.88, 0.97], mute: 0.3 },
  dirt: { rough: [0.85, 0.97], mute: 0.3 },
  straw: { rough: [0.85, 0.95], mute: 0.4 },
  paper: { rough: [0.82, 0.92], mute: 0.2 },
  ceramic: { rough: [0.4, 0.6], mute: 0.3 },
  produce: { rough: [0.5, 0.7], mute: 0.3 },
  water: { rough: [0.12, 0.22], mute: 0.4 },
  matte: { rough: [0.7, 0.85], mute: 0.3 },
} satisfies Record<string, SurfaceDef>;
export type Surface = keyof typeof SURFACES;
const NAMES = Object.keys(SURFACES) as Surface[];
const ID = Object.fromEntries(NAMES.map((n, i) => [n, i])) as Record<Surface, number>;
export const surfaceId = (s: Surface) => ID[s];

const _hsl = { h: 0, s: 0, l: 0 };
const _col = new THREE.Color();
const graded = new Map<string, number>();

/** Converte cores saturadas em pigmentos naturais plausíveis, preservando o matiz. */
export function pigment(hex: number, s: Surface): number {
  const key = `${hex}|${s}`;
  const hit = graded.get(key);
  if (hit != null) return hit;
  const def: SurfaceDef = SURFACES[s];
  _col.setHex(hex).getHSL(_hsl, THREE.SRGBColorSpace);
  let { h, s: sat, l } = _hsl;
  const m = def.mute ?? 0;
  if (s === 'metal') {
    // Metais refletem mais que tintas: eleva a refletância base
    if (l < 0.4) { l = 0.42 + l * 0.3; sat *= 0.5; } else { sat = Math.min(sat, 0.62); l = Math.min(0.68, Math.max(0.55, l)); }
  } else if (s !== 'lamp' && s !== 'eye') {
    sat *= 1 - m;
    if (m > 0.25) sat = Math.min(sat, 0.5);
    // Albedo realista raramente passa de ~0.85
    if (l > 0.8) l = 0.8 + (l - 0.8) * (m > 0.25 ? 0.35 : 0.6);
    if (l < 0.12 && s !== 'skin') l = 0.12 + l * 0.3;
    if (s === 'plaster' || s === 'roof' || s === 'timber') {
      // Puxa levemente para tons terrosos
      _col.setHSL(h, sat, l, THREE.SRGBColorSpace).lerp(new THREE.Color(s === 'plaster' ? 0xcfc2a8 : 0x6a5a4c), 0.12);
      _col.getHSL(_hsl, THREE.SRGBColorSpace);
      ({ h, s: sat, l } = _hsl);
    }
  }
  const out = _col.setHSL(h, sat, l, THREE.SRGBColorSpace).getHex();
  graded.set(key, out);
  return out;
}

// ——— Ruído procedural ladrilhável ———
let noiseTex: THREE.DataTexture | null = null;
export function noise(): THREE.DataTexture {
  if (noiseTex) return noiseTex;
  const N = 256;
  let seed = 1897;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const fbm = (base: number, oct: number) => {
    const out = new Float32Array(N * N);
    let amp = 1, tot = 0;
    for (let o = 0; o < oct; o++) {
      const P = base << o;
      const lat = Float32Array.from({ length: P * P }, rnd);
      for (let y = 0; y < N; y++) {
        const fy = (y / N) * P, iy = Math.floor(fy), ty = fy - iy, sy = ty * ty * (3 - 2 * ty);
        const r0 = iy * P, r1 = ((iy + 1) % P) * P;
        for (let x = 0; x < N; x++) {
          const fx = (x / N) * P, ix = Math.floor(fx), tx = fx - ix, sx = tx * tx * (3 - 2 * tx);
          const ix1 = (ix + 1) % P;
          const a = lat[r0 + ix]! + (lat[r0 + ix1]! - lat[r0 + ix]!) * sx;
          const b = lat[r1 + ix]! + (lat[r1 + ix1]! - lat[r1 + ix]!) * sx;
          out[y * N + x] += (a + (b - a) * sy) * amp;
        }
      }
      tot += amp; amp *= 0.5;
    }
    // Normaliza o contraste
    let lo = 1e9, hi = -1e9;
    for (let i = 0; i < out.length; i++) { out[i] /= tot; lo = Math.min(lo, out[i]!); hi = Math.max(hi, out[i]!); }
    for (let i = 0; i < out.length; i++) out[i] = (out[i]! - lo) / (hi - lo);
    return out;
  };
  const ch = [fbm(4, 5), fbm(8, 4), fbm(32, 3), fbm(6, 4)];
  const data = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) for (let c = 0; c < 4; c++) data[i * 4 + c] = Math.round(ch[c]![i]! * 255);
  noiseTex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
  noiseTex.magFilter = THREE.LinearFilter;
  noiseTex.minFilter = THREE.LinearMipmapLinearFilter;
  noiseTex.generateMipmaps = true;
  noiseTex.anisotropy = 4;
  noiseTex.needsUpdate = true;
  return noiseTex;
}

export { noise as pbrNoise };

/** Uniformes compartilhados por todos os materiais. */
export const pbrEnv = {
  uPbrNoise: { value: null as THREE.Texture | null },
  /** 1 em ambientes internos. */
  uPbrIndoor: { value: 0 },
  /** Meia-largura, meia-profundidade e altura da sala atual. */
  uPbrRoom: { value: new THREE.Vector3(100, 100, 100) },
  uPbrTime: { value: 0 },
  /** Reforço das lâmpadas internas à noite. */
  uIndoorLamp: { value: 0 },
};

const f3 = (v: number) => v.toFixed(3);
const DEFINES = NAMES.map((n, i) => `#define S_${n.toUpperCase()} ${i}`).join('\n');
const TABLE = NAMES.map((n) => { const d: SurfaceDef = SURFACES[n]; return `vec3(${f3(d.rough[0])}, ${f3(d.rough[1])}, ${f3(d.metal ?? 0)})`; }).join(',\n');

const VERT_PARS = /* glsl */`
attribute vec3 aSurf; // id, desgaste, semente
varying vec3 vPbrSurf;
varying vec3 vPbrLocal;
varying vec3 vPbrHalf;
varying vec3 vPbrN;
varying vec3 vPbrWorld;
#if defined(PBR_EMIT)
attribute vec4 aEmit; // cor × intensidade, momento de acender
varying vec4 vPbrEmit;
#endif
#if defined(PBR_BAKED)
attribute vec3 aLocal;
attribute vec3 aHalf;
attribute vec3 aLocalN;
#elif defined(PBR_BODY)
attribute vec3 aRest;
#endif
`;

const VERT_MAIN = /* glsl */`
vPbrSurf = aSurf;
#ifdef PBR_EMIT
vPbrEmit = aEmit;
#endif
vec4 pbrW = vec4(transformed, 1.0);
#if defined(PBR_INSTANCED)
  vec3 pbrS = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vPbrLocal = position * pbrS;
  #ifdef PBR_BOX
  vPbrHalf = pbrS * 0.5;
  #else
  vPbrHalf = vec3(0.0);
  #endif
  vPbrN = normal;
  pbrW = instanceMatrix * pbrW;
#elif defined(PBR_BAKED)
  vPbrLocal = aLocal; vPbrHalf = aHalf; vPbrN = aLocalN;
#elif defined(PBR_BODY)
  vPbrLocal = aRest; vPbrHalf = vec3(0.0); vPbrN = normal;
#else
  vPbrLocal = (modelMatrix * pbrW).xyz; vPbrHalf = vec3(0.0);
  vPbrN = mat3(modelMatrix) * normal;
#endif
vPbrWorld = (modelMatrix * pbrW).xyz;
`;

const FRAG_PARS = /* glsl */`
${DEFINES}
${NIGHT_PARS}
#ifdef PBR_EMIT
varying vec4 vPbrEmit;
#endif
uniform sampler2D uPbrNoise;
uniform float uPbrIndoor;
uniform vec3 uPbrRoom;
uniform float uPbrTime;
uniform float uIndoorLamp;
varying vec3 vPbrSurf;
varying vec3 vPbrLocal;
varying vec3 vPbrHalf;
varying vec3 vPbrN;
varying vec3 vPbrWorld;
const vec3 PBR_TABLE[${NAMES.length}] = vec3[${NAMES.length}](${TABLE});
vec2 gDx, gDy;
vec4 nz(vec2 uv) { return textureGrad(uPbrNoise, uv, gDx, gDy); }
vec4 nzs(vec2 uv, vec2 k) { return textureGrad(uPbrNoise, uv * k, gDx * k, gDy * k); }
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
// Some com detalhes menores que um pixel
float aa(float freq, float px) { return 1.0 - smoothstep(0.25, 0.7, freq * px); }
`;

const FRAG_EMIT = /* glsl */`
// Quadro do atlas de emissão; p em -1..1
float emitMap(vec2 p, float tile) {
  #ifdef USE_EMISSIVEMAP
  vec2 o = vec2(mod(tile, 4.0), 1.0 - floor(tile / 4.0));
  vec2 q = clamp(p * 0.5 + 0.5, 0.02, 0.98);
  return textureLod(emissiveMap, (o + q) / vec2(4.0, 2.0), 0.0).r;
  #else
  return 1.0;
  #endif
}
`;

const FRAG_MAIN = /* glsl */`
int sid = int(vPbrSurf.x + 0.5);
float age = vPbrSurf.y;
float seed = floor(vPbrSurf.z * 1024.0 + 0.5) / 1024.0;
vec3 ln = normalize(vPbrN);
vec3 an = abs(ln);
bool hasBox = vPbrHalf.x > 0.0;
vec2 uv0; vec2 ext;
if (an.y > an.x && an.y > an.z) { uv0 = vPbrLocal.xz; ext = vPbrHalf.xz; }
else if (an.x > an.z) { uv0 = vPbrLocal.zy; ext = vPbrHalf.zy; }
else { uv0 = vPbrLocal.xy; ext = vPbrHalf.xy; }
#if defined(PBR_BODY)
// Projeção contínua em volta do corpo
uv0 = vec2(vPbrLocal.x + vPbrLocal.z * 0.8, vPbrLocal.y);
#endif
gDx = dFdx(uv0); gDy = dFdy(uv0);
float px = max(length(gDx), length(gDy));
vec2 uv = uv0 + vec2(seed * 37.13, seed * 91.7);
vec3 tbl = PBR_TABLE[sid];
vec3 base = diffuseColor.rgb;
vec3 alb = base;
float rr = 0.5;      // posição dentro da faixa de roughness
float hgt = 0.0;     // relevo em metros
float occ = 1.0;
vec3 glow = vec3(0.0);
float glassA = 1.0;
#ifdef PBR_EMIT
vec3 emit = vPbrEmit.rgb * nightOn(vPbrEmit.a);
#else
vec3 emit = vec3(0.0);
#endif

// Distância até a aresta da peça
float edge = 10.0;
if (hasBox) {
  vec2 e = ext - abs(uv0);
  edge = max(0.0, min(e.x, e.y));
}
float minExt = hasBox ? min(ext.x, ext.y) : 1.0;
float ew = clamp(minExt * 0.35, 0.006, 0.06);

if (sid <= S_CANVAS) {
  vec4 n = nzs(uv, vec2(2.2));
  vec4 d = nzs(uv, vec2(9.0));
  float weave = 0.0, amp = 0.06;
  if (sid == S_LINEN) {
    // Fios irregulares do linho
    float slub = nzs(uv, vec2(3.0, 40.0)).b + nzs(uv, vec2(40.0, 3.0)).b - 1.0;
    weave = slub * 0.9; amp = 0.07;
  } else if (sid == S_COTTON) {
    weave = (d.b - 0.5) * 0.5; amp = 0.05;
  } else if (sid == S_WOOL || sid == S_HEAVYWOOL) {
    float tw = sin((uv.x + uv.y) * 420.0) * aa(70.0, px);
    weave = (d.b - 0.5) * 1.3 + tw * 0.25; amp = sid == S_WOOL ? 0.08 : 0.11;
  } else if (sid == S_WORSTED) {
    weave = sin((uv.x - uv.y) * 600.0) * aa(95.0, px) * 0.3 + (d.b - 0.5) * 0.4; amp = 0.05;
  } else if (sid == S_SILK) {
    weave = (nzs(uv, vec2(20.0, 2.0)).b - 0.5) * 0.6; amp = 0.04;
  } else if (sid == S_KNIT) {
    float k = aa(45.0, px);
    vec2 c = uv * vec2(70.0, 60.0);
    float v = sin((c.y + abs(fract(c.x) - 0.5) * 1.2) * 6.2831) * sin(fract(c.x) * 3.1416);
    weave = v * k * 0.7 + (d.g - 0.5) * 0.8; amp = 0.14;
  } else {
    float k = aa(50.0, px);
    weave = sin(uv.x * 300.0) * sin(uv.y * 300.0) * k * 0.5 + (nzs(uv, vec2(0.5)).r - 0.5) * 1.2; amp = 0.12;
  }
  if (hasBox && sid == S_HEAVYWOOL && an.y > 0.5 && minExt > 0.6) {
    // Tapete tecido: barra listrada e losangos discretos
    float k = aa(6.0, px);
    alb = mix(vec3(lum(alb)), alb, 0.7) * 0.85;
    float band = step(0.12, edge) * step(edge, 0.34) + step(0.42, edge) * step(edge, 0.47);
    vec2 rc = abs(fract(uv0 / 0.9) - 0.5);
    float dia = rc.x + rc.y;
    float motif = (1.0 - smoothstep(0.03, 0.06, abs(dia - 0.36))) + (1.0 - smoothstep(0.1, 0.13, dia));
    float pat = band + motif * step(0.55, edge) * 0.6;
    alb = mix(alb, alb * vec3(0.55, 0.45, 0.42), pat * mix(0.45, 0.7, k));
    weave = (d.b - 0.5) * 0.8 + sin(uv.y * 160.0) * aa(60.0, px) * 0.3;
    amp = 0.08;
  }
  // Tingimento artesanal irregular
  float dye = (n.r - 0.5) * 1.4 + (n.g - 0.5) * 0.6;
  alb *= 1.0 + dye * amp * 1.6 + weave * amp;
  alb = mix(alb, alb * vec3(1.05, 1.0, 0.94), n.a);
  // Desbotamento leve nas áreas de uso
  float fade = smoothstep(0.55, 0.85, n.a) * age;
  alb = mix(alb, vec3(lum(alb)) * 1.15 + 0.01, fade * 0.25);
  #if defined(PBR_BODY)
  // Poeira da rua perto da barra
  float dust = (1.0 - smoothstep(0.05, 0.4, vPbrLocal.y + (n.g - 0.5) * 0.15)) * age;
  alb = mix(alb, vec3(0.32, 0.27, 0.2), dust * 0.18);
  #endif
  rr = 0.5 + (n.g - 0.5) * 0.8 + weave * 0.3;
  hgt = weave * 0.0008;
} else if (sid == S_LEATHER) {
  vec4 n = nzs(uv, vec2(5.0));
  float grain = nzs(uv, vec2(22.0)).b - 0.5;
  float scuff = smoothstep(0.58, 0.8, n.g) * age;
  float rim = hasBox ? 1.0 - smoothstep(0.0, ew * (0.6 + n.b), edge) : 0.0;
  #if defined(PBR_BODY)
  // Biqueira e calcanhar gastos, vincos no tornozelo
  float toe = smoothstep(0.1, 0.2, vPbrLocal.z) * (1.0 - smoothstep(0.08, 0.14, vPbrLocal.y));
  float crease = sin(vPbrLocal.y * 160.0 + n.g * 6.0) * smoothstep(0.1, 0.16, vPbrLocal.y) * (1.0 - smoothstep(0.2, 0.3, vPbrLocal.y));
  scuff = max(scuff, toe * (0.5 + n.g) * age);
  grain += crease * 0.4 * aa(25.0, px);
  #endif
  float w = clamp(max(scuff, rim * age), 0.0, 1.0);
  alb *= 1.0 + (n.r - 0.5) * 0.35 + grain * 0.18;
  alb = mix(alb, alb * 1.7 + vec3(0.035, 0.025, 0.015), w * 0.55);
  rr = 0.45 + (n.r - 0.5) * 0.9 + w * 0.4;
  hgt = grain * 0.0008;
} else if (sid >= S_WOOD && sid <= S_PLANKS) {
  bool aged = sid != S_WOOD;
  // Veio acompanha o lado mais longo
  bool swap = hasBox && ext.y > ext.x;
  if (sid == S_PLANKS && hasBox) swap = an.y < 0.5;
  vec2 w = swap ? uv.yx : uv;
  vec2 w0 = swap ? uv0.yx : uv0;
  vec2 sx = swap ? gDx.yx : gDx, sy = swap ? gDy.yx : gDy;
  float seam = 0.0;
  if (sid == S_PLANKS) {
    float bw = 0.24;
    float row = floor(w0.y / bw);
    float off = h21(vec2(row, seed)) * 3.0;
    float seg = swap ? 0.0 : floor((w0.x + off) / 2.6);
    float t = h21(vec2(row, seg) + seed * 10.0);
    alb *= 0.86 + t * 0.26;
    w += t * 17.0;
    float fy = abs(fract(w0.y / bw) - 0.5) * bw, fx = abs(fract((w0.x + off) / 2.6) - 0.5) * 2.6;
    float dist = swap ? bw * 0.5 - fy : min(bw * 0.5 - fy, 1.3 - fx);
    seam = (1.0 - smoothstep(0.002, 0.008 + px, dist)) * aa(3.0, px);
  }
  vec4 n = nzs(uv, vec2(0.9));
  vec2 k = vec2(0.7, 9.0);
  float warp = textureGrad(uPbrNoise, w * 0.8, sx * 0.8, sy * 0.8).r;
  float g1 = textureGrad(uPbrNoise, (w + vec2(0.0, warp * 0.08)) * k, sx * k, sy * k).g;
  float g2 = textureGrad(uPbrNoise, w * vec2(1.5, 30.0), sx * vec2(1.5, 30.0), sy * vec2(1.5, 30.0)).b;
  float grain = (g1 - 0.5) * 1.2 + (g2 - 0.5) * 0.6;
  alb *= 1.0 + grain * 0.4 + (n.r - 0.5) * 0.25;
  // Nós esparsos
  vec2 kc = w / vec2(1.3, 0.5);
  vec2 kid = floor(kc);
  float kh = h21(kid + 3.1);
  vec2 kp = (fract(kc) - 0.3 - 0.4 * vec2(h21(kid), h21(kid + 7.0))) * vec2(1.3, 0.5);
  float knot = kh > 0.7 ? 1.0 - smoothstep(0.01, 0.035, length(kp * vec2(0.6, 1.0))) : 0.0;
  alb *= 1.0 - knot * 0.4;
  rr = 0.5 + grain * 0.6;
  hgt = grain * 0.002 - seam * 0.006;
  if (aged) {
    // Envelhecimento acinzentado e marcas de enxó
    float grey = smoothstep(0.35, 0.8, n.a) * age;
    alb = mix(alb, vec3(lum(alb)) * vec3(1.02, 1.0, 0.97), grey * 0.45);
    float tool = sin(w.x * 38.0 + n.g * 8.0) * aa(6.0, px) * smoothstep(0.5, 0.7, n.g);
    hgt += tool * 0.0012;
    alb *= 1.0 + tool * 0.04;
    rr += grey * 0.3;
  }
  // Bordas gastas expõem madeira mais clara
  float wear = (1.0 - smoothstep(0.0, ew * (0.4 + n.b * 1.4), edge)) * age;
  vec3 raw = mix(alb * 1.45, vec3(0.42, 0.3, 0.19), 0.35);
  alb = mix(alb, raw, wear * 0.6);
  rr -= wear * 0.35;
  alb *= 1.0 - seam * 0.45;
  occ -= seam * 0.4;
  rr += seam * 0.5;
} else if (sid == S_METAL) {
  vec4 n = nzs(uv, vec2(hasBox && minExt > 0.2 ? 1.5 : 8.0));
  float patina = smoothstep(0.45, 0.8, n.r) * age;
  float rim = hasBox ? 1.0 - smoothstep(0.0, ew, edge) : 0.0;
  alb *= (1.0 - patina * 0.35) * (1.0 + (n.b - 0.5) * 0.12) * (1.0 + rim * 0.15);
  rr = 0.4 + patina * 0.6 + (n.g - 0.5) * 0.5 - rim * 0.4;
  hgt = (n.b - 0.5) * 0.0006;
} else if (sid == S_PLASTER) {
  vec4 n = nzs(uv, vec2(0.16));
  vec4 m = nzs(uv, vec2(0.7));
  float fine = nzs(uv, vec2(3.0)).b - 0.5;
  alb *= 1.0 + (n.r - 0.5) * 0.16 + (m.g - 0.5) * 0.08 + fine * 0.06;
  alb = mix(alb, alb * vec3(1.03, 0.99, 0.92), smoothstep(0.4, 0.7, n.a));
  float vertical = 1.0 - step(0.7, an.y);
  float indoorK = mix(1.0, 0.45, uPbrIndoor);
  // Umidade subindo do chão
  float damp = (1.0 - smoothstep(0.2, 1.1 + n.g * 0.8, vPbrWorld.y + (m.r - 0.5) * 0.6)) * vertical * age * indoorK;
  // Escorridos de chuva sob o beiral
  float streak = 0.0;
  if (hasBox) {
    float fromTop = ext.y - uv0.y;
    float s = nzs(uv, vec2(1.6, 0.12)).g;
    streak = smoothstep(0.55, 0.8, s) * (1.0 - smoothstep(0.0, 2.2, fromTop)) * vertical * age * (1.0 - uPbrIndoor);
  }
  float stain = smoothstep(0.62, 0.85, n.a * 0.7 + m.r * 0.3) * age * indoorK;
  alb = mix(alb, alb * vec3(0.66, 0.62, 0.55), clamp(damp * 0.6 + streak * 0.35 + stain * 0.35, 0.0, 0.7));
  // Rachaduras finas e esparsas
  // Uma rachadura curta e sinuosa em algumas células da parede
  vec2 cc = uv / 2.4, cid = floor(cc);
  vec2 cp = (fract(cc) - 0.5) * 2.4;
  float ch = h21(cid + 11.0);
  float ca = (h21(cid + 5.0) - 0.5) * 1.8;
  cp = mat2(cos(ca), sin(ca), -sin(ca), cos(ca)) * cp;
  float wig = (nzs(vec2(cp.y * 0.9, ch * 9.0), vec2(1.0)).g - 0.5) * 0.5 + (nzs(vec2(cp.y * 1.5, ch * 3.0), vec2(1.0)).b - 0.5) * 0.12;
  float clen = 1.0 - smoothstep(0.2, 0.7, abs(cp.y));
  float cw = 0.007 * clen;
  float crack = ch < 0.35 * age ? (1.0 - smoothstep(cw, cw + px + 0.001, abs(cp.x - wig))) * clen * clamp(0.02 / max(px, 0.001), 0.3, 1.0) * indoorK * vertical : 0.0;
  alb *= 1.0 - crack * 0.45;
  // Pequenas falhas de reboco perto das quinas
  float chip = (1.0 - smoothstep(0.0, 0.08 * m.b * 1.6, edge)) * age * step(0.5, minExt);
  alb = mix(alb, vec3(0.45, 0.4, 0.34), chip * 0.4);
  rr = 0.55 + (m.g - 0.5) * 0.8 + fine * 0.4 - damp * 0.4;
  hgt = (m.g - 0.5) * 0.012 + fine * 0.003 - crack * 0.006;
  occ -= crack * 0.3;
} else if (sid == S_BRICK || sid == S_MASONRY || sid == S_ROOF) {
  bool isRoof = sid == S_ROOF, isBrick = sid == S_BRICK;
  vec2 cell = isBrick ? vec2(0.42, 0.17) : isRoof ? vec2(0.34, 0.3) : vec2(0.9, 0.42);
  vec2 q = uv0;
  // No telhado inclinado, as fiadas correm na horizontal
  if (isRoof && hasBox && an.y > 0.5) {
    vec3 wn = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
    vec3 along = normalize(cross(vec3(0.0, 1.0, 0.0), wn) + vec3(1e-4, 0.0, 0.0));
    if (wn.y > 0.995) along = vec3(1.0, 0.0, 0.0);
    q = vec2(dot(vPbrWorld, along), dot(vPbrWorld, cross(wn, along)));
  }
  q /= cell;
  float row = floor(q.y);
  q.x += mod(row, 2.0) * 0.5 + (isBrick || isRoof ? 0.0 : h21(vec2(row, 1.0)));
  vec2 id = floor(q), c = fract(q);
  float t = h21(id + seed * 13.0);
  float k = aa(1.0 / cell.y, px);
  vec4 n = nzs(uv, vec2(0.2));
  float fine = nzs(uv, vec2(2.5)).b - 0.5;
  vec2 dd = min(c, 1.0 - c) * cell;
  float joint = isRoof ? 1.0 - smoothstep(0.0, 0.03, dd.x) : 1.0 - smoothstep(0.008, 0.025, min(dd.x, dd.y));
  joint *= k;
  alb *= mix(1.0, 0.84 + t * 0.3, k) * (1.0 + (n.r - 0.5) * 0.22 + fine * 0.1);
  if (isRoof) {
    float lip = smoothstep(0.0, 0.35, c.y);
    alb *= mix(1.0, 0.72 + 0.28 * lip, k) * (1.0 - joint * 0.25);
    float moss = smoothstep(0.6, 0.8, n.a) * age;
    alb = mix(alb, vec3(0.16, 0.17, 0.1), moss * 0.3);
    rr = 0.3 + t * 0.5 * k + moss * 0.5 + (n.g - 0.5) * 0.4;
    hgt = (lip * 0.02 + sin(c.x * 3.1416) * 0.012) * k;
    occ -= (1.0 - lip) * 0.35 * k;
  } else {
    alb = mix(alb, isBrick ? vec3(0.5, 0.46, 0.4) : alb * 0.6, joint * 0.7);
    float damp = (1.0 - smoothstep(0.1, 1.2, vPbrWorld.y + (n.g - 0.5))) * age * (1.0 - uPbrIndoor);
    alb *= 1.0 - damp * 0.25;
    rr = 0.4 + t * 0.4 + joint * 0.5;
    hgt = -joint * 0.012 + fine * 0.004;
    occ -= joint * 0.3;
  }
} else if (sid == S_STONE) {
  vec4 n = nzs(uv, vec2(0.6));
  float fine = nzs(uv, vec2(4.0)).b - 0.5;
  float pit = smoothstep(0.72, 0.85, nzs(uv, vec2(2.0)).b);
  float wear = (1.0 - smoothstep(0.0, ew * (0.5 + n.b), edge)) * age;
  alb *= 1.0 + (n.r - 0.5) * 0.22 + fine * 0.14 - pit * 0.15;
  alb *= 1.0 + wear * 0.12;
  rr = 0.55 + (n.g - 0.5) * 0.7 + pit * 0.4 - wear * 0.3;
  hgt = (n.g - 0.5) * 0.008 + fine * 0.003 - pit * 0.004;
} else if (sid == S_GLASS) {
  vec4 n = nzs(uv, vec2(1.5));
  vec3 V = normalize(vViewPosition);
  float fres = 0.04 + 0.96 * pow(1.0 - clamp(dot(nonPerturbedNormal, V), 0.0, 1.0), 5.0);
  float grime = hasBox ? (1.0 - smoothstep(0.0, 0.15, edge)) * n.g * age : 0.0;
  // Interior sugerido por paralaxe atrás do vidro
  vec3 tint = base;
  vec3 room = vec3(0.05, 0.045, 0.04);
  float lit = emitMap(vec2(0.0), 0.0);
  if (hasBox) {
    vec2 p = uv0 / ext;
    vec3 wn = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
    vec3 vd = normalize(vPbrWorld - cameraPosition);
    vec3 tx = normalize(cross(vec3(0.0, 1.0, 0.0), wn) + vec3(1e-4, 0.0, 0.0));
    vec2 par = vec2(dot(vd, tx), vd.y) / max(0.3, -dot(vd, wn));
    vec2 b = p + par * 0.8;
    float back = step(abs(b.x), 1.3) * step(abs(b.y), 1.3);
    room = mix(vec3(0.11, 0.09, 0.07), vec3(0.06, 0.05, 0.045), back);
    if (b.y < -1.3) room = vec3(0.13, 0.09, 0.06);
    float curt = step(0.55 + seed * 0.3, abs(p.x + par.x * 0.15));
    room = mix(room, vec3(0.42, 0.38, 0.32) * (0.85 + 0.15 * sin(p.x * 30.0)), curt * 0.8);
    if (emit.r + emit.b > 0.0) {
      lit = emitMap(p + par * 0.25, floor(fract(seed * 7.13) * 4.0));
      lit *= mix(1.0, 0.45 + 0.1 * sin(p.x * 30.0), curt);
      lit *= 0.6 + 0.4 * smoothstep(0.0, 0.08, edge);
    }
  }
  alb = mix(room, room + tint * 0.12, 0.6) + grime * 0.08;
  if (uPbrIndoor > 0.5) glow = tint * uSkyLight * 1.4;
  else glow = emit * lit;
  rr = (n.g - 0.3) + grime;
  // Ondulação leve do vidro antigo
  hgt = (n.r - 0.5) * 0.006;
  glassA = clamp(mix(hasBox ? 0.86 : 0.55, 1.0, fres * 1.5) + grime * 0.1, 0.0, 1.0);
} else if (sid == S_LAMP) {
  if (uPbrIndoor > 0.5) {
    float core = hasBox ? 1.0 - clamp(length(uv0 / ext) * 0.6, 0.0, 1.0) : 1.0;
    glow = base * (0.55 + core * 0.7) * (1.0 + uIndoorLamp);
    alb = base * 0.4;
  } else {
    float on = clamp(max(emit.r, emit.b) * 0.6, 0.0, 1.0);
    if (hasBox) {
      glow = emit * emitMap(uv0 / ext, 4.0);
      alb = mix(vec3(0.2, 0.19, 0.16), base * 0.4, on);
    } else {
      // Chama: de dia resta só um pavio discreto
      glow = emit * emitMap(vPbrLocal.xy / 0.12, 6.0);
      alb = mix(vec3(0.12, 0.1, 0.08), base * 0.4, on);
    }
  }
} else if (sid == S_SIGN || sid == S_SIGNBLANK) {
  vec2 p = hasBox ? uv0 / ext : vec2(0.0);
  float m = emitMap(p, sid == S_SIGN ? 5.0 : 7.0);
  float ink = sid == S_SIGN ? 1.0 - smoothstep(0.15, 0.3, m) : 0.0;
  float n = nzs(uv, vec2(3.0)).g - 0.5;
  alb = mix(base * (1.0 + n * 0.15), vec3(0.08, 0.05, 0.035), ink * 0.85);
  glow = emit * m * (0.5 + lum(alb));
  rr = 0.5 + n;
} else if (sid == S_SKIN) {
  float n = nzs(uv, vec2(6.0)).g - 0.5;
  alb *= 1.0 + vec3(0.02, -0.03, -0.03) * n * 2.0;
  rr = 0.5 + n;
} else if (sid == S_HAIR || sid == S_FUR || sid == S_STRAW) {
  vec2 k = sid == S_HAIR ? vec2(40.0, 4.0) : sid == S_FUR ? vec2(10.0, 3.0) : vec2(14.0, 1.2);
  float s = nzs(uv, k).b - 0.5;
  float n = nzs(uv, vec2(sid == S_HAIR ? 4.0 : 1.2)).g - 0.5;
  float a = sid == S_STRAW ? 0.6 : sid == S_HAIR ? 0.4 : 0.2;
  alb *= 1.0 + s * a + n * 0.2;
  rr = 0.5 + s;
  hgt = s * (sid == S_STRAW ? 0.01 : 0.0015);
} else if (sid == S_FOLIAGE) {
  vec4 n = nzs(uv, vec2(0.8));
  float l = nzs(uv, vec2(2.5)).b;
  alb *= 0.75 + n.g * 0.4 + (l - 0.5) * 0.5;
  alb = mix(alb, alb * vec3(1.2, 1.05, 0.8), smoothstep(0.5, 0.8, n.r) * 0.6);
  occ = 0.7 + l * 0.3;
  rr = l;
  hgt = (l - 0.5) * 0.04;
} else if (sid == S_GRASS || sid == S_DIRT) {
  vec2 wp = vPbrWorld.xz;
  vec4 big = textureGrad(uPbrNoise, wp * 0.018, gDx * 0.018, gDy * 0.018);
  vec4 mid = textureGrad(uPbrNoise, wp * 0.13, gDx * 0.13, gDy * 0.13);
  float fine = textureGrad(uPbrNoise, wp * 1.3, gDx * 1.3, gDy * 1.3).b - 0.5;
  alb *= 0.8 + big.r * 0.35 + (mid.g - 0.5) * 0.3 + fine * 0.35;
  if (sid == S_GRASS) {
    alb = mix(alb, alb * vec3(1.35, 1.05, 0.7), smoothstep(0.5, 0.8, big.a) * 0.7);
    alb = mix(alb, vec3(0.2, 0.16, 0.1), smoothstep(0.68, 0.85, mid.a * 0.6 + big.g * 0.5) * 0.35);
  }
  rr = 0.5 + (mid.g - 0.5);
  hgt = fine * 0.02 + (mid.g - 0.5) * 0.03;
} else if (sid == S_WATER) {
  vec2 wp = vPbrWorld.xz;
  float a = textureGrad(uPbrNoise, wp * 0.25 + uPbrTime * 0.01, gDx * 0.25, gDy * 0.25).g;
  float b = textureGrad(uPbrNoise, wp * 0.4 - uPbrTime * 0.012, gDx * 0.4, gDy * 0.4).g;
  alb *= 0.6;
  rr = a;
  hgt = (a + b - 1.0) * 0.04;
} else if (sid != S_EYE) {
  vec4 n = nzs(uv, vec2(4.0));
  float wear = (1.0 - smoothstep(0.0, ew * (0.5 + n.b), edge)) * age;
  alb *= 1.0 + (n.g - 0.5) * 0.15;
  if (sid == S_PAPER) alb = mix(alb, alb * vec3(0.95, 0.88, 0.75), clamp(wear + (n.r - 0.5) * age, 0.0, 1.0) * 0.6);
  else alb *= 1.0 + wear * 0.2;
  rr = 0.5 + (n.g - 0.5) + wear * 0.3;
  hgt = (n.b - 0.5) * 0.0008;
}

// Oclusão de contato com o chão e nos cantos das salas
vec3 pbrWN = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
#if !defined(PBR_BODY)
if (pbrWN.y < 0.7) occ *= mix(0.62, 1.0, smoothstep(0.0, 0.9, vPbrWorld.y));
if (uPbrIndoor > 0.5) {
  vec3 dw = vec3(uPbrRoom.x - abs(vPbrWorld.x), min(vPbrWorld.y, uPbrRoom.z - vPbrWorld.y), uPbrRoom.y - abs(vPbrWorld.z));
  dw = max(dw, 0.0) + abs(pbrWN) * 10.0;
  occ *= mix(0.6, 1.0, smoothstep(0.0, 1.4, min(dw.x, min(dw.y, dw.z))));
}
#else
occ *= mix(0.75, 1.0, smoothstep(0.0, 0.6, vPbrLocal.y));
#endif

diffuseColor.rgb = max(alb, 0.0);
roughnessFactor = mix(tbl.x, tbl.y, clamp(rr, 0.0, 1.0));
metalnessFactor = tbl.z;
`;

const FRAG_NORMAL = /* glsl */`
{
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1) * faceDirection;
  vec2 dh = vec2(dFdx(hgt), dFdy(hgt));
  if (abs(det) > 1e-12) {
    vec3 grad = sign(det) * (dh.x * r1 + dh.y * r2);
    normal = normalize(abs(det) * normal - grad);
  }
}
`;

const FRAG_AO = /* glsl */`
reflectedLight.indirectDiffuse *= occ;
reflectedLight.directDiffuse *= mix(1.0, occ, 0.35);
#if defined(USE_ENVMAP) && defined(STANDARD)
reflectedLight.indirectSpecular *= computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), occ, material.roughness);
#endif
#if defined(PBR_BODY)
// Brilho aveludado discreto dos tecidos
if (sid <= S_CANVAS) {
  float rimL = pow(1.0 - saturate(dot(normal, geometryViewDir)), 3.0);
  float sh = sid == S_SILK ? 0.5 : sid == S_WORSTED ? 0.3 : 0.2;
  reflectedLight.indirectDiffuse += (reflectedLight.indirectDiffuse + reflectedLight.directDiffuse * 0.5) * rimL * sh + vec3(0.004) * rimL;
}
#endif
`;

type Mode = 'instanced' | 'instancedBox' | 'baked' | 'body' | 'world';
type Hook = (sh: THREE.WebGLProgramParametersWithUniforms) => void;

function makeMaterial(mode: Mode, opts: { glass?: boolean; key?: string; hook?: Hook; params?: THREE.MeshStandardMaterialParameters } = {}): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: mode === 'baked' || mode === 'body',
    side: mode === 'body' ? THREE.DoubleSide : THREE.FrontSide,
    ...opts.params,
  });
  if (opts.glass) {
    mat.transparent = true;
    mat.depthWrite = false;
    mat.blending = THREE.CustomBlending;
    mat.blendSrc = THREE.OneFactor;
    mat.blendDst = THREE.OneMinusSrcAlphaFactor;
  }
  pbrEnv.uPbrNoise.value = noise();
  const emits = mode === 'baked' || mode === 'instanced' || mode === 'instancedBox';
  if (emits) { mat.emissiveMap = emissiveAtlas(); mat.emissive.setRGB(0, 0, 0); }
  const defs = {
    instanced: '#define PBR_INSTANCED\n',
    instancedBox: '#define PBR_INSTANCED\n#define PBR_BOX\n',
    baked: '#define PBR_BAKED\n',
    body: '#define PBR_BODY\n',
    world: '',
  }[mode] + (emits ? '#define PBR_EMIT\n' : '');
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, pbrEnv);
    opts.hook?.(sh);
    sh.vertexShader = defs + sh.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${VERT_MAIN}`);
    sh.fragmentShader = defs + sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
      .replace('#include <emissivemap_pars_fragment>', '#include <emissivemap_pars_fragment>' + FRAG_EMIT)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\n${FRAG_MAIN}`)
      .replace('#include <normal_fragment_maps>', FRAG_NORMAL)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = glow;')
      .replace('#include <aomap_fragment>', FRAG_AO);
    injectNightLighting(sh, true);
    if (opts.glass) {
      // Reflexo preservado mesmo com o vidro translúcido
      sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>',
        'gl_FragColor = vec4(totalDiffuse * glassA + totalSpecular * 1.6 + totalEmissiveRadiance, glassA);');
    }
  };
  mat.customProgramCacheKey = () => `pbr-${mode}-${opts.glass ? 'g' : 'o'}-${opts.key ?? ''}`;
  return mat;
}

const shared = new Map<string, THREE.MeshStandardMaterial>();
export function pbrMaterial(mode: Mode, glass = false): THREE.MeshStandardMaterial {
  const k = `${mode}${glass}`;
  let m = shared.get(k);
  if (!m) { m = makeMaterial(mode, { glass }); shared.set(k, m); }
  return m;
}
export const bodyMaterial = (hook: Hook) => makeMaterial('body', { key: 'fitted', hook });

/** Material em coordenadas do mundo para chão e superfícies contínuas. */
export function worldMaterial(s: Surface, color: number, geo: THREE.BufferGeometry, map?: THREE.Texture): THREE.MeshStandardMaterial {
  const n = geo.attributes.position!.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([ID[s], 0.6, 0], i * 3);
  geo.setAttribute('aSurf', new THREE.BufferAttribute(a, 3));
  const k = `w${s}${color}${map?.uuid ?? ''}`;
  let m = shared.get(k);
  if (!m) { m = makeMaterial('world', { params: { color: pigment(color, s), map: map ?? null } }); shared.set(k, m); }
  return m;
}

export const hash01 = (x: number, y: number, z: number) => {
  const v = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return v - Math.floor(v);
};
/** Cada objeto envelhece de um jeito: alguns quase novos, outros bem usados. */
export const ageOf = (seed: number, bias = 0) => Math.min(1, Math.max(0.15, 0.3 + ((seed * 7.31) % 1) * 0.6 + bias));

// ——— Peças avulsas do cenário ———

type Tag = { color: number; surface: Surface; age?: number };
const tagMat = new THREE.MeshStandardMaterial();

/** Marca uma malha com cor e superfície; `bakeSurfaces` gera o material final. */
export function tag<T extends THREE.Mesh>(mesh: T, color: number, surface: Surface, age?: number): T {
  mesh.material = tagMat;
  mesh.userData.pbr = { color, surface, age } satisfies Tag;
  return mesh;
}
export const placeholder = tagMat;

class Acc {
  pos: number[] = []; nor: number[] = []; col: number[] = []; surf: number[] = []; loc: number[] = []; half: number[] = []; ln: number[] = []; emit: number[] = []; idx: number[] = [];
  emitters: Emitter[] = [];
  emitAttr: THREE.BufferAttribute | null = null;
  add(mesh: THREE.Mesh, m: THREE.Matrix4, t: Tag, seed: number): void {
    const g = mesh.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    const bb = g.boundingBox!;
    const c = bb.getCenter(new THREE.Vector3()), hs = bb.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    const sc = new THREE.Vector3().setFromMatrixScale(m);
    const isBox = g.type === 'BoxGeometry';
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    const P = g.attributes.position!, N = g.attributes.normal!;
    const base = this.pos.length / 3;
    const col = new THREE.Color(pigment(t.color, t.surface));
    const age = t.age ?? ageOf(seed);
    const v = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i);
      this.loc.push((v.x - c.x) * sc.x, (v.y - c.y) * sc.y, (v.z - c.z) * sc.z);
      v.applyMatrix4(m); this.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(N, i);
      this.ln.push(v.x, v.y, v.z);
      v.applyMatrix3(nm).normalize(); this.nor.push(v.x, v.y, v.z);
      this.col.push(col.r, col.g, col.b);
      this.surf.push(ID[t.surface], age, seed);
      this.emit.push(0, 0, 0, 0);
      if (isBox) this.half.push(hs.x * sc.x, hs.y * sc.y, hs.z * sc.z); else this.half.push(0, 0, 0);
    }
    const kind = emitterKind(t.surface, isBox);
    if (kind) {
      const axes = [new THREE.Vector3(hs.x, 0, 0), new THREE.Vector3(0, hs.y, 0), new THREE.Vector3(0, 0, hs.z)];
      const rot = new THREE.Matrix3().setFromMatrix4(m);
      axes.forEach((a) => a.applyMatrix3(rot));
      // As fachadas montadas à mão olham para +Z
      this.emitters.push(makeEmitter(kind, c.clone().applyMatrix4(m), axes, (r, gg, b, on) => {
        const attr = this.emitAttr!;
        for (let i = 0; i < P.count; i++) attr.setXYZW(base + i, r, gg, b, on);
        attr.needsUpdate = true;
      }, new THREE.Vector3(0, 0, 1)));
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.getX(i));
    else for (let i = 0; i < P.count; i++) this.idx.push(base + i);
  }
  mesh(glass: boolean): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    const set = (n: string, a: number[]) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, 3));
    set('position', this.pos); set('normal', this.nor); set('color', this.col); set('aSurf', this.surf);
    set('aLocal', this.loc); set('aHalf', this.half); set('aLocalN', this.ln);
    this.emitAttr = new THREE.Float32BufferAttribute(this.emit, 4);
    g.setAttribute('aEmit', this.emitAttr);
    g.setIndex(this.idx);
    const mesh = new THREE.Mesh(g, pbrMaterial('baked', glass));
    mesh.castShadow = !glass;
    mesh.receiveShadow = true;
    mesh.name = glass ? 'pbr-glass' : 'pbr-static';
    return mesh;
  }
}

/**
 * Funde as peças marcadas de um grupo em poucas malhas PBR.
 * Grupos com `userData.dynamic` são fundidos separadamente; peças ocultas ficam avulsas.
 */
export function emitterKind(s: Surface, isBox: boolean): EmitterKind | null {
  if (s === 'glass') return 'window';
  if (s === 'lamp') return isBox ? 'lamp' : 'flame';
  if (s === 'sign' || s === 'signBlank') return 'sign';
  return null;
}

export function bakeSurfaces(root: THREE.Object3D, emitters?: Emitter[]): void {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const solid = new Acc(), glass = new Acc();
  const done: THREE.Object3D[] = [];
  const m = new THREE.Matrix4();
  const wp = new THREE.Vector3();
  const visit = (o: THREE.Object3D) => {
    for (const ch of [...o.children]) {
      if (ch.userData.dynamic) { bakeSurfaces(ch); continue; }
      if ((ch as THREE.InstancedMesh).isInstancedMesh || ch.name.startsWith('character:') || ch.name.startsWith('animal:')) continue;
      const mesh = ch as THREE.Mesh;
      const t = mesh.userData.pbr as Tag | undefined;
      if (t && mesh.isMesh) {
        wp.setFromMatrixPosition(mesh.matrixWorld);
        const seed = hash01(wp.x, wp.y, wp.z);
        const isGlass = t.surface === 'glass';
        if (!mesh.visible) {
          const one = new Acc();
          one.add(mesh, new THREE.Matrix4(), t, seed);
          const b = one.mesh(isGlass);
          mesh.geometry = b.geometry; mesh.material = b.material;
          delete mesh.userData.pbr;
        } else {
          (isGlass ? glass : solid).add(mesh, m.multiplyMatrices(inv, mesh.matrixWorld), t, seed);
          done.push(mesh);
        }
      }
      visit(ch);
    }
  };
  visit(root);
  for (const o of done) o.removeFromParent();
  if (emitters) emitters.push(...solid.emitters, ...glass.emitters);
  if (solid.idx.length) root.add(solid.mesh(false));
  if (glass.idx.length) root.add(glass.mesh(true));
}
