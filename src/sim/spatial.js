/**
 * Lightweight 2D spatial hash grid for O(1) neighborhood lookups
 * (buildings/props, cars, and residents) + route memoization cache.
 */
export class SpatialGrid {
  constructor(cellSize = 12) {
    this.cellSize = cellSize;
    this.cells = new Map();
  }

  _key(cx, cz) {
    return (cx + 512) * 1024 + (cz + 512);
  }

  clear() {
    this.cells.clear();
  }

  insertPoint(item, x, z) {
    const cx = Math.floor(x / this.cellSize);
    const cz = Math.floor(z / this.cellSize);
    const k = this._key(cx, cz);
    let bucket = this.cells.get(k);
    if (!bucket) {
      bucket = [];
      this.cells.set(k, bucket);
    }
    bucket.push(item);
  }

  insertBox(item, x, z, halfW, halfD) {
    const r = Math.max(halfW, halfD) + 1;
    const x0 = Math.floor((x - r) / this.cellSize);
    const x1 = Math.floor((x + r) / this.cellSize);
    const z0 = Math.floor((z - r) / this.cellSize);
    const z1 = Math.floor((z + r) / this.cellSize);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const k = this._key(cx, cz);
        let bucket = this.cells.get(k);
        if (!bucket) {
          bucket = [];
          this.cells.set(k, bucket);
        }
        bucket.push(item);
      }
    }
  }

  query(x, z, radius = this.cellSize, out = []) {
    out.length = 0;
    const x0 = Math.floor((x - radius) / this.cellSize);
    const x1 = Math.floor((x + radius) / this.cellSize);
    const z0 = Math.floor((z - radius) / this.cellSize);
    const z1 = Math.floor((z + radius) / this.cellSize);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        const bucket = this.cells.get(this._key(cx, cz));
        if (bucket) {
          for (let i = 0; i < bucket.length; i++) out.push(bucket[i]);
        }
      }
    }
    return out;
  }
}

/**
 * Memoizes BFS shortest-path results on the road graph so repeated
 * schedule/traffic route requests return in O(1) without allocating BFS maps.
 */
export class RouteCache {
  constructor(nodes, inSquareFn, maxEntries = 2048) {
    this.nodes = nodes;
    this.inSquare = inSquareFn;
    this.maxEntries = maxEntries;
    this.cache = new Map();
  }

  get(a, b, car = false) {
    if (a === b) return [a];
    const key = (car ? '1:' : '0:') + a + ':' + b;
    const hit = this.cache.get(key);
    if (hit) return hit.slice();

    const nodes = this.nodes;
    const from = new Map([[a, -1]]);
    const q = [a];
    for (let h = 0; h < q.length; h++) {
      const c = q[h];
      if (c === b) break;
      for (const n of nodes[c].e) {
        if (!from.has(n) && !(car && (this.inSquare(nodes[n]) || !nodes[n].paved))) {
          from.set(n, c);
          q.push(n);
        }
      }
    }
    const p = [];
    if (from.has(b)) {
      for (let c = b; c !== -1; c = from.get(c)) p.unshift(c);
    }
    if (this.cache.size >= this.maxEntries) {
      const first = this.cache.keys().next().value;
      this.cache.delete(first);
    }
    this.cache.set(key, p);
    return p.slice();
  }
}
