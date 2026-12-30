import * as THREE from 'three';

const LINEN = 0xece4d0;
const SKIN = 0xe0b890;
const COAT = 0x8a3c3c;

type ArmSide = -1 | 1;

/**
 * Braços presos à câmera. Na primeira pessoa eles só entram no quadro
 * enquanto o personagem anda, no balanço do passo.
 */
export class FirstPersonArms {
  readonly root = new THREE.Group();
  private readonly left: THREE.Group;
  private readonly right: THREE.Group;
  private readonly coatMat: THREE.MeshStandardMaterial;
  private readonly cuffMat: THREE.MeshStandardMaterial;
  private readonly skinMat: THREE.MeshStandardMaterial;
  private swing = 0;

  constructor(coat = COAT, skin = SKIN) {
    this.coatMat = new THREE.MeshStandardMaterial({ color: coat, roughness: 0.86, metalness: 0 });
    this.cuffMat = new THREE.MeshStandardMaterial({ color: LINEN, roughness: 0.78, metalness: 0 });
    this.skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.62, metalness: 0 });
    this.left = this.makeArm(-1);
    this.right = this.makeArm(1);
    this.root.add(this.left, this.right);
    this.root.visible = false;
    this.root.name = 'first-person-arms';
  }

  setCoat(coat: number): void {
    this.coatMat.color.setHex(coat);
  }

  setVisible(on: boolean): void {
    this.root.visible = on;
    if (!on) this.swing = 0;
  }

  update(
    dt: number,
    state: { moving: boolean; sprinting: boolean; mounted: boolean; phase: number },
  ): void {
    const walking = state.moving && !state.mounted;
    const target = walking ? 1 : 0;
    this.swing += (target - this.swing) * Math.min(1, dt * (walking ? 7 : 9));
    if (this.swing < 0.02) {
      this.swing = 0;
      this.root.visible = false;
      return;
    }
    this.root.visible = true;

    const pace = state.sprinting ? 1.2 : 1;
    const stride = Math.sin(state.phase) * this.swing * pace;
    this.poseArm(this.left, -1, stride);
    this.poseArm(this.right, 1, -stride);
  }

  private poseArm(arm: THREE.Group, side: ArmSide, stride: number): void {
    // O braço que avança sobe no canto; o que recua desce para fora do quadro
    const forward = Math.max(0, stride);
    const back = Math.max(0, -stride);
    const shown = this.swing;
    arm.position.set(
      side * (0.28 - forward * 0.02),
      -0.6 + shown * 0.16 + forward * 0.08 - back * 0.06,
      -0.5 - forward * 0.04 + back * 0.02,
    );
    // Dedos para a frente e um pouco para baixo, como no balanço do passo
    arm.rotation.set(
      -1.72 + forward * 0.06,
      side * 0.28,
      side * 0.08,
    );
    arm.scale.setScalar(0.88);
  }

  private makeArm(side: ArmSide): THREE.Group {
    const arm = new THREE.Group();
    const add = (mesh: THREE.Mesh, y: number, z = 0) => {
      mesh.position.set(0, y, z);
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      arm.add(mesh);
    };

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.054, 0.22, 8), this.coatMat);
    add(upper, -0.2);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.048, 0.24, 8), this.coatMat);
    add(forearm, 0.02);

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.044, 0.035, 8), this.cuffMat);
    add(cuff, 0.15);

    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.04, 8), this.skinMat);
    add(wrist, 0.185);

    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 6), this.skinMat);
    palm.scale.set(0.9, 1.05, 0.62);
    add(palm, 0.228, 0.004);

    const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 5), this.skinMat);
    thumb.scale.set(0.75, 1.15, 0.65);
    thumb.position.set(side * -0.026, 0.214, 0.016);
    thumb.castShadow = false;
    thumb.frustumCulled = false;
    arm.add(thumb);

    for (let i = 0; i < 4; i++) {
      const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.007, 0.022, 2, 5), this.skinMat);
      finger.position.set((i - 1.5) * 0.015, 0.266, 0.006);
      finger.rotation.x = 0.45;
      finger.castShadow = false;
      finger.frustumCulled = false;
      arm.add(finger);
    }

    arm.frustumCulled = false;
    return arm;
  }
}
