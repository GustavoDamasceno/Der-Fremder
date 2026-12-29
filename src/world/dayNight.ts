import * as THREE from 'three';

export type DayPeriod = 'day' | 'dusk' | 'night' | 'dawn';

/** Estado de iluminação do mundo num instante do ciclo. */
export interface LightingState {
  hour: number;
  period: DayPeriod;
  /** 1 em pleno dia, 0 em plena noite. */
  daylight: number;
  /** Nível geral das luzes artificiais (0..1). */
  artificial: number;
  sunDir: THREE.Vector3;
  moonDir: THREE.Vector3;
  /** Direção da luz que projeta sombras (sol ou lua). */
  lightDir: THREE.Vector3;
  lightColor: THREE.Color;
  lightIntensity: number;
  shadowStrength: number;
  shadowSoftness: number;
  zenith: THREE.Color;
  horizon: THREE.Color;
  ground: THREE.Color;
  /** Brilho do céu em volta do sol. */
  sunGlow: THREE.Color;
  ambientSky: THREE.Color;
  ambientGround: THREE.Color;
  ambientIntensity: number;
  /** Multiplicador da iluminação indireta e dos reflexos do ambiente. */
  envTint: THREE.Color;
  exposure: number;
  bloom: number;
  stars: number;
}

const SUNRISE = 6;
const SUNSET = 19;

type Key = {
  h: number;
  zenith: number; horizon: number; ground: number; glow: number;
  sky: number; bounce: number; amb: number;
  env: [number, number, number];
  light: number; exposure: number;
};

const DAY: Omit<Key, 'h'> = {
  zenith: 0x6f93b8, horizon: 0xcfd6d8, ground: 0x6a6450, glow: 0x6a5a40,
  sky: 0xdfe8f2, bounce: 0x7a6e58, amb: 0.35, env: [1, 1, 1], light: 0xfff0dc, exposure: 1.0,
};
const NIGHT: Omit<Key, 'h'> = {
  zenith: 0x0c1630, horizon: 0x24365c, ground: 0x141a28, glow: 0x000000,
  sky: 0x6f8cc8, bounce: 0x2a3044, amb: 0.45, env: [0.055, 0.08, 0.17], light: 0x9db4e8, exposure: 1.45,
};

const KEYS: Key[] = [
  { h: 0, ...NIGHT },
  { h: 4.2, ...NIGHT },
  { h: 5.3, zenith: 0x2c3a66, horizon: 0x7a6c8c, ground: 0x2e2c38, glow: 0x8a5a60,
    sky: 0x9a9cc8, bounce: 0x4a4450, amb: 0.5, env: [0.2, 0.2, 0.3], light: 0xc0b0d8, exposure: 1.3 },
  { h: 6.6, zenith: 0x6a80b0, horizon: 0xe8b8a8, ground: 0x5a5048, glow: 0xd8a080,
    sky: 0xd8c8d8, bounce: 0x6a5c58, amb: 0.45, env: [0.62, 0.56, 0.6], light: 0xffc8a0, exposure: 1.12 },
  { h: 8.5, ...DAY },
  { h: 15.5, ...DAY },
  { h: 17.3, zenith: 0x6a80a8, horizon: 0xe6c4a0, ground: 0x66584a, glow: 0xc08850,
    sky: 0xe8d0c0, bounce: 0x7a6650, amb: 0.35, env: [0.85, 0.72, 0.62], light: 0xffc488, exposure: 1.05 },
  { h: 18.5, zenith: 0x4e5a8a, horizon: 0xe89a68, ground: 0x54443a, glow: 0xff9040,
    sky: 0xd8a898, bounce: 0x6a5040, amb: 0.45, env: [0.55, 0.4, 0.4], light: 0xffa060, exposure: 1.2 },
  { h: 19.6, zenith: 0x24305a, horizon: 0x7a5470, ground: 0x2a2430, glow: 0x7a3a30,
    sky: 0x9a88b8, bounce: 0x40384a, amb: 0.55, env: [0.2, 0.17, 0.27], light: 0xc898b0, exposure: 1.32 },
  { h: 21, ...NIGHT },
  { h: 24, ...NIGHT },
];

const COLOR_KEYS = ['zenith', 'horizon', 'ground', 'glow', 'sky', 'bounce', 'light'] as const;
const _c = new THREE.Color();
/** Cada quadro-chave achatado num vetor para interpolação contínua. */
const FLAT = KEYS.map((k) => {
  const v: number[] = [];
  for (const n of COLOR_KEYS) { _c.setHex(k[n]); v.push(_c.r, _c.g, _c.b); }
  v.push(k.amb, ...k.env, k.exposure);
  return v;
});

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Tangente monotônica: curva suave sem ultrapassar os valores dos quadros-chave. */
function tangent(i: number, c: number): number {
  const n = KEYS.length - 1;
  const p = i === 0 ? n - 1 : i - 1, q = i === n ? 1 : i + 1;
  const hp = i === 0 ? 24 - KEYS[p]!.h : KEYS[i]!.h - KEYS[p]!.h;
  const hq = i === n ? KEYS[q]!.h : KEYS[q]!.h - KEYS[i]!.h;
  const a = (FLAT[i]![c]! - FLAT[p]![c]!) / hp, b = (FLAT[q]![c]! - FLAT[i]![c]!) / hq;
  return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
}
const TANGENTS = FLAT.map((v, i) => v.map((_, c) => tangent(i, c)));

