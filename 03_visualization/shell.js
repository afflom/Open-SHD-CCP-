import * as THREE from 'three';
import { FACES, buildEdgeGeometry } from './cuboctahedron.js';
import { Face } from './face.js';

export class Shell {
  constructor(radius, shellIdx, opts = {}) {
    this.radius   = radius;
    this.shellIdx = shellIdx;
    this.opacity  = opts.opacity ?? 1.0;
    this.group    = new THREE.Group();
    this.group.userData.shell = this;

    this.faces = [];
    for (let i = 0; i < FACES.length; i++) {
      const f = new Face(i, radius, shellIdx, { opacity: this.opacity });
      this.faces.push(f);
      this.group.add(f.mesh);
    }

    const edgeGeom = buildEdgeGeometry(radius);
    const edgeOp   = Math.max(0.18, 0.5 - shellIdx * 0.18);
    this.edges = new THREE.LineSegments(
      edgeGeom,
      new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: edgeOp }),
    );
    this.group.add(this.edges);

    this.targetRotation  = new THREE.Quaternion();
    this.currentRotation = new THREE.Quaternion();
  }

  step(dt, simTime) {
    for (const f of this.faces) f.step(dt, simTime);
    const a = 1 - Math.exp(-dt * 9);
    this.currentRotation.slerp(this.targetRotation, a);
    this.group.quaternion.copy(this.currentRotation);
  }

  twist(axis, angle) {
    const q = new THREE.Quaternion().setFromAxisAngle(axis, angle);
    this.targetRotation.premultiply(q);
  }

  setTargetRotation(q) {
    this.targetRotation.copy(q);
  }

  setOpacity(op) {
    this.opacity = op;
    for (const f of this.faces) {
      f.opacity = op;
      f.material.uniforms.uOpacity.value = op;
      f.material.transparent = op < 1.0;
      f.material.depthWrite  = op >= 1.0;
      f.material.needsUpdate = true;
    }
  }

  toggleVisibility() {
    this.group.visible = !this.group.visible;
  }

  mutateAll(rate = 0.4) {
    for (const f of this.faces) f.mutate(rate);
  }
}
