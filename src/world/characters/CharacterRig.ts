import * as THREE from 'three';
import { buildBody, buildOf, hasSkirt } from './body';
import { clothEnv, ClothSystem, type BodyCapsule, type Obstacle } from './cloth';
import { createFittedMaterial, Spring3 } from './fittedCloth';
import { CAST, childLook, variantLook, type Look, type PersonStyle } from './cast';
import { legDrop, limbQuat, samplePose, SEATED, solveArm, type Pose, type PoseName, type Temper } from './poses';
import { BONES, createSkeleton, J, SIDES, sign, type BoneName, type Build, type Side } from './skeleton';

export type MakePersonOpts = {
  /** Cor do casaco (ex.: sala multiplayer). */
  coat?: number;
  child?: boolean;
  variant?: number;
};

const cache = new Map<string, ReturnType<typeof buildBody>>();
/** Distância até a qual o tecido é simulado. */
export const CLOTH_RANGE = 26;
const ANIMATED = BONES.filter((n) => !n.startsWith('skirt') && !n.startsWith('hem') && !n.startsWith('prop'));

const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _id = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _vel = new THREE.Vector3();
const _acc = new THREE.Vector3();

/** Personagem com esqueleto, malha deformável e animador com transições suaves. */
export class CharacterRig {
  readonly root = new THREE.Group();
  readonly bones: Record<BoneName, THREE.Bone>;
  readonly mesh: THREE.SkinnedMesh;
  readonly look: Look;
  readonly build: Build;
  private readonly rest: Record<BoneName, THREE.Vector3>;
  private readonly temper: Temper;
  private readonly from = new Map<BoneName, THREE.Quaternion>();
  private readonly fromPos = new THREE.Vector3();
  private fromFace = [1, 1, 1];
  private fromDrape = 0.6;
  private drape = 0.6;
  private blend = 1;
  private fade = 0.35;
  private time = Math.random() * 20;
  private hold = 0;
  private queued: PoseName | null = null;
  private idleTimer = 4 + Math.random() * 6;
  private routine: PoseName[];
  private current: PoseName;
  private readonly phase = { value: 0 };
  /** Altura do assento em unidades do mundo. */
  seatHeight = 0.55;
  /** Olhar para um ponto (ângulo relativo ao corpo). */
  lookYaw: number | null = null;
  private yaw = 0;
  private speakLeft = 0;
  set speaking(on: boolean) { this.speakLeft = on ? 3 : 0; }
  private readonly skirted: boolean;
  readonly cloth: ClothSystem;
  private readonly fitted: ReturnType<typeof createFittedMaterial>;
  private readonly caps: { cap: BodyCapsule; a: BoneName; b: BoneName; r: number; oa: THREE.Vector3; ob: THREE.Vector3 }[] = [];
  private readonly spring = new Spring3();
  private readonly lastPos = new THREE.Vector3();
  private readonly lastVel = new THREE.Vector3();
  /** Fornece obstáculos do cenário perto do personagem. */
  static surroundings: ((rig: CharacterRig, out: Obstacle[]) => boolean) | null = null;
  /** Obstáculos fixos deste personagem (assento, cavalo). */
  localObstacles: Obstacle[] = [];
  private readonly near: Obstacle[] = [];
  /** Longe o bastante para simular o tecido com metade da frequência. */
  clothFar = false;
  private clothDt = 0;
  private tick = Math.random() < 0.5;

