import * as THREE from 'three';

export type EmitterKind = 'window' | 'lamp' | 'flame' | 'sign';

/** Fonte de luz artificial registrada durante a montagem do cenário. */
export interface Emitter {
  kind: EmitterKind;
  pos: THREE.Vector3;
  /** Normal horizontal da fachada; zero para luzes omnidirecionais. */
  dir: THREE.Vector2;
  size: number;
  /** Grava cor × intensidade e o momento de acender na geometria. */
  write: (r: number, g: number, b: number, on: number) => void;
}

type Source = {
  pos: THREE.Vector3; dir: THREE.Vector2; color: THREE.Color;
  radius: number; on: number; caster: boolean;
};

const LIT_WINDOWS = 0.4;
const COOL_WINDOWS = 0.15;
const RAMP = 0.4;
const HALF = 120;
const CELL = 2;
const GRID = (HALF * 2) / CELL;
const SLOTS = 8;

const emptyTex = () => {
  const t = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType);
  t.needsUpdate = true;
  return t;
};

/** Uniformes do ciclo compartilhados pelos materiais. */
export const nightEnv = {
  uNightLevel: { value: 0 },
  uNightGridA: { value: emptyTex() as THREE.Texture },
  uNightGridB: { value: emptyTex() as THREE.Texture },
  uNightData: { value: emptyTex() as THREE.Texture },
  /** x: índice da luz com sombra; y: peso da sombra. */
  uNightShadow: { value: new THREE.Vector2(-1, 0) },
  uEnvTint: { value: new THREE.Color(1, 1, 1) },
  /** Cor do céu vista pelas janelas internas. */
  uSkyLight: { value: new THREE.Color(1, 1, 1) },
};

export const NIGHT_PARS = /* glsl */`
uniform float uNightLevel;
uniform highp sampler2D uNightGridA;
uniform highp sampler2D uNightGridB;
uniform highp sampler2D uNightData;
uniform vec2 uNightShadow;
uniform vec3 uEnvTint;
uniform vec3 uSkyLight;
float nightOn(float at) { return smoothstep(at, at + ${RAMP.toFixed(2)}, uNightLevel); }
`;

/** Luzes locais da célula atual, avaliadas com o mesmo BRDF das demais luzes. */
export const NIGHT_LIGHTS = /* glsl */`
if (uNightLevel > 0.0) {
  vec3 nwp = ((vec4(geometryPosition, 1.0) - viewMatrix[3]) * viewMatrix).xyz;
  ivec2 cell = ivec2(floor((nwp.xz + ${HALF}.0) / ${CELL}.0));
  if (cell.x >= 0 && cell.y >= 0 && cell.x < ${GRID} && cell.y < ${GRID}) {
    vec4 ids = texelFetch(uNightGridA, cell, 0);
    for (int i = 0; i < ${SLOTS}; i++) {
      if (i == 4) ids = texelFetch(uNightGridB, cell, 0);
      float id = ids[i & 3];
      if (id < 0.0) break;
      int li = int(id + 0.5);
      ivec2 at = ivec2((li & 255) * 3, li >> 8);
      vec4 L0 = texelFetch(uNightData, at, 0);
      vec3 toL = L0.xyz - nwp;
      float d2 = dot(toL, toL);
      float r2 = L0.w * L0.w;
      if (d2 >= r2) continue;
      vec4 L1 = texelFetch(uNightData, at + ivec2(1, 0), 0);
      vec2 fd = texelFetch(uNightData, at + ivec2(2, 0), 0).xy;
      float d = sqrt(max(d2, 1e-4));
      vec3 dirW = toL / d;
      float win = 1.0 - (d2 * d2) / (r2 * r2);
      float att = win * win / (d2 + 1.5);
      // Janelas só iluminam o lado de fora da fachada
      if (fd.x != 0.0 || fd.y != 0.0) att *= smoothstep(-0.35, 0.35, dot(-dirW.xz, fd));
      att *= nightOn(L1.w);
      if (abs(id - uNightShadow.x) < 0.5) att *= mix(1.0, nightShadow, uNightShadow.y);
      if (att <= 0.0) continue;
      directLight.direction = (viewMatrix * vec4(dirW, 0.0)).xyz;
      directLight.color = L1.rgb * att;
      directLight.visible = true;
      RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    }
  }
}
`;

