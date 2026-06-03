export const GRID = 12;

export class CellGrid {
  constructor(size = GRID) {
    this.size  = size;
    this.cells = new Uint8Array(size * size);
    this.next  = new Uint8Array(size * size);
    this.seed();
  }

  seed(density = 0.28) {
    for (let i = 0; i < this.cells.length; i++) {
      this.cells[i] = Math.random() < density ? 1 : 0;
    }
  }

  step() {
    const n = this.size;
    const c = this.cells;
    const nx = this.next;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        let live = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const xx = (x + dx + n) % n;
            const yy = (y + dy + n) % n;
            live += c[yy * n + xx];
          }
        }
        const cur = c[y * n + x];
        if (cur === 1) nx[y * n + x] = live === 2 || live === 3 ? 1 : 0;
        else           nx[y * n + x] = live === 3              ? 1 : 0;
      }
    }
    const tmp = this.cells;
    this.cells = this.next;
    this.next  = tmp;
  }

  writeToTexture(texture) {
    const data = texture.image.data;
    for (let i = 0; i < this.cells.length; i++) {
      const v = this.cells[i] * 255;
      data[i * 4 + 0] = v;
      data[i * 4 + 1] = v;
      data[i * 4 + 2] = v;
      data[i * 4 + 3] = v;
    }
    texture.needsUpdate = true;
  }

  receiveFrom(other, strength = 1.0) {
    if (other.size !== this.size) return;
    for (let i = 0; i < this.cells.length; i++) {
      if (other.cells[i] === 1 && Math.random() < strength) this.cells[i] = 1;
    }
  }

  population() {
    let n = 0;
    for (const v of this.cells) n += v;
    return n;
  }

  reseed() { this.seed(); }
}
