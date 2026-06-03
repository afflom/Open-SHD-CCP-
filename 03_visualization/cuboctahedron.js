import * as THREE from 'three';

const RAW = [
  [ 1,  1,  0], [-1,  1,  0], [-1, -1,  0], [ 1, -1,  0],
  [ 1,  0,  1], [-1,  0,  1], [-1,  0, -1], [ 1,  0, -1],
  [ 0,  1,  1], [ 0, -1,  1], [ 0, -1, -1], [ 0,  1, -1],
];

const SQRT2 = Math.SQRT2;
export const UNIT_VERTICES = RAW.map(([x, y, z]) => [x / SQRT2, y / SQRT2, z / SQRT2]);

const SQUARE_VERTS = [
  [0, 8, 1, 11],
  [3, 9, 2, 10],
  [4, 8, 5, 9],
  [7, 11, 6, 10],
  [0, 4, 3, 7],
  [1, 5, 2, 6],
];

const TRIANGLE_VERTS = [
  [0, 4, 8], [1, 8, 5], [2, 5, 9], [3, 9, 4],
  [0, 11, 7], [1, 6, 11], [2, 10, 6], [3, 7, 10],
];

function buildFaces() {
  const list = [];
  SQUARE_VERTS.forEach((vi, i) =>
    list.push({ idx: i, type: 'square', vertexIndices: vi })
  );
  TRIANGLE_VERTS.forEach((vi, i) =>
    list.push({ idx: i + SQUARE_VERTS.length, type: 'triangle', vertexIndices: vi })
  );
  for (const f of list) {
    const verts = f.vertexIndices.map(i => UNIT_VERTICES[i]);
    const c = verts.reduce(
      ([sx, sy, sz], [x, y, z]) => [sx + x, sy + y, sz + z],
      [0, 0, 0],
    ).map(v => v / verts.length);
    f.centroid = c;
    const m = Math.hypot(...c) || 1;
    f.normal = [c[0] / m, c[1] / m, c[2] / m];
  }
  return list;
}

export const FACES = buildFaces();
export const SQUARE_COUNT = SQUARE_VERTS.length;
export const TRIANGLE_COUNT = TRIANGLE_VERTS.length;

export const FACE_NEIGHBORS = FACES.map(face => {
  const mine = new Set(face.vertexIndices);
  return FACES
    .filter(o => o.idx !== face.idx)
    .filter(o => o.vertexIndices.filter(v => mine.has(v)).length === 2)
    .map(o => o.idx);
});

const SQRT3 = Math.sqrt(3);
export const ROTATION_AXES = [
  { id: '4-x', dir: [1, 0, 0], order: 4 },
  { id: '4-y', dir: [0, 1, 0], order: 4 },
  { id: '4-z', dir: [0, 0, 1], order: 4 },
  { id: '3-+++', dir: [ 1 / SQRT3,  1 / SQRT3,  1 / SQRT3], order: 3 },
  { id: '3--++', dir: [-1 / SQRT3,  1 / SQRT3,  1 / SQRT3], order: 3 },
  { id: '3---+', dir: [-1 / SQRT3, -1 / SQRT3,  1 / SQRT3], order: 3 },
  { id: '3-+-+', dir: [ 1 / SQRT3, -1 / SQRT3,  1 / SQRT3], order: 3 },
];

export function faceAxis(faceIdx) {
  const f = FACES[faceIdx];
  if (f.type === 'square') {
    const [nx, ny, nz] = f.normal;
    if (Math.abs(nx) > 0.9) return ROTATION_AXES[0];
    if (Math.abs(ny) > 0.9) return ROTATION_AXES[1];
    if (Math.abs(nz) > 0.9) return ROTATION_AXES[2];
  } else {
    for (let i = 3; i < ROTATION_AXES.length; i++) {
      const ax = ROTATION_AXES[i];
      if (
        Math.sign(ax.dir[0]) === Math.sign(f.normal[0]) &&
        Math.sign(ax.dir[1]) === Math.sign(f.normal[1]) &&
        Math.sign(ax.dir[2]) === Math.sign(f.normal[2])
      ) return ax;
    }
  }
  return ROTATION_AXES[1];
}

export function buildEdgeGeometry(radius) {
  const seen = new Set();
  const positions = [];
  for (const face of FACES) {
    const n = face.vertexIndices.length;
    for (let k = 0; k < n; k++) {
      const a = face.vertexIndices[k];
      const b = face.vertexIndices[(k + 1) % n];
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const av = UNIT_VERTICES[a].map(v => v * radius);
      const bv = UNIT_VERTICES[b].map(v => v * radius);
      positions.push(...av, ...bv);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return g;
}
