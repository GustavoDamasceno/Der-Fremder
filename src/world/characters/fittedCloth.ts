import * as THREE from 'three';
import { bodyMaterial } from '../pbr';
import { J, type Build } from './skeleton';

/**
 * Tecido justo (camisas, coletes, mangas, calças): deslocamento secundário
 * guiado por molas de inércia e pela flexão de cada articulação.
 */
export function createFittedMaterial(b: Build) {
  const u = {
    uSway: { value: new THREE.Vector3() },
    uBend: { value: new THREE.Vector4() }, // cotovelo L, R, joelho L, R
    uRaise: { value: new THREE.Vector4() }, // braço L, R, tronco, quadril
    uTime: { value: 0 },
    uFlutter: { value: 0 },
    uBody: { value: new THREE.Vector4(b.shoulder, b.hip, J.shoulder - J.upperArm, J.knee) },
  };
  const mat = bodyMaterial((sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec2 fabric;
uniform vec3 uSway; uniform vec4 uBend; uniform vec4 uRaise; uniform vec4 uBody;
uniform float uTime; uniform float uFlutter;
varying float vFold; varying vec3 vRest;
float zone(float v, float c, float w) { float q = (v - c) / w; return exp(-q * q); }`)
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>
vFold = 0.0; vRest = position;
if (fabric.x + fabric.y > 0.0) {
  vec3 p = position;
  bool left = p.x > 0.0;
  float ax = abs(p.x);
  float d = 0.0; float loose = 0.0;
  float wr = sin(p.y * 70.0 + p.x * 25.0 + p.z * 30.0);
  if (ax > uBody.x - 0.075 && p.y > 0.85 && p.y < ${(J.shoulder + 0.08).toFixed(3)}) {
    float bend = left ? uBend.x : uBend.y;
    float raise = left ? uRaise.x : uRaise.y;
    float elbow = zone(p.y, uBody.z, 0.07);
    float pit = zone(p.y, ${(J.shoulder - 0.07).toFixed(3)}, 0.06);
    float inner = clamp(-sign(p.x) * normal.x, 0.0, 1.0);
    vFold = elbow * bend + pit * raise;
    // Manga estica na axila e enruga no cotovelo
    d = elbow * bend * (0.004 + 0.004 * wr) + pit * raise * inner * 0.018;
    loose = (1.0 - smoothstep(uBody.z, ${(J.shoulder).toFixed(3)}, p.y)) * 0.6;
  } else if (p.y < 0.9) {
    float bend = left ? uBend.z : uBend.w;
    float knee = zone(p.y, uBody.w, 0.09);
    vFold = knee * bend;
    d = knee * bend * (0.004 + 0.004 * wr);
    loose = 0.4 * (1.0 - smoothstep(0.6, 0.9, p.y));
  } else {
    float waist = zone(p.y, 1.15, 0.1);
    float front = clamp(normal.z, 0.0, 1.0);
    float side = smoothstep(0.08, 0.2, ax) * zone(p.y, 1.38, 0.08);
    float raise = left ? uRaise.x : uRaise.y;
    vFold = waist * (uRaise.z + uRaise.w * 0.5) * (0.4 + front) + side * raise;
    d = waist * (uRaise.z + uRaise.w * 0.4) * front * (0.006 + 0.005 * wr) + side * raise * 0.012;
    loose = waist;
  }
  d *= fabric.y;
  d += uFlutter * fabric.x * loose * 0.004 * sin(uTime * 9.0 + p.y * 20.0 + p.x * 15.0);
  transformed += normalize(objectNormal) * d + uSway * fabric.x * loose;
  vFold *= fabric.y;
}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFold; varying vec3 vRest;')
      .replace('#include <color_fragment>', `#include <color_fragment>
float crease = smoothstep(0.3, 1.0, sin(vRest.y * 110.0 + sin(vRest.x * 30.0 + vRest.z * 25.0) * 1.5));
diffuseColor.rgb *= 1.0 - clamp(vFold, 0.0, 1.0) * crease * 0.25;`);
  });
  return { mat, u };
}

/** Mola amortecida usada para a inércia do tecido justo. */
export class Spring3 {
  readonly x = new THREE.Vector3();
  private readonly v = new THREE.Vector3();
  step(force: THREE.Vector3, dt: number, k = 90, c = 9): void {
    dt = Math.min(dt, 1 / 30);
    this.v.addScaledVector(force, dt).addScaledVector(this.x, -k * dt).multiplyScalar(Math.exp(-c * dt));
    this.x.addScaledVector(this.v, dt).clampLength(0, 0.015);
  }
}
