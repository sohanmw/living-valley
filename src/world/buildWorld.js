import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, rnd, pick, X, Z, pts, segDist } from '../core/math.js';
import { PAVED, SHOPS, INITIAL_FIELDS } from '../data/valleyData.js';
import {
  river, roadSrc, damPts, damRoad, damAt, damNear, DECK,
  rail, siding, spur, loop, yardTracks, trackDist,
  STN, inStation, HUB, inHub, YARD, inYard, estRing, inEstate, DEPOT, inDepot,
  bank, lake, nearLake, H, roadY, hwLine, hwAt, SLIPS, hwClear, EXITS, PORTAL
} from './terrain.js';
import { buildFoliage } from './foliage.js';
import { SpatialGrid } from '../sim/spatial.js';

export function buildWorld({ scene, DESK, wind, sway }) {
  const solid = [], glass = [];

  function put(g, color, x, y, z, ry = 0, bucket = solid) {
    if (g.index) g = g.toNonIndexed();
    g.deleteAttribute('uv');
    g.rotateY(ry);
    g.translate(x, y, z);
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    bucket.push(g);
  }

  const box = (w, h, d, c, x, y, z, ry, b) => put(new THREE.BoxGeometry(w, h, d), c, x, y + h / 2, z, ry, b);
  const cyl = (r1, r2, h, c, x, y, z, s = 12) => put(new THREE.CylinderGeometry(r1, r2, h, s), c, x, y + h / 2, z);
  function hip(w, d, h, c, x, y, z, ry = 0) {
    const g = new THREE.ConeGeometry(Math.SQRT1_2, h, 4);
    g.rotateY(Math.PI / 4);
    g.scale(w, 1, d);
    put(g, c, x, y + h / 2, z, ry);
  }

  function groundColor(c, x, z, h, slopeOverride) {
    const slope = slopeOverride ?? (Math.abs(H(x + 1.2, z) - h) + Math.abs(H(x, z + 1.2) - h));
    c.set(h < 0.3 ? 0x6d6a55 : slope > 1.1 || h > 15 ? 0x8b8a84 : 0x6f8a42);
    if (h > 0.3 && h < 1.75 && slope < 2) c.set(0xb3a57c);
    if (c.getHex() === 0x8b8a84 && Math.sin(h * 1.7 + x * 0.05) > 0.35) c.set(0x77736b);
    if (h > 25 + Math.sin(x * 0.6 + z * 0.4) * 2.5) c.set(0xeef2f4);
    if (h > 0.15 && h < 0.7 && slope < 2.5) c.set(0x756749);
    if (h <= 0.15 && h > -1) c.set(0x8a7a55);
    if (lake(x, z)) {
      const d = 7 - h;
      c.set(d < 0.7 ? 0xa8956c : d < 2.6 ? 0x7d7052 : 0x424a3a);
    } else {
      const e = nearLake(x, z) ? segDist(x, z, bank) : 99;
      if (e < 2.4) c.set(e < 0.9 ? 0x6f6450 : 0xaba48f);
    }
    if (x > X(985) && x < X(1385) && z > Z(320) && z < Z(625)) c.set(0x8d8b83);
    if (inEstate(x, z)) c.set(0x969288);
    if (x > X(400) && x < X(880) && z > Z(250) && z < Z(660) && h < 2.2 && h > 1.6) c.set(0x8f9079);
    if (x > X(590) && x < X(770) && z > Z(840) && z < Z(940)) c.set(0xa98f66);
    {
      const r = damNear(x, z);
      if (r && !r.deck && r.d < 9 && !lake(x, z) && h > 1.6) {
        c.set(r.d < 3.6 ? 0x97927f : r.d < 7 ? 0x64793d : c.getHex());
      }
    }
    return c;
  }

  let groundGeo, groundTex;
  {
    const segX = 220, segZ = 185, cols = segX + 1;
    const g = new THREE.PlaneGeometry(380, 320, segX, segZ);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0, 15);
    const p = g.attributes.position, hs = new Float32Array(p.count), col = [], c = new THREE.Color();
    let gseed = 13; const grnd = () => (gseed = gseed * 48271 % 2147483647) / 2147483647;
    for (let i = 0; i < p.count; i++) {
      const h = H(p.getX(i), p.getZ(i));
      hs[i] = h;
      p.setY(i, h);
    }
    for (let i = 0; i < p.count; i++) {
      const h = hs[i], hR = i % cols < segX ? hs[i + 1] : h, hD = i + cols < p.count ? hs[i + cols] : h;
      const slope = (Math.abs(hR - h) + Math.abs(hD - h)) * 0.7;
      groundColor(c, p.getX(i), p.getZ(i), h, slope);
      c.offsetHSL(0, 0, (grnd() - 0.5) * 0.035);
      col.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    const n = document.createElement('canvas');
    n.width = n.height = 128;
    const q = n.getContext('2d');
    q.fillStyle = '#e4e4e4';
    q.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 2600; i++) {
      const v = 185 + rnd() * 70 | 0;
      q.fillStyle = `rgb(${v},${v},${v})`;
      q.fillRect(rnd() * 128, rnd() * 128, 1 + rnd() * 2, 1 + rnd() * 3);
    }
    const tx = new THREE.CanvasTexture(n);
    tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
    tx.repeat.set(40, 30);
    tx.colorSpace = THREE.SRGBColorSpace;
    tx.anisotropy = 4;
    groundGeo = g;
    groundTex = tx;
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, map: tx, color: new THREE.Color(1.25, 1.25, 1.25) }));
    m.receiveShadow = true;
    scene.add(m);
  }

  function ribbon(line, w, c, lift = 0, bridge = false) {
    const line0 = line, v = [];
    for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1], [bx, bz] = line[i], L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 1.2);
      const nx = -(bz - az) / L * w / 2, nz = (bx - ax) / L * w / 2;
      for (let k = 0; k < n; k++) {
        const q = t => {
          const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
          const y = Math.max(roadY(x, z), roadY(x + nx, z + nz), roadY(x - nx, z - nz)) + lift;
          return [[x + nx, y, z + nz], [x - nx, y, z - nz], y, x, z];
        };
        const a = q(k / n), b = q((k + 1) / n);
        if (bridge && Math.min(H(a[3], a[4]), H(b[3], b[4]), H((a[3] + b[3]) / 2, (a[4] + b[4]) / 2)) > 1.6) continue;
        v.push(...a[0], ...b[0], ...a[1], ...a[1], ...b[0], ...b[1]);
        if (H(a[3], a[4]) < 0.5 && k % 3 === 0) {
          box(0.8, a[2] + 2, 0.8, 0x9a958a, a[0][0], -2, a[0][2]);
          box(0.8, a[2] + 2, 0.8, 0x9a958a, a[1][0], -2, a[1][2]);
        }
        if (H(a[3], a[4]) < 0.8 && !roadSrc.some(o => o !== line0 && segDist(a[3], a[4], o) < w / 2 + 0.6)) {
          box(0.35, 1, 2, 0xb8b2a4, a[0][0], a[2], a[0][2], Math.atan2(bx - ax, bz - az));
          box(0.35, 1, 2, 0xb8b2a4, a[1][0], a[2], a[1][2], Math.atan2(bx - ax, bz - az));
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    put(g, c, 0, 0, 0);
  }

  roadSrc.forEach((l, i) => { if (i >= PAVED && l !== damPts) ribbon(l, 1.9, 0xc2a679, 0.01, true); });

  const nearRoad = (x, z, d) =>
    roadSrc.some(l => segDist(x, z, l) < (l === damPts && d > 2 ? d + 2.2 : d)) ||
    segDist(x, z, rail) < d + 1.2 ||
    (x > 135 && trackDist(x, z) < d + 1.2) ||
    inStation(x, z, d) || inDepot(x, z, d) || inHub(x, z, d) || inYard(x, z, d) || inEstate(x, z, d) || hwClear(x, z, d);

  const taken = [];
  const free = (x, z, r) => !taken.some(t => Math.hypot(x - t[0], z - t[1]) < r + t[2]);

  const boxes = [], props = [], doors = [], signs = [], chimneySpots = [];

  function dress(x, z, w, d, h, ry) {
    const y = H(x, z), sn = Math.sin(ry), cs = Math.cos(ry), at = (u, v) => [x + u * cs + v * sn, z - u * sn + v * cs];
    const P = (bw, bh, bd, col, u, yy, v) => { const [px, pz] = at(u, v); box(bw, bh, bd, col, px, y + yy, pz, ry); };
    const [dx, dz] = at(0, d / 2 + 0.45);
    doors.push({ x: dx, z: dz, ry });
    const [sx, sz] = at(0, d / 2 + 0.14);
    signs.push({ x: sx, y: y + 2.12, z: sz, ry, w: Math.min(w * 0.8, 3.4), n: Math.floor(rnd() * SHOPS.length) });
    const trim = pick([0x2f5d50, 0x7a2e2a, 0x2d4a73, 0xe8dcc0, 0x5a4632]);
    if (rnd() < 0.6) {
      for (let fy = 2.6; fy < h - 0.8; fy += 1.6) {
        for (let u = -w / 2 + 0.9; u <= w / 2 - 0.8; u += 1.5) {
          for (const k of [-1, 1]) P(0.2, 0.9, 0.08, trim, u + k * 0.46, fy, d / 2 + 0.07);
          if (rnd() < 0.35) {
            P(0.75, 0.18, 0.24, 0x6b4a34, u, fy - 0.34, d / 2 + 0.2);
            for (let i = -1; i < 2; i++) P(0.16, 0.16, 0.16, pick([0xd8485a, 0xf0c02c, 0xb86ad0, 0x5d9a3c]), u + i * 0.22, fy - 0.16, d / 2 + 0.22);
          }
        }
      }
    }
    P(0.12, h - 0.2, 0.12, 0x55585c, w / 2 - 0.12, 0, d / 2 + 0.09);
    for (const k of [-1, 1]) {
      const u = k * w * 0.4, [px, pz] = at(u, d / 2 + 0.6);
      if (roadSrc.some(l => segDist(px, pz, l) < 2.4)) continue;
      const r = rnd();
      if (r < 0.25) {
        P(0.6, 0.45, 0.45, 0x8c6a48, u, 0, d / 2 + 0.45);
        put(new THREE.IcosahedronGeometry(0.36, 0), pick([0x4f7d36, 0x63913f, 0xd8688a]), at(u, d / 2 + 0.45)[0], y + 0.7, at(u, d / 2 + 0.45)[1]);
      } else if (r < 0.45) {
        P(0.55, 0.8, 0.08, 0x26302c, u, 0.1, d / 2 + 0.55);
        P(0.4, 0.45, 0.02, 0xf2ecdd, u, 0.3, d / 2 + 0.6);
      } else if (r < 0.6) {
        const [bx, bz] = at(u, d / 2 + 0.45);
        cyl(0.24, 0.2, 0.75, 0x3c5a4a, bx, y, bz, 9);
      } else if (r < 0.75) {
        P(0.55, 0.4, 0.45, 0xa8834f, u, 0, d / 2 + 0.45);
        P(0.45, 0.35, 0.4, 0x9a7442, u, 0.4, d / 2 + 0.45);
      }
    }
  }

  const corners = (b, m = 0) => {
    const c = Math.cos(b.ry), s = Math.sin(b.ry), u = b.w / 2 + m, v = b.d / 2 + m;
    return [[-u, -v], [u, -v], [u, v], [-u, v]].map(([a, d]) => [b.x + a * c + d * s, b.z - a * s + d * c]);
  };
  const overlap = (a, b, m = 0) => {
    const A = corners(a, m), B = corners(b);
    for (const P of [A, B]) {
      for (let i = 0; i < 4; i++) {
        const nx = -(P[(i + 1) % 4][1] - P[i][1]), nz = P[(i + 1) % 4][0] - P[i][0];
        const p = A.map(q => q[0] * nx + q[1] * nz), r = B.map(q => q[0] * nx + q[1] * nz);
        if (Math.max(...p) <= Math.min(...r) + 0.01 || Math.max(...r) <= Math.min(...p) + 0.01) return false;
      }
    }
    return true;
  };

  function ground(b, m = 0) {
    const c = Math.cos(b.ry), s = Math.sin(b.ry), u = b.w / 2 + m, v = b.d / 2 + m;
    const nu = Math.ceil(u), nv = Math.ceil(v), out = [];
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const a = -u + 2 * u * i / nu, d = -v + 2 * v * j / nv;
      out.push([b.x + a * c + d * s, b.z - a * s + d * c]);
    }
    return out;
  }

  function fault(b, { street = 3, track = 1.3, slope = 1.2, gap = 0.4 } = {}) {
    let lo = 1e9, hi = -1e9;
    for (const [x, z] of ground(b)) {
      const h = H(x, z);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
      if (roadSrc.some((l, i) => segDist(x, z, l) < (i < PAVED ? street : track))) return 'road';
      if (segDist(x, z, rail) < 2.6) return 'rail';
      if (lake(x, z)) return 'water';
    }
    if (ground(b).some(([x, z]) => hwClear(x, z, 1.6))) return 'road';
    if (lo < 1.55) return 'water';
    if (hi - lo > slope) return 'slope';
    if (boxes.some(o => o !== b && Math.hypot(o.x - b.x, o.z - b.z) < (o.w + o.d + b.w + b.d) / 2 + gap && overlap(b, o, gap))) return 'overlap';
    return '';
  }

  function place(x, z, w, d, ry = 0, opts, reach = 36) {
    for (let r = 0; r <= reach; r += 1.5) {
      for (let i = 0, n = r ? Math.ceil(r * 2) : 1; i < n; i++) {
        const b = { x: x + Math.cos(i / n * 6.283) * r, z: z + Math.sin(i / n * 6.283) * r, w, d, ry };
        if (!fault(b, opts)) return b;
      }
    }
    return null;
  }

  const claim = (x, z, w, d, ry = 0, tag = '') => { const b = { x, z, w, d, ry, tag }; boxes.push(b); return b; };
  const nodes0 = (x, z) => [x * 4 + 724, z * 4 + 543];

  const fields = INITIAL_FIELDS.map(f => [...f]);
  for (let i = fields.length - 1; i >= 0; i--) {
    const f = fields[i];
    let b = null;
    for (const k of [1, 0.85, 0.7, 0.55]) {
      b = place(X(f[0]), Z(f[1]), f[2] * k, f[3] * k, 0, { street: 4, track: 2, slope: 0.6, gap: 1 }, 18);
      if (b) break;
    }
    if (b) {
      f[0] = b.x * 4 + 724; f[1] = b.z * 4 + 543; f[2] = b.w; f[3] = b.d;
      claim(b.x, b.z, b.w, b.d, 0, 'field');
    } else fields.splice(i, 1);
  }

  function building(x, z, w, d, h, wall, roof, ry = 0, flat = false) {
    const y = H(x, z) - 0.2;
    box(w, h, d, wall, x, y, z, ry);
    if (flat) {
      box(w + 0.3, 0.4, d + 0.3, roof, x, y + h, z, ry);
      box(w * 0.3, 0.8, d * 0.25, 0x8f8f8b, x, y + h + 0.4, z, ry);
    } else {
      hip(w + 0.6, d + 0.6, Math.min(w, d) * 0.45, roof, x, y + h, z, ry);
    }
    const s = Math.sin(ry), c = Math.cos(ry);
    for (let fy = 1; fy < h - 0.6; fy += 1.6) {
      for (const side of [-1, 1]) {
        for (let u = -w / 2 + 0.9; u <= w / 2 - 0.8; u += 1.5) {
          const lz = side * (d / 2 + 0.03);
          box(0.65, 0.85, 0.08, 0x2c3a48, x + u * c + lz * s, y + fy, z - u * s + lz * c, ry, glass);
        }
        for (let u = -d / 2 + 0.9; u <= d / 2 - 0.8; u += 1.5) {
          const lx = side * (w / 2 + 0.03);
          box(0.08, 0.85, 0.65, 0x2c3a48, x + lx * c + u * s, y + fy, z - lx * s + u * c, ry, glass);
        }
      }
    }
    taken.push([x, z, Math.max(w, d) * 0.6]);
    claim(x, z, w, d, ry, 'building');
  }

  function detail(x, z, w, d, h, ry, flat) {
    const y = H(x, z) - 0.2, s = Math.sin(ry), c = Math.cos(ry), at = (u, v) => [x + u * c + v * s, z - u * s + v * c];
    const P = (bw, bh, bd, col, u, yy, v) => { const [px, pz] = at(u, v); box(bw, bh, bd, col, px, y + yy, pz, ry); };
    P(1, 1.7, 0.18, 0x4a2f22, 0, 0, d / 2 + 0.06);
    P(1.4, 0.15, 0.7, 0x9b968a, 0, 0, d / 2 + 0.35);
    P(1.4, 0.14, 0.35, 0xefe7d6, 0, 1.75, d / 2 + 0.12);
    P(w + 0.2, 0.35, d + 0.2, 0x857f74, 0, 0, 0);
    for (let fy = 1; fy < h - 0.6; fy += 1.6) {
      for (const k of [-1, 1]) {
        for (let u = -w / 2 + 0.9; u <= w / 2 - 0.8; u += 1.5) P(0.85, 0.1, 0.22, 0xf2ecdd, u, fy - 0.5, k * (d / 2 + 0.08));
      }
    }
    if (!flat) {
      P(0.6, 1.9, 0.6, 0x8c4a38, w * 0.25, h + 0.2, -d * 0.15);
      P(0.75, 0.18, 0.75, 0x555555, w * 0.25, h + 2.1, -d * 0.15);
      const [cx, cz] = at(w * 0.25, -d * 0.15);
      if (chimneySpots.length < 18) chimneySpots.push([cx, y + h + 2.35, cz]);
    } else {
      const [px, pz] = at(-w * 0.25, -d * 0.2);
      cyl(0.8, 0.8, 1.3, 0x8b8f94, px, y + h + 0.9, pz, 10);
      for (const k of [-1, 1]) {
        P(w, 0.45, 0.15, 0xd8d2c4, 0, h + 0.4, k * d / 2);
        P(0.15, 0.45, d, 0xd8d2c4, k * w / 2, h + 0.4, 0);
      }
    }
    if (h > 7 && rnd() < 0.6) {
      for (let fy = 3.6; fy < h - 1.6; fy += 3.2) {
        P(w * 0.55, 0.14, 0.8, 0xd5cfc2, 0, fy - 0.6, d / 2 + 0.4);
        P(w * 0.55, 0.5, 0.07, 0x2f353a, 0, fy - 0.46, d / 2 + 0.78);
      }
    }
  }

  function shop(x, z, w, d, h, ry) {
    const y = H(x, z), a = pick([0xc8453a, 0x2f7d74, 0xe0a33a, 0x3d5a98, 0x7a4a7c]);
    const sn = Math.sin(ry), cs = Math.cos(ry);
    const P = (bw, bh, bd, c, u, yy, v, bk) => box(bw, bh, bd, c, x + u * cs + v * sn, y + yy, z - u * sn + v * cs, ry, bk);
    for (const k of [-1, 1]) {
      P(w * 0.86, 1.3, 0.15, 0x33261e, 0, 0, k * (d / 2 + 0.06));
      P(w * 0.95, 0.16, 0.8, a, 0, 1.55, k * (d / 2 + 0.4));
      P(w * 0.3, 1, 0.2, 0xffd58a, -w * 0.2, 0.15, k * (d / 2 + 0.1), glass);
    }
    P(w + 0.35, 0.25, d + 0.35, 0xeee6d3, 0, h * 0.62, 0);
  }

  /* landmarks first */
  {
    const x = X(730), z = Z(380), y = H(x, z) - 0.1;
    building(x, z, 23, 10, 7, 0xe6dfce, 0xb9b4a6, 0, true);
    cyl(4, 4, 4, 0xe6dfce, x, y + 7, z, 16);
    put(new THREE.SphereGeometry(4.2, 16, 10, 0, 7, 0, 1.6), 0x4f9c8a, x, y + 11, z);
    cyl(0.25, 0.4, 3, 0xd8b45a, x, y + 14.5, z);
    for (let i = -3; i <= 3; i++) cyl(0.45, 0.45, 6, 0xf4eee0, x + i * 2, y, z + 6.6, 8);
    box(15, 1.2, 3, 0xd9d2c0, x, y + 6, z + 6.4);
    cyl(3, 3.2, 0.8, 0xcfc8b8, X(730), H(x, Z(423)), Z(423), 20);
    cyl(2.5, 2.5, 0.95, 0x5fb6cf, X(730), H(x, Z(423)), Z(423), 20);
    cyl(0.3, 0.5, 2.6, 0xcfc8b8, X(730), H(x, Z(423)), Z(423));
    taken.push([x, Z(430), 12]);
  }
  {
    const x = X(180), z = Z(440);
    [[-9, 0, 6, 16, 5], [1, -6, 14, 6, 5], [9, 2, 6, 14, 4.5], [0, 8, 12, 5, 4]].forEach(([a, b, w, d, h]) => building(x + a, z + b, w, d, h, 0xe4d3ae, 0xb4543a));
    building(x + 7, z - 9, 4, 4, 15, 0xe4d3ae, 0xb4543a);
    boxes.slice(-5).forEach(b => { b.tag = 'site'; });
  }
  {
    building(X(245), Z(108), 12, 9, 5, 0xc9c6bc, 0x8d8b86, 0, true);
    building(X(180), Z(125), 9, 8, 4, 0xc9c6bc, 0x8d8b86, 0, true);
    const x = X(206), z = Z(95), y = H(x, z);
    for (let i = 0; i < 10; i++) box(2.2 - i * 0.18, 2.6, 2.2 - i * 0.18, i % 2 ? 0xf1efe8 : 0xc8392f, x, y + i * 2.6, z);
    put(new THREE.SphereGeometry(2.4, 12, 8), 0xf1f1f1, X(168), y + 6.4, Z(100));
    cyl(4, 4, 0.4, 0x6d7276, X(215), H(X(215), Z(148)), Z(148), 20);
  }
  {
    const x = X(1305), z = Z(815);
    claim(x, z, 26, 22, 0, 'open');
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * 6.283, px = x + Math.cos(a) * 9, pz = z + Math.sin(a) * 7;
      if (i !== 5) box(3.6, 2 + rnd() * 4, 1.4, 0x9b927f, px, H(px, pz) - 0.8, pz, -a + 1.57);
    }
    [[-9, -3, 11], [0, -8, 13], [8, -2, 7], [3, 7, 5]].forEach(([a, b, h]) => {
      props.push({ x: x + a, z: z + b, w: 4, d: 4, ry: 0 });
      cyl(2.2, 2.6, h, 0xa59b86, x + a, H(x + a, z + b) - 0.8, z + b, 8);
    });
    taken.push([x, z, 13]);
  }
  {
    claim(148.2, -34, 14.6, 38, 0, 'site');
    claim(153, -60, 10, 14, 0, 'site');
    claim((YARD.x0 + YARD.x1) / 2, (YARD.z0 + YARD.z1) / 2, YARD.x1 - YARD.x0, YARD.z1 - YARD.z0, 0, 'open');
    claim(X(1073), Z(704), 13, 3.6, 0, 'open');
    claim((HUB.x0 + HUB.x1) / 2, (HUB.z0 + HUB.z1) / 2, HUB.x1 - HUB.x0, HUB.z1 - HUB.z0, 0, 'open');
    claim((DEPOT.x0 + DEPOT.x1) / 2, (DEPOT.z0 + DEPOT.z1) / 2, DEPOT.x1 - DEPOT.x0, DEPOT.z1 - DEPOT.z0, 0, 'open');
    '422,95 560,185 293,330 795,50 1240,230 1270,540 490,800 260,905 737,920 1132,780 1143,1010'.split(' ').forEach(s => {
      const [a, b] = s.split(',').map(Number);
      const at = place(X(a), Z(b), 4.6, 4.6, 0, { slope: 2.4 }, 32) || { x: X(a), z: Z(b) };
      const x = at.x, z = at.z, y = H(x, z) - 0.5;
      claim(x, z, 4.6, 4.6, 0, 'tower');
      for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(0.35, 8, 0.35, 0x5a4a3a, x + i, y, z + j);
      box(3.6, 2, 3.6, 0x77736a, x, y + 8, z);
      hip(4.6, 4.6, 1.6, 0x38424c, x, y + 10, z);
      taken.push([x, z, 3]);
    });
  }

  const brush = (w, h, draw, wrap = true) => {
    let n = 11;
    const r = () => (n = n * 48271 % 2147483647) / 2147483647;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h, r);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  };
  const tiles = (base, mortar, bw, bh, vary, offset = true) => brush(256, 256, (q, W, Ht, r) => {
    q.fillStyle = mortar; q.fillRect(0, 0, W, Ht);
    for (let j = 0; j * bh < Ht; j++) for (let i = -1; i * bw < W; i++) {
      const x = i * bw + (offset && j % 2 ? bw / 2 : 0), k = 1 + (r() - 0.5) * vary;
      q.fillStyle = `rgb(${base.map(v => Math.min(255, v * k) | 0)})`;
      q.fillRect(x + 1, j * bh + 1, bw - 2, bh - 2);
      q.fillStyle = 'rgba(0,0,0,.18)'; q.fillRect(x + 1, j * bh + bh - 3, bw - 2, 2);
      q.fillStyle = 'rgba(255,255,255,.10)'; q.fillRect(x + 1, j * bh + 1, bw - 2, 1);
    }
    for (let i = 0; i < 1400; i++) {
      q.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.10)' : 'rgba(255,255,255,.08)';
      q.fillRect(r() * W, r() * Ht, 2, 2);
    }
  });
  const mat = (map, o = {}) => new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, ...o });
  const wrapUv = (g, size) => {
    const p = g.attributes.position, n = g.attributes.normal, uv = [];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
      if (Math.abs(ny) > 0.97) uv.push(x / size, z / size);
      else uv.push((Math.abs(nx) > Math.abs(nz) ? z : x) / size, y / Math.sqrt(1 - ny * ny) / size);
    }
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return g;
  };
  const slab = (w, h, d, x, y, z, m, size) => {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    g.translate(x, y + h / 2, z);
    wrapUv(g, size);
    const o = new THREE.Mesh(g, m);
    o.castShadow = o.receiveShadow = true;
    scene.add(o);
    return o;
  };

  const semaphores = [];
  { /* Valley station */
    const Y = 1.9, P0 = -12, P1 = 22, PH = 0.62, dk = 0x2e3438;
    claim(167.2, 4.5, 11.8, 33, 0, 'site');
    const brickM = mat(tiles([168, 84, 62], '#cbbfae', 32, 14, 0.35));
    const slateM = mat(tiles([78, 90, 102], '#2a3036', 28, 22, 0.4));
    const stoneM = mat(tiles([188, 181, 166], '#8d877a', 64, 40, 0.18));
    const paveM = mat(tiles([158, 152, 140], '#77726a', 42, 42, 0.16));
    const woodM = mat(tiles([132, 96, 62], '#4a3524', 256, 26, 0.3, false));
    slab(13, 0.06, 26, 160.5, Y, 6, paveM, 3);
    slab(4.5, PH, P1 - P0, 170.9, Y, (P0 + P1) / 2, stoneM, 2.6);
    slab(4.1, 0.02, P1 - P0, 170.75, Y + PH, (P0 + P1) / 2, paveM, 2.2);
    box(0.3, 0.05, P1 - P0, 0xe8c23a, 172.45, Y + PH, (P0 + P1) / 2);
    slab(0.42, 0.12, P1 - P0, 173.0, Y + PH - 0.08, (P0 + P1) / 2, stoneM, 1.4);
    for (const [z, d] of [[P0, -1], [P1, 1]]) for (let k = 1; k < 5; k++) slab(4.5, PH * (1 - k / 5), 0.6, 170.9, Y, z + d * (k * 0.6 - 0.3), stoneM, 2);

    const bx = 165.4, bz = 5, trim = 0xe9e2cf;
    slab(5.4, 0.6, 15, bx, Y, bz, stoneM, 1.8);
    slab(5, 3.3, 14.6, bx, Y + 0.5, bz, brickM, 2.4);
    box(5.2, 0.25, 14.8, trim, bx, Y + 3.7, bz);
    slab(5.8, 3.3, 4.6, bx, Y + 0.5, bz, brickM, 2.4);
    box(6, 0.25, 4.8, trim, bx, Y + 3.7, bz);
    for (const [hx, hz] of [[2.5, 7.3], [2.9, 2.3]]) for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let k = 0; k < 7; k++) {
      box(k % 2 ? 0.34 : 0.5, 0.4, k % 2 ? 0.5 : 0.34, 0xd8d0bc, bx + sx * hx, Y + 0.62 + k * 0.44, bz + sz * hz);
    }
    const gable = (w, h, d, y, turn) => {
      const sh = new THREE.Shape();
      sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(0, h); sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false });
      g.translate(0, 0, -d / 2);
      if (turn) g.rotateY(Math.PI / 2);
      g.translate(bx, y, bz);
      g.computeVertexNormals();
      wrapUv(g, 2.2);
      const o = new THREE.Mesh(g, [brickM, slateM]);
      o.castShadow = o.receiveShadow = true;
      scene.add(o);
    };
    gable(6, 1.9, 15.4, Y + 3.95);
    gable(5.4, 2.4, 6.6, Y + 3.95, true);
    box(0.18, 0.14, 15.5, 0x2c3238, bx, Y + 5.82, bz);
    box(6.7, 0.14, 0.18, 0x2c3238, bx, Y + 6.32, bz);
    for (const sx of [-1, 1]) {
      box(0.14, 0.14, 15.4, 0x2f4a3a, bx + sx * 3.02, Y + 3.9, bz);
      for (const sz of [-7.4, 7.4]) box(0.1, 3.4, 0.1, 0x2f4a3a, bx + sx * 2.62, Y + 0.5, bz + sz);
    }
    for (const z of [-5.4, 5.4]) {
      slab(0.62, 1.7, 0.62, bx, Y + 4.6, bz + z, brickM, 1.6);
      box(0.8, 0.16, 0.8, trim, bx, Y + 6.3, bz + z);
      for (const d of [-0.16, 0.16]) cyl(0.1, 0.12, 0.35, 0xb4603f, bx + d, Y + 6.46, bz + z, 8);
    }
    for (const side of [-1, 1]) for (const dz of [-6, -4, 4, 6, -1.3, 1.3, 0]) {
      const big = Math.abs(dz) < 2, X_ = bx + side * (big ? 2.92 : 2.52), door = dz === 0;
      box(0.06, door ? 2.2 : 1.35, door ? 1.15 : 1, trim, X_, Y + (door ? 0.5 : 1.35), bz + dz);
      if (door) box(0.08, 2.05, 0.95, 0x2f4a3a, X_ + side * 0.01, Y + 0.5, bz + dz);
      else {
        put(new THREE.BoxGeometry(0.08, 1.15, 0.8), 0x2c3d4c, X_ + side * 0.01, Y + 2.02, bz + dz, 0, glass);
        box(0.1, 1.15, 0.06, trim, X_ + side * 0.01, Y + 1.45, bz + dz);
        box(0.2, 0.1, 1.15, trim, X_, Y + 1.28, bz + dz);
      }
    }
    for (const side of [-1, 1]) for (const dz of [-6, -4, 4, 6, -1.3, 1.3, 0]) {
      const big = Math.abs(dz) < 2, X_ = bx + side * (big ? 2.93 : 2.53), w = dz === 0 ? 1.15 : 1;
      const g = new THREE.TorusGeometry(w / 2, 0.08, 5, 12, Math.PI);
      g.scale(1, 0.5, 1);
      put(g, 0xd8d0bc, X_, Y + (dz === 0 ? 2.7 : 2.68), bz + dz, Math.PI / 2);
    }
    box(1, 0.12, 1.7, 0x6b4a30, 169.6, Y + PH + 0.3, -7.4);
    for (const x of [-0.45, 0.45]) for (const z of [-0.6, 0.6]) put(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 10).rotateZ(Math.PI / 2), 0x222528, 169.6 + x, Y + PH + 0.18, -7.4 + z);
    box(0.7, 0.45, 0.9, 0x7a4a2c, 169.6, Y + PH + 0.42, -7.7);
    box(0.6, 0.35, 0.55, 0x34495e, 169.55, Y + PH + 0.42, -6.9);
    box(0.45, 0.25, 0.4, 0x8c3b32, 169.6, Y + PH + 0.87, -7.6);
    for (const [x, z] of [[169.1, 15.4], [169.45, 15.1], [169.2, 14.75]]) {
      cyl(0.17, 0.19, 0.6, 0x9aa4aa, x, Y + PH, z, 10);
      cyl(0.09, 0.14, 0.18, 0x9aa4aa, x, Y + PH + 0.6, z, 10);
    }
    cyl(0.14, 0.2, 3, 0x3e5a4c, 172.3, Y, -13.6, 10);
    box(1.3, 0.14, 0.14, 0x3e5a4c, 172.9, Y + 2.95, -13.6);
    cyl(0.06, 0.06, 0.8, 0x6b5a40, 173.5, Y + 2.2, -13.6, 8);
    {
      const sx = 182.6, sz = -7;
      slab(2.6, 2.1, 3.8, sx, Y, sz, brickM, 2.4);
      slab(2.9, 1.5, 4.1, sx, Y + 2.1, sz, woodM, 1.4);
      for (let z = -1.5; z <= 1.6; z += 0.75) put(new THREE.BoxGeometry(0.06, 0.75, 0.62), 0x2c3d4c, sx - 1.47, Y + 3, sz + z, 0, glass);
      for (const d of [-2.07, 2.07]) for (const x of [-0.6, 0.6]) put(new THREE.BoxGeometry(0.8, 0.75, 0.06), 0x2c3d4c, sx + x, Y + 3, sz + d, 0, glass);
      box(3.1, 0.12, 4.3, trim, sx, Y + 3.6, sz);
      const sh = new THREE.Shape();
      sh.moveTo(-1.75, 0); sh.lineTo(1.75, 0); sh.lineTo(0, 1.15); sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: 4.6, bevelEnabled: false });
      g.translate(sx, Y + 3.7, sz - 2.3);
      g.computeVertexNormals();
      wrapUv(g, 1.8);
      const o = new THREE.Mesh(g, [woodM, slateM]);
      o.castShadow = true;
      scene.add(o);
    }
    { const g = new THREE.BoxGeometry(4.3, 0.14, 19); g.rotateZ(-0.09); put(g, 0x3f5e52, 169.9, Y + 3.55, 5); }
    for (let z = -4.5; z <= 14.5; z += 0.55) box(0.08, 0.3, 0.34, trim, 171.98, Y + 3.05, z);
    for (const z of [-3.5, 1, 9, 13.5]) { cyl(0.1, 0.13, 2.75, 0x2f4a3a, 171.3, Y + PH, z, 8); box(1.2, 0.1, 0.1, 0x2f4a3a, 170.9, Y + 3.22, z); }
    for (const z of [-1.5, 7, 11.5]) {
      box(0.55, 0.1, 2, 0x8a6a45, 169.2, Y + PH + 0.45, z);
      box(0.1, 0.6, 2, 0x8a6a45, 168.9, Y + PH + 0.55, z);
      for (const d of [-0.8, 0.8]) box(0.45, 0.45, 0.1, dk, 169.2, Y + PH, z + d);
    }
    for (const z of [-10, -6.5, 16.5, 20]) {
      cyl(0.07, 0.1, 2.9, 0x2f4a3a, 169.1, Y + PH, z, 6);
      put(new THREE.SphereGeometry(0.24, 8, 6), 0xfff0c8, 169.1, Y + PH + 3.05, z, 0, glass);
    }
    for (const z of [-4, -1, 11, 14]) {
      box(0.8, 0.45, 1.6, 0x8c5b40, 161.7, Y, z);
      for (const d of [-0.45, 0, 0.45]) put(new THREE.IcosahedronGeometry(0.34, 0), d ? 0x4f7a34 : 0xc9546a, 161.7, Y + 0.65, z + d);
    }
    for (const [z, dir] of [[-16.5, -1], [26, 1]]) {
      const x = 172.3;
      cyl(0.09, 0.13, 4.6, 0xe4e0d4, x, Y, z, 8);
      cyl(0.16, 0.16, 0.5, 0x2a2e33, x, Y, z, 8);
      put(new THREE.SphereGeometry(0.16, 8, 6), 0x2a2e33, x, Y + 4.7, z);
      for (let h = 0.6; h < 4; h += 0.45) box(0.34, 0.05, 0.05, 0x3a3f45, x - 0.24, Y + h, z);
      const arm = new THREE.Group();
      arm.position.set(x, Y + 4.25, z + dir * 0.14);
      const part_ = (w, h, c, px) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), new THREE.MeshLambertMaterial({ color: c })); m.position.x = px; arm.add(m); };
      part_(1.5, 0.3, 0xc8322a, 0.75); part_(0.16, 0.3, 0xf2efe6, 1.15); part_(0.3, 0.36, 0x2a2e33, -0.14);
      scene.add(arm);
      const lampM = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
      lampM.position.set(x - 0.16, Y + 4.25, z + dir * 0.22);
      scene.add(lampM);
      semaphores.push({ arm, lamp: lampM, dir: -dir, a: 0 });
    }
    const board = (text, w, h, x, y, z, ry) => {
      const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w);
      const q = c.getContext('2d'); q.fillStyle = '#1f3a5c'; q.fillRect(0, 0, c.width, c.height);
      q.strokeStyle = '#f1ead6'; q.lineWidth = 10; q.strokeRect(10, 10, c.width - 20, c.height - 20);
      q.fillStyle = '#f6f1e0'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.font = `bold ${c.height * 0.46}px sans-serif`;
      q.fillText(text, c.width / 2, c.height / 2, c.width - 50);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: t }));
      for (const k of [0, Math.PI]) {
        const n = k ? m.clone() : m;
        n.rotation.y = ry + k;
        n.position.set(x + Math.sin(ry + k) * 0.02, y, z + Math.cos(ry + k) * 0.02);
        scene.add(n);
      }
    };
    board('LIVING VALLEY', 5, 0.8, bx + 2.99, Y + 3.2, bz, Math.PI / 2);
    board('VALLEY STATION', 5, 0.8, bx - 2.99, Y + 3.2, bz, -Math.PI / 2);
    for (const z of [-8.5, 18.5]) {
      board('LIVING VALLEY', 3.4, 0.65, 169, Y + PH + 1.7, z, Math.PI / 2);
      for (const d of [-1.5, 1.5]) box(0.1, 1.4, 0.1, dk, 168.95, Y + PH, z + d);
    }
    {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const q = c.getContext('2d'); q.fillStyle = '#f6f1e0'; q.beginPath(); q.arc(64, 64, 60, 0, 7); q.fill();
      q.lineWidth = 7; q.strokeStyle = '#222'; q.stroke();
      q.lineWidth = 6; q.beginPath(); q.moveTo(64, 22); q.lineTo(64, 64); q.lineTo(92, 76); q.stroke();
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      for (const s of [-1, 1]) {
        const m = new THREE.Mesh(new THREE.CircleGeometry(0.6, 24), new THREE.MeshLambertMaterial({ map: t }));
        m.position.set(bx + s * 2.73, Y + 4.75, bz);
        m.rotation.y = s * Math.PI / 2;
        scene.add(m);
      }
    }
  }

  box(DEPOT.x1 - DEPOT.x0, 0.04, DEPOT.z1 - DEPOT.z0, 0x9a978e, (DEPOT.x0 + DEPOT.x1) / 2, 1.9, (DEPOT.z0 + DEPOT.z1) / 2);

  const heavy = [];
  { /* industry */
    const big = (a, b, w, d, h, roof = 0x6c7884) => {
      let s = null;
      for (const k of [1, 0.8, 0.65, 0.5]) { s = place(X(a), Z(b), w * k, d * k, 0, { street: 3, track: 2, gap: 0.8 }, 20); if (s) break; }
      if (!s) return;
      const x = s.x, z = s.z; w = s.w; d = s.d;
      const n = solid.length, m = glass.length;
      building(x, z, w, d, h, 0xb4ada0, roof, 0, true);
      solid.length = n; glass.length = m;
      heavy.push({ a, x, z, w, d, h });
    };
    big(1250, 378, 23, 20, 8); big(1225, 495, 19, 29, 7); big(1315, 460, 12, 13, 5, 0x53657a); big(1390, 455, 6, 20, 5);
    big(1125, 340, 10, 11, 5); big(1055, 585, 13, 8, 4); big(1085, 590, 12, 7, 4); big(1270, 600, 13, 8, 4);
    big(1335, 520, 10, 9, 3); big(1050, 395, 11, 6, 3);
    const ch = place(X(1188), Z(370), 3, 3, 0, {}, 20), x = ch.x, z = ch.z;
    claim(x, z, 3, 3, 0, 'chimney');
    for (let i = 0; i < 8; i++) cyl(1.3 - i * 0.05, 1.4 - i * 0.05, 3.6, i > 4 && i % 2 ? 0xeeeae0 : 0xa5503c, x, 1.8 + i * 3.6, z, 10);
    chimneySpots.push([x, 1.8 + 8 * 3.6 + 0.3, z]);
    for (const [a, b, r, h] of [[1048, 355, 4, 11], [1070, 385, 2, 14], [1255, 325, 3, 6], [1286, 325, 4, 8], [1318, 328, 3.4, 8]]) {
      const t = place(X(a), Z(b), r * 2, r * 2, 0, { track: 2 }, 20);
      if (t) { claim(t.x, t.z, r * 2, r * 2, 0, 'tank'); cyl(r, r, h, 0xaaa59a, t.x, 1.8, t.z, 18); }
    }
    const cc = [0xb4513a, 0x3f6296, 0xc7843a, 0x6f7f52, 0x9a3f48];
    let cseed = 5;
    const own = () => (cseed = cseed * 48271 % 2147483647) / 2147483647;
    for (const [a, b, n, m] of [[1035, 450, 2, 9], [1020, 545, 9, 3], [1268, 438, 2, 4]]) {
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
        const s = 1 + Math.floor(own() * 2.4);
        if (fault({ x: X(a) + i * 2.5, z: Z(b) + j * 1.9, w: 2.2, d: 1.5, ry: 0 }, { gap: 0.1 })) continue;
        claim(X(a) + i * 2.5, Z(b) + j * 1.9, 2.2, 1.5, 0, 'crate');
        for (let k = 0; k < s; k++) box(2.2, 1.2, 1.5, cc[own() * cc.length | 0], X(a) + i * 2.5, 1.9 + k * 1.22, Z(b) + j * 1.9);
      }
    }
    for (let k = 0; k < 185; k++) rnd();
    for (const x2 of [141.4, 155]) box(0.3, 0.12, 36, 0x4a4f55, x2, 1.92, -34);
    {
      let q = 3;
      const d = () => (q = q * 48271 % 2147483647) / 2147483647;
      for (const z2 of [-47, -40.5, -34, -27.5, -21]) for (const x2 of [143.4, 146.2]) {
        const n = d() < 0.35 ? 2 : d() < 0.75 ? 1 : 0;
        for (let k = 0; k < n; k++) {
          const c = cc[d() * cc.length | 0];
          box(2.1, 1.45, 5.4, c, x2, 1.95 + k * 1.5, z2);
          for (let r = -2.4; r <= 2.41; r += 0.6) box(2.16, 1.3, 0.08, 0x2e3438, x2, 2.02 + k * 1.5, z2 + r);
        }
      }
    }
    for (const l of ['985,335 1090,305 1370,305 1400,330', '985,335 975,610 1000,625 1200,635 1330,625 1385,560']) {
      pts(l).forEach((p, i, a) => {
        if (!i) return;
        const q = a[i - 1], dx = p[0] - q[0], dz = p[1] - q[1], n = Math.ceil(Math.hypot(dx, dz) / 3);
        for (let k = 0; k < n; k++) {
          const x2 = q[0] + dx * k / n, z2 = q[1] + dz * k / n;
          if (!nearRoad(x2, z2, 3) && !fault({ x: x2, z: z2, w: 0.5, d: 3, ry: Math.atan2(dx, dz) }, { street: 3, track: 1.6, gap: 0 })) {
            box(0.5, 1.8, 3, 0x9c988c, x2, H(x2, z2) - 0.1, z2, Math.atan2(dx, dz));
          }
        }
      });
    }
  }

  function wall(a, b, h, th, col, merlon) {
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), n = Math.ceil(L / 2), ry = Math.atan2(dx, dz);
    for (let i = 0; i < n; i++) {
      const x = a[0] + dx * (i + 0.5) / n, z = a[1] + dz * (i + 0.5) / n, y = H(x, z) - 0.6;
      box(th, h + 0.6, L / n + 0.1, col, x, y, z, ry);
      props.push({ x, z, w: th, d: L / n + 0.1, ry });
      if (merlon && i % 2 === 0) box(th, 0.6, L / n * 0.55, col, x, y + h + 0.6, z, ry);
    }
  }
  const fence = (cx, cz, w, d, col, h = 1.2) => {
    const c = [[cx - w, cz - d], [cx + w, cz - d], [cx + w, cz + d], [cx - w, cz + d]];
    c.forEach((a, i) => { if (i !== 2) wall(a, c[(i + 1) % 4], h, 0.25, col); });
  };

  { /* dam */
    const N = 24, spill = i => i >= 9 && i < 15;
    const quad = (a, b, c, d, col) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([a, b, c, a, c, d].flat(), 3));
      g.computeVertexNormals();
      put(g, col, 0, 0, 0);
    };
    const P = (t, o, y) => { const [x, z] = damAt(t, o); return [x, y, z]; };
    const skin = (() => {
      let n = 1;
      const noise = () => (n = n * 48271 % 2147483647) / 2147483647;
      const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
      const q = c.getContext('2d'), W = 1024, Hh = 256, Y_ = y => Hh - (y + 2) / 11 * Hh;
      q.fillStyle = '#b3afa3'; q.fillRect(0, 0, W, Hh);
      for (let i = 0; i < N; i++) for (let k = 0; k < 9; k++) {
        q.fillStyle = `rgba(${noise() < 0.5 ? '70,66,56' : '235,232,220'},${0.03 + noise() * 0.09})`;
        q.fillRect(i * W / N, Y_(-2 + (k + 1) * 1.22), W / N, Hh / 9);
      }
      for (let i = 0; i < 9000; i++) {
        q.fillStyle = noise() < 0.5 ? 'rgba(60,58,50,.10)' : 'rgba(255,255,245,.10)';
        q.fillRect(noise() * W, noise() * Hh, 1 + noise() * 2, 1 + noise() * 2);
      }
      const streak = (x, y, w, len, col, a) => {
        const g = q.createLinearGradient(0, y, 0, y + len);
        g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`);
        q.fillStyle = g; q.fillRect(x, y, w, len);
      };
      for (let i = 0; i < 230; i++) streak(noise() * W, Y_(9 - noise() * 0.6), 1 + noise() * 7, 30 + noise() * 170, '45,42,34', 0.12 + noise() * 0.3);
      for (let i = 0; i < 60; i++) streak(noise() * W, Y_(2 + noise() * 6), 1 + noise() * 3, 20 + noise() * 70, '225,222,208', 0.12 + noise() * 0.2);
      for (const e of [9, 15]) for (let i = 0; i < 26; i++) streak((e + (noise() - 0.5) * 1.3) * W / N, Y_(7.5 - noise() * 2), 3 + noise() * 9, 90 + noise() * 120, '30,40,26', 0.2 + noise() * 0.25);
      for (let x = 0; x < W; x += 3) {
        const h = 1.1 + noise() * 0.9 + Math.sin(x * 0.03) * 0.35;
        const g = q.createLinearGradient(0, Y_(h + 1), 0, Y_(0.2));
        g.addColorStop(0, 'rgba(78,92,48,0)'); g.addColorStop(0.45, 'rgba(70,88,42,.6)'); g.addColorStop(1, 'rgba(28,38,24,.85)');
        q.fillStyle = g; q.fillRect(x, Y_(h + 1), 3, Y_(-2) - Y_(h + 1));
      }
      q.fillStyle = 'rgba(40,38,30,.38)';
      for (let i = 0; i <= N; i++) q.fillRect(i * W / N - 1, 0, 2, Hh);
      for (let k = 1; k < 9; k++) {
        const y = Y_(-2 + k * 1.22);
        q.fillStyle = 'rgba(40,38,30,.22)'; q.fillRect(0, y, W, 1.5);
        q.fillStyle = 'rgba(255,255,240,.14)'; q.fillRect(0, y + 1.5, W, 1.5);
      }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      return t;
    })();
    for (let i = 0; i < N * 7; i++) rnd();
    const facePos = [], faceUV = [];
    const face = (t0, t1, o0, o1, y0, y1) => {
      const c = [[t0, o0, y0], [t1, o0, y0], [t1, o1, y1], [t0, o1, y1]];
      for (const k of [0, 1, 2, 0, 2, 3]) { const [t, o, y] = c[k]; facePos.push(...P(t, o, y)); faceUV.push(t, (y + 2) / 11); }
    };
    for (let i = 0; i < N; i++) {
      const t0 = i / N, t1 = (i + 1) / N, top = spill(i) ? 6.55 : 9;
      const prof = y => 2 + 3.6 * Math.pow(1 - Math.max(0, y) / 9, 1.6);
      for (let k = 0; k < 7; k++) { const y0 = -2 + (top + 2) * k / 7, y1 = -2 + (top + 2) * (k + 1) / 7; face(t0, t1, prof(y0), prof(y1), y0, y1); }
      face(t1, t0, -1.6, -1.6, -2, top);
      quad(P(t0, -1.6, top), P(t0, prof(top), top), P(t1, prof(top), top), P(t1, -1.6, top), spill(i) ? 0x7d8578 : 0xaaa69a);
      for (const [t, edge] of [[t0, i === 9 || i === 0], [t1, i === 14 || i === N - 1]]) {
        if (edge) {
          quad(P(t, -1.6, -2), P(t, 5.6, -2), P(t, prof(9), 9), P(t, -1.6, 9), 0x99958a);
          quad(P(t, prof(9), 9), P(t, 5.6, -2), P(t, -1.6, -2), P(t, -1.6, 9), 0x99958a);
        }
      }
      const tm = (t0 + t1) / 2, [mx, mz, nx, nz] = damAt(tm), ry = Math.atan2(nx, nz);
      const len = Math.hypot(...[0, 1].map(j => damAt(t1)[j] - damAt(t0)[j])) + 0.25;
      box(len, 0.5, 5.4, 0xaaa597, mx + nx * 0.4, 9.1, mz + nz * 0.4, ry);
      for (const o of [-2.2, 3]) {
        box(len, 0.45, 0.3, 0xd9d5c8, mx + nx * o, 9.6, mz + nz * o, ry);
        box(len, 0.1, 0.1, 0x39424a, mx + nx * o, 10.6, mz + nz * o, ry);
        const [px, pz] = damAt(t0, o);
        box(0.12, 0.7, 0.12, 0x39424a, px, 10, pz);
      }
      props.push({ x: mx + nx * 1.5, z: mz + nz * 1.5, w: len, d: 7, ry });
      taken.push([mx + nx * 2, mz + nz * 2, 5]);
    }
    for (const i of [9, 11, 13, 15]) {
      const [x, z, nx, nz] = damAt(i / N), ry = Math.atan2(nx, nz);
      box(1.3, 11.2, 6.4, 0xaca89b, x + nx * 1.4, -2, z + nz * 1.4, ry);
      cyl(0.65, 0.65, 11.2, 0xaca89b, x + nx * 4.6, -2, z + nz * 4.6, 10);
      cyl(0.7, 0.7, 0.25, 0x8f8b80, x + nx * 4.6, 9.2, z + nz * 4.6, 10);
      box(1.6, 2.4, 3, 0x8d8a7e, x + nx * 5, -2, z + nz * 5, ry);
      box(1.34, 1.6, 6.45, 0x4f5a3c, x + nx * 1.4, -0.2, z + nz * 1.4, ry);
      box(0.9, 0.8, 1.2, 0x55636b, x + nx * 3.9, 9.2, z + nz * 3.9, ry);
    }
    for (const i of [9, 11, 13]) {
      const t = (i + 1) / N, [x, z, nx, nz] = damAt(t), ry = Math.atan2(nx, nz);
      const w = Math.hypot(...[0, 1].map(j => damAt((i + 2) / N)[j] - damAt(i / N)[j])) - 1.3, tx = nz, tz = -nx;
      [[0.5, 7.35], [0.72, 7.75], [0.78, 8.15], [0.66, 8.55]].forEach(([o, y]) => {
        box(w, 0.42, 0.22, 0x7d3b29, x + nx * o, y, z + nz * o, ry);
        box(w, 0.08, 0.34, 0x4a2318, x + nx * o, y, z + nz * o, ry);
      });
      for (const e of [-0.32, 0.32]) {
        const gx = x + tx * w * e, gz = z + tz * w * e;
        box(0.14, 1.7, 0.2, 0x4a2318, gx + nx * 0.88, 7.35, gz + nz * 0.88, ry);
        box(0.06, 0.6, 0.06, 0x2b3035, gx + nx * 0.9, 8.55, gz + nz * 0.9, ry);
      }
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute(facePos, 3));
    fg.setAttribute('uv', new THREE.Float32BufferAttribute(faceUV, 2));
    fg.computeVertexNormals();
    const fm = new THREE.Mesh(fg, new THREE.MeshLambertMaterial({ map: skin, side: THREE.DoubleSide }));
    fm.castShadow = fm.receiveShadow = true;
    scene.add(fm);
    for (let i = 2; i < N; i += 4) {
      const [x, z] = damAt(i / N, 3);
      cyl(0.09, 0.11, 2.6, 0x2e3438, x, 9.6, z, 6);
      put(new THREE.SphereGeometry(0.32, 8, 6), 0xfff0c0, x, 12.4, z, 0, glass);
    }
    {
      const [x, z, nx, nz] = damAt(0.8, -8), ry = Math.atan2(nx, nz);
      cyl(2.2, 2.5, 13, 0xb6b2a6, x, -2, z, 14);
      cyl(2.6, 2.6, 0.5, 0x8f8b80, x, 11, z, 14);
      put(new THREE.ConeGeometry(2.7, 1.8, 14), 0x5b6a72, x, 12.4, z);
      for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; box(0.5, 0.9, 0.14, 0x39424a, x + Math.sin(a) * 2.22, 9.4, z + Math.cos(a) * 2.22, a, glass); }
      const [dx, dz] = damAt(0.8, -1.5);
      box(1.4, 0.3, Math.hypot(dx - x, dz - z), 0x8f8b80, (x + dx) / 2, 9.3, (z + dz) / 2, ry);
      claim(x, z, 5, 5, 0, 'site');
    }
  }

  { /* monastery */
    const x = X(180), z = Z(440);
    for (let i = 0; i < 22; i++) {
      const a = i / 22 * 6.283, b = (i + 1) / 22 * 6.283;
      if (i !== 5 && i !== 6) wall([x + Math.cos(a) * 15.5, z + Math.sin(a) * 14], [x + Math.cos(b) * 15.5, z + Math.sin(b) * 14], 2, 0.9, 0xcdbb95, true);
    }
    cyl(1.2, 1.2, 1, 0xb9ae95, x + 1, H(x + 1, z + 1), z + 1, 10);
    hip(2.8, 2.8, 1, 0xb4543a, x + 1, H(x + 1, z + 1) + 2.6, z + 1);
    for (const k of [-1, 1]) box(0.18, 2.6, 0.18, 0x6b4a34, x + 1 + k, H(x + 1, z + 1), z + 1);
    for (let i = 0; i < 9; i++) {
      const a = 0.2 + i * 0.36, px = x + Math.cos(a) * 12.5, pz = z + Math.sin(a) * 11, y = H(px, pz);
      put(new THREE.ConeGeometry(0.7, 4.6, 7), 0x2e4a2c, px, y + 2.3, pz);
    }
    for (let k = 0; k < 4; k++) {
      const y = H(x + 7, z - 9) + 3 + k * 3;
      for (const sd of [-1, 1]) box(1, 1.5, 0.2, 0x3a2a1e, x + 7, y, z - 9 + sd * 2.05, 0, glass);
    }
  }
  { /* castle */
    const x = X(1305), z = Z(815);
    for (let i = 0; i < 20; i++) {
      const a = i / 20 * 6.283, b = (i + 1) / 20 * 6.283;
      if (i !== 5 && i !== 11) wall([x + Math.cos(a) * 12.5, z + Math.sin(a) * 10.5], [x + Math.cos(b) * 12.5, z + Math.sin(b) * 10.5], 1.2 + rnd() * 2.6, 1, 0x8f8774, true);
    }
    for (const k of [-2.4, 2.4]) cyl(1.5, 1.7, 6, 0xa59b86, x + k, H(x + k, z + 10.5) - 0.8, z + 10.5, 8);
    box(4.8, 1.2, 1.6, 0xa59b86, x, H(x, z + 10.5) + 3.6, z + 10.5);
    for (let i = 0; i < 70; i++) {
      const a = rnd() * 6.283, r = 4 + rnd() * 11, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      put(new THREE.DodecahedronGeometry(0.25 + rnd() * 0.6), 0x8f8774, px, H(px, pz) + 0.1, pz, rnd() * 6);
    }
    const y = H(x - 9, z - 3) + 10;
    cyl(0.08, 0.08, 4, 0x4a3a2a, x - 9, y, z - 3, 5);
    box(2.2, 1.2, 0.08, 0xb23a32, x - 7.9, y + 2.7, z - 3);
  }
  { /* radio station */
    const x = X(215), z = Z(148), y = H(x, z) + 0.45;
    for (const k of [-1, 1]) box(0.5, 0.06, 3.6, 0xf2f2ee, x + k * 1.2, y, z);
    box(2.4, 0.06, 0.5, 0xf2f2ee, x, y, z);
    const dx = X(262), dz = Z(128), dy = H(dx, dz);
    cyl(0.25, 0.35, 2.4, 0x8a8f94, dx, dy, dz, 8);
    put(new THREE.SphereGeometry(2, 14, 6, 0, 6.3, 0, 0.9).rotateX(2.3), 0xe9ecee, dx, dy + 4, dz);
    fence(X(212), Z(120), 17, 12, 0x9aa0a4);
    const mx = X(206), mz = Z(95), my = H(mx, mz);
    for (const [a, b] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) for (let i = 0; i < 10; i++) box(0.14, 0.14, 0.14, 0x555555, mx + a * (1 - i / 10), my + i * 1.6, mz + b * (1 - i / 10));
  }
  { /* industry pipes, forklifts, floodlights */
    const pipe = (a, b, h, col) => {
      const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
      box(0.5, 0.5, L, col, (a[0] + b[0]) / 2, h, (a[1] + b[1]) / 2, Math.atan2(dx, dz));
      for (let i = 0; i <= L; i += 4) box(0.25, h - 1.9, 0.25, 0x55585c, a[0] + dx * i / L, 1.9, a[1] + dz * i / L);
    };
    pipe(pts('1048,372')[0], pts('1188,372')[0], 5.5, 0xb5763a);
    pipe(pts('1048,385')[0], pts('1188,385')[0], 4.6, 0x6f8a95);
    pipe(pts('1255,325')[0], pts('1255,372')[0], 4, 0xb5763a);
    for (const [a, b] of [[1090, 520], [1145, 575], [1290, 520], [1350, 420]]) {
      const t = place(X(a) + 1.5, Z(b), 6, 3, 0, {}, 20);
      if (!t) continue;
      claim(t.x, t.z, 6, 3, 0, 'forklift');
      const x = t.x - 1.8, z = t.z;
      box(1.3, 1, 2, 0xe0a920, x, 1.9, z);
      box(1.1, 1, 0.9, 0x2e3438, x, 2.9, z - 0.3);
      box(0.15, 2.4, 0.15, 0x333333, x - 0.4, 1.9, z + 1.1);
      box(0.15, 2.4, 0.15, 0x333333, x + 0.4, 1.9, z + 1.1);
      for (let i = 0; i < 4; i++) box(1.2, 0.9, 1.2, 0xa8834f, x + 2.5 + (i % 2) * 1.4, 1.9 + Math.floor(i / 2) * 0.95, z);
    }
    for (const [a, b] of [[1005, 330], [1180, 615], [1360, 320], [1370, 590]]) {
      const t = place(X(a), Z(b), 1.8, 0.6, 0, {}, 14);
      if (!t) continue;
      claim(t.x, t.z, 1.8, 0.6, 0, 'light');
      const x = t.x, z = t.z;
      cyl(0.18, 0.25, 9, 0x55585c, x, 1.9, z, 6);
      box(1.8, 0.8, 0.5, 0xfff2c4, x, 10.9, z, 0, glass);
    }
  }

  function streetAngle(x, z) {
    let m = 1e9, r = 0;
    for (const l of roadSrc.slice(0, PAVED)) for (let i = 1; i < l.length; i++) {
      const d = segDist(x, z, [l[i - 1], l[i]]);
      if (d < m) { m = d; r = Math.atan2(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); }
    }
    return r;
  }

  { const t = place(X(565), Z(335), 9, 9, 0, { street: 3.2 }); if (t) building(t.x, t.z, 9, 9, 19, 0xd9d6cc, 0x8a8a86, 0, true); }
  for (let a = 398; a < 890; a += 17) for (let b = 250; b < 660; b += 17) {
    const x = X(a + rnd() * 5), z = Z(b + rnd() * 5), w = 4.2 + rnd() * 2, d = 4.2 + rnd() * 2;
    let ry = streetAngle(x, z) + Math.PI / 2;
    {
      const off = q => Math.min(...roadSrc.slice(0, PAVED).map(l => segDist(x + Math.sin(q) * d, z + Math.cos(q) * d, l)));
      if (off(ry + Math.PI) < off(ry)) ry += Math.PI;
    }
    if (H(x, z) > 2.2 || fault({ x, z, w: w + 0.6, d: d + 1.6, ry }, { street: 3.1, gap: 0.3 }) || (x > X(650) && x < X(805) && z > Z(335) && z < Z(462))) continue;
    const th = 5 + rnd() * 6, flat = rnd() < 0.45;
    building(x, z, w, d, th, pick([0xd9b98c, 0xb7745a, 0xe6dcc2, 0x8fa5a0, 0xd6a079, 0xc9a15f]), pick([0xb4543a, 0x6f7378, 0x9a958c, 0xa4483a]), ry, flat);
    shop(x, z, w, d, th, ry);
    detail(x, z, w, d, th, ry, flat);
    dress(x, z, w, d, th, ry);
  }

  for (let a = 40; a < 390; a += 34) for (let b = 585; b < 870; b += 33) {
    const x = X(a + rnd() * 8), z = Z(b + rnd() * 8);
    if (fault({ x, z, w: 5.4, d: 5.4, ry: 0 }, { street: 3.2, track: 1.8, gap: 0.8 })) continue;
    building(x, z, 4 + rnd(), 4.5, 2.6 + rnd() * 0.8, pick([0xf0e6d2, 0xe2cfb0, 0xd5dcdc, 0xf3efe6]), pick([0xa4483a, 0x5c5f66, 0x8a5140]), rnd() < 0.5 ? 0 : 1.57);
    doors.push({ x, z: z + 2.9, ry: 0 });
    {
      const y = H(x, z);
      box(1, 1.5, 0.2, 0x5a3a28, x, y - 0.1, z + 2.45);
      box(0.5, 1.6, 0.5, 0x8c4a38, x + 1.2, y + 3, z - 0.8);
      if (chimneySpots.length < 22) chimneySpots.push([x + 1.2, y + 4.7, z - 0.8]);
      for (let i = -3.4; i <= 3.4; i += 0.7) for (const k of [-3.9, 3.9]) if (!nearRoad(x + i, z + k, 3.1)) box(0.12, 0.6, 0.12, 0xf4f1e8, x + i, y, z + k);
    }
    if (rnd() < 0.3 && !nearRoad(x + 4, z + 2, 3.6) && !fault({ x: x + 4, z: z + 2, w: 2.6, d: 1.8, ry: 0 }, { gap: 0 })) {
      box(2.6, 0.25, 1.8, 0xf0ece0, x + 4, H(x, z) - 0.1, z + 2);
      box(2.2, 0.3, 1.4, 0x49bcd8, x + 4, H(x, z) - 0.08, z + 2);
    }
  }

  const farm = (a, b, w, d, h, wall_, roof, flat) => {
    const t = place(X(a), Z(b), w + 1, d + 1, 0, { street: 3.2, track: 1.8, slope: 1, gap: 0.8 }, 40);
    if (t) { building(t.x, t.z, w, d, h, wall_, roof, 0, flat); }
  };
  for (const [a, b, w, d] of fields) {
    const x = X(a), z = Z(b);
    for (let i = 0; i < 3; i++) {
      const px = x + (i - 1) * w * 0.27, pz = z + (rnd() - 0.5) * d * 0.6;
      box(1.6, 1.1, 1.3, 0xdcc374, px, H(px, pz) - 0.05, pz, rnd() * 3);
    }
    taken.push([x, z, Math.min(w, d) * 0.5]);
  }
  farm(915, 102, 10, 7, 4, 0xa23b2e, 0x6d2a24);
  {
    const t = place(X(855), Z(75), 4, 4, 0, { gap: 0.8 }, 40);
    if (t) { claim(t.x, t.z, 4, 4, 0, 'silo'); cyl(2, 2, 11, 0xc5c8ca, t.x, 1.8, t.z); }
  }
  farm(770, 140, 9, 6, 3, 0xddd5c0, 0x8c8982, true);
  for (const [a, b, w, d] of [[660, 848, 9, 5], [630, 840, 4, 5], [625, 895, 11, 8], [680, 925, 10, 5], [735, 853, 7, 4], [745, 150, 6, 4], [830, 65, 5, 4]]) {
    farm(a, b, w, d, 3.2, 0xbdb49c, a === 625 ? 0x55704c : 0x77736a, a !== 625);
  }

  /* industry district: drawn with no throws of the shared dice */
  const lampGlow = [];
  {
    const DK = 0x3a3f45, WH = 0xe9e5da, WOOD = 0xa97c4c;
    const roofG = (w, d, h, c, x, y, z, alongZ) => {
      const sh = new THREE.Shape(), sp = alongZ ? w : d, len = alongZ ? d : w;
      sh.moveTo(-sp / 2 - 0.35, 0); sh.lineTo(sp / 2 + 0.35, 0); sh.lineTo(0, h); sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: len + 0.5, bevelEnabled: false });
      g.translate(0, 0, -(len + 0.5) / 2);
      put(g, c, x, y, z, alongZ ? 0 : Math.PI / 2);
    };
    const hall = (x, z, w, d, h, wall_, roof, rise = 1.6) => {
      const y = H(x, z);
      box(w, h + 0.6, d, wall_, x, y - 0.6, z);
      if (rise) roofG(w, d, rise, roof, x, y + h, z);
      else box(w + 0.3, 0.3, d + 0.3, roof, x, y + h, z);
      for (let fy = 1.1; fy < h - 0.9; fy += 1.7) {
        for (let u = -w / 2 + 1.1; u <= w / 2 - 1; u += 1.7) for (const k of [-1, 1]) box(0.8, 0.9, 0.1, 0xf6e2a8, x + u, y + fy, z + k * (d / 2 + 0.04), 0, glass);
        for (let v = -d / 2 + 1.1; v <= d / 2 - 1; v += 1.8) for (const k of [-1, 1]) box(0.1, 0.9, 0.8, 0xf6e2a8, x + k * (w / 2 + 0.04), y + fy, z + v, 0, glass);
      }
      box(1.5, 2, 0.16, DK, x, y, z + d / 2 + 0.08);
    };
    const name = (text, x, y, z, w, ink = '#f4efe0', bg = '#23443b') => {
      const t = brush(512, 96, (q, W, Ht) => {
        q.fillStyle = bg; q.fillRect(0, 0, W, Ht); q.strokeStyle = ink; q.lineWidth = 5; q.strokeRect(5, 5, W - 10, Ht - 10);
        q.fillStyle = ink; q.font = 'bold 52px sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(text, W / 2, Ht / 2 + 3, W - 30);
      }, false);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 96 / 512), new THREE.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.22 }));
      m.position.set(x, y, z);
      scene.add(m);
    };
    const site = (a, b, w, d, reach = 22) => {
      for (const k of [1, 0.85, 0.72]) {
        const t = place(X(a), Z(b), w * k, d * k, 0, { street: 2.7, track: 1.4, slope: 1.3, gap: 0.5 }, reach);
        if (t) { claim(t.x, t.z, t.w, t.d, 0, 'works'); taken.push([t.x, t.z, Math.max(t.w, t.d) * 0.72]); return t; }
      }
      return null;
    };
    const silo = (x, z, r, h, c = 0xc9ccce) => {
      const y = H(x, z);
      cyl(r, r, h, c, x, y, z, 14);
      put(new THREE.ConeGeometry(r + 0.1, r * 0.8, 14), 0x8b9095, x, y + h + r * 0.4, z);
      box(0.12, h, 0.3, DK, x, y, z + r);
    };
    const stack = (x, z, h, c = 0xa5503c) => {
      const y = H(x, z);
      cyl(0.38, 0.55, h, c, x, y, z, 9);
      cyl(0.46, 0.46, 0.35, DK, x, y + h, z, 9);
      chimneySpots.push([x, y + h + 0.5, z]);
    };
    let t;
    if ((t = site(1045, 462, 11, 8))) {
      const { x, z, w, d } = t, y = H(x, z);
      hall(x, z, w, d - 1, 4.6, WH, 0x3f7a4a, 1.7);
      for (let i = -w / 2 + 1.5; i < w / 2 - 1; i += 2.4) box(0.8, 0.6, 1, 0x8b9095, x + i, y + 6, z);
      for (let i = -3; i <= 3; i += 1.2) box(0.7, 0.5, 0.5, 0x6b8a3a, x + i, y, z + d / 2 - 0.1);
      name('VALLEY TEA', x, y + 3.6, z + (d - 1) / 2 + 0.14, 5);
    }
    if ((t = site(1095, 462, 10, 8))) {
      const { x, z, w, d } = t, y = H(x, z);
      hall(x - w * 0.18, z, w * 0.6, d - 1, 4, 0xd9c39a, 0x8a4a36, 1.8);
      for (const k of [-1.5, 1.5]) silo(x + w * 0.33, z + k, 1.3, 7);
      for (let i = 0; i < 5; i++) box(0.8, 0.45, 0.55, 0xe8ddb8, x - w * 0.4 + i * 0.95, y, z + d / 2 - 0.2);
      name('RICE MILL', x - w * 0.18, y + 3, z + (d - 1) / 2 + 0.14, 4.2, '#fff6d8', '#7a3b2a');
    }
    if ((t = site(1045, 508, 11, 8))) {
      const { x, z, w, d } = t, y = H(x, z);
      hall(x - w * 0.14, z, w * 0.68, d - 1.5, 3.6, 0xf2f4f4, 0x3f6296, 0);
      for (const k of [-1.6, 1.4]) {
        cyl(1.1, 1.1, 3.2, 0xc7ced4, x + w * 0.36, y, z + k, 14);
        put(new THREE.SphereGeometry(1.1, 12, 6), 0xc7ced4, x + w * 0.36, y + 3.2, z + k);
      }
      for (let i = 0; i < 5; i++) cyl(0.24, 0.28, 0.7, 0xaab2b8, x - 3 + i * 0.62, y, z + d / 2 - 0.3, 8);
      name('HILL DAIRY', x - w * 0.14, y + 2.9, z + (d - 1.5) / 2 + 0.14, 4.6, '#1f3f6d', '#f2f4f4');
    }
    if ((t = site(1095, 508, 9, 8))) {
      const { x, z, w, d } = t, y = H(x, z);
      hall(x, z, w - 0.5, d - 1.6, 3.4, 0xb4674c, 0x4a4f57, 1.5);
      stack(x + w / 2 - 1.3, z - d / 2 + 1.6, 7);
      for (let i = 0; i < 8; i++) box(w / 8, 0.12, 1.1, i % 2 ? 0xf4efe2 : 0xc8563f, x - w / 2 + w / 16 + i * w / 8, y + 2.35, z + (d - 1.6) / 2 + 0.5);
      name('BAKERY', x, y + 2.9, z + (d - 1.6) / 2 + 0.14, 3.6, '#fff6d8', '#6d2a24');
    }
    const logs = (x, z, rows, len) => {
      const y = H(x, z);
      for (let r = 0; r < rows; r++) for (let i = 0; i < rows - r; i++) {
        const g = new THREE.CylinderGeometry(0.34, 0.34, len, 8).rotateX(Math.PI / 2), px = x + (i - (rows - r - 1) / 2) * 0.7;
        put(g, (i + r) % 2 ? 0x7a5434 : 0x8a6240, px, y + 0.34 + r * 0.6, z);
        for (const k of [-1, 1]) put(new THREE.CircleGeometry(0.29, 8).rotateY(k < 0 ? Math.PI : 0), 0xd8b57e, px, y + 0.34 + r * 0.6, z + k * (len / 2 + 0.01));
      }
    };
    {
      const { x0, x1, z0, z1 } = YARD;
      box(x1 - x0, 0.04, z1 - z0, 0xa47c4e, (x0 + x1) / 2, 1.9, (z0 + z1) / 2);
      const rail_ = (ax, az, bx, bz) => {
        const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 2.4), ry = Math.atan2(bx - ax, bz - az);
        for (let k = 0; k <= n; k++) box(0.18, 1.1, 0.18, 0x6b4a34, ax + (bx - ax) * k / n, 1.9, az + (bz - az) * k / n);
        for (const h of [0.5, 0.9]) box(0.08, 0.12, L, 0x8a6240, (ax + bx) / 2, 1.9 + h, (az + bz) / 2, ry);
      };
      rail_(x0, z0, x1, z0); rail_(x0, z1, x1, z1); rail_(x0, z0, x0, z1); rail_(x1, z0, x1, 38.2); rail_(x1, 42.4, x1, z1);
      for (const i of [x0, x1]) for (const k of [z0, z1]) taken.push([i, k, 4]);
      for (let i = x0; i < x1; i += 6) for (let k = z0; k < z1; k += 6) taken.push([i + 3, k + 3, 4.5]);
      for (const k of [38.2, 42.4]) box(0.35, 4, 0.35, 0x5a3a22, x1, 1.9, k);
      name('TIMBER YARD', x1 + 0.22, 5.6, 40.3, 4.6, '#fff6d8', '#5a3a22');
      scene.children.at(-1).rotation.y = Math.PI / 2;
      box(0.3, 0.95, 4.6, 0x5a3a22, x1, 5.13, 40.3);
    }
    {
      const x = 68, z = 36.5, w = 10, d = 7, y = H(x, z);
      for (const i of [-w / 2 + 0.3, 0, w / 2 - 0.3]) for (const k of [-d / 2 + 0.6, d / 2 - 1.6]) box(0.3, 3.2, 0.3, 0x6b4a34, x + i, y, z + k);
      roofG(w, d - 1.4, 1.6, 0x8a5a3c, x, y + 3.2, z - 0.5);
      box(3.6, 0.7, 1, DK, x, y, z - 0.5);
      put(new THREE.CylinderGeometry(0.75, 0.75, 0.08, 16).rotateX(Math.PI / 2), 0xd5d9dc, x + 0.6, y + 1, z - 0.5);
      box(5, 0.45, 0.45, 0x8a6240, x - 1.4, y + 0.75, z - 0.5);
      name('SAWMILL', x, y + 2.75, z + d / 2 - 1.35, 3.4, '#fff6d8', '#5a3a22');
    }
    { const x = 65.5, z = 47, d = 7; logs(x - 1.4, z, 4, d - 1.4); logs(x + 1.9, z, 3, d - 2); }
    {
      const x = 76.5, z = 47, y = H(x, z);
      for (const [i, k, n] of [[-1.6, -1.4, 5], [1.4, -1.2, 3], [-1.4, 1.5, 2], [1.5, 1.4, 4]]) {
        for (let j = 0; j < n; j++) {
          box(2.4, 0.16, 1.9, j % 2 ? 0xd2a86c : 0xc4975c, x + i, y + j * 0.26, z + k);
          box(0.14, 0.1, 1.9, 0x6b4a34, x + i - 0.8, y + j * 0.26 + 0.16, z + k);
        }
      }
    }
    {
      const x = 70, z = 54.5, w = 10, d = 7, y = H(x, z);
      hall(x, z, w - 1, d - 1.4, 3.8, WOOD, 0x55704c, 1.8);
      for (let i = 0; i < 3; i++) {
        box(0.9, 0.5, 0.9, 0x8a5a34, x + w / 2 - 1.2 - i * 1.2, y + 0.1, z + d / 2 - 0.2);
        box(0.9, 0.7, 0.14, 0x8a5a34, x + w / 2 - 1.2 - i * 1.2, y + 0.6, z + d / 2 - 0.6);
      }
      name('FURNITURE', x, y + 3.1, z + (d - 1.4) / 2 + 0.14, 4.2, '#fff6d8', '#5a3a22');
    }
    box(HUB.x1 - HUB.x0, 0.04, HUB.z1 - HUB.z0, 0xc4bba6, (HUB.x0 + HUB.x1) / 2, 1.9, (HUB.z0 + HUB.z1) / 2);
    for (const i of [126, 137.5, 149.5]) for (const k of [29.5, 38, 46.5]) taken.push([i, k, 8]);
    const bench = (x, z) => {
      const y = H(x, z);
      box(1.6, 0.14, 0.7, WOOD, x, y + 0.7, z);
      for (const k of [-0.6, 0.6]) box(1.6, 0.12, 0.3, WOOD, x, y + 0.45, z + k);
      for (const i of [-0.6, 0.6]) box(0.12, 0.7, 0.9, DK, x + i, y, z);
    };
    {
      const x = 130.5, z = 32.5, w = 9, d = 8, y = H(x, z);
      hall(x, z - 1.4, w - 1, d - 3.4, 3.2, 0xe6cfa0, 0xa4483a, 1.5);
      for (const i of [-2.4, 2.4]) bench(x + i, z + d / 2 - 1.1);
      name('CANTEEN', x, y + 2.75, z - 1.4 + (d - 3.4) / 2 + 0.14, 3.6, '#fff6d8', '#8a3a2a');
    }
    {
      const x = 144.5, z = 32, w = 9, d = 7, y = H(x, z), f = z + (d - 1.4) / 2;
      hall(x, z, w - 1, d - 1.4, 3.6, WH, 0x8c9298, 0);
      name('CLINIC', x - 0.9, y + 2.9, f + 0.14, 3, '#1f5c43', '#f4f6f4');
      box(0.28, 1, 0.12, 0xc8322a, x + 1.9, y + 2.4, f + 0.1);
      box(1, 0.28, 0.12, 0xc8322a, x + 1.9, y + 2.76, f + 0.1);
    }
    {
      const x = 130.5, z = 43, w = 10, d = 7, y = H(x, z);
      hall(x, z, w - 1, d - 1.4, 5, 0xc9a15f, 0x4a5c6a, 1.6);
      name('TRAINING CENTRE', x, y + 4.2, z + (d - 1.4) / 2 + 0.14, 5.6, '#f4efe0', '#2d4a73');
    }
    {
      const x = 144.5, z = 43, w = 10, d = 6.6, y = H(x, z), f = z + (d - 1.6) / 2;
      hall(x, z, w - 0.6, d - 1.6, 3, 0x8fa5a0, 0x5c5f66, 0);
      const u = (w - 0.6) / 3;
      for (let i = 0; i < 3; i++) {
        const c = [0xd0463b, 0xe8a830, 0x2f8f7f][i];
        box(u - 0.3, 0.14, 1, c, x - u + i * u, y + 2.2, f + 0.5);
        box(1.2, 1, 0.1, 0xf6e2a8, x - u + i * u + 0.6, y + 0.8, f + 0.06, 0, glass);
      }
      name('WORKERS SHOPS', x, y + 2.78, f + 0.14, 4.8);
    }
    ribbon(pts('1102,691 1080,703 1044,704'), 3.6, 0x55585c, 0.14);
    ribbon(pts('1200,628 1202,660 1204,688 1226,694'), 3.8, 0x55585c, 0.14);
    for (const k of [-2.6, 2.6]) box(0.35, 4, 0.35, DK, HUB.x0 + 0.3, 1.9, Z(694) + k);
    box(0.3, 0.95, 5.6, 0x2d4a73, HUB.x0 + 0.3, 5.13, Z(694));
    name('WORKERS\u2019 HUB', HUB.x0 + 0.1, 5.6, Z(694), 4.6, '#f4efe0', '#2d4a73');
    scene.children.at(-1).rotation.y = -Math.PI / 2;

    {
      const Y = 1.9;
      const tube = (a, b, r, c) => {
        const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), D = B.clone().sub(A);
        const g = new THREE.CylinderGeometry(r, r, D.length(), 10);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize()));
        const m = A.add(B).multiplyScalar(0.5);
        put(g, c, m.x, m.y, m.z);
      };
      const fire = new THREE.MeshBasicMaterial({ color: 0xff8a2a });
      const roller = (x, z, n, w) => {
        for (let i = 0; i < n; i++) {
          const u = x + (i - (n - 1) / 2) * w / n;
          box(2.2, 2.6, 0.14, 0x4a4f55, u, Y, z);
          for (let k = 0.35; k < 2.6; k += 0.45) box(2.2, 0.06, 0.18, 0x777d84, u, Y + k, z);
        }
      };
      let shed = 0;
      for (const { a, x, z, w, d, h } of heavy) {
        const front = z + d / 2;
        if (a === 1250) {
          const bw = w * 0.62, bx = x - (w - bw) / 2, bh = h * 0.85;
          box(bw, bh, d, 0x7a5446, bx, Y, z);
          for (let i = -d / 2; i < d / 2 - 0.1; i += d / 4) roofG(bw, d / 4 - 0.5, 1.8, 0x3f4650, bx, Y + bh, z + i + d / 8, false);
          for (let u = -bw / 2 + 1.6; u < bw / 2 - 1; u += 2.6) {
            box(0.3, bh, 0.2, 0x5a3a30, bx + u - 1.3, Y, front + 0.05);
            box(1.4, 1.2, 0.1, 0xf6e2a8, bx + u, Y + bh - 2.2, front + 0.04, 0, glass);
          }
          const door = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.8), fire);
          door.position.set(bx, Y + 1.4, front + 0.09);
          scene.add(door);
          box(4.6, 0.3, 0.3, DK, bx, Y + 2.8, front + 0.1);
          const fx = x + w * 0.32, fz = z - d * 0.18;
          cyl(3, 3.4, 5, 0x5d626a, fx, Y, fz, 16);
          cyl(2.2, 3, 7, 0x8a4b38, fx, Y + 5, fz, 16);
          cyl(1.2, 2.2, 3, 0x5d626a, fx, Y + 12, fz, 16);
          for (const yy of [5, 8.5, 12]) cyl(3.2, 3.2, 0.25, DK, fx, Y + yy, fz, 16);
          tube([fx, Y + 15, fz], [fx, Y + 17, fz], 0.5, DK);
          tube([fx, Y + 17, fz], [fx + 1, Y + 5, fz + d * 0.34], 0.45, 0x6b7077);
          for (const k of [-1.2, 1.4]) cyl(1.2, 1.2, 8, 0x9aa0a4, fx + k * 1.6, Y, fz + d * 0.36, 12);
          for (let i = 0; i < 8; i++) put(new THREE.TorusGeometry(0.6, 0.3, 8, 14), i % 3 ? 0x8d959c : 0xb06a45, x + w * 0.18 + (i % 4) * 1.7, Y + 0.9, front - 1.2 - Math.floor(i / 4) * 1.8, Math.PI / 2);
          name('VALLEY STEEL', bx, Y + 4.6, front + 0.2, 8, '#ffe9a8', '#3a2520');
        } else if (a === 1225) {
          const C = 0xcbc4b2, sx = x - w * 0.27;
          for (let i = 0; i < 4; i++) {
            const sz = z - d / 2 + 3 + i * 5.6;
            cyl(2.6, 2.6, 12, C, sx, Y, sz, 18);
            put(new THREE.ConeGeometry(2.7, 1.5, 18), 0x9a9486, sx, Y + 12.7, sz);
            cyl(2.66, 2.66, 0.5, 0xb5763a, sx, Y + 9, sz, 18);
          }
          box(1.2, 0.5, 19, 0x6b7077, sx, Y + 13.4, z - d / 2 + 11.4);
          const tx = x + w * 0.24, tz = z - d * 0.26;
          for (const i of [-2.2, 2.2]) for (const k of [-2.2, 2.2]) box(0.4, 18, 0.4, 0x6b7077, tx + i, Y, tz + k);
          for (let f = 1; f <= 4; f++) {
            box(5.2, 0.25, 5.2, 0x8b9095, tx, Y + f * 4.4, tz);
            cyl(1.3, 0.6, 2.4, C, tx + (f % 2 ? 0.8 : -0.8), Y + f * 4.4 - 3, tz, 12);
          }
          tube([x + w * 0.24, Y + 4.2, tz + 2], [x + w * 0.24, Y + 2.2, z + d * 0.22], 1.35, 0xa5563c);
          for (const k of [0.15, 0.55, 0.85]) {
            const kz = tz + 2 + (z + d * 0.22 - tz - 2) * k;
            box(2, 2.6 - k * 1.8, 1, 0x8b8a84, tx, Y, kz);
          }
          box(w * 0.5, 4.6, d * 0.24, C, x + w * 0.2, Y, z + d * 0.36);
          roofG(w * 0.5, d * 0.24, 1.4, 0x8a5a3c, x + w * 0.2, Y + 4.6, z + d * 0.36, false);
          tube([sx + 2, Y + 1, front - 2], [sx, Y + 13.4, z - d / 2 + 19], 0.45, 0x55585c);
          for (const [u, k, r] of [[1.5, 0.02, 2], [4.5, -0.12, 1.4]]) put(new THREE.ConeGeometry(r, r * 0.9, 12), 0xb8b09a, x + u, Y + r * 0.45, z + d * k);
          name('VALLEY CEMENT', x + w * 0.2, Y + 3.6, front - d * 0.02 + 0.2, 7, '#f4efe0', '#4a4f57');
        } else {
          const walls = [0xb4ada0, 0xa9604a, 0x6f8a76, 0x5f7b98, 0xc7a86a][shed % 5];
          const tops = [0x8d9aa4, 0x55606b, 0x9a4f3c, 0xc5cbd0, 0x4f6b52][shed % 5];
          const curved = shed % 2 === 0, wh = Math.min(h, 4.4);
          box(w, wh, d, walls, x, Y, z);
          if (curved) {
            const g = new THREE.CylinderGeometry(w / 2 + 0.15, w / 2 + 0.15, d + 0.3, 14, 1, false, -Math.PI / 2, Math.PI);
            g.rotateX(-Math.PI / 2);
            g.scale(1, Math.min(0.5, 2.6 / (w / 2)), 1);
            put(g, tops, x, Y + wh, z);
          } else roofG(w, d, 1.9, tops, x, Y + wh, z, true);
          roller(x, front + 0.05, w > 9 ? 3 : w > 5 ? 2 : 1, w);
          for (let v = -d / 2 + 2; v < d / 2 - 1; v += 3) for (const k of [-1, 1]) box(0.1, 0.8, 1.4, 0xf6e2a8, x + k * (w / 2 + 0.04), Y + 2.6, z + v, 0, glass);
          if (w > 6) name(['STORE 1', 'COLD STORE', 'STORE 2', 'PARTS', 'PACKING'][shed % 5], x, Y + 3.6, front + 0.2, Math.min(w * 0.6, 4.4), '#f4efe0', '#33383f');
          shed++;
        }
      }
    }
    {
      const y = 1.94, wheel = (x, z) => put(new THREE.CylinderGeometry(0.45, 0.45, 0.32, 10).rotateZ(Math.PI / 2), 0x17191c, x, y + 0.45, z);
      const lorry = (x, z, cab, load) => {
        box(1.9, 0.3, 5.6, DK, x, y + 0.45, z);
        box(2, 1.5, 1.5, cab, x, y + 0.75, z + 2.3);
        box(1.7, 0.6, 0.08, 0x20303c, x, y + 1.45, z + 3.06);
        box(2.05, 1.55, 3.8, load, x, y + 0.75, z - 0.7);
        for (const k of [2.3, -1.2, -2.3]) for (const i of [-0.9, 0.9]) wheel(x + i, z + k);
      };
      [[89, 0x9c2f27, 0xd9d6cc], [93, 0x2d4a73, 0xb4513a], [97, 0x3f7a4a, 0xd9d6cc], [101, 0xd9a520, 0x6f7f52]].forEach(([x, c, l]) => {
        lorry(x, 81, c, l);
        for (const i of [-1.9, 1.9]) box(0.14, 0.03, 7, 0xe8e4d4, x + i, y, 81);
      });
      const wx = 97, wz = 104.5;
      box(19, 4.2, 0.4, 0x9aa0a4, wx, 1.9, wz + 3);
      for (const i of [-9.4, -3.2, 3.2, 9.4]) box(0.5, 4.2, 6, 0x9aa0a4, wx + i, 1.9, wz);
      box(19.8, 0.35, 6.8, 0x6c3a30, wx, 6.1, wz - 0.1);
      lorry(wx - 6.2, wz - 0.2, 0xb4513a, 0x9a958c);
      box(2.4, 0.5, 1, 0xc8322a, wx, y, wz + 2);
      for (let i = 0; i < 4; i++) put(new THREE.TorusGeometry(0.42, 0.18, 6, 12).rotateX(Math.PI / 2), 0x17191c, wx + 7.5, y + 0.2 + i * 0.34, wz + 1);
      box(1.6, 0.9, 1.8, 0xe0a920, wx + 5, y, wz + 0.5);
      name('LORRY DEPOT  &  REPAIRS', wx, 5.55, wz - 3.55, 9, '#ffe9a8', '#23272c');
      scene.children.at(-1).rotation.y = Math.PI;
      hall(114.5, 103, 7, 6, 3.4, 0xd6c9ae, 0x4a5c6a, 1.4);
      box(5.5, 0.25, 3.2, 0xc8322a, 112, 5, 80.5);
      for (const i of [-2.4, 2.4]) box(0.2, 3.1, 0.2, DK, 112 + i, y, 80.5);
      for (const i of [-1, 1]) { box(0.6, 1.3, 0.45, 0xd8d4c6, 112 + i, y, 80.5); box(0.45, 0.3, 0.47, 0xc8322a, 112 + i, y + 0.85, 80.5); }
    }

    let q = 19;
    const die = () => (q = q * 48271 % 2147483647) / 2147483647, one = a => a[die() * a.length | 0];
    const north = (x, z) => x > X(985) && x < X(1385) && z > Z(322) && z < Z(625);
    const inside = (x, z) => north(x, z) || inEstate(x, z);
    const clear = (x, z, w, d) => !fault({ x, z, w, d, ry: 0 }, { street: 3.3, track: 1.6, slope: 0.7, gap: 0.35 });
    const take = (x, z, w, d) => { claim(x, z, w, d, 0, 'prop'); taken.push([x, z, Math.max(w, d) * 0.6]); };
    const Y = 1.9, flatBox = (x, z, w, d, c, y = 0.045) => box(w, 0.012, d, c, x, Y + y, z);
    const car = (x, z, c) => {
      box(1.5, 0.5, 2.9, c, x, Y + 0.3, z);
      box(1.38, 0.48, 1.45, 0x26323e, x, Y + 0.8, z - 0.2);
      box(1.42, 0.1, 1.2, c, x, Y + 1.28, z - 0.2);
      for (const i of [-0.72, 0.72]) for (const k of [-0.95, 0.95]) box(0.22, 0.46, 0.55, 0x15171a, x + i, Y + 0.04, z + k);
    };
    const worker = (x, z) => {
      box(0.34, 0.6, 0.24, 0x2c3a55, x, Y, z);
      box(0.46, 0.62, 0.3, one([0xf28a18, 0xd8e021]), x, Y + 0.6, z);
      put(new THREE.SphereGeometry(0.17, 7, 5), 0xb98a66, x, Y + 1.38, z);
      put(new THREE.SphereGeometry(0.2, 8, 4, 0, 6.3, 0, 1.7), one([0xf2c318, 0xf4f4ee]), x, Y + 1.44, z);
    };
    const pallets = (x, z) => {
      for (const [i, k] of [[-1.1, -1], [1, -1], [-1, 1], [1.1, 1.1]]) {
        const n = 1 + die() * 3 | 0;
        for (let j = 0; j < n; j++) {
          box(1.5, 0.14, 1.3, 0x8a6a42, x + i, Y + j * 0.72, z + k);
          box(1.35, 0.55, 1.15, one([0xb89566, 0xcfd3d6, 0x9db3c4, 0xc7a57a]), x + i, Y + 0.14 + j * 0.72, z + k);
        }
      }
    };
    const drums = (x, z) => {
      for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) if (die() < 0.85) cyl(0.38, 0.38, 1, one([0x2f6f9f, 0x2f6f9f, 0xb0412f, 0x55606b]), x - 1.35 + i * 0.9, Y, z - 0.9 + k * 0.9, 9);
    };
    const skip = (x, z) => {
      const c = one([0xc9741f, 0x3c6e4a, 0x8c2f2a]);
      box(3.4, 1.1, 2, c, x, Y, z);
      box(3.6, 0.16, 2.2, 0x33383f, x, Y + 1.1, z);
      for (let i = 0; i < 7; i++) put(new THREE.DodecahedronGeometry(0.3 + die() * 0.25), one([0x7a6a5a, 0x9a958c, 0x6b5340]), x - 1.2 + die() * 2.4, Y + 1.2, z - 0.5 + die());
    };
    const pile = (x, z, c) => {
      put(new THREE.ConeGeometry(2.1, 1.8, 13), c, x, Y + 0.9, z);
      put(new THREE.ConeGeometry(1.2, 1.1, 11), c, x + 1.3, Y + 0.55, z + 1);
    };
    const coils = (x, z) => {
      for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) {
        put(new THREE.TorusGeometry(0.5, 0.26, 8, 12), one([0x8d959c, 0x8d959c, 0xb06a45]), x - 1.4 + i * 1.4, Y + 0.75, z - 1.4 + k * 1.4, Math.PI / 2);
      }
    };
    const lorryAt = (x, z, cab, load) => {
      box(1.9, 0.3, 5.6, DK, x, Y + 0.45, z);
      box(2, 1.5, 1.5, cab, x, Y + 0.75, z + 2.3);
      box(1.7, 0.6, 0.08, 0x20303c, x, Y + 1.45, z + 3.06);
      box(2.05, 1.55, 3.8, load, x, Y + 0.75, z - 0.7);
      for (const k of [2.3, -1.2, -2.3]) for (const i of [-0.9, 0.9]) put(new THREE.CylinderGeometry(0.45, 0.45, 0.32, 10).rotateZ(Math.PI / 2), 0x17191c, x + i, Y + 0.45, z + k);
    };
    for (const { a, x, z, w, d, h } of heavy) {
      if (a === 1250 || a === 1225) continue;
      const wh = Math.min(h, 4.4), fz = z + d / 2 + 3.4;
      if (w > 4 && clear(x, fz, 2.4, 6)) {
        box(2.05, 1.55, 0.1, 0x1c1f22, x, Y + 0.75, fz - 2.66);
        lorryAt(x, fz, one([0x9c2f27, 0x2d4a73, 0x3f7a4a, 0xd9a520]), one([0xd9d6cc, 0xb4513a, 0x6f7f52]));
        take(x, fz, 2.4, 6);
      }
      for (let v = -d / 2 + 2; v < d / 2 - 1; v += 3.6) {
        cyl(0.35, 0.35, 0.5, 0x9aa0a4, x, Y + wh + (w > 9 ? 2.4 : 1.7), z + v, 9);
        cyl(0.55, 0.3, 0.3, 0x6b7077, x, Y + wh + (w > 9 ? 2.9 : 2.2), z + v, 9);
      }
    }
    for (const [px, pz, dx, dz] of [[1012, 626, 50, 35], [1128, 324, 30, 38]]) {
      const [x, z] = [X(px), Z(pz)], l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, ry = Math.atan2(ux, uz);
      for (const k of [-4, 4]) box(0.55, 5.6, 0.55, 0x2d3d4f, x - uz * k, Y, z + ux * k);
      box(8.6, 1.25, 0.3, 0x2d4a73, x, Y + 5.2, z, ry);
      for (const side of [-1, 1]) {
        name('VALLEY INDUSTRIAL ESTATE', x + ux * 0.18 * side, Y + 5.83, z + uz * 0.18 * side, 8, '#f4efe0', '#2d4a73');
        scene.children.at(-1).rotation.y = side > 0 ? ry : ry + Math.PI;
      }
    }
    {
      const pos = [], uv = [];
      for (let i = 1; i < estRing.length; i++) {
        const [ax, az] = estRing[i - 1], [bx, bz] = estRing[i], L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 2.4), ry = Math.atan2(bx - ax, bz - az);
        if (Math.abs(az - Z(625)) < 1 && Math.abs(bz - Z(625)) < 1) continue;
        for (let k = 0; k < n; k++) {
          const x0 = ax + (bx - ax) * k / n, z0 = az + (bz - az) * k / n, x1 = ax + (bx - ax) * (k + 1) / n, z1 = az + (bz - az) * (k + 1) / n;
          const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
          if (roadSrc.some((l, r) => r < PAVED && segDist(mx, mz, l) < 4.2)) continue;
          box(0.14, 2.2, 0.14, 0x59616a, x0, Y, z0);
          box(0.07, 0.09, L / n, 0x6b747d, mx, Y + 2.05, mz, ry);
          for (const [px, pz, py, u, v] of [[x0, z0, 0, 0, 0], [x1, z1, 0, 1, 0], [x1, z1, 2, 1, 1], [x0, z0, 0, 0, 0], [x1, z1, 2, 1, 1], [x0, z0, 2, 0, 1]]) {
            pos.push(px, Y + py, pz); uv.push(u * L / n / 2.4, v);
          }
        }
      }
      const t = brush(64, 64, c => {
        c.strokeStyle = '#aeb6bd'; c.lineWidth = 2;
        for (let i = -64; i < 128; i += 12) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 64, 64); c.moveTo(i + 64, 0); c.lineTo(i, 64); c.stroke(); }
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      scene.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: t, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide })));
    }
    {
      const done = [];
      for (let r = 0; r < PAVED; r++) {
        const l = roadSrc[r]; let next = 3, side = 1;
        for (let i = 1; i < l.length; i++) {
          const [ax, az] = l[i - 1], [bx, bz] = l[i], L = Math.hypot(bx - ax, bz - az) || 1;
          while (next < L) {
            const t = next / L, nx = -(bz - az) / L, nz = (bx - ax) / L;
            const x = ax + (bx - ax) * t + nx * 3.4 * side, z = az + (bz - az) * t + nz * 3.4 * side;
            next += 15; side = -side;
            if (!inside(x, z) || done.some(o => Math.hypot(o[0] - x, o[1] - z) < 9) || !clear(x, z, 0.5, 0.5) || roadSrc.some((m, k) => k < PAVED && segDist(x, z, m) < 3.1)) continue;
            done.push([x, z]); take(x, z, 0.6, 0.6);
            cyl(0.1, 0.15, 6, 0x50565d, x, Y, z, 6);
            box(0.1, 0.1, 1.5, 0x50565d, x - nx * side * -0.65, Y + 5.9, z - nz * side * -0.65, Math.atan2(nx, nz));
            const hx = x + nx * side * 1.3, hz = z + nz * side * 1.3;
            box(0.55, 0.22, 0.55, 0xfff2c4, hx, Y + 5.75, hz, 0, glass);
            lampGlow.push([hx, Y + 0.3, hz, 5.45]);
          }
          next -= L;
        }
      }
    }
    const works = (a, b, w, d, draw) => {
      for (const k of [1, 0.85, 0.72, 0.6]) {
        const t = place(X(a), Z(b), w * k, d * k, 0, { street: 3.3, track: 1.6, slope: 0.8, gap: 0.6 }, 18);
        if (t) { take(t.x, t.z, t.w, t.d); draw(t.x, t.z, t.w, t.d); return; }
      }
    };
    works(1150, 668, 16, 10, (x, z, w, d) => {
      box(w, 3.6, d, 0xd8d3c4, x, Y, z);
      const n = 4, bay = d / n;
      for (let i = 0; i < n; i++) {
        const z0 = z - d / 2 + i * bay, sh = new THREE.Shape();
        sh.moveTo(0, 0); sh.lineTo(bay, 0); sh.lineTo(0, 1.5); sh.closePath();
        const g = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false });
        g.rotateY(-Math.PI / 2); g.translate(w / 2, 0, 0);
        put(g, 0x7d8a94, x, Y + 3.6, z0);
        box(w - 0.6, 1.1, 0.08, 0xbfe0ee, x, Y + 3.75, z0 - 0.03, 0, glass);
      }
      for (let u = -w / 2 + 1.2; u < w / 2 - 0.8; u += 1.8) box(1, 1.1, 0.1, 0xf6e2a8, x + u, Y + 1.5, z + d / 2 + 0.05, 0, glass);
      box(1.8, 2.3, 0.14, DK, x - w / 2 + 1.6, Y, z + d / 2 + 0.1);
      name('LANKA APPAREL', x + 1, Y + 3, z + d / 2 + 0.2, 6, '#f4efe0', '#5b2d6e');
    });
    works(1078, 795, 13, 9, (x, z, w, d) => {
      hall(x, z, w, d, 4, 0x5f7b98, 0xc5cbd0, 0);
      for (let i = -w / 2 + 1.6; i < w / 2 - 1; i += 3) box(1.6, 0.8, 1.6, 0x9aa0a4, x + i, Y + 4.3, z - 1);
      stack(x + w / 2 - 1, z - d / 2 + 1, 8, 0x9aa0a4);
      name('PACKAGING', x, Y + 3.3, z + d / 2 + 0.16, 5, '#f4efe0', '#33383f');
    });
    works(1010, 812, 11, 8, (x, z, w, d) => {
      box(w, 1.8, 0.3, 0x8b8a84, x, Y, z - d / 2);
      for (let i = 0; i <= 4; i++) box(0.3, 1.8, d * 0.6, 0x8b8a84, x - w / 2 + i * w / 4, Y, z - d * 0.2);
      [0x3f8f5a, 0x3f6296, 0xc7843a, 0x9aa0a4].forEach((c, i) => {
        for (let k = 0; k < 22; k++) put(new THREE.DodecahedronGeometry(0.3 + die() * 0.3), c, x - w / 2 + (i + 0.5) * w / 4 + (die() - 0.5) * 1.6, Y + 0.3 + die() * 0.7, z - d * 0.25 + (die() - 0.5) * 2);
      });
      name('RECYCLING', x, Y + 2.4, z - d / 2 + 0.3, 4.4, '#f4efe0', '#2f6b45');
    });
    works(1275, 782, 11, 9, (x, z, w, d) => {
      box(w, 0.05, d, 0x77746d, x, Y, z);
      for (const i of [-w * 0.28, 0, w * 0.28]) {
        box(1.7, 1.6, 2.2, 0x6b7a80, x + i, Y, z - 0.6);
        for (let f = -0.6; f <= 0.6; f += 0.3) box(0.06, 1.3, 2.5, 0x55646a, x + i + f, Y + 0.1, z - 0.6);
        for (const k of [-0.6, 0.6]) { cyl(0.09, 0.14, 1, 0xd8d4c6, x + i + k * 0.7, Y + 1.6, z - 0.6, 7); box(0.04, 0.04, d * 0.55, 0x2a2e33, x + i + k * 0.7, Y + 4.4, z + 0.8); }
      }
      for (const i of [-w * 0.4, w * 0.4]) box(0.2, 4.6, 0.2, 0x8b9095, x + i, Y, z + d * 0.3);
      box(w * 0.8, 0.18, 0.18, 0x8b9095, x, Y + 4.4, z + d * 0.3);
      for (const i of [-w / 2, w / 2]) for (let k = -d / 2; k <= d / 2; k += 1.5) box(0.08, 1.5, 0.08, 0x59616a, x + i, Y, z + k);
      for (const k of [-d / 2, d / 2]) {
        box(w, 0.07, 0.07, 0x6b747d, x, Y + 1.45, z + k);
        for (let i = -w / 2; i <= w / 2; i += 1.5) box(0.08, 1.5, 0.08, 0x59616a, x + i, Y, z + k);
      }
    });
    const lawn = (x, z) => {
      box(4.3, 0.06, 4.3, 0x6f8a42, x, Y, z);
      for (let i = 0; i < 2; i++) {
        const u = x - 1.2 + die() * 2.4, v = z - 1.2 + die() * 2.4;
        cyl(0.14, 0.18, 1, 0x6b4a34, u, Y, v, 6);
        put(new THREE.IcosahedronGeometry(0.8 + die() * 0.5, 1), one([0x4f7d36, 0x63913f, 0x41702f]), u, Y + 1.7, v);
      }
      for (let i = 0; i < 3; i++) put(new THREE.IcosahedronGeometry(0.35, 0), 0x5d8c3a, x - 1.6 + die() * 3.2, Y + 0.3, z - 1.6 + die() * 3.2);
    };
    const boxes20 = (x, z) => {
      for (const u of [-1.15, 1.15]) {
        const n = 1 + die() * 2.6 | 0;
        for (let k = 0; k < n; k++) {
          box(2, 1.4, 4, one([0xb4513a, 0x3f6296, 0xc7843a, 0x6f7f52, 0x9a3f48]), x + u, Y + k * 1.45, z);
          for (let r = -1.7; r <= 1.71; r += 0.55) box(2.05, 1.25, 0.08, 0x2e3438, x + u, Y + 0.07 + k * 1.45, z + r);
        }
      }
    };
    const pipes = (x, z) => {
      for (const k of [-1.2, 1.2]) box(3.8, 0.2, 0.3, 0x8a6a42, x, Y, z + k);
      for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) {
        const g = new THREE.CylinderGeometry(0.4, 0.4, 3.8, 10, 1).rotateX(Math.PI / 2);
        put(g, r % 2 ? 0x8b9298 : 0xa5623f, x + (i - (3 - r) / 2) * 0.84, Y + 0.6 + r * 0.72, z);
        put(new THREE.CircleGeometry(0.27, 10), 0x23272b, x + (i - (3 - r) / 2) * 0.84, Y + 0.6 + r * 0.72, z + 1.91);
      }
    };
    for (let gz = Z(324); gz < Z(978); gz += 4.6) for (let gx = X(978); gx < X(1384); gx += 4.6) {
      if (!inside(gx, gz)) continue;
      const px = gx * 4 + 724, pz = gz * 4 + 543, south = pz > 625;
      if (south) {
        if ((px > 1125 && px < 1225 && pz < 738) || (px > 1046 && px < 1150 && pz > 806)) {
          for (const u of [-1.15, 1.15]) if (clear(gx + u, gz, 2, 3.6)) {
            take(gx + u, gz, 2, 3.6); flatBox(gx + u - 1.05, gz, 0.1, 3.6, 0xe8e4d4); flatBox(gx + u + 1.05, gz, 0.1, 3.6, 0xe8e4d4);
            if (die() < 0.6) car(gx + u, gz, one([0xc8322a, 0x2d4a73, 0xe9e6dc, 0x2a2e33, 0x8b9095, 0x3f7a4a, 0xd9a520]));
          }
          continue;
        }
        if (!clear(gx, gz, 4.2, 4.2)) continue;
        const k = Math.abs(Math.floor(gx / 10) * 5 + Math.floor(gz / 10) * 3) % 5;
        if (k === 0 || k === 3) lawn(gx, gz); else if (k === 1) boxes20(gx, gz); else if (k === 2) pipes(gx, gz); else if (die() < 0.6) pallets(gx, gz); else continue;
        take(gx, gz, 4.2, 4.2);
        continue;
      }
      if (!clear(gx, gz, 4.2, 4.2)) continue;
      const k = Math.abs(Math.floor(gx / 11) * 7 + Math.floor(gz / 10) * 3) % 6;
      if (px > 1175 && px < 1290 && pz > 430 && pz < 580) pile(gx, gz, one([0xb3aa97, 0x8f8a80, 0xc9b58a]));
      else if (px > 1180 && pz < 430) (die() < 0.5 ? coils : skip)(gx, gz);
      else if (k === 0) pallets(gx, gz); else if (k === 1) drums(gx, gz); else if (k === 2) skip(gx, gz); else if (k === 3) pallets(gx, gz);
      else { flatBox(gx - 1.9, gz, 0.16, 4, 0xd9b326); flatBox(gx + 1.9, gz, 0.16, 4, 0xd9b326); if (die() < 0.45) car(gx, gz, one([0xe9e6dc, 0x2d4a73, 0x8b9095])); continue; }
      take(gx, gz, 4.2, 4.2);
    }
    for (let i = 0, n = 0; i < 900 && n < 110; i++) {
      const x = X(978 + die() * 400), z = Z(324 + die() * 650);
      if (!inside(x, z) || roadSrc.some((l, r) => r < PAVED && segDist(x, z, l) < 4.6) || lake(x, z)) continue;
      n++; put(new THREE.CircleGeometry(0.4 + die() * 1.1, 9).rotateX(-Math.PI / 2), one([0x827f77, 0x8a867d, 0x77746d]), x, Y + 0.025 + die() * 0.008, z);
    }
    for (let i = 0, n = 0; i < 1500 && n < 55; i++) {
      const x = X(978 + die() * 400), z = Z(324 + die() * 650);
      if (!inside(x, z) || !clear(x, z, 0.7, 0.7)) continue;
      n++; worker(x, z);
      if (die() < 0.5 && clear(x + 0.8, z + 0.4, 0.6, 0.6)) worker(x + 0.8, z + 0.4);
    }
  }

  function lamp(x, z) {
    const y = H(x, z);
    cyl(0.09, 0.14, 3.2, 0x2e3438, x, y, z, 6);
    put(new THREE.SphereGeometry(0.3, 8, 6), 0xfff0c0, x, y + 3.4, z, 0, glass);
    lampGlow.push([x, y + 0.3, z]);
  }
  {
    const cx = X(730), cz = Z(424), y = H(cx, cz);
    box(23, 0.1, 10, 0xcdbf9f, cx, y - 0.04, cz - 0.8);
    for (let i = -5; i <= 5; i++) for (let j = -2; j <= 2; j++) if ((i + j) % 2) box(1.9, 0.02, 1.8, 0xbcab88, cx + i * 2, y + 0.06, cz - 0.8 + j * 1.9);
    const fz = Z(423);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * 6.283 + 0.39, x = cx + Math.cos(a) * 4.8, z = fz + Math.sin(a) * 3.7, r = -a + 1.5708;
      box(1.8, 0.2, 0.6, 0x8a5a34, x, y + 0.55, z, r);
      box(1.8, 0.55, 0.14, 0x8a5a34, x + Math.cos(a) * 0.3, y + 0.75, z + Math.sin(a) * 0.3, r);
      box(1.6, 0.55, 0.3, 0x333333, x, y, z, r);
    }
    put(new THREE.SphereGeometry(0.7, 10, 8), 0x8fd8ea, cx, y + 3, fz);
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
      if (side < 0 && i === 0) continue;
      const x = cx + side * 9.8, z = cz - 3.5 + i * 4, c = pick([0xd0463b, 0x2f8f7f, 0xe8a830, 0x4866a8]);
      for (const a of [-1, 1]) for (const b of [-1, 1]) box(0.12, 2, 0.12, 0x6b4a34, x + a * 1.1, y, z + b * 0.9);
      box(2.4, 0.8, 1.6, 0x9c7446, x, y, z);
      for (let k = 0; k < 6; k++) put(new THREE.IcosahedronGeometry(0.22, 0), pick([0xe0532f, 0xf0c02c, 0x6faa3a, 0xb8486a]), x - 0.8 + (k % 3) * 0.8, y + 1, z - 0.3 + Math.floor(k / 3) * 0.6);
      for (let k = 0; k < 4; k++) box(0.7, 0.2, 2.4, k % 2 ? 0xf4efe2 : c, x - 1.05 + k * 0.7, y + 2, z);
    }
    for (const a of [-9, -4.5, 4.5, 9]) for (const b of [-4.6, 3.6]) {
      box(1.3, 0.6, 1.3, 0x8d877a, cx + a, y, cz + b);
      cyl(0.15, 0.18, 1, 0x6b4a34, cx + a, y + 0.5, cz + b, 6);
      put(new THREE.IcosahedronGeometry(1, 1), pick([0x4f7d36, 0x63913f, 0xe79ab4]), cx + a, y + 2.2, cz + b);
    }
    for (const a of [-11.4, -6, 6, 11.4]) for (const b of [-5.6, 3.8]) lamp(cx + a, cz + b);
    const tx = X(694), tz = Z(418), ty = H(tx, tz);
    box(3, 13, 3, 0xe2d6ba, tx, ty, tz);
    box(3.6, 0.4, 3.6, 0xb9ae95, tx, ty + 10, tz);
    hip(4, 4, 3.4, 0x4f9c8a, tx, ty + 13, tz);
    for (const k of [-1, 1]) {
      const f = new THREE.CylinderGeometry(1, 1, 0.12, 20).rotateX(Math.PI / 2);
      put(f, 0xfff6dc, tx, ty + 11.6, tz + k * 1.56, 0, glass);
      box(0.12, 0.8, 0.08, 0x222222, tx, ty + 11.6, tz + k * 1.66);
      box(0.6, 0.12, 0.08, 0x222222, tx + 0.25, ty + 11.55, tz + k * 1.66);
    }
    taken.push([tx, tz, 2.2]);
  }
  roadSrc.slice(0, 13).forEach(l => {
    let next = 4;
    for (let i = 1; i < l.length; i++) {
      const [ax, az] = l[i - 1], [bx, bz] = l[i], L = Math.hypot(bx - ax, bz - az);
      for (; next < L; next += 11) {
        const x = ax + (bx - ax) * next / L - (bz - az) / L * 2.9, z = az + (bz - az) * next / L + (bx - ax) / L * 2.9;
        if (H(x, z) > 1.6 && H(x, z) < 2.2 && !nearRoad(x, z, 2.7) && free(x, z, -0.5)) lamp(x, z);
      }
      next -= L;
    }
  });

  const cafes = [];
  for (const [name, a, b, col] of [['the Corner Café', 600, 525, 0xc8453a], ['the River Café', 840, 520, 0x2f7d74], ['the Garden Café', 480, 400, 0xe0a33a]]) {
    const t = place(X(a), Z(b), 5, 3.2, 0, { street: 3, gap: 0.3 }, 30);
    if (!t) continue;
    claim(t.x, t.z, 5, 3.2, 0, 'cafe');
    const y = H(t.x, t.z), seats = [];
    box(5, 0.08, 3.2, 0xb99c74, t.x, y, t.z);
    for (const k of [-1.25, 1.25]) {
      const x = t.x + k;
      cyl(0.55, 0.55, 0.08, 0xf1ece0, x, y + 0.85, t.z, 14);
      cyl(0.06, 0.06, 3.3, 0x55585c, x, y, t.z, 6);
      put(new THREE.ConeGeometry(1.25, 0.5, 8), col, x, y + 3.45, t.z);
      props.push({ x, z: t.z, w: 1.1, d: 2.6, ry: 0 });
      for (const j of [-1, 1]) {
        const zz = t.z + j * 0.95;
        box(0.6, 0.12, 0.6, 0x6b4a34, x, y + 0.55, zz);
        box(0.6, 0.7, 0.1, 0x6b4a34, x, y + 0.65, zz + j * 0.3);
        box(0.45, 0.55, 0.45, 0x333333, x, y, zz);
        box(0.18, 0.2, 0.18, 0xffffff, x, y + 0.93, t.z + j * 0.25);
        seats.push({ x, z: zz, face: j > 0 ? Math.PI : 0 });
      }
    }
    const n = nodes0(t.x, t.z);
    cafes.push({ name, seats, a: n[0], b: n[1] });
  }
  for (const [a, b, w, d] of [[730, 423, 6, 5], [694, 418, 3.4, 3.4]]) props.push({ x: X(a), z: Z(b), w, d, ry: 0 });
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) if (side > 0 || i) props.push({ x: X(730) + side * 9.8, z: Z(424) - 3.5 + i * 4, w: 2.6, d: 2, ry: 0 });

  {
    const c = document.createElement('canvas'); c.width = 512; c.height = 64 * SHOPS.length;
    const q = c.getContext('2d'); q.textAlign = 'center'; q.textBaseline = 'middle';
    SHOPS.forEach((t, i) => {
      q.fillStyle = ['#5a2f22', '#1f4a42', '#26375a', '#6b2b4a'][i % 4];
      q.fillRect(0, i * 64, 512, 64);
      q.strokeStyle = '#e8c87a'; q.lineWidth = 4; q.strokeRect(5, i * 64 + 5, 502, 54);
      q.fillStyle = '#f6ecd2'; q.font = 'bold 38px Georgia,serif'; q.fillText(t, 256, i * 64 + 34);
    });
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
    const gs = signs.map(o => {
      const g = new THREE.PlaneGeometry(o.w, 0.52), uv = g.attributes.uv, n = SHOPS.length;
      for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (o.n + 1 - uv.getY(i)) / n);
      g.rotateY(o.ry); g.translate(o.x, o.y, o.z); return g;
    });
    if (gs.length) scene.add(new THREE.Mesh(mergeGeometries(gs), new THREE.MeshLambertMaterial({ map: tx })));
  }

  /* foliage */
  const { greenery, plantOuterPines } = buildFoliage({ scene, DESK, sway, nearRoad, free, fields, cyl, put });

  const solidMesh = new THREE.Mesh(mergeGeometries(solid), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true }));
  solidMesh.material.onBeforeCompile = h => {
    h.vertexShader = h.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwp=(modelMatrix*vec4(position,1.)).xyz;');
    h.fragmentShader = h.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 wp;\nfloat hs(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*4375.5);}')
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat row=floor(wp.y*2.5);vec3 cell=vec3(floor(wp.x*1.6+row*.5),row,floor(wp.z*1.6+row*.5));diffuseColor.rgb*=.9+.2*hs(cell);');
  };
  solidMesh.castShadow = solidMesh.receiveShadow = true;
  scene.add(solidMesh);
  const winMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xffc766, emissiveIntensity: 0 });
  scene.add(new THREE.Mesh(mergeGeometries(glass), winMat));

  /* outer hills */
  const carryUv = g => {
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + 190) / 380, (145 - p.getZ(i)) / 290);
  };
  const land_ = (g, cols, under) => {
    const p = g.attributes.position, hs = new Float32Array(p.count), col = [], c = new THREE.Color();
    let gseed = 29; const grnd = () => (gseed = gseed * 48271 % 2147483647) / 2147483647;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), d = under ? under(x, z) : -1;
      const h = d > 6.5 ? -8 : H(x, z) - (d > 0 ? 0.3 : 0);
      hs[i] = h;
      p.setY(i, h);
    }
    for (let i = 0; i < p.count; i++) {
      const h = hs[i], hR = (i + 1) % cols ? hs[i + 1] : h, hD = i + cols < p.count ? hs[i + cols] : h;
      const slope = (Math.abs(hR - h) + Math.abs(hD - h)) * 0.4;
      groundColor(c, p.getX(i), p.getZ(i), h, slope);
      c.offsetHSL(0, 0, (grnd() - 0.5) * 0.035);
      col.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); carryUv(g);
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, map: groundTex, color: new THREE.Color(1.25, 1.25, 1.25) }));
    m.receiveShadow = true; scene.add(m);
  };
  land_(new THREE.PlaneGeometry(90, 175, 56, 110).rotateX(-Math.PI / 2).translate(-144, 0, 232.5), 57);
  {
    land_(new THREE.PlaneGeometry(900, 770, 120, 100).rotateX(-Math.PI / 2), 121, (x, z) => Math.max(Math.min(190 - Math.abs(x), 145 + z, 175 - z), Math.min(x + 189, -99 - x, z - 175, 320 - z)));
    plantOuterPines();
  }

  /* road graph */
  const nodes = [];
  const key = (x, z) => {
    let i = nodes.findIndex(n => Math.hypot(n.x - x, n.z - z) < 3);
    if (i < 0) i = nodes.push({ x, z, e: new Set() }) - 1;
    return i;
  };
  roadSrc.forEach((l, ri) => {
    for (let i = 1; i < l.length; i++) {
      const [ax, az] = l[i - 1], [bx, bz] = l[i], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 5);
      let prev = key(ax, az);
      for (let k = 1; k <= n; k++) {
        const cur = key(ax + (bx - ax) * k / n, az + (bz - az) * k / n);
        if (cur !== prev) { nodes[prev].e.add(cur); nodes[cur].e.add(prev); }
        if (ri < PAVED || l === damPts) nodes[prev].paved = nodes[cur].paved = true;
        prev = cur;
      }
    }
  });

  /* paved roads + highway + rail */
  {
    const TOP = 0.05, B = [];
    const ways = roadSrc.slice(0, PAVED).map(l => ({ l, y: (x, z, nx, nz) => Math.max(roadY(x, z), roadY(x + nx * 2.7, z + nz * 2.7), roadY(x - nx * 2.7, z - nz * 2.7)) }));
    ways.push({ l: damPts, dam: true });
    for (const w of ways) {
      const S = []; let run = 0;
      for (let i = 1; i < w.l.length; i++) {
        const [ax, az] = w.l[i - 1], [bx, bz] = w.l[i], L = Math.hypot(bx - ax, bz - az);
        if (L < 0.01) continue;
        const n = Math.ceil(L / 1.2), nx = -(bz - az) / L, nz = (bx - ax) / L;
        for (let k = 0; k < n; k++) {
          const e = [k / n, (k + 1) / n].map(t => {
            const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
            const y = w.dam ? damRoad[i - 1].y + (damRoad[i].y - damRoad[i - 1].y) * t : w.y(x, z, nx, nz);
            return { x, y, z };
          });
          S.push({
            a: e[0], b: e[1], nx, nz, ux: nz, uz: -nx, L: L / n,
            corner: k === 0 && !w.dam && i > 1 && Math.abs((bx - ax) * (az - w.l[i - 2][1]) - (bz - az) * (ax - w.l[i - 2][0])) > 0.15 * L * Math.hypot(ax - w.l[i - 2][0], az - w.l[i - 2][1]),
            deck: !!(w.dam && damRoad[i - 1].deck && damRoad[i].deck), at: run
          });
          run += L / n;
        }
      }
      S.forEach(s => { s.na = [s.nx, s.nz]; s.nb = [s.nx, s.nz]; });
      for (let i = 1; i < S.length; i++) {
        const p = S[i - 1], q = S[i], dot = p.nx * q.nx + p.nz * q.nz;
        if (dot < 0.75) continue;
        const m = [(p.nx + q.nx) / (1 + dot), (p.nz + q.nz) / (1 + dot)];
        p.nb = m; q.na = m;
      }
      w.S = S;
    }
    const quad = (v, a, b, na, nb, off, half, lift) => {
      const P = (p, n, u) => [p.x + n[0] * (off + u), p.y + lift, p.z + n[1] * (off + u)];
      const a0 = P(a, na, -half), a1 = P(a, na, half), b0 = P(b, nb, -half), b1 = P(b, nb, half);
      v.push(...a0, ...a1, ...b0, ...a1, ...b1, ...b0);
    };
    const emit = (v, c) => { if (!v.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); put(g, c, 0, 0, 0, 0, B); };
    const disc = (p, r, lift, c) => { const g = new THREE.CircleGeometry(r, 20); g.rotateX(-Math.PI / 2); put(g, c, p.x, p.y + lift, p.z, 0, B); };
    const near = (x, z, except, d) => ways.some(o => o !== except && segDist(x, z, o.l) < d);
    const covered = (x, z, w, at, d) => (z > 116 && SLIPS.some(sl => Math.abs(x - sl.xi) < 8 && segDist(x, z, sl.l) < 1.7)) || ways.some(o => o.S.some(q => (o !== w || Math.abs(q.at - at) > 5) && Math.abs(q.a.x - x) < 6 && Math.abs(q.a.z - z) < 6 && segDist(x, z, [[q.a.x, q.a.z], [q.b.x, q.b.z]]) < d));
    const junctions = nodes.filter(n => n.paved && [...n.e].filter(j => nodes[j].paved).length > 2);
    const inJunction = (x, z, d) => junctions.some(j => Math.hypot(j.x - x, j.z - z) < d);
    const pave = [], tar = [], line = [];
    for (const w of ways) {
      const S = w.S;
      S.forEach((s, i) => {
        quad(pave, s.a, s.b, s.na, s.nb, 0, 2.7, TOP);
        quad(tar, s.a, s.b, s.na, s.nb, 0, 1.8, TOP + 0.07);
        for (const k of [-1.6, 1.6]) {
          for (let h = 0; h < 3; h++) {
            const m = t => ({ x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t, z: s.a.z + (s.b.z - s.a.z) * t });
            const a = m(h / 3), b = m((h + 1) / 3), mix = t => [s.na[0] + (s.nb[0] - s.na[0]) * t, s.na[1] + (s.nb[1] - s.na[1]) * t];
            if (!covered((a.x + b.x) / 2 + s.nx * k, (a.z + b.z) / 2 + s.nz * k, w, s.at + s.L * h / 3, 1.85)) quad(line, a, b, mix(h / 3), mix((h + 1) / 3), k, 0.06, TOP + 0.085);
          }
        }
        if (s.corner || i === 0) { disc(s.a, 2.7, TOP - 0.004, 0xaaa597); disc(s.a, 1.8, TOP + 0.066, 0x4f5257); }
        if (i === S.length - 1 && s.b.z < 136) { disc(s.b, 2.7, TOP - 0.004, 0xaaa597); disc(s.b, 1.8, TOP + 0.066, 0x4f5257); }
      });
      for (const s of S) for (let d = Math.ceil(s.at / 2.4) * 2.4; d < s.at + s.L; d += 2.4) {
        const t = (d - s.at) / s.L, x = s.a.x + (s.b.x - s.a.x) * t, z = s.a.z + (s.b.z - s.a.z) * t, y = s.a.y + (s.b.y - s.a.y) * t;
        if (!inJunction(x, z, 2.6) && !covered(x, z, w, d, 1.9)) box(0.13, 0.02, 1.1, 0xeeeae0, x, y + TOP + 0.075, z, Math.atan2(s.ux, s.uz), B);
      }
      const wet = S.map(s => !w.dam && H((s.a.x + s.b.x) / 2, (s.a.z + s.b.z) / 2) < 1.6);
      const walled = S.map((s, i) => w.dam ? !s.deck && (s.a.y + s.b.y) / 2 > 7 : wet.slice(Math.max(0, i - 1), i + 2).some(Boolean));
      for (const k of [-2.85, 2.85]) {
        let open = null;
        S.forEach((s, i) => {
          const x = (s.a.x + s.b.x) / 2 + s.nx * k, z = (s.a.z + s.b.z) / 2 + s.nz * k, on = walled[i] && !near(x, z, w, 2.8), ry = Math.atan2(s.ux, s.uz);
          const post = p => box(0.55, 1.25, 0.55, 0xc9c3b4, p.x + s.nx * k, p.y - 0.1, p.z + s.nz * k, ry, B);
          if (on) {
            const y = (s.a.y + s.b.y) / 2;
            box(0.32, 0.75, s.L + 0.12, 0xd4cebf, x, y - 0.05, z, ry, B);
            box(0.1, 0.08, s.L + 0.12, 0x39424a, x, y + 0.95, z, ry, B);
            box(0.08, 0.3, 0.08, 0x39424a, x, y + 0.68, z, ry, B);
            if (!open) post(s.a);
            open = s;
          } else if (open) { post(open.b); open = null; }
        });
        if (open) { const s = open; box(0.55, 1.25, 0.55, 0xc9c3b4, s.b.x + s.nx * k, s.b.y - 0.1, s.b.z + s.nz * k, Math.atan2(s.ux, s.uz), B); }
      }
      S.forEach((s, i) => {
        const x = (s.a.x + s.b.x) / 2, z = (s.a.z + s.b.z) / 2, y = (s.a.y + s.b.y) / 2, ry = Math.atan2(s.ux, s.uz);
        if (wet[i]) {
          box(5.6, 0.45, s.L + 0.1, 0x9a958a, x, y + TOP - 0.5, z, ry, B);
          if (i % 4 === 0 && H(x, z) < 0.6) for (const k of [-2, 2]) box(0.8, y + 1.5, 0.8, 0x9a958a, x + s.nx * k, -2, z + s.nz * k, ry, B);
        }
        if (w.dam && !s.deck) {
          const low = Math.min(...[-2.7, 0, 2.7].map(k => H(x + s.nx * k, z + s.nz * k)));
          if (y - low > 0.6) box(5.5, y - low + 1, s.L + 0.1, 0x8f8b80, x, low - 1, z, ry, B);
        }
        if (w.dam && !s.deck && y > 3.2 && !walled[i] && i % 2 === 0) for (const k of [-2.55, 2.55]) box(0.18, 0.7, 0.18, 0xd9d5c8, x + s.nx * k, y, z + s.nz * k, ry, B);
      });
    }
    emit(pave, 0xaaa597); emit(tar, 0x4f5257); emit(line, 0xd8d4c6);
    for (const t of [0, 1]) { const [x, z] = damAt(t, 0.4); put(new THREE.CylinderGeometry(3, 3.4, DECK + 1.6, 16), 0x9d998e, x, (DECK + 1.6) / 2 - 2, z, 0, B); }
    for (const n of nodes) if (n.paved && n.e.size === 1 && n.z < 100) {
      const p = { x: n.x, y: Math.max(H(n.x, n.z), 1.9) + 0.02, z: n.z };
      disc(p, 4, TOP - 0.002, 0xaaa597); disc(p, 2.9, TOP + 0.068, 0x4f5257);
    }
    const done = [];
    for (const j of junctions) {
      const a = j.x * 4 + 724, b = j.z * 4 + 543;
      if (a < 300 || a > 880 || b < 250 || b > 640) continue;
      for (const e of j.e) {
        const n = nodes[e];
        if (!n.paved) continue;
        const l = Math.hypot(n.x - j.x, n.z - j.z) || 1, tx = j.x + (n.x - j.x) / l * 4.6, tz = j.z + (n.z - j.z) / l * 4.6;
        let best = 1.2, w0 = null, sg = null, c = null;
        for (const w of ways) for (const s of w.S) {
          const x = (s.a.x + s.b.x) / 2, z = (s.a.z + s.b.z) / 2, d = Math.hypot(x - tx, z - tz);
          if (d < best) { best = d; w0 = w; sg = s; c = { x, z, y: (s.a.y + s.b.y) / 2 }; }
        }
        if (!sg || near(c.x, c.z, w0, 3.6) || inJunction(c.x, c.z, 3.8) || H(c.x, c.z) < 1.6 || done.some(d => Math.hypot(d[0] - c.x, d[1] - c.z) < 4)) continue;
        done.push([c.x, c.z]);
        const ry = Math.atan2(sg.ux, sg.uz);
        for (let k = -1.35; k < 1.4; k += 0.675) box(0.36, 0.02, 1.3, 0xeeebe0, c.x + sg.nx * k, c.y + TOP + 0.077, c.z + sg.nz * k, ry, B);
      }
    }
    const m = new THREE.Mesh(mergeGeometries(B), solidMesh.material);
    m.receiveShadow = true;
    scene.add(m);
  }

  { /* highway mesh: 4-lane expressway, dumbbell roundabouts, gantries, median lamps, tunnels */
    const B = [], ribbonQ = (v, P, off, half, lift) => {
      for (let i = 1; i < P.length; i++) {
        const a = P[i - 1], b = P[i], e = (p, u) => [p.x + p.n[0] * (off + u), p.y + lift, p.z + p.n[1] * (off + u)];
        v.push(...e(a, -half), ...e(a, half), ...e(b, -half), ...e(a, half), ...e(b, half), ...e(b, -half));
      }
    };
    const normals = P => P.forEach((p, i) => {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      p.n = [-(b.z - a.z) / l, (b.x - a.x) / l];
    });
    const emit = (v, c) => { if (!v.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); put(g, c, 0, 0, 0, 0, B); };
    const base = [], tar = [], line = [], sb = [], st = [], sl_ = [];
    const slipOff = (x, d) => { for (const sl of SLIPS) if (sl.d === d) for (const [px, pz] of sl.l) if (Math.abs(px - x) < 1.6) { const o = (hwAt(px).z - pz) * d; if (o > 0 && o < 8.4) return o; } return 0; };
    normals(hwLine);
    ribbonQ(base, hwLine, 0, 6.2, 0.036);
    for (const k of [-1, 1]) {
      ribbonQ(tar, hwLine, k * 2.8, 2.35, 0.09);
      ribbonQ(line, hwLine, k * 0.62, 0.07, 0.105);
    }
    for (let i = 1; i < hwLine.length; i++) {
      const P = [hwLine[i - 1], hwLine[i]], x = (P[0].x + P[1].x) / 2;
      for (const d of [1, -1]) {
        const k = -d * 5.0;
        if (!slipOff(x, d)) ribbonQ(line, P, k, 0.07, 0.105);
        else if (i % 2) ribbonQ(line, P, k, 0.12, 0.106);
      }
    }
    for (const sl of SLIPS) {
      const P = sl.l.map(([x, z]) => ({ x, z, y: 2 }));
      normals(P); ribbonQ(sb, P, 0, 2.1, 0.03); ribbonQ(st, P, 0, 1.55, 0.088);
      for (let i = 1; i < P.length; i++) {
        const seg = [P[i - 1], P[i]];
        for (const e of [-1.4, 1.4]) {
          const x = (seg[0].x + seg[1].x) / 2, p = seg[0], z = (seg[0].z + seg[1].z) / 2 + p.n[1] * e, off = (hwAt(x).z - z) * sl.d;
          if (off > 5.2 && Math.abs(x - sl.xi) > 6.5) ribbonQ(sl_, seg, e, 0.06, 0.1);
        }
      }
    }
    emit(base, 0x9d9a90); emit(sb, 0x9d9a90); emit(st, 0x3d4044); emit(sl_, 0xe4e0d0); emit(tar, 0x3d4044); emit(line, 0xe4e0d0);

    /* dumbbell roundabouts at both exits */
    for (const xi of EXITS) {
      for (const d of [1, -1]) {
        const rz = hwAt(xi).z - d * 15;
        const discR = (r, lift, c) => { const g = new THREE.CircleGeometry(r, 28).rotateX(-Math.PI / 2); put(g, c, xi, 2.0 + lift, rz, 0, B); };
        discR(7.8, 0.08, 0x9d9a90);
        discR(6.6, 0.14, 0x3d4044);
        discR(2.9, 0.16, 0xd8d4c6);
        discR(2.6, 0.19, 0x64793d);
        cyl(0.22, 0.32, 1.1, 0x6b4a34, xi, 2.18, rz, 6);
        put(new THREE.IcosahedronGeometry(1.0, 1), 0x5c8a40, xi, 3.6, rz, 0, B);
      }
    }

    /* median barrier, lane dashes, bridge decks, guardrails, and median lamps */
    hwLine.forEach((b, i) => {
      if (!i) return;
      const a = hwLine[i - 1], x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, y = (a.y + b.y) / 2;
      const L = Math.hypot(b.x - a.x, b.z - a.z) + 0.1, ry = Math.atan2(b.x - a.x, b.z - a.z), br = a.br || b.br;
      box(0.34, 0.78, L, 0xc9c6bc, x, y + 0.06, z, ry, B);
      if (i % 3 === 0) for (const k of [-2.8, 2.8]) box(0.14, 0.02, 3, 0xeeeae0, x, y + 0.1, z + k, ry, B);
      if (br) box(12.6, 0.65, L, 0x8f8b80, x, y - 0.58, z, ry, B);
      if (br || y > 2.5) for (const k of [-6.1, 6.1]) {
        box(0.3, 0.55, L, 0xc9c3b4, x, y, z + k, ry, B);
        box(0.1, 0.08, L, 0x6d757c, x, y + 0.9, z + k, ry, B);
        if (i % 2) box(0.08, 0.4, 0.08, 0x6d757c, x, y + 0.55, z + k, ry, B);
      }
      if (br && i % 5 === 0 && !EXITS.some(e => Math.abs(x - e) < 9)) for (const k of [-3.8, 3.8]) box(1, y + 1.6, 1, 0x9a958a, x, -2.2, z + k, ry, B);
      if (i % 16 === 0 && Math.abs(x) < PORTAL - 12) {
        cyl(0.1, 0.14, 5.4, 0x454c54, x, y + 0.7, z, 6);
        box(0.1, 0.1, 2.6, 0x454c54, x, y + 6.0, z, ry + Math.PI / 2, B);
        for (const s of [-1, 1]) {
          box(0.5, 0.2, 0.5, 0xfff0c0, x, y + 5.85, z + s * 1.25, 0, glass);
          lampGlow.push([x, y + 0.3, z + s * 1.25, 5.55]);
        }
      }
    });

    /* overpass abutments */
    for (const xi of EXITS) for (const k of [-7.5, 7.5]) { const a = hwAt(xi + k); box(1.2, a.y - 1.8, 12.6, 0xa9a498, xi + k, 1.3, a.z, 0, B); }

    /* overhead exit sign gantries */
    const gantrySign = (gx, label, dir) => {
      const a = hwAt(gx), y = a.y, z = a.z;
      for (const s of [-6.5, 6.5]) cyl(0.18, 0.22, 6.2, 0x555c64, gx, y, z + s, 8);
      box(0.28, 0.32, 13.4, 0x555c64, gx, y + 5.9, z, 0, B);
      const t = brush(512, 128, (q, W, Ht) => {
        q.fillStyle = '#18543d'; q.fillRect(0, 0, W, Ht);
        q.strokeStyle = '#f4f2ea'; q.lineWidth = 6; q.strokeRect(8, 8, W - 16, Ht - 16);
        q.fillStyle = '#f4f2ea'; q.font = 'bold 42px sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle';
        q.fillText(label, W / 2, Ht / 2, W - 36);
      }, false);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.3), new THREE.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.25 }));
      m.position.set(gx - dir * 0.2, y + 5.7, z - dir * 2.8);
      m.rotation.y = dir > 0 ? -Math.PI / 2 : Math.PI / 2;
      scene.add(m);
    };
    gantrySign(-74, 'EXIT 1 · TOWN CENTRE', 1);
    gantrySign(62, 'EXIT 2 · INDUSTRY', 1);
    gantrySign(192, 'EXIT 2 · INDUSTRY', -1);

    /* upgraded tunnel portals */
    for (const k of [-1, 1]) {
      const x = k * (PORTAL - 1), z = hwAt(x).z;
      for (const o of [-7.5, 0, 7.5]) box(2.8, 8.4, o ? 3.2 : 1.0, 0xb4afa2, x, 1.4, z + o, 0, B);
      box(2.8, 3.4, 18.6, 0xb4afa2, x, 7.2, z, 0, B);
      box(3.2, 0.6, 19.6, 0x8f8b80, x, 10.6, z, 0, B);
      box(0.5, 5.6, 12.6, 0x0b0d10, x + k * 1.2, 1.9, z, 0, B);
      for (const o of [-12.5, 12.5]) box(2.4, 6.8, 6.5, 0x9d998e, x + k * 0.5, 1.2, z + o, 0, B);
      for (const o of [-3.2, 3.2]) box(0.2, 0.35, 0.8, 0xffd58a, x + k * 0.9, 6.7, z + o, 0, glass);
    }
    const m = new THREE.Mesh(mergeGeometries(B), solidMesh.material);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  }

  /* railway tracks */
  function layTrack(line) {
    const P = [];
    for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1], [bx, bz] = line[i], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.2) || 1;
      for (let k = 0; k < n; k++) P.push({ x: ax + (bx - ax) * k / n, z: az + (bz - az) * k / n });
    }
    P.forEach((p, i) => {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      p.nx = -(b.z - a.z) / l; p.nz = (b.x - a.x) / l; p.y = roadY(p.x, p.z);
    });
    const strip = (sec, uvs) => {
      const v = [], uv = []; let run = 0;
      for (let i = 1; i < P.length; i++) {
        const a = P[i - 1], b = P[i], L = Math.hypot(b.x - a.x, b.z - a.z);
        for (let k = 1; k < sec.length; k++) {
          const at = (p, q) => [p.x + p.nx * q[0], p.y + q[1], p.z + p.nz * q[0]];
          const A = at(a, sec[k - 1]), B_ = at(a, sec[k]), C = at(b, sec[k - 1]), D = at(b, sec[k]);
          v.push(...A, ...B_, ...C, ...B_, ...D, ...C);
          if (uvs) {
            const u0 = (sec[k - 1][0] + 2) / 2, u1 = (sec[k][0] + 2) / 2, t0 = run / 2, t1 = (run + L) / 2;
            uv.push(u0, t0, u1, t0, u0, t1, u1, t0, u1, t1, u0, t1);
          }
        }
        run += L;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      if (uvs) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      return g;
    };
    const stones = (() => {
      let n = 7; const r = () => (n = n * 48271 % 2147483647) / 2147483647;
      const c = document.createElement('canvas'); c.width = c.height = 256; const q = c.getContext('2d');
      q.fillStyle = '#7d766b'; q.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 2600; i++) {
        const v = 70 + r() * 120 | 0; q.fillStyle = `rgb(${v + 6},${v},${v - 8})`;
        const x = r() * 256, y = r() * 256, s = 3 + r() * 5;
        q.beginPath(); q.moveTo(x, y); q.lineTo(x + s, y + r() * 3); q.lineTo(x + s * 0.6, y + s); q.lineTo(x - r() * 2, y + s * 0.6); q.fill();
      }
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      return t;
    })();
    const bed = new THREE.Mesh(strip([[-1.9, 0.02], [-1.3, 0.24], [1.3, 0.24], [1.9, 0.02]], true), new THREE.MeshLambertMaterial({ map: stones, side: THREE.DoubleSide }));
    bed.receiveShadow = true; scene.add(bed);
    const flat = (sec, c) => {
      const m = new THREE.Mesh(strip(sec), new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide, flatShading: true }));
      m.receiveShadow = true; scene.add(m);
    };
    for (const o of [-0.72, 0.72]) {
      flat([[o - 0.1, 0.34], [o - 0.04, 0.37], [o - 0.04, 0.46], [o - 0.07, 0.47]], 0x6e4a38);
      flat([[o + 0.1, 0.34], [o + 0.04, 0.37], [o + 0.04, 0.46], [o + 0.07, 0.47]], 0x6e4a38);
      flat([[o - 0.07, 0.47], [o - 0.06, 0.5], [o + 0.06, 0.5], [o + 0.07, 0.47]], 0xc4cacd);
    }
    const ties = []; let d = 0;
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i], L = Math.hypot(b.x - a.x, b.z - a.z);
      for (; d < L; d += 0.8) { const t = d / L; ties.push([a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t, Math.atan2(b.x - a.x, b.z - a.z)]); }
      d -= L;
    }
    const sl = new THREE.InstancedMesh(new THREE.BoxGeometry(2.3, 0.11, 0.36), new THREE.MeshLambertMaterial({ color: 0x5a4434 }), ties.length);
    const o = new THREE.Object3D();
    ties.forEach((q, i) => { o.position.set(q[0], q[1] + 0.29, q[2]); o.rotation.y = q[3]; o.updateMatrix(); sl.setMatrixAt(i, o.matrix); });
    sl.receiveShadow = true; sl.frustumCulled = false; scene.add(sl);
    return P;
  }
  {
    const P = layTrack(rail); yardTracks.forEach(layTrack);
    for (const l of [siding, spur]) {
      const [x, z] = l[l.length - 1], y = roadY(x, z);
      for (const [w, h, d, c, dx, dy, dz] of [[2.3, 0.45, 0.35, 0xc8322a, 0, 1, 0.3], [0.16, 1, 0.16, 0x2a2e33, -0.72, 0.4, 0.3], [0.16, 1, 0.16, 0x2a2e33, 0.72, 0.4, 0.3], [0.14, 0.14, 1.4, 0x2a2e33, -0.72, 0.75, -0.3], [0.14, 0.14, 1.4, 0x2a2e33, 0.72, 0.75, -0.3]]) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: c }));
        m.position.set(x + dx, y + dy, z + dz); scene.add(m);
      }
    }
    {
      const tops = [], wire = [], poles = []; let gone = 0;
      for (let i = 1; i < P.length; i++) {
        gone += Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z);
        if (gone < 13) continue; gone = 0;
        const q = P[i], x = q.x - q.nx * 3.4, z = q.z - q.nz * 3.4, y = H(x, z);
        if (y < 1.6 || y > 5 || (z > STN.z0 && z < STN.z1) || roadSrc.some(r => segDist(x, z, r) < 1.6)) { tops.push(null); continue; }
        put(new THREE.CylinderGeometry(0.08, 0.12, 4.6, 7), 0x5b4432, x, y + 2.3, z, 0, poles);
        for (const h of [4.4, 4]) put(new THREE.BoxGeometry(1.1, 0.08, 0.09), 0x5b4432, x, y + h, z, Math.atan2(q.nz, -q.nx), poles);
        tops.push([x, y, z, q.nx, q.nz]);
      }
      for (let i = 1; i < tops.length; i++) {
        const a = tops[i - 1], b = tops[i]; if (!a || !b) continue;
        for (const [o, h] of [[-0.5, 4.45], [0.5, 4.45], [-0.5, 4.05], [0.5, 4.05]]) {
          let prev = null;
          for (let k = 0; k <= 6; k++) {
            const t = k / 6, p = [a[0] + a[3] * o + (b[0] + b[3] * o - a[0] - a[3] * o) * t, a[1] + h + (b[1] - a[1]) * t - 0.35 * 4 * t * (1 - t), a[2] + a[4] * o + (b[2] + b[4] * o - a[2] - a[4] * o) * t];
            if (prev) wire.push(...prev, ...p); prev = p;
          }
        }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3));
      scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x2a2a2a })));
      const pm = new THREE.Mesh(mergeGeometries(poles), solidMesh.material); pm.castShadow = true; scene.add(pm);
    }
    for (const r of roadSrc) for (let i = 1; i < r.length; i++) for (let j = 1; j < rail.length; j++) {
      const [ax, az] = r[i - 1], [bx, bz] = r[i], [cx, cz] = rail[j - 1], [dx, dz] = rail[j], den = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx);
      if (!den) continue;
      const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / den, u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / den;
      if (t < 0 || t >= 1 || u < 0 || u >= 1) continue;
      const x = ax + (bx - ax) * t, z = az + (bz - az) * t, ry = Math.atan2(dx - cx, dz - cz), y = roadY(x, z), m = new THREE.Group();
      m.position.set(x, y, z); m.rotation.y = ry;
      const add = (w, h, d_, c, px, py, pz) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d_), new THREE.MeshLambertMaterial({ color: c })); b.position.set(px, py, pz); m.add(b); };
      for (const [px, w] of [[0, 1.2], [-1.35, 1.05], [1.35, 1.05]]) add(w, 0.1, 2.6, 0x6b5440, px, 0.44, 0);
      for (const s of [-1, 1]) {
        add(0.14, 2.2, 0.14, 0xe9e6dd, s * 2.6, 1.1, s * 1.6);
        for (const k of [-0.7, 0.7]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 1.1), new THREE.MeshLambertMaterial({ color: 0xd8392e })); b.position.set(s * 2.6, 2.1, s * 1.6); b.rotation.x = k; m.add(b); }
      }
      scene.add(m);
    }
  }

  /* ground field markings */
  {
    const W = 2048, Hh = 1563, k = W / 380, c = document.createElement('canvas'); c.width = W; c.height = Hh;
    const q = c.getContext('2d'), px = x => (x + 190) * k, pz = z => (z + 145) / 290 * Hh;
    q.lineCap = 'round'; q.lineJoin = 'round';
    for (const [a, b, w, d, col] of fields) {
      const x = px(X(a) - w / 2), y = pz(Z(b) - d / 2);
      q.fillStyle = col; q.fillRect(x, y, w * k, d * k);
      q.fillStyle = 'rgba(90,66,20,.35)';
      for (let i = 1.2; i < w - 0.6; i += 2) q.fillRect(x + i * k, y + 4, 0.55 * k, d * k - 8);
    }
    const stroke = (list, w, col, dash = []) => {
      q.strokeStyle = col; q.lineWidth = w * k; q.setLineDash(dash.map(v => v * k)); q.beginPath();
      for (const l of list) l.forEach(([x, z], i) => q[i ? 'lineTo' : 'moveTo'](px(x), pz(z)));
      q.stroke();
    };
    stroke(roadSrc.slice(PAVED).filter(l => l !== damPts), 1.9, '#b3996d');
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const m = new THREE.Mesh(groundGeo, new THREE.MeshLambertMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.receiveShadow = true; m.renderOrder = -0.5; scene.add(m);
  }

  /* spatial grid for O(1) solidAt lookups */
  const solidAt = [...boxes.filter(b => b.tag !== 'field' && b.tag !== 'open' && b.tag !== 'cafe'), ...props];
  const solidGrid = new SpatialGrid(14);
  for (const b of solidAt) solidGrid.insertBox(b, b.x, b.z, b.w / 2, b.d / 2);

  const pools = new THREE.InstancedMesh(
    new THREE.CircleGeometry(2.4, 16).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffb95a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
    lampGlow.length
  );
  lampGlow.forEach((p, i) => pools.setMatrixAt(i, new THREE.Matrix4().setPosition(p[0], p[1], p[2])));
  scene.add(pools);

  const halos = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const q = c.getContext('2d'), g = q.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,238,190,1)'); g.addColorStop(0.18, 'rgba(255,200,110,.55)'); g.addColorStop(1, 'rgba(255,170,70,0)');
    q.fillStyle = g; q.fillRect(0, 0, 64, 64);
    const m = new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), size: 5, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const pts_ = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lampGlow.flatMap(p => [p[0], p[1] - 0.3 + (p[3] || 3.4), p[2]]), 3)), m);
    pts_.visible = DESK;
    scene.add(pts_);
    return m;
  })();

  return {
    boxes, props, doors, cafes, fields, nodes, greenery, nearRoad, free,
    solidAt, solidGrid, overlap, fault, semaphores, brush, winMat, pools, halos, chimneySpots
  };
}
