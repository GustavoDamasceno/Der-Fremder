import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import type { LightingState } from './dayNight';

export type LightEnv = 'outdoor' | 'shul' | 'school' | 'library';

export const SKY = { zenith: 0x6f93b8, horizon: 0xcfd6d8, ground: 0x6a6450 };
const SUN_DIR = new THREE.Vector3(-0.55, 0.75, 0.5).normalize();

type EnvDef = { top: number; mid: number; bottom: number; intensity: number; panels?: number; panelColor?: number };
const ENVS: Record<LightEnv, EnvDef> = {
  outdoor: { top: SKY.zenith, mid: SKY.horizon, bottom: SKY.ground, intensity: 1.0 },
  // Luz rebatida por paredes caiadas e piso de madeira
  shul: { top: 0x8a7458, mid: 0xc8b090, bottom: 0x6a5038, intensity: 1.5, panels: 4, panelColor: 0xffd9a0 },
  school: { top: 0xcfc4ae, mid: 0xc4b8a0, bottom: 0x7a6448, intensity: 1.25, panels: 4, panelColor: 0xe8f0ff },
  library: { top: 0x8a7058, mid: 0xc0a888, bottom: 0x5a4430, intensity: 1.1, panels: 5, panelColor: 0xffd8a0 },
};

function skyMaterial(e: EnvDef, sun: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color(e.top) }, mid: { value: new THREE.Color(e.mid) }, bottom: { value: new THREE.Color(e.bottom) },
      sunDir: { value: SUN_DIR }, sunAmt: { value: sun ? 1 : 0 },
    },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; uniform vec3 sunDir; uniform float sunAmt; varying vec3 vD;
void main(){
  vec3 d = normalize(vD);
  vec3 c = d.y > 0.0 ? mix(mid, top, pow(d.y, 0.6)) : mix(mid, bottom, smoothstep(0.0, 0.25, -d.y));
  float s = max(dot(d, sunDir), 0.0);
  c += vec3(1.0, 0.9, 0.75) * (pow(s, 8.0) * 0.35 + pow(s, 200.0) * 6.0) * sunAmt;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
}