const POINT_SHADOW = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowIntensity, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;';
const lightsBegin = (() => {
  const src = THREE.ShaderChunk.lights_fragment_begin;
  if (!src.includes(POINT_SHADOW)) console.warn('nightLights: trecho de sombra não encontrado');
  const patched = src.replace(POINT_SHADOW, `if (uNightShadow.x >= 0.0) {
    if (receiveShadow && uNightShadow.y > 0.0) nightShadow = getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowIntensity, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar );
    directLight.color = vec3(0.0);
  } else { ${POINT_SHADOW} }`);
  return `float nightShadow = 1.0;\n${patched}\n${NIGHT_LIGHTS}`;
})();
const lightsMaps = `${THREE.ShaderChunk.lights_fragment_maps}
iblIrradiance *= uEnvTint;
radiance *= uEnvTint;
`;

/** Liga um material PBR à iluminação do ciclo. `pars` indica que os uniformes já foram declarados. */
export function injectNightLighting(sh: THREE.WebGLProgramParametersWithUniforms, pars = false): void {
  Object.assign(sh.uniforms, nightEnv);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', pars ? '#include <common>' : `#include <common>\n${NIGHT_PARS}`)
    .replace('#include <lights_fragment_begin>', lightsBegin)
    .replace('#include <lights_fragment_maps>', lightsMaps);
}

export function withNightLighting(mat: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  mat.onBeforeCompile = (sh) => injectNightLighting(sh);
  mat.customProgramCacheKey = () => 'night-lit';
  return mat;
}

// ——— Mapa de emissão ———

/** Quadros do atlas: 0–3 janelas, 4 lampião, 5 letreiro, 6 chama, 7 letreiro liso. */
let atlas: THREE.CanvasTexture | null = null;
export function emissiveAtlas(): THREE.CanvasTexture {
  if (atlas) return atlas;
  const S = 128;
  const cv = document.createElement('canvas');
  cv.width = S * 4; cv.height = S * 2;
  const g = cv.getContext('2d')!;
  const rng = mulberry(77);
  const tile = (i: number, draw: () => void) => {
    g.save();
    g.beginPath(); g.rect((i % 4) * S, Math.floor(i / 4) * S, S, S); g.clip();
    g.translate((i % 4) * S, Math.floor(i / 4) * S);
    draw();
    g.restore();
  };
  const gray = (v: number) => { const c = Math.round(v * 255); return `rgb(${c},${c},${c})`; };
  const radial = (x: number, y: number, r: number, a: number, b: number) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, gray(a)); gr.addColorStop(1, gray(b));
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
  };
  const spots: [number, number][] = [[50, 70], [80, 60], [64, 84], [44, 52]];
  spots.forEach(([x, y], i) => tile(i, () => {
    radial(x, y, 95, 1, 0.42);
    // Silhueta suave de móveis ao fundo
    g.fillStyle = 'rgba(0,0,0,0.35)';
    if (i === 0) g.fillRect(78, 70, 50, 58);
    if (i === 1) { g.fillRect(0, 96, 128, 32); g.fillRect(20, 30, 26, 40); }
    if (i === 2) g.fillRect(10, 88, 60, 40);
    if (i === 3) { g.fillRect(0, 100, 128, 28); g.fillRect(84, 0, 8, 128); }
    // Caixilho leve
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.fillRect(62, 0, 4, S); g.fillRect(0, 49, S, 4);
  }));
  tile(4, () => radial(64, 70, 80, 1, 0.55));
  const wash = () => {
    const gr = g.createRadialGradient(64, 0, 4, 64, 20, 110);
    gr.addColorStop(0, gray(1)); gr.addColorStop(1, gray(0.4));
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
  };
  tile(5, () => {
    wash();
    // Traços que sugerem letras pintadas
    g.fillStyle = gray(0.08);
    for (let x = 14; x < 110; x += 9 + (rng() < 0.15 ? 6 : 0)) {
      g.fillRect(x, 42, 6, 10);
      g.fillRect(x + 4, 42, 2, 34 + rng() * 14);
      if (rng() < 0.6) g.fillRect(x, 76, 6, 9);
      if (rng() < 0.4) g.fillRect(x, 42, 2, 26);
    }
  });
  tile(6, () => radial(64, 80, 90, 1, 0.6));
  tile(7, wash);
  atlas = new THREE.CanvasTexture(cv);
  atlas.colorSpace = THREE.NoColorSpace;
  return atlas;
}

