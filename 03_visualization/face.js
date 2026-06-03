import * as THREE from 'three';
import { FACES, UNIT_VERTICES } from './cuboctahedron.js';
import { CellGrid, GRID } from './cells.js';
import { createGene, mutateGene, geneToFragmentShader, vertexShaderSrc } from './genes.js';
import { assignTriplet } from './integrations/octa13.js';

let _stepCounter = 0;

export class Face {
  constructor(faceIdx, radius, shellIdx, opts = {}) {
    this.idx       = faceIdx;
    this.data      = FACES[faceIdx];
    this.shellIdx  = shellIdx;
    this.radius    = radius;
    this.opacity   = opts.opacity ?? 1.0;
    this.resonance = 0;

    this.triplet = assignTriplet(faceIdx, shellIdx);
    this.gene    = createGene(faceIdx + shellIdx * 100);
    this.cells   = new CellGrid(GRID);

    const buf = new Uint8Array(GRID * GRID * 4);
    this.cellTex = new THREE.DataTexture(buf, GRID, GRID, THREE.RGBAFormat);
    this.cellTex.minFilter = THREE.NearestFilter;
    this.cellTex.magFilter = THREE.NearestFilter;
    this.cellTex.needsUpdate = true;

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uTime:      { value: 0 },
        uSeed:      { value: (faceIdx * 17 + shellIdx * 131) % 100 + Math.random() },
        uOpacity:   { value: this.opacity },
        uResonance: { value: 0 },
        uCellTex:   { value: this.cellTex },
      },
      vertexShader:   vertexShaderSrc,
      fragmentShader: geneToFragmentShader(this.gene),
      side: THREE.DoubleSide,
      transparent: this.opacity < 1.0,
      depthWrite:  this.opacity >= 1.0,
    });

    this.geometry = this._buildGeometry(radius);
    this.mesh     = new THREE.Mesh(this.geometry, this.material);
    this.mesh.userData.face = this;
  }

  _buildGeometry(radius) {
    const verts = this.data.vertexIndices.map(i =>
      UNIT_VERTICES[i].map(v => v * radius)
    );
    const positions = [];
    const uvs       = [];
    const indices   = [];

    if (this.data.type === 'square') {
      positions.push(...verts[0], ...verts[1], ...verts[2], ...verts[3]);
      uvs.push(0, 0,  1, 0,  1, 1,  0, 1);
      indices.push(0, 1, 2,  0, 2, 3);
    } else {
      positions.push(...verts[0], ...verts[1], ...verts[2]);
      uvs.push(0.0, 0.0,  1.0, 0.0,  0.5, 0.866);
      indices.push(0, 1, 2);
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv',       new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }

  step(dt, simTime) {
    this.material.uniforms.uTime.value      = simTime;
    this.material.uniforms.uResonance.value = this.resonance;
    this.resonance *= 0.92;

    if (((_stepCounter + this.idx + this.shellIdx) % 8) === 0) {
      this.cells.step();
      this.cells.writeToTexture(this.cellTex);
    }
  }

  mutate(rate = 0.4) {
    mutateGene(this.gene, rate);
    this.material.fragmentShader = geneToFragmentShader(this.gene);
    this.material.needsUpdate    = true;
  }

  flashResonance(amount = 1.0) {
    this.resonance = Math.min(1.0, this.resonance + amount);
  }
}

export function tickFaceStep() { _stepCounter++; }