/** Céu dinâmico com sol, lua, estrelas e nuvens leves. */
export class SkyDome {
  readonly mesh: THREE.Mesh;
  private readonly u = {
    top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, bottom: { value: new THREE.Color() },
    glow: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3() }, moonDir: { value: new THREE.Vector3() },
    stars: { value: 0 }, day: { value: 1 }, time: { value: 0 },
  };
  constructor() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: this.u,
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; uniform vec3 glow;
uniform vec3 sunDir; uniform vec3 moonDir; uniform float stars; uniform float day; uniform float time; varying vec3 vD;
float hs(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hs(vec3(i, 1.0)), hs(vec3(i + vec2(1, 0), 1.0)), f.x), mix(hs(vec3(i + vec2(0, 1), 1.0)), hs(vec3(i + 1.0, 1.0)), f.x), f.y); }
void main(){
  vec3 d = normalize(vD);
  vec3 c = d.y > 0.0 ? mix(mid, top, pow(d.y, 0.6)) : mix(mid, bottom, smoothstep(0.0, 0.25, -d.y));
  float up = smoothstep(-0.02, 0.08, d.y);
  float s = max(dot(d, sunDir), 0.0);
  float sunVis = smoothstep(-0.12, 0.05, sunDir.y);
  c += glow * (pow(s, 6.0) * 0.8 + pow(s, 60.0) * 0.8) * up;
  c += glow * smoothstep(0.9993, 0.9996, s) * 8.0 * sunVis * up;
  if (stars > 0.0 && d.y > 0.0) {
    vec3 q = d * 140.0; vec3 id = floor(q);
    float h = hs(id);
    float st = step(0.996, h) * (1.0 - smoothstep(0.1, 0.45, length(fract(q) - 0.5)));
    c += vec3(0.7, 0.8, 1.0) * st * stars * up * (0.6 + 0.4 * sin(time * 1.5 + h * 900.0));
    float m = max(dot(d, moonDir), 0.0);
    c += vec3(0.5, 0.6, 0.85) * pow(m, 40.0) * 0.12 * stars;
    c += vec3(0.85, 0.9, 1.0) * smoothstep(0.9994, 0.9996, m) * 1.2 * stars * up;
  }
  if (d.y > 0.02) {
    vec2 p = d.xz / (d.y + 0.15) * 1.6 + vec2(time * 0.01, 0.0);
    float n = vn(p) * 0.6 + vn(p * 2.3) * 0.3 + vn(p * 5.1) * 0.1;
    float cl = smoothstep(0.52, 0.8, n) * smoothstep(0.02, 0.25, d.y);
    vec3 cc = mix(mid * 1.25, vec3(1.0), day * 0.5) + glow * 0.5;
    c = mix(c, cc, cl * 0.55);
  }
  gl_FragColor = vec4(c, 1.0);
}`,
    });
    const dome = (this.mesh = new THREE.Mesh(new THREE.SphereGeometry(160, 32, 16), mat));
    dome.frustumCulled = false;
    dome.renderOrder = -10;
    dome.onBeforeRender = (_r, _s, cam) => { dome.position.copy(cam.position); dome.updateMatrixWorld(); };
  }
  apply(s: LightingState, dt: number): void {
    const u = this.u;
    u.top.value.copy(s.zenith); u.mid.value.copy(s.horizon); u.bottom.value.copy(s.ground); u.glow.value.copy(s.sunGlow);
    u.sunDir.value.copy(s.sunDir); u.moonDir.value.copy(s.moonDir);
    u.stars.value = s.stars; u.day.value = s.daylight; u.time.value += dt;
  }
}

/** Gera mapas de ambiente para iluminação indireta e reflexos. */
export class EnvironmentLighting {
  private readonly maps = new Map<LightEnv, THREE.Texture>();
  constructor(renderer: THREE.WebGLRenderer, private readonly scene: THREE.Scene) {
    const pm = new THREE.PMREMGenerator(renderer);
    for (const k of Object.keys(ENVS) as LightEnv[]) {
      const e = ENVS[k];
      const s = new THREE.Scene();
      const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMaterial(e, k === 'outdoor'));
      s.add(dome);
      for (let i = 0; i < (e.panels ?? 0); i++) {
        const a = (i / e.panels!) * Math.PI * 2 + 0.4;
        const p = new THREE.Mesh(new THREE.PlaneGeometry(8, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(e.panelColor).multiplyScalar(3), side: THREE.DoubleSide }));
        p.position.set(Math.cos(a) * 30, 12, Math.sin(a) * 30);
        p.lookAt(0, 0, 0);
        s.add(p);
      }
      this.maps.set(k, pm.fromScene(s, 0.02, 0.1, 100).texture);
      s.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
    }
    pm.dispose();
  }
  apply(k: LightEnv): void {
    this.scene.environment = this.maps.get(k)!;
    this.scene.environmentIntensity = ENVS[k].intensity;
  }
}

const QUAD_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** Bloom discreto em baixa resolução, restrito aos pontos mais brilhantes. */
class Bloom {
  private readonly levels: THREE.WebGLRenderTarget[] = [];
  private readonly quad = new FullScreenQuad();
  private readonly down = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, vertexShader: QUAD_VS,
    uniforms: { src: { value: null }, px: { value: new THREE.Vector2() }, cut: { value: 0 } },
    fragmentShader: `uniform sampler2D src; uniform vec2 px; uniform float cut; varying vec2 vUv;
vec3 pick(vec2 o) {
  vec3 c = min(texture2D(src, vUv + o * px).rgb, vec3(6.0));
  float l = max(c.r, max(c.g, c.b));
  return cut > 0.0 ? c * smoothstep(cut, cut * 2.0, l) : c;
}
void main(){ gl_FragColor = vec4((pick(vec2(-1, -1)) + pick(vec2(1, -1)) + pick(vec2(-1, 1)) + pick(vec2(1, 1))) * 0.25, 1.0); }`,
  });
  private readonly up = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, vertexShader: QUAD_VS, blending: THREE.AdditiveBlending,
    uniforms: { src: { value: null }, px: { value: new THREE.Vector2() } },
    fragmentShader: `uniform sampler2D src; uniform vec2 px; varying vec2 vUv;
