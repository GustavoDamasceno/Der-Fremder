import * as THREE from 'three';
import { Rng } from './InstancedBatch';
import { withNightLighting } from './nightLights';
import { pbrEnv, pbrNoise, pigment, placeholder, tag, type Surface } from './pbr';

const WATER_Y = 0.04;
const SPAN_X = 16, SPAN_Z = 13;

// Mesmas cores do lago original
const WATER = 0x3a6a82, DEEP = 0x2a4a62, DIRT = 0x8a7850, GRASS = 0x6f8048;

const angDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const lobe = (a: number, c: number, w: number) => Math.exp(-((angDiff(a, c) / w) ** 2));

/** Raio da margem em cada direção: elipse original deformada por enseadas e pontas. */
function shoreRadius(a: number): number {
  const rx = 5.0, rz = 3.5;
  const c = Math.cos(a), s = Math.sin(a);
  const base = (rx * rz) / Math.hypot(rz * c, rx * s);
  let k = 0;
  k += 0.55 * lobe(a, -0.35, 0.4);   // enseada a sudeste
  k += 0.5 * lobe(a, 2.75, 0.45);    // enseada a noroeste
  k += 0.35 * lobe(a, 1.25, 0.3);
  k += 0.4 * lobe(a, -2.15, 0.35);
  k -= 0.75 * lobe(a, 0.6, 0.28);    // ponta de terra
  k -= 0.6 * lobe(a, -1.35, 0.3);
  k -= 0.45 * lobe(a, 2.05, 0.25);
  k -= 0.4 * lobe(a, -2.9, 0.25);
  k += 0.16 * Math.sin(a * 7 + 1.3) + 0.1 * Math.sin(a * 11 + 4.1) + 0.06 * Math.sin(a * 17 + 0.4);
  return base + k;
}

