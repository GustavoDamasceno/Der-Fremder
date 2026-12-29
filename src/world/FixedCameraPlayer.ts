import * as THREE from 'three';
import type { ShtetlWorld } from './ShtetlWorld';
import type { GamepadInput } from '../input/GamepadInput';
import type { TouchControls } from '../input/TouchControls';

/** Modos de câmera, na ordem em que são alternados. */
export const CAMERA_MODES = ['default', 'close', 'iso'] as const;
export type CameraMode = (typeof CAMERA_MODES)[number];
export const CAMERA_LABELS: Record<CameraMode, string> = {
  default: 'padrão',
  close: 'próxima',
  iso: 'isométrica',
};
const BASE_FOV = 55;

/**
 * Câmera fixa (ângulo 3/4) que segue o jogador.
 * Movimento — teclado, controle ou toque.
 */
export class FixedCameraPlayer {
  readonly camera: THREE.PerspectiveCamera;
  readonly position = new THREE.Vector3(0, 0, 8);
  /** Direção que o personagem está olhando (radianos, eixo Y). */
  facing = Math.PI;
  /** True neste frame se andou. */
  moving = false;
  /** Shift / LB+RB — corrida. */
  sprinting = false;
  /** Velocidade horizontal deste frame (unidades/s). */
  readonly velocity = new THREE.Vector3();
  /** Montado a cavalo. */
  mounted = false;

  private readonly keys = new Set<string>();
  private readonly speed = 7;
  private readonly sprintMul = 1.45;
  private readonly mountSpeed = 13;
  private readonly mountSprintMul = 1.4;
  /** Offset da câmera no shtetl (mundo aberto). */
  private readonly camOffsetOutdoor = new THREE.Vector3(0, 14, 16);
  private readonly camOffsetMounted = new THREE.Vector3(0, 16, 18);
  /** Offset da câmera em interiores (sala fechada — mais baixa e perto). */
  private readonly camOffsetIndoor = new THREE.Vector3(-2.6, 3.8, 3.2);
  /** Limites para a câmera não atravessar as paredes (interiores). */
  private indoorCamBounds = {
    xMin: -5.8,
    xMax: 5.8,
    zMin: -5.8,
    zMax: 5.8,
    yMin: 2.4,
    yMax: 5.6,
  };
  /** Sinagoga 14×14 — câmera precisa ficar DENTRO das paredes. */
  private readonly indoorCamBoundsShul = {
    xMin: -5.8,
    xMax: 5.8,
    zMin: -5.8,
    zMax: 5.8,
    yMin: 2.4,
    yMax: 5.6,
  };
  /** Escola 20×18 */
  private readonly indoorCamBoundsSchool = {
    xMin: -8.5,
    xMax: 8.5,
    zMin: -7.5,
    zMax: 7.5,
    yMin: 2.5,
    yMax: 5.8,
  };
  /** Biblioteca 32×28 */
  private readonly indoorCamBoundsLibrary = {
    xMin: -14.0,
    xMax: 14.0,
    zMin: -12.0,
    zMax: 12.0,
    yMin: 2.8,
    yMax: 7.2,
  };
  private indoor = false;
  cameraMode: CameraMode = 'default';
  /** Tempo restante da transição suave entre modos. */
  private blend = 0;
  /** Quanto a câmera próxima sobe para passar por cima de prédios (0–1). */
  private lift = 0;
  private readonly offset = new THREE.Vector3();
  private readonly sphA = new THREE.Spherical();
  private readonly sphB = new THREE.Spherical();
  private gamepad: GamepadInput | null = null;
  private touch: TouchControls | null = null;