void main(){
  vec3 c = texture2D(src, vUv).rgb * 4.0;
  c += (texture2D(src, vUv + vec2(px.x, 0)).rgb + texture2D(src, vUv - vec2(px.x, 0)).rgb + texture2D(src, vUv + vec2(0, px.y)).rgb + texture2D(src, vUv - vec2(0, px.y)).rgb) * 2.0;
  c += texture2D(src, vUv + px).rgb + texture2D(src, vUv - px).rgb + texture2D(src, vUv + vec2(px.x, -px.y)).rgb + texture2D(src, vUv + vec2(-px.x, px.y)).rgb;
  gl_FragColor = vec4(c / 16.0, 1.0);
}`,
  });
  constructor() {
    for (let i = 0; i < 4; i++) this.levels.push(new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
  }
  get texture(): THREE.Texture { return this.levels[0]!.texture; }
  setSize(w: number, h: number): void {
    this.levels.forEach((t, i) => t.setSize(Math.max(1, Math.round(w / (2 << i))), Math.max(1, Math.round(h / (2 << i)))));
  }
  private pass(r: THREE.WebGLRenderer, m: THREE.ShaderMaterial, src: THREE.WebGLRenderTarget, dst: THREE.WebGLRenderTarget): void {
    m.uniforms.src!.value = src.texture;
    (m.uniforms.px!.value as THREE.Vector2).set(1 / src.width, 1 / src.height);
    this.quad.material = m;
    r.setRenderTarget(dst);
    this.quad.render(r);
  }
  render(r: THREE.WebGLRenderer, src: THREE.WebGLRenderTarget): void {
    const auto = r.autoClear;
    r.autoClear = false;
    let from = src;
    this.levels.forEach((t, i) => {
      this.down.uniforms.cut!.value = i === 0 ? 0.7 : 0;
      this.pass(r, this.down, from, t);
      from = t;
    });
    for (let i = this.levels.length - 1; i > 0; i--) this.pass(r, this.up, this.levels[i]!, this.levels[i - 1]!);
    r.autoClear = auto;
  }
}

/** Renderiza a cena com oclusão de ambiente calculada a partir da profundidade. */
export class SceneRenderer {
  private readonly composer: EffectComposer;
  private readonly target: THREE.WebGLRenderTarget;
  private readonly bloom = new Bloom();
  private readonly out = new OutputPass();
  /** Intensidade do bloom (0 desliga). */
  bloomStrength = 0;
  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const depth = new THREE.DepthTexture(size.x, size.y);
    this.target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4, depthTexture: depth });
    this.composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthBuffer: false }));
    const ao = new GTAOPass(scene, camera, size.x, size.y);
    ao.setGBuffer(depth);
    ao.updateGtaoMaterial({ radius: 1.0, distanceExponent: 1.5, thickness: 1.2, scale: 1.1, samples: 8 });
    ao.updatePdMaterial({ samples: 8, rings: 2, radius: 6 });
    ao.blendIntensity = 0.85;
    // A oclusão é suave: metade da resolução basta
    const setSize = ao.setSize.bind(ao);
    ao.setSize = (w, h) => setSize(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2)));
    const render = ao.render.bind(ao);
    ao.render = (r, write, _read, dt, mask) => {
      r.setRenderTarget(this.target);
      r.render(scene, camera);
      render(r, write, this.target, dt, mask);
      const k = this.bloomStrength;
      if (k > 0.001) this.bloom.render(r, this.target);
      this.out.uniforms.bloomK!.value = k > 0.001 ? k : 0;
    };
    // O bloom entra antes do mapeamento de tons
    this.out.uniforms.tBloom = { value: this.bloom.texture };
    this.out.uniforms.bloomK = { value: 0 };
    this.out.material.fragmentShader = this.out.material.fragmentShader
      .replace('uniform sampler2D tDiffuse;', 'uniform sampler2D tDiffuse; uniform sampler2D tBloom; uniform float bloomK;')
      .replace('gl_FragColor = texture2D( tDiffuse, vUv );', 'gl_FragColor = texture2D( tDiffuse, vUv );\n if (bloomK > 0.0) gl_FragColor.rgb += texture2D(tBloom, vUv).rgb * bloomK;');
    this.bloom.setSize(size.x, size.y);
    this.composer.addPass(ao);
    this.composer.addPass(this.out);
  }
  setSize(w: number, h: number): void {
    this.composer.setSize(w, h);
    this.target.setSize(this.composer.renderTarget1.width, this.composer.renderTarget1.height);
    this.bloom.setSize(this.target.width, this.target.height);
  }
  render(dt: number): void { this.composer.render(dt); }
}