function mulberry(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Descreve uma peça candidata a emitir luz. `axes` são os semieixos no mundo. */
export function makeEmitter(kind: EmitterKind, pos: THREE.Vector3, axes: THREE.Vector3[], write: Emitter['write'], outward?: THREE.Vector3): Emitter {
  const dir = new THREE.Vector2();
  const lens = axes.map((a) => a.length());
  let size = Math.max(...lens) * 2;
  if (kind === 'window' || kind === 'sign') {
    const thin = lens.indexOf(Math.min(...lens));
    const n = outward ?? axes[thin]!;
    dir.set(n.x, n.z).normalize();
    const face = lens.filter((_, i) => i !== thin);
    size = Math.sqrt(face[0]! * face[1]! * 4);
  }
  return { kind, pos: pos.clone(), dir, size, write };
}

const WARM = [new THREE.Color(1.0, 0.5, 0.18), new THREE.Color(1.0, 0.72, 0.4)];
const COOL = [new THREE.Color(0.55, 0.72, 1.0), new THREE.Color(0.75, 0.88, 1.0)];

/** Controla todas as fontes artificiais do mundo externo. */
export class NightLights {
  readonly emitters: Emitter[] = [];
  /** Materiais avulsos com mapa de emissão próprio. */
  readonly signs: { mat: THREE.MeshStandardMaterial; power: number; pos: THREE.Vector3 }[] = [];
  private readonly sources: Source[] = [];
  private readonly casters: number[] = [];
  /** Luz real que empresta sombras ao lampião mais próximo do jogador. */
  readonly shadowLight = new THREE.PointLight(0xffffff, 1, 14, 2);
  private current = -1;
  private weight = 0;
  stats = { windows: 0, lit: 0, cool: 0, sources: 0 };

  constructor() {
    const l = this.shadowLight;
    l.castShadow = true;
    l.shadow.mapSize.set(512, 512);
    l.shadow.radius = 4;
    l.shadow.bias = -0.004;
    l.shadow.normalBias = 0.04;
    l.shadow.camera.near = 0.75;
    l.shadow.camera.far = 14;
    l.shadow.intensity = 0.85;
    l.shadow.autoUpdate = false;
    l.shadow.needsUpdate = true;
  }

  build(): void {
    const rng = mulberry(1905);
    const windows = this.emitters.filter((e) => e.kind === 'window');
    const order = windows.map((e) => ({ e, k: rng() })).sort((a, b) => a.k - b.k);
    const lit = new Set(order.slice(0, Math.round(windows.length * LIT_WINDOWS)).map((o) => o.e));
    const cool = new Set(order.slice(0, Math.round(lit.size * COOL_WINDOWS)).map((o) => o.e));
    this.stats = { windows: windows.length, lit: lit.size, cool: cool.size, sources: 0 };

    const clusters: (Source & { n: number })[] = [];
    const add = (s: Source) => {
      if (s.caster) this.casters.push(this.sources.length);
      this.sources.push(s);
    };
    const col = new THREE.Color();

    for (const e of this.emitters) {
      if (e.kind === 'window') {
        if (!lit.has(e)) continue;
        const isCool = cool.has(e);
        const [a, b] = isCool ? COOL : WARM;
        col.lerpColors(a!, b!, rng());
        const power = (0.75 + rng() * 0.5) * (isCool ? 0.8 : 1);
        // Janelas vizinhas da mesma fachada dividem uma fonte e o mesmo horário
        const p = e.pos.clone().add(new THREE.Vector3(e.dir.x, 0, e.dir.y).multiplyScalar(0.9));
        let c = clusters.find((q) => q.dir.dot(e.dir) > 0.9 && q.pos.distanceTo(p) < 3.2);
        const glow = col.clone().multiplyScalar(power * Math.min(1.3, Math.max(0.7, e.size)) * 3.2);
        if (c) {
          c.color.add(glow.multiplyScalar(0.6));
          c.n++;
          c.pos.lerp(p, 1 / c.n);
          c.radius = Math.min(6.5, c.radius + 0.4);
        } else {
          c = { pos: p, dir: e.dir.clone(), color: glow, radius: 5.2, on: 0.1 + rng() * 0.5, caster: false, n: 1 };
          clusters.push(c);
        }
        e.write(col.r * power * 1.5, col.g * power * 1.5, col.b * power * 1.5, c.on);
      } else if (e.kind === 'sign') {
        col.setRGB(1.0, 0.7, 0.38);
        const on = 0.15 + rng() * 0.25;
        e.write(col.r * 0.75, col.g * 0.75, col.b * 0.75, on);
        const p = e.pos.clone().add(new THREE.Vector3(e.dir.x, 0, e.dir.y).multiplyScalar(0.8));
        add({ pos: p, dir: e.dir.clone(), color: col.clone().multiplyScalar(1.8), radius: 4.5, on, caster: false });
      } else {
        // Chamas e lampiões próximos formam uma única fonte
        const near = this.sources.find((q) => q.dir.lengthSq() === 0 && q.pos.distanceTo(e.pos) < 2.2);
        const on = near?.on ?? rng() * 0.3;
        col.lerpColors(WARM[0]!, WARM[1]!, 0.3 + rng() * 0.5);
        const k = e.kind === 'flame' ? 3.2 : 2.6;
        e.write(col.r * k, col.g * k, col.b * k, on);
        if (near) { near.color.multiplyScalar(1.04); continue; }
        const street = e.kind === 'lamp' && e.pos.y > 3;
        add({
          pos: e.pos.clone(), dir: new THREE.Vector2(),
          color: new THREE.Color(1.0, 0.55, 0.22).multiplyScalar(street ? 24 : e.kind === 'flame' ? 11 : 8),
          radius: street ? 12 : 8, on, caster: street,
        });
      }
    }
    for (const c of clusters) {
      const m = Math.max(c.color.r, c.color.g, c.color.b);
      if (m > 8) c.color.multiplyScalar(8 / m);
      add(c);
    }
    for (const s of this.signs) {
      add({ pos: s.pos.clone().add(new THREE.Vector3(0, 0, 0.8)), dir: new THREE.Vector2(0, 1), color: new THREE.Color(1, 0.7, 0.38).multiplyScalar(1.5), radius: 4, on: 0.2, caster: false });
    }
    this.stats.sources = this.sources.length;
    this.upload();
  }

  private upload(): void {
    const rows = Math.max(1, Math.ceil(this.sources.length / 256));
    const data = new Float32Array(256 * rows * 12);
    const cells: { i: number; w: number }[][] = Array.from({ length: GRID * GRID }, () => []);
    this.sources.forEach((s, i) => {
      data.set([s.pos.x, s.pos.y, s.pos.z, s.radius, s.color.r, s.color.g, s.color.b, s.on, s.dir.x, s.dir.y, 0, 0], i * 12);
      const toCell = (v: number) => Math.min(GRID - 1, Math.max(0, Math.floor((v + HALF) / CELL)));
      const power = Math.max(s.color.r, s.color.g, s.color.b);
      for (let z = toCell(s.pos.z - s.radius); z <= toCell(s.pos.z + s.radius); z++) {
        for (let x = toCell(s.pos.x - s.radius); x <= toCell(s.pos.x + s.radius); x++) {
          const dx = (x + 0.5) * CELL - HALF - s.pos.x, dz = (z + 0.5) * CELL - HALF - s.pos.z;
          const d = Math.hypot(dx, dz);
          if (d > s.radius + CELL * 0.71) continue;
          if (dx * s.dir.x + dz * s.dir.y < -2.5) continue;
          cells[z * GRID + x]!.push({ i, w: power / (d * d + 4) });
        }
      }
    });
    const A = new Float32Array(GRID * GRID * 4).fill(-1), B = new Float32Array(GRID * GRID * 4).fill(-1);
    cells.forEach((c, k) => {
      if (c.length > SLOTS) c.sort((a, b) => b.w - a.w);
      for (let j = 0; j < Math.min(SLOTS, c.length); j++) (j < 4 ? A : B)[k * 4 + (j & 3)] = c[j]!.i;
    });
    const tex = (arr: Float32Array, w: number, h: number) => {
      const t = new THREE.DataTexture(arr, w, h, THREE.RGBAFormat, THREE.FloatType);
      t.minFilter = t.magFilter = THREE.NearestFilter;
      t.needsUpdate = true;
      return t;
    };
    nightEnv.uNightData.value = tex(data, 768, rows);
    nightEnv.uNightGridA.value = tex(A, GRID, GRID);
    nightEnv.uNightGridB.value = tex(B, GRID, GRID);
  }

  update(dt: number, level: number, outdoor: boolean, x: number, z: number): void {
    const lv = outdoor ? level : 0;
    nightEnv.uNightLevel.value = lv;
    for (const s of this.signs) s.mat.emissiveIntensity = s.power * THREE.MathUtils.smoothstep(lv, 0.2, 0.2 + RAMP);

    let best = -1, bd = 16;
    if (lv > 0) {
      for (const i of this.casters) {
        const p = this.sources[i]!.pos;
        const d = Math.hypot(p.x - x, p.z - z) - (i === this.current ? 2.5 : 0);
        if (d < bd) { bd = d; best = i; }
      }
    }
    // A sombra some antes de passar para outro lampião
    if (best !== this.current) {
      this.weight = Math.max(0, this.weight - dt * 2);
      if (this.weight === 0) {
        this.current = best;
        if (best >= 0) this.shadowLight.position.copy(this.sources[best]!.pos);
      }
    } else if (best >= 0) this.weight = Math.min(1, this.weight + dt * 1.5);
    if (!outdoor) { this.current = -1; this.weight = 0; }

    this.shadowLight.visible = outdoor;
    this.shadowLight.shadow.autoUpdate = outdoor && this.weight > 0;
    // Fora de casa a luz real nunca contribui diretamente
    nightEnv.uNightShadow.value.set(outdoor ? (this.current >= 0 ? this.current : 1e6) : -1, this.weight);
  }
}