/** Ruído de valor determinístico. */
function vnoise(x: number, y: number): number {
  const h = (i: number, j: number) => {
    let n = Math.imul(i, 374761393) + Math.imul(j, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const i = Math.floor(x), j = Math.floor(y);
  let u = x - i, v = y - j;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  const a = h(i, j) + (h(i + 1, j) - h(i, j)) * u, b = h(i, j + 1) + (h(i + 1, j + 1) - h(i, j + 1)) * u;
  return a + (b - a) * v;
}
const fbm = (x: number, y: number) => vnoise(x, y) * 0.6 + vnoise(x * 2.1 + 7, y * 2.1 + 3) * 0.28 + vnoise(x * 4.3 + 1, y * 4.3 + 9) * 0.12;
const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Distância aproximada até a margem, positiva dentro da água. */
function shoreDist(x: number, z: number): number {
  const a = Math.atan2(z, x);
  return shoreRadius(a) - Math.hypot(x, z);
}

/** Largura da faixa de terra exposta; em alguns trechos a grama chega à água. */
function bankWidth(a: number): number {
  const n = fbm(Math.cos(a) * 1.6 + 10, Math.sin(a) * 1.6 + 10);
  return sstep(0.45, 0.7, n) * 0.6 + 0.35 * lobe(a, 1.7, 0.3);
}

/** R: distância à margem; G: profundidade; B: terra exposta; A: vegetação úmida. */
function fieldTexture(): THREE.DataTexture {
  const W = 192, H = 156;
  const data = new Uint8Array(W * H * 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = ((i + 0.5) / W - 0.5) * SPAN_X, z = ((j + 0.5) / H - 0.5) * SPAN_Z;
    const a = Math.atan2(z, x);
    const d = shoreDist(x, z);
    // Fundo deslocado e irregular, sem anéis concêntricos
    const basin = 1 - Math.hypot((x - 0.9) / 4.6, (z + 0.3) / 3.2);
    const warp = (fbm(x * 0.35 + 20, z * 0.35 + 20) - 0.5) * 1.6;
    const shelf = 1.6 + fbm(x * 0.4 + 40, z * 0.4 + 40) * 3.0;
    const depth = sstep(0, shelf, d + warp * sstep(0, 1.2, d)) * 0.7 + sstep(0, 0.9, basin + warp * 0.2) * 0.3;
    const out = -d;
    const bw = bankWidth(a) + (fbm(x * 1.3, z * 1.3) - 0.5) * 0.7;
    const edgeFade = 1 - sstep(0.85, 0.98, Math.max(Math.abs(x) / (SPAN_X / 2), Math.abs(z) / (SPAN_Z / 2)));
    const dirt = (1 - sstep(bw - 0.25, bw + 0.3, out)) * edgeFade;
    const lush = (1 - sstep(0.3, 1.8 + fbm(x * 0.6 + 5, z * 0.6) * 0.8, out)) * edgeFade;
    const o = (j * W + i) * 4;
    data[o] = Math.round(THREE.MathUtils.clamp(d / 8 + 0.5, 0, 1) * 255);
    data[o + 1] = Math.round(depth * 255);
    data[o + 2] = Math.round(dirt * 255);
    data[o + 3] = Math.round(lush * 255);
  }
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

const col = (hex: number, s: Surface) => ({ value: new THREE.Color(pigment(hex, s)) });

function lakeMaterial(): THREE.MeshStandardMaterial {
  const mat = withNightLighting(new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 0.2, metalness: 0 }));
  const u = {
    uField: { value: fieldTexture() },
    uNoise: { value: pbrNoise() },
    uTime: pbrEnv.uPbrTime,
    uWater: col(WATER, 'water'),
    uDeep: col(DEEP, 'water'),
    uShallow: col(0x52827e, 'water'),
    uDirt: col(DIRT, 'dirt'),
    uGrass: col(GRASS, 'grass'),
  };
  const prev = mat.onBeforeCompile.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vLake; varying vec2 vLakeW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLake = uv; vLakeW = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec2 vLake; varying vec2 vLakeW;
uniform sampler2D uField; uniform sampler2D uNoise; uniform float uTime;
uniform vec3 uWater; uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uDirt; uniform vec3 uGrass;`)
      .replace('#include <color_fragment>', `
vec4 F = texture2D(uField, vLake);
vec2 wp = vLakeW;
vec4 big = texture2D(uNoise, wp * 0.09);
vec4 mid = texture2D(uNoise, wp * 0.45);
float fine = texture2D(uNoise, wp * 1.6).b - 0.5;
float dist = (F.r - 0.5) * 8.0 + (mid.g - 0.5) * 0.18 + fine * 0.05;
float wet = smoothstep(-0.03, 0.05, dist);

// Margem: terra, lama junto à água e grama mais viçosa
float mud = 1.0 - smoothstep(0.0, 0.3, -dist + (mid.r - 0.5) * 0.4);
vec3 soil = uDirt * (0.78 + mid.g * 0.35 + fine * 0.3);
soil = mix(soil, soil * vec3(0.62, 0.6, 0.58), mud);
vec3 turf = uGrass * vec3(0.72, 0.86, 0.7) * (0.85 + mid.g * 0.3 + fine * 0.35);
float soilK = smoothstep(0.25, 0.75, F.b + (mid.a - 0.5) * 0.5 + fine * 0.3);
vec3 bank = mix(turf, soil, max(soilK, mud * 0.45));
float bankA = max(soilK, max(mud * 0.7, F.a * 0.55 * (0.6 + mid.r * 0.8)));

// Água: do raso esverdeado ao fundo azulado
float depth = clamp(F.g + (big.r - 0.5) * 0.25, 0.0, 1.0) * smoothstep(0.0, 0.5, dist);
vec3 water = mix(uShallow, uWater, smoothstep(0.05, 0.5, depth));
water = mix(water, uDeep, smoothstep(0.45, 1.0, depth) * 0.7);
water *= 0.68 * (0.94 + big.g * 0.12);
// No raso, o fundo de terra aparece através da água
float clarity = (1.0 - smoothstep(0.0, 0.4 + big.a * 1.0, dist)) * 0.5;
water = mix(water, uDirt * vec3(0.5, 0.55, 0.5) * (0.85 + fine * 0.4), clarity);

// Ondulações em camadas, mais fortes onde o vento alcança
float gust = 0.5 + 0.7 * smoothstep(0.3, 0.7, texture2D(uNoise, wp * 0.05 + uTime * 0.004).a);
vec2 slope = vec2(0.0);
// Ondas suaves em várias direções, deformadas por ruído
vec2 q = wp + (big.rg - 0.5) * 3.0 + (mid.r - 0.5) * 0.4;
for (int i = 0; i < 5; i++) {
  float fi = float(i);
  float an = 0.6 + fi * 1.37;
  vec2 dir = vec2(cos(an), sin(an));
  float fr = 3.0 + fi * 1.9;
  slope += dir * cos(dot(q, dir) * fr + uTime * (1.0 + fi * 0.35) + fi * 2.0) * (0.018 - fi * 0.002);
}
vec2 o1 = wp * 0.18 + uTime * vec2(0.01, 0.006);
float e = 0.02, n0 = texture2D(uNoise, o1).r;
slope += 0.8 * vec2(texture2D(uNoise, o1 + vec2(e, 0)).r - n0, texture2D(uNoise, o1 + vec2(0, e)).r - n0);
slope *= gust * mix(0.4, 1.0, smoothstep(0.0, 1.2, dist));
water *= 1.0 + (slope.x + slope.y) * 1.2;

diffuseColor.rgb = mix(bank, water, wet);
diffuseColor.a = mix(clamp(bankA, 0.0, 1.0), 1.0, wet);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(0.92, 0.6, mud), mix(0.3, 0.24, depth) + (big.a - 0.5) * 0.06, wet);')
      .replace('#include <normal_fragment_maps>', `
vec3 lakeN = normalize(vec3(-slope.x, 1.0, -slope.y));
normal = normalize(mix(normal, (viewMatrix * vec4(lakeN, 0.0)).xyz, wet));`)
      .replace('radiance *= uEnvTint;', `radiance *= uEnvTint;
// Reflexo suave do céu, tingido pela vegetação perto da margem
float fres = 0.02 + 0.98 * pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 5.0);
vec3 shoreRefl = mix(vec3(0.55, 0.7, 0.5), vec3(1.0), smoothstep(0.2, 2.2, dist));
radiance = radiance * mix(vec3(0.6), shoreRefl * 1.2, wet);
iblIrradiance += radiance * fres * 0.3 * wet;`);
  };
  mat.customProgramCacheKey = () => 'lake';
  return mat;
}