  constructor(readonly style: PersonStyle, opts: MakePersonOpts = {}) {
    let look = CAST[style];
    if (opts.child) look = childLook(look);
    if (opts.variant) look = variantLook(look, opts.variant);
    if (opts.coat != null) look = { ...look, coat: opts.coat };
    this.look = look;
    this.build = buildOf(look);
    this.skirted = hasSkirt(look);
    this.temper = { stoop: look.stoop ?? 0, energy: look.energy ?? 1, smile: look.smile ?? 0.5, stern: look.stern ?? 0, female: !!look.female };

    const key = `${style}|${opts.coat ?? ''}|${opts.child ? 1 : 0}|${opts.variant ?? 0}`;
    let body = cache.get(key);
    if (!body) { body = buildBody(look, this.build, !!opts.child); cache.set(key, body); }
    this.fitted = createFittedMaterial(this.build);

    const { bones, rest, list } = createSkeleton(this.build);
    this.bones = bones;
    this.rest = rest;
    this.mesh = new THREE.SkinnedMesh(body.geo, this.fitted.mat);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.add(bones.hips);
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(list));
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.6);
    this.root.add(this.mesh);
    const G = this.build.girth;
    const cap = (a: BoneName, b: BoneName, r: number, oa = [0, 0, 0], ob = [0, 0, 0]) =>
      this.caps.push({ a, b, r, oa: new THREE.Vector3(...oa), ob: new THREE.Vector3(...ob), cap: { a: new THREE.Vector3(), b: new THREE.Vector3(), r } });
    cap('hips', 'chest', 0.115 * G, [0, 0.02, this.build.belly * 0.5], [0, 0.12, 0]);
    cap('hips', 'hips', 0.12 * G, [-0.07, -0.02, 0], [0.07, -0.02, 0]);
    cap('neck', 'head', 0.12, [0, 0.02, 0], [0, 0.16, 0]);
    for (const s of SIDES) {
      const lr = look.female ? 0.1 : 0.11;
      cap(`thigh${s}`, `shin${s}`, lr * G);
      cap(`shin${s}`, `foot${s}`, 0.095);
    }
    this.cloth = new ClothSystem(body.cloth, list, this.mesh.skeleton.boneInverses, this.caps.map((c) => c.cap));
    this.root.add(this.cloth.mesh);
    this.root.name = `character:${style}`;
    this.root.scale.setScalar((look.scale ?? 1) * 1.1);

    for (const n of ANIMATED) this.from.set(n, new THREE.Quaternion());
    this.routine = look.idle;
    this.current = this.routine[0]!;
    this.apply(this.sample());
    this.finish();
    this.updateCloth(0, false);
  }

  private updateCloth(dt: number, live = true): void {
    // Personagens mais afastados atualizam o tecido em quadros alternados
    this.clothDt += dt;
    this.tick = !this.tick;
    if (live && dt > 0 && this.clothFar && this.tick) return;
    dt = this.clothDt;
    this.clothDt = 0;
    this.root.updateMatrixWorld(true);
    const S = this.root.scale.x;
    for (const c of this.caps) {
      c.cap.a.copy(c.oa).applyMatrix4(this.bones[c.a].matrixWorld);
      c.cap.b.copy(c.ob).applyMatrix4(this.bones[c.b].matrixWorld);
      c.cap.r = c.r * S;
    }
    this.near.length = 0;
    this.near.push(...this.localObstacles);
    const active = live && (CharacterRig.surroundings ? CharacterRig.surroundings(this, this.near) : true);
    this.cloth.obstacles = this.near;
    this.cloth.ground = this.current === 'ride' ? 0 : this.root.matrixWorld.elements[13]!;
    this.cloth.update(dt, this.root.matrixWorld, active);

    // Inércia do tecido justo
    const e = this.root.matrixWorld.elements;
    const u = this.fitted.u;
    if (dt > 0) {
      _v.set(e[12]!, e[13]!, e[14]!);
      const vel = _vel.subVectors(_v, this.lastPos).divideScalar(dt).clampLength(0, 4);
      this.lastPos.copy(_v);
      const acc = _acc.subVectors(this.lastVel, vel).divideScalar(dt).clampLength(0, 30);
      this.lastVel.copy(vel);
      if (!clothEnv.indoors) acc.addScaledVector(clothEnv.wind, 0.3);
      acc.addScaledVector(vel, -0.4);
      acc.applyQuaternion(this.root.getWorldQuaternion(_q).invert());
      this.spring.step(acc.multiplyScalar(0.15), dt);
      u.uSway.value.copy(this.spring.x);
      u.uTime.value = clothEnv.time;
      u.uFlutter.value = clothEnv.indoors ? 0 : Math.min(1.5, clothEnv.wind.length() / 2.5);
    }
  }

  private updateClothPose(p: Pose): void {
    const u = this.fitted.u;
    const ang = (n: BoneName) => 2 * Math.acos(Math.min(1, Math.abs(this.bones[n].quaternion.w)));
    const cl = (v: number) => Math.min(1, Math.max(0, v));
    u.uBend.value.set(cl(ang('forearmL') / 1.8), cl(ang('forearmR') / 1.8), cl(ang('shinL') / 1.5), cl(ang('shinR') / 1.5));
    u.uRaise.value.set(cl((ang('upperArmL') - 0.5) / 1.5), cl((ang('upperArmR') - 0.5) / 1.5), cl((p.spine[0] + p.chest[0]) / 0.5), cl(ang('thighL') / 1.5));
  }

  get pose(): PoseName { return this.current; }
  get seated(): boolean { return SEATED.has(this.routine[0]!); }
  get talkPose(): PoseName { return this.look.talk ?? 'talk'; }
  get pleasedPose(): PoseName { return this.look.pleased ?? 'nod'; }

  /** Define as poses alternadas quando nada mais acontece. */
  setRoutine(poses: PoseName[], snap = true): void {
    this.routine = poses;
    this.hold = 0;
    this.queued = null;
    this.play(poses[0]!, snap ? 0 : 0.4);
  }

  /** Transiciona para uma pose. Com `duration`, volta depois para a rotina. */
  play(name: PoseName, fade = 0.35, duration = 0, then: PoseName | null = null): void {
    if (this.look.prop === 'torah') name = 'holdTorah';
    this.hold = duration;
    this.queued = then;
    if (name === this.current && fade > 0) return;
    this.current = name;
    if (fade <= 0) {
      this.blend = 1;
      this.apply(this.sample());
      this.finish();
      this.updateCloth(0, false);
      return;
    }
    for (const n of ANIMATED) this.from.get(n)!.copy(this.bones[n].quaternion);
    this.fromPos.copy(this.bones.hips.position);
    this.fromFace = [this.bones.eyes.scale.y, this.bones.mouth.scale.x, this.bones.mouth.scale.y];
    this.fromDrape = this.drape;
    this.blend = 0;
    this.fade = fade;
  }

  /** Volta à rotina de repouso. */
  relax(fade = 0.45): void {
    this.lookYaw = null;
    this.speaking = false;
    if (!this.routine.includes(this.current) || this.hold > 0) this.play(this.routine[0]!, fade);
  }

  locomote(moving: boolean, dt: number, phaseRef = this.phase, opts: { run?: boolean; speed?: number } = {}): void {
    if (moving) {
      const run = !!opts.run;
      const speed = (opts.speed ?? 7) / this.root.scale.x;
      phaseRef.value += dt * Math.min(run ? 13 : 10.5, Math.max(5.5, speed * (run ? 1.25 : 3.4)));
      this.play(run ? 'run' : 'walk', 0.22);
    } else if (this.current === 'walk' || this.current === 'run') {
      this.pickIdle(0.3);
    }
    this.phase.value = phaseRef.value;
    this.update(dt);
  }

  private pickIdle(fade: number): void {
    this.idleTimer = 5 + Math.random() * 6;
    this.play(this.routine[Math.floor(Math.random() * this.routine.length)]!, fade);
  }

  update(dt: number): void {
    this.time += dt;
    this.speakLeft -= dt;
    if (this.hold > 0) {
      this.hold -= dt;
      if (this.hold <= 0) this.play(this.queued ?? this.routine[0]!, 0.4);
    } else if (this.routine.length > 1 && this.routine.includes(this.current)) {
      this.idleTimer -= dt;
      if (this.idleTimer <= 0) this.pickIdle(0.6);
    }
    this.yaw += ((this.lookYaw ?? 0) - this.yaw) * Math.min(1, dt * 6);
    this.blend = Math.min(1, this.blend + dt / this.fade);
    const pose = this.sample();
    this.apply(pose);
    if (this.blend < 1) {
      const t = this.blend * this.blend * (3 - 2 * this.blend);
      for (const n of ANIMATED) this.bones[n].quaternion.slerpQuaternions(this.from.get(n)!, _q.copy(this.bones[n].quaternion), t);
      this.bones.hips.position.lerpVectors(this.fromPos, _v.copy(this.bones.hips.position), t);
      const L = THREE.MathUtils.lerp;
      this.bones.eyes.scale.y = L(this.fromFace[0]!, this.bones.eyes.scale.y, t);
      this.bones.mouth.scale.x = L(this.fromFace[1]!, this.bones.mouth.scale.x, t);
      this.bones.mouth.scale.y = L(this.fromFace[2]!, this.bones.mouth.scale.y, t);
      this.drape = L(this.fromDrape, this.drape, t);
    }
    this.finish();
    this.updateClothPose(pose);
    this.updateCloth(dt);
  }

  private sample(): Pose {
    let p = samplePose(this.current, this.time, this.phase.value, this.temper);
    if (this.seated && !SEATED.has(this.current)) {
      // Sentado: mantém as pernas e usa só o tronco e os braços da outra pose
      const s = samplePose('sit', this.time, 0, this.temper);
      p = { ...p, leg: s.leg, hips: s.hips, grounded: false, lift: 0, shift: 0, drape: 1 };
    }
    // Roupas longas encurtam a passada
    if ((this.current === 'walk' || this.current === 'run') && this.skirted && (this.look.hem ?? 1) < 0.5) {
      const k = this.look.female ? 0.7 : 0.8;
      for (const s of SIDES) { const l = p.leg[s]; l.fwd = (l.fwd ?? 0) * k; l.knee = (l.knee ?? 0) * k; l.ankle = (l.ankle ?? 0) * k; }
    }
    const prop = this.look.prop;
    if (prop && prop !== 'none' && prop !== 'torah' && !this.seated) {
      const s: Side = this.look.propSide ?? 'L';
      const o: Side = s === 'L' ? 'R' : 'L';
      // A mão livre assume o gesto da mão ocupada
      if (p.arm[s].at && !p.arm[o].at) p.arm[o] = p.arm[s];
      p.arm[s] = prop === 'medbag' ? { fwd: 0, out: 0.2, elbow: 0.05 } : { fwd: 0.15, out: 0.22, twist: 0.25, elbow: 1.4 };
      if (p.prop && this.current !== 'give') p.prop = prop === 'book';
      if (p.prop && prop === 'book') {
        p.arm.L = { at: [0.13, 1.17, 0.3], wrist: [0, 0, 0.6] };
        p.arm.R = { at: [0.13, 1.17, 0.3], wrist: [0, 0, 0.6] };
      }
    }
    if (this.speakLeft > 0) {
      const o = Math.max(0, Math.sin(this.time * 12) * 0.6 + Math.sin(this.time * 7) * 0.5);
      p.mouth = [0.95, 1 + o * 2];
      p.head[0] += Math.sin(this.time * 3) * 0.04;
    }
    return p;
  }

  private apply(p: Pose): void {
    const B = this.bones;
    const set = (n: BoneName, r: [number, number, number]) => B[n].quaternion.setFromEuler(_e.set(r[0], r[1], r[2], 'YXZ'));
    set('hips', p.hips);
    set('spine', p.spine);
    set('chest', [p.chest[0], p.chest[1] + this.yaw * 0.3, p.chest[2]]);
    set('neck', [p.neck[0], p.neck[1] + this.yaw * 0.3, p.neck[2]]);
    set('head', [p.head[0], p.head[1] + this.yaw * 0.4, p.head[2]]);

    let reach = 0;
    for (const s of SIDES) {
      const k = sign(s), a = p.arm[s], l = p.leg[s];
      B[`clavicle${s}`].quaternion.setFromEuler(_e.set(0, 0, k * (a.shrug ?? 0)));
      solveArm(a, s, this.build, B[`upperArm${s}`].quaternion, B[`forearm${s}`].quaternion);
      const w = a.wrist ?? [0, 0, 0];
      B[`hand${s}`].quaternion.setFromEuler(_e.set(w[1], k * w[2], -k * w[0], 'YXZ'));
      limbQuat(B[`thigh${s}`].quaternion, s, l.fwd ?? 0, l.out ?? 0);
      B[`shin${s}`].quaternion.setFromEuler(_e.set(Math.max(0, l.knee ?? 0), 0, 0));
      B[`foot${s}`].quaternion.setFromEuler(_e.set(-(l.ankle ?? 0), 0, -k * (l.out ?? 0)));
      reach = Math.max(reach, legDrop(l));
      B[`brow${s}`].position.y = this.rest[`brow${s}`].y + p.brow[0];
      B[`brow${s}`].quaternion.setFromEuler(_e.set(0, 0, -k * p.brow[1]));
    }
    let y = J.hip;
    if (p.grounded) y = J.ankle + reach + p.lift - p.drop;
    else if (this.current !== 'ride') y = this.seatHeight / this.root.scale.x + 0.1;
    B.hips.position.set(p.shift, y, 0);

    const blink = this.time % 3.7 < 0.12 ? 0.15 : 1;
    B.eyes.scale.y = p.eye * blink;
    B.mouth.scale.set(p.mouth[0], p.mouth[1], 1);
    this.drape = Math.max(p.drape, 0.95);
    const torah = this.look.prop === 'torah';
    B.propChest.scale.setScalar(torah || p.prop ? 1 : 0.0001);
    B.propChest.position.set(0, this.rest.propChest.y + (this.current === 'give' ? 0.02 : 0), this.rest.propChest.z + (this.current === 'give' ? 0.18 : 0));
    const hideHand = this.seated || (this.look.prop === 'book' && p.prop);
    for (const s of SIDES) B[`prop${s}`].scale.setScalar(hideHand ? 0.0001 : 1);
  }

  /** A saia acompanha as pernas com folga, evitando que o tecido estique demais. */
  private finish(): void {
    if (!this.skirted) return;
    const B = this.bones;
    for (const s of SIDES) {
      B[`skirt${s}`].quaternion.slerpQuaternions(_id, B[`thigh${s}`].quaternion, this.drape);
      B[`hem${s}`].quaternion.slerpQuaternions(_id, B[`shin${s}`].quaternion, this.drape);
    }
    _q2.slerpQuaternions(B.skirtL.quaternion, B.skirtR.quaternion, 0.5);
    B.skirtBack.quaternion.slerpQuaternions(_id, _q2, 0.6);
  }

  dispose(): void {
    this.mesh.skeleton.dispose();
    this.cloth.dispose();
    this.fitted.mat.dispose();
  }
}

export function makePerson(style: PersonStyle, opts?: MakePersonOpts): CharacterRig {
  return new CharacterRig(style, opts);
}