  constructor(_canvas: HTMLCanvasElement) {
    this.camera = new THREE.PerspectiveCamera(
      55,
      window.innerWidth / window.innerHeight,
      0.1,
      180,
    );

    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (['Tab', 'Space'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
  }

  setGamepad(pad: GamepadInput): void {
    this.gamepad = pad;
  }

  setTouch(touch: TouchControls): void {
    this.touch = touch;
  }

  setIndoor(
    indoor: boolean,
    kind: 'synagogue' | 'school' | 'library' | 'default' = 'default',
  ): void {
    this.indoor = indoor;
    if (kind === 'library') this.indoorCamBounds = { ...this.indoorCamBoundsLibrary };
    else if (kind === 'school') this.indoorCamBounds = { ...this.indoorCamBoundsSchool };
    else this.indoorCamBounds = { ...this.indoorCamBoundsShul };
    this.snapCamera();
  }

  /** Teleporta a câmera na hora (evita ver o “vazio” ao trocar de cenário). */
  snapCamera(): void {
    this.blend = 0;
    this.lift = 0;
    this.setFov(this.desiredFov());
    this.camera.position.copy(this.clampCam(this.desiredCamPos()));
    this.camera.lookAt(this.position.x, 1.2, this.position.z);
  }

  /** Passa para o próximo modo de câmera e o devolve. */
  cycleCamera(): CameraMode {
    const i = CAMERA_MODES.indexOf(this.cameraMode);
    this.cameraMode = CAMERA_MODES[(i + 1) % CAMERA_MODES.length]!;
    this.blend = 1.1;
    return this.cameraMode;
  }

  private desiredFov(): number {
    if (this.cameraMode !== 'iso') return BASE_FOV;
    // Nos interiores o teto limita a altura, então a visão se abre
    if (this.indoor) return 62;
    // Campo de visão estreito achata a perspectiva, como nos RPGs isométricos
    return this.camera.aspect < 1 ? 44 : 36;
  }

  private setFov(fov: number): void {
    if (Math.abs(this.camera.fov - fov) < 1e-3) return;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  setMounted(mounted: boolean): void {
    this.mounted = mounted;
  }

  private desiredCamPos(): THREE.Vector3 {
    if (this.cameraMode === 'close') {
      const k = this.mounted ? 1.3 : 1;
      const o = this.indoor
        ? this.offset.set(-1.9, 3.0, 2.35)
        : this.offset.set(0, (6.2 + this.lift * 5.3) * k, (7.6 - this.lift * 6.1) * k);
      return this.position.clone().add(o);
    }
    if (this.cameraMode === 'iso') {
      if (this.indoor) {
        // Perto do teto, sem encostar nele
        return this.position.clone().add(this.offset.set(-3.4, this.indoorCamBounds.yMax - 0.6, 4.2));
      }
      // Diagonal de 35°, ainda do lado que o cenário deixa livre
      const yaw = THREE.MathUtils.degToRad(35);
      const k = this.mounted ? 1.15 : 1;
      const h = 20 * k;
      return this.position.clone().add(this.offset.set(Math.sin(yaw) * h, 22 * k, Math.cos(yaw) * h));
    }
    const offset = this.indoor
      ? this.camOffsetIndoor
      : this.mounted
        ? this.camOffsetMounted
        : this.camOffsetOutdoor;
    return this.position.clone().add(offset);
  }

  private clampCam(p: THREE.Vector3): THREE.Vector3 {
    if (!this.indoor) return p;
    const b = this.indoorCamBounds;
    p.x = THREE.MathUtils.clamp(p.x, b.xMin, b.xMax);
    p.y = THREE.MathUtils.clamp(p.y, this.cameraMode === 'close' ? 2.2 : b.yMin, b.yMax);
    p.z = THREE.MathUtils.clamp(p.z, b.zMin, b.zMax);
    return p;
  }

  setPosition(v: THREE.Vector3): void {
    this.position.copy(v);
  }

  resize(): void {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
  }

  update(dt: number, world: ShtetlWorld, canMove: boolean): void {
    this.moving = false;
    this.sprinting = false;
    this.velocity.set(0, 0, 0);

    if (canMove) {
      let ix = 0;
      let iz = 0;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iz -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iz += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;

      if (this.gamepad) {
        const g = this.gamepad.getMove();
        ix += g.x;
        iz += g.z;
      }
      if (this.touch?.isEnabled()) {
        const t = this.touch.getMove();
        ix += t.x;
        iz += t.z;
      }

      this.sprinting =
        this.keys.has('ShiftLeft') ||
        this.keys.has('ShiftRight') ||
        !!this.gamepad?.isDown(4) ||
        !!this.gamepad?.isDown(5);

      if (ix * ix + iz * iz > 0) {
        // Movimento relativo à câmera: W / stick ↑ = para dentro da tela
        const forward = new THREE.Vector3()
          .subVectors(this.position, this.camera.position)
          .setY(0);
        if (forward.lengthSq() < 1e-6) {
          forward.set(0, 0, -1);
        } else {
          forward.normalize();
        }
        const right = new THREE.Vector3(-forward.z, 0, forward.x);

        const move = new THREE.Vector3()
          .addScaledVector(right, ix)
          .addScaledVector(forward, -iz);

        if (move.lengthSq() > 0) {
          move.normalize();
          this.facing = Math.atan2(move.x, move.z);
          this.moving = true;

          const base = this.mounted ? this.mountSpeed : this.speed;
          const mul = this.sprinting
            ? this.mounted
              ? this.mountSprintMul
              : this.sprintMul
            : 1;
          const spd = base * mul;
          this.velocity.copy(move).multiplyScalar(spd);

          const delta = move.multiplyScalar(spd * dt);
          const steps = this.mounted ? 4 : 3;
          const radius = this.mounted ? 0.75 : 0.5;
          const step = delta.clone().multiplyScalar(1 / steps);
          for (let i = 0; i < steps; i++) {
            const nx = this.position.x + step.x;
            const nz = this.position.z + step.z;
            if (!world.collides(nx, this.position.z, radius)) this.position.x = nx;
            if (!world.collides(this.position.x, nz, radius)) this.position.z = nz;
          }
        }
      }
    }

    if (this.cameraMode === 'close' && !this.indoor) {
      const blocked = this.buildingBehind(world) ? 1 : 0;
      this.lift += (blocked - this.lift) * Math.min(1, dt * 3);
    }

    const desired = this.clampCam(this.desiredCamPos());
    if (this.blend > 0) {
      this.blend = Math.max(0, this.blend - dt);
      const t = Math.min(1, dt * 5.5);
      // Gira em volta do personagem para a câmera não passar por dentro dele
      const a = this.sphA.setFromVector3(this.offset.subVectors(this.camera.position, this.position));
      const b = this.sphB.setFromVector3(desired.sub(this.position));
      const dTheta = Math.atan2(Math.sin(b.theta - a.theta), Math.cos(b.theta - a.theta));
      a.radius += (b.radius - a.radius) * t;
      a.phi += (b.phi - a.phi) * t;
      a.theta += dTheta * t;
      this.camera.position.copy(this.clampCam(this.offset.setFromSpherical(a).add(this.position)));
      const fov = this.desiredFov();
      this.setFov(this.blend > 0 ? this.camera.fov + (fov - this.camera.fov) * t : fov);
    } else {
      this.setFov(this.desiredFov());
      this.camera.position.lerp(desired, Math.min(1, dt * 8));
    }
    this.camera.lookAt(
      this.position.x,
      this.mounted ? 1.6 : 1.2,
      this.position.z,
    );
  }

  /** Há um prédio entre o personagem e a câmera próxima? */
  private buildingBehind(world: ShtetlWorld): boolean {
    const { x, z } = this.position;
    const reach = this.mounted ? 10.5 : 8.5;
    for (const c of world.colliders) {
      const w = c.maxX - c.minX, d = c.maxZ - c.minZ;
      if (w < 3.5 || d < 3.5) continue;
      if (x > c.minX - 1 && x < c.maxX + 1 && c.maxZ > z && c.minZ < z + reach) return true;
    }
    return false;
  }

  justPressed(code: string): boolean {
    return this.keys.has(code);
  }
}