/** Ângulo do sol na órbita: 0 no nascer, π no poente. */
function orbit(h: number): number {
  const day = SUNSET - SUNRISE;
  const t = (((h - SUNRISE) % 24) + 24) % 24;
  return t < day ? (t / day) * Math.PI : Math.PI + ((t - day) / (24 - day)) * Math.PI;
}

/** Trajetória inclinada para o lado da câmera, mantendo as fachadas iluminadas. */
function arc(a: number, out: THREE.Vector3): THREE.Vector3 {
  const s = Math.sin(a);
  return out.set(Math.cos(a) * 0.9, s * 0.85, 0.4 + Math.abs(s) * 0.15).normalize();
}

/** Relógio central e estado de iluminação compartilhado por todos os cenários. */
export class DayNightCycle {
  /** Duração média de um dia completo, em segundos reais. */
  cycleSeconds = 720;
  readonly state: LightingState = {
    hour: 10, period: 'day', daylight: 1, artificial: 0,
    sunDir: new THREE.Vector3(), moonDir: new THREE.Vector3(), lightDir: new THREE.Vector3(),
    lightColor: new THREE.Color(), lightIntensity: 3, shadowStrength: 1, shadowSoftness: 4,
    zenith: new THREE.Color(), horizon: new THREE.Color(), ground: new THREE.Color(), sunGlow: new THREE.Color(),
    ambientSky: new THREE.Color(), ambientGround: new THREE.Color(), ambientIntensity: 0.35,
    envTint: new THREE.Color(), exposure: 1, bloom: 0, stars: 0,
  };
  private readonly tmp = new Float32Array(FLAT[0]!.length);

  constructor(hour = 10) {
    this.setHour(hour);
  }

  get hour(): number { return this.state.hour; }

  advance(dt: number): LightingState {
    const h = this.state.hour;
    // A madrugada passa mais depressa; a velocidade muda aos poucos
    const night = Math.max(smooth(20, 22, h), 1 - smooth(3, 5, h));
    this.setHour(h + (dt * 24 * (1 + night * 0.8)) / this.cycleSeconds);
    return this.state;
  }

  setHour(hour: number): void {
    const s = this.state;
    const h = ((hour % 24) + 24) % 24;
    s.hour = h;
    s.period = h >= 8 && h < 16.5 ? 'day' : h >= 16.5 && h < 20.5 ? 'dusk' : h >= 4.5 && h < 8 ? 'dawn' : 'night';

    let i = 0;
    while (i < KEYS.length - 2 && h >= KEYS[i + 1]!.h) i++;
    const span = KEYS[i + 1]!.h - KEYS[i]!.h;
    const t = (h - KEYS[i]!.h) / span, t2 = t * t, t3 = t2 * t;
    const w0 = 2 * t3 - 3 * t2 + 1, w1 = (t3 - 2 * t2 + t) * span, w2 = 3 * t2 - 2 * t3, w3 = (t3 - t2) * span;
    for (let c = 0; c < this.tmp.length; c++) {
      this.tmp[c] = w0 * FLAT[i]![c]! + w1 * TANGENTS[i]![c]! + w2 * FLAT[i + 1]![c]! + w3 * TANGENTS[i + 1]![c]!;
    }
    const cols = [s.zenith, s.horizon, s.ground, s.sunGlow, s.ambientSky, s.ambientGround, s.lightColor];
    cols.forEach((c, k) => c.fromArray(this.tmp, k * 3));
    const o = cols.length * 3;
    s.ambientIntensity = this.tmp[o]!;
    s.envTint.fromArray(this.tmp, o + 1);
    s.exposure = this.tmp[o + 4]!;

    const a = orbit(h);
    arc(a, s.sunDir);
    arc(a + Math.PI, s.moonDir);
    const elev = Math.sin(a);

    s.daylight = smooth(-0.25, 0.4, elev);
    s.artificial = h > 12 ? smooth(17.2, 19.8, h) : 1 - smooth(5.0, 7.6, h);
    s.stars = 1 - smooth(-0.4, -0.1, elev);
    s.bloom = smooth(0.1, 0.8, s.artificial);

    // Sol e lua dividem a mesma luz; a troca acontece com intensidade zero
    const sun = elev > 0;
    const k = sun ? smooth(0.02, 0.3, elev) * (0.8 + 0.2 * smooth(0.3, 0.8, elev)) : smooth(0.02, 0.4, -elev);
    s.lightIntensity = (sun ? 3.0 : 0.4) * k;
    s.lightDir.copy(sun ? s.sunDir : s.moonDir);
    // Limita o comprimento das sombras perto do horizonte
    const minY = 0.28;
    if (s.lightDir.y < minY) {
      const r = Math.sqrt(1 - minY * minY) / Math.max(1e-4, Math.hypot(s.lightDir.x, s.lightDir.z));
      s.lightDir.set(s.lightDir.x * r, minY, s.lightDir.z * r);
    }
    s.shadowStrength = (sun ? 1 : 0.7) * smooth(0, 0.35, k);
    s.shadowSoftness = sun ? 4 + (1 - k) * 3 : 7;
  }
}