/** Lago natural: margem orgânica, água com profundidade gradual e vegetação esparsa. */
export function makeLake(cx: number, cz: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'lake';
  g.position.set(cx, 0, cz);

  const geo = new THREE.PlaneGeometry(SPAN_X, SPAN_Z).rotateX(-Math.PI / 2);
  const P = geo.attributes.position!, UV = geo.attributes.uv!;
  for (let i = 0; i < P.count; i++) UV.setXY(i, P.getX(i) / SPAN_X + 0.5, P.getZ(i) / SPAN_Z + 0.5);
  const surface = new THREE.Mesh(geo, lakeMaterial());
  surface.position.y = WATER_Y;
  surface.receiveShadow = true;
  surface.renderOrder = -1;
  g.add(surface);

  const rng = new Rng(1871);
  /** Ponto a `off` metros da margem (positivo para dentro da água). */
  const at = (a: number, off: number): [number, number] => {
    const r = shoreRadius(a) - off;
    return [Math.cos(a) * r, Math.sin(a) * r];
  };
  const add = (geom: THREE.BufferGeometry, color: number, s: Surface, x: number, y: number, z: number) => {
    const m = tag(new THREE.Mesh(geom, placeholder), color, s);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  const blade = (x: number, z: number, h: number, w: number, color: number, lean: number) => {
    const geom = new THREE.ConeGeometry(w, h, 4, 1, true).translate(0, h / 2, 0);
    const m = add(geom, pigment(color, 'foliage'), 'matte', x, 0.02, z);
    m.rotation.set(lean, rng.range(0, 6.28), 0, 'YXZ');
    return m;
  };
  const GREENS = [0x3a6a38, 0x4a7a40, 0x5a7a3a, 0x6a8440];

  // Touceiras de juncos e taboas em trechos escolhidos da margem
  for (const [a0, n] of [[0.75, 14], [2.2, 10], [3.3, 16], [4.3, 9], [5.3, 12], [1.45, 6]] as const) {
    for (let i = 0; i < n; i++) {
      const [x, z] = at(a0 + rng.range(-0.16, 0.16), rng.range(-0.35, 0.45));
      const h = rng.range(0.45, 0.95);
      if (rng.chance(0.22)) {
        const stem = add(new THREE.CylinderGeometry(0.012, 0.018, h, 4).translate(0, h / 2, 0), 0x5a6a40, 'matte', x, 0.02, z);
        stem.rotation.set(rng.range(0.02, 0.12), rng.range(0, 6.28), 0, 'YXZ');
        const head = add(new THREE.CylinderGeometry(0.035, 0.035, 0.16, 5).translate(0, h - 0.1, 0), 0x5a3a22, 'matte', x, 0.02, z);
        head.rotation.copy(stem.rotation);
      } else blade(x, z, h, 0.03, rng.pick(GREENS), rng.range(0.03, 0.25));
    }
  }

  // Pedras pequenas em grupos
  const STONES = [0x7a746a, 0x6c685f, 0x857d70, 0x726c62];
  for (const [a0, n] of [[0.2, 4], [1.85, 5], [2.95, 3], [3.9, 4], [4.9, 3], [5.9, 2]] as const) {
    for (let i = 0; i < n; i++) {
      const [x, z] = at(a0 + rng.range(-0.14, 0.14), rng.range(-0.5, 0.3));
      const r = i === 0 ? rng.range(0.22, 0.32) : rng.range(0.08, 0.18);
      const m = add(new THREE.DodecahedronGeometry(r, 0), rng.pick(STONES), 'stone', x, r * 0.25, z);
      m.scale.set(rng.range(1, 1.4), rng.range(0.5, 0.75), rng.range(0.8, 1.1));
      m.rotation.y = rng.range(0, 6.28);
    }
  }

  // Folhas flutuantes nas enseadas
  for (const [a0, n] of [[-0.35, 9], [2.75, 7], [-2.15, 5]] as const) {
    for (let i = 0; i < n; i++) {
      const [x, z] = at(a0 + rng.range(-0.25, 0.25), rng.range(0.6, 1.5));
      const geom = new THREE.CircleGeometry(rng.range(0.12, 0.22), 7, 0.3, Math.PI * 2 - 0.6).rotateX(-Math.PI / 2);
      const m = add(geom, pigment(rng.pick([0x4a7a40, 0x5a7a3a, 0x3f6a3a]), 'foliage'), 'matte', x, WATER_Y + 0.012 + i * 0.001, z);
      m.rotation.y = rng.range(0, 6.28);
      if (rng.chance(0.2)) add(new THREE.IcosahedronGeometry(0.06, 0), 0xf0e6d0, 'matte', x, WATER_Y + 0.06, z).scale.y = 0.6;
    }
  }

  // Tufos de capim e moitas baixas onde a terra não está exposta
  for (let i = 0; i < 60; i++) {
    const a = rng.range(0, Math.PI * 2);
    if (bankWidth(a) > 0.4 && rng.chance(0.7)) continue;
    const [x, z] = at(a, -rng.range(0.15, 1.0));
    const c = rng.pick(GREENS);
    for (let k = 0; k < 4; k++) blade(x + rng.range(-0.08, 0.08), z + rng.range(-0.08, 0.08), rng.range(0.15, 0.32), 0.04, c, rng.range(0.2, 0.6));
  }
  for (const a of [0.6, -1.35, 3.6, 2.0]) {
    const [x, z] = at(a, -0.7);
    for (let k = 0; k < 3; k++) {
      const r = rng.range(0.22, 0.38);
      const m = add(new THREE.IcosahedronGeometry(r, 1), rng.pick([0x4c6e3a, 0x44663e, 0x5a7a3a]), 'foliage', x + rng.range(-0.3, 0.3), r * 0.45, z + rng.range(-0.3, 0.3));
      m.scale.y = 0.7;
    }
  }
  return g;
}
