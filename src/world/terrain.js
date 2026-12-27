import { X, Z, pts, clamp, segDist, spline, inPoly } from '../core/math.js';
import { PAVED, RAW_RIVER, RAW_ROADS, PEAKS } from '../data/valleyData.js';

export const river = pts(RAW_RIVER);
export const roadSrc = RAW_ROADS.map(pts);

/* roads never end or meet in the water */
export const riverPush = ([x, z]) => {
  if (Math.abs(x) > 186 || Math.abs(z) > 141) return [x, z];
  for (let n = 0; n < 4; n++) {
    let m = 1e9, qx = 0, qz = 0;
    for (let i = 1; i < river.length; i++) {
      const [ax, az] = river[i - 1], [bx, bz] = river[i], dx = bx - ax, dz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      const d = Math.hypot(x - ax - t * dx, z - az - t * dz);
      if (d < m) { m = d; qx = ax + t * dx; qz = az + t * dz; }
    }
    if (m >= 13) break;
    x = qx + (x - qx) / (m || 1) * 13.2;
    z = qz + (z - qz) / (m || 1) * 13.2;
  }
  return [x, z];
};

roadSrc.forEach(l => l.forEach((p, i) => { l[i] = riverPush(p); }));
river.push(...pts('150,1400 80,1800'));

for (const i of [PAVED - 3, PAVED - 2, PAVED - 1]) {
  const P = roadSrc[i], o = [P[0]];
  for (let k = 1; k < P.length; k++) {
    const [ax, az] = P[k - 1], [bx, bz] = P[k], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.5) || 1;
    for (let j = 1; j <= n; j++) o.push([ax + (bx - ax) * j / n, az + (bz - az) * j / n]);
  }
  for (let pass = 0; pass < 40; pass++) {
    for (let k = 1, prev = o[0]; k < o.length - 1; k++) {
      const cur = o[k];
      o[k] = [0, 1].map(j => cur[j] * 0.5 + (prev[j] + o[k + 1][j]) * 0.25);
      prev = cur;
    }
  }
  roadSrc[i] = o;
}

/* put a shared point on a road, so traffic can turn there */
const joinAt = (i, [x, z]) => {
  const l = roadSrc[i];
  let best = 1e9, at = 1, pt;
  for (let k = 1; k < l.length; k++) {
    const [ax, az] = l[k - 1], [bx, bz] = l[k], dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    const d = Math.hypot(x - ax - t * dx, z - az - t * dz);
    if (d < best) { best = d; at = k; pt = [ax + t * dx, az + t * dz]; }
  }
  l.splice(at, 0, pt);
  return pt;
};

{
  const [av, north, yard, depot] = [PAVED - 7, PAVED - 6, PAVED - 5, PAVED - 4], A = roadSrc[av];
  const atStation = joinAt(PAVED - 3, A[5]), atLink = joinAt(PAVED - 1, A[A.length - 1]);
  A[5] = atStation;
  A[A.length - 1] = atLink;
  roadSrc[depot][0] = joinAt(PAVED - 1, roadSrc[depot][0]);
  const pins = [A[3], A[4], A[5]];
  for (const i of [av, north, yard, depot]) {
    const P = roadSrc[i], o = [P[0]], fix = new Set([0]);
    for (let k = 1; k < P.length; k++) {
      const [ax, az] = P[k - 1], [bx, bz] = P[k], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.5) || 1;
      for (let j = 1; j <= n; j++) o.push(j === n ? P[k] : [ax + (bx - ax) * j / n, az + (bz - az) * j / n]);
      if (pins.includes(P[k])) fix.add(o.length - 1);
    }
    for (let pass = 0; pass < 30; pass++) {
      for (let k = 1, prev = o[0]; k < o.length - 1; k++) {
        const cur = o[k];
        if (!fix.has(k)) o[k] = [0, 1].map(j => cur[j] * 0.5 + (prev[j] + o[k + 1][j]) * 0.25);
        prev = cur;
      }
    }
    roadSrc[i] = o;
  }
}

river.unshift([X(1174), Z(106)]);
river.splice(0, river.length, ...spline(river, 3));

/* laid out as straights, then eased into curves so the track never wobbles */
export const rail = (() => {
  const P = pts('1800,-220 1520,40 1440,150 1393,225 1360,260 1345,310 1365,370 1422,460 1422,640 1470,700 1560,735 1850,810');
  const o = [P[0]];
  for (let k = 1; k < P.length; k++) {
    const [ax, az] = P[k - 1], [bx, bz] = P[k], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 3.5) || 1;
    for (let j = 1; j <= n; j++) o.push([ax + (bx - ax) * j / n, az + (bz - az) * j / n]);
  }
  for (let pass = 0; pass < 14; pass++) {
    for (let k = 1, prev = o[0]; k < o.length - 1; k++) {
      const cur = o[k];
      o[k] = [0, 1].map(j => cur[j] * 0.5 + (prev[j] + o[k + 1][j]) * 0.25);
      prev = cur;
    }
  }
  return o;
})();

const nearestOnRail = q => rail.reduce((b, p) => Math.hypot(p[0] - q[0], p[1] - q[1]) < Math.hypot(b[0] - q[0], b[1] - q[1]) ? p : b);
const eased = l => {
  const o = [l[0]];
  for (let k = 1; k < l.length; k++) {
    const [ax, az] = l[k - 1], [bx, bz] = l[k], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 2.5) || 1;
    for (let j = 1; j <= n; j++) o.push([ax + (bx - ax) * j / n, az + (bz - az) * j / n]);
  }
  for (let pass = 0; pass < 10; pass++) {
    for (let k = 1, prev = o[0]; k < o.length - 1; k++) {
      const cur = o[k];
      o[k] = [0, 1].map(j => cur[j] * 0.5 + (prev[j] + o[k + 1][j]) * 0.25);
      prev = cur;
    }
  }
  return o;
};

export const railJ = nearestOnRail([X(1352), Z(285)]);
export const siding = eased([railJ, ...pts('1340,316 1332,350 1332,480')]);
export const spur = eased([
  siding.reduce((b, p) => Math.abs(p[1] - Z(346)) < Math.abs(b[1] - Z(346)) ? p : b),
  ...pts('1321,372 1316,398 1316,466')
]);
export const loop = eased([
  nearestOnRail([X(1418), Z(455)]),
  ...pts('1430,482 1438,508 1438,596 1431,628'),
  nearestOnRail([X(1422), Z(650)])
]);
export const yardTracks = [siding, spur, loop];
export const trackDist = (x, z) => Math.min(segDist(x, z, siding), segDist(x, z, spur), segDist(x, z, loop));

export const STN = { x0: 150, x1: 179, z0: -14, z1: 24 };
export const inStation = (x, z, m = 0) => x > STN.x0 - m && x < STN.x1 + m && z > STN.z0 - m && z < STN.z1 + m;

export const HUB = { x0: X(1220), x1: X(1334), z0: Z(650), z1: Z(736) };
export const inHub = (x, z, m = 0) => x > HUB.x0 - m && x < HUB.x1 + m && z > HUB.z0 - m && z < HUB.z1 + m;

export const YARD = { x0: X(964), x1: X(1046), z0: Z(668), z1: Z(778) };
export const inYard = (x, z, m = 0) => x > YARD.x0 - m && x < YARD.x1 + m && z > YARD.z0 - m && z < YARD.z1 + m;

export const EST = pts('975,625 1336,625 1336,742 1245,752 1222,848 1222,980 1064,980 1064,848 975,785');
export const estRing = [...EST, EST[0]];
export const inEstate = (x, z, m = 0) => x > 50 && (inPoly(x, z, EST) || (m > 0 && segDist(x, z, estRing) < m));

export const DEPOT = { x0: X(1068), x1: X(1218), z0: Z(848), z1: Z(978) };
export const inDepot = (x, z, m = 0) => x > DEPOT.x0 - m && x < DEPOT.x1 + m && z > DEPOT.z0 - m && z < DEPOT.z1 + m;

export const DA = pts('1085,88')[0];
export const DB = pts('1255,135')[0];
export const BOW = 7;

export function damAt(t, o = 0) {
  const cx = DB[0] - DA[0], cz = DB[1] - DA[1], L = Math.hypot(cx, cz), nx = -cz / L, nz = cx / L;
  const b = BOW * Math.sin(Math.PI * t), x = DA[0] + cx * t - nx * b, z = DA[1] + cz * t - nz * b;
  const k = BOW * Math.PI * Math.cos(Math.PI * t), tx = cx - nx * k, tz = cz - nz * k, l = Math.hypot(tx, tz);
  const mx = -tz / l, mz = tx / l;
  return [x + mx * o, z + mz * o, mx, mz];
}

const damLine = [];
for (let i = 0; i <= 24; i++) damLine.push(damAt(i / 24).slice(0, 2));

export const bank = spline([
  DB,
  ...pts('1292,100 1300,60 1345,10 1318,-70 1338,-135 1262,-172 1185,-235 1118,-188 1050,-170 1072,-95 1018,-35 1046,12 1032,55'),
  DA
], 5);

export const reservoir = [...damLine, ...bank.slice(1, -1)];
export const lakeBox = [0, 1].map(j => [Math.min(...reservoir.map(p => p[j])) - 19, Math.max(...reservoir.map(p => p[j])) + 19]);
export const nearLake = (x, z) => x > lakeBox[0][0] && x < lakeBox[0][1] && z > lakeBox[1][0] && z < lakeBox[1][1];
export const lake = (x, z) => {
  if (!nearLake(x, z)) return false;
  let inside = false;
  for (let i = 0, j = reservoir.length - 1; i < reservoir.length; j = i++) {
    const [ax, az] = reservoir[i], [bx, bz] = reservoir[j];
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside;
  }
  return inside;
};

export const riverWidth = (x, z) => (x > X(960) && z < Z(200) && z > -150 ? 11 : 7) + 1.3 * Math.sin(z * 0.11 + x * 0.04) + 0.7 * Math.sin(z * 0.29 - x * 0.17);

export function land(x, z) {
  let h = 1.9;
  for (const [px, pz, r, ph, flat] of PEAKS) {
    const d = Math.hypot(x - px, z - pz) / r;
    if (d < 1) {
      const k = Math.min(1, (1 - d) / (1 - flat));
      h = Math.max(h, 1.9 + ph * k * k * (3 - 2 * k));
    }
  }
  const n = Math.sin(x * 0.31 + z * 0.17) * Math.cos(z * 0.29 - x * 0.11) + 0.5 * Math.sin(x * 0.83 - z * 0.71) + 0.3 * Math.sin(x * 1.7 + z * 1.3);
  if (h > 2.6) h = Math.max(1.9, h + n * Math.min(1, (h - 2.6) / 6) * 2.2);
  const out = Math.max(Math.abs(x) - 192, Math.abs(z) - 147);
  if (out > 0) {
    const gap = Math.min(clamp((segDist(x, z, river) - 14) / 40), clamp((segDist(x, z, rail) - 6) / 30));
    h = Math.max(h, 1.9 + clamp(out / 90) * gap * (24 + 9 * Math.sin(x * 0.045 + z * 0.02) * Math.cos(z * 0.05) + 3 * n));
  }
  return h;
}

const pads = [
  [180, 440, 19], [212, 120, 19], [1305, 815, 15],
  ...'422,95 560,185 293,330 795,50 1240,230 1345,590 490,800 260,905 737,920 1132,780 1143,1010'
    .split(' ').map(s => [...s.split(',').map(Number), 4])
].map(([a, b, r]) => [X(a), Z(b), r, land(X(a), Z(b))]);

const quays = [[0, 12], [0, 14], [0, 15], [9, 2], [9, 3], [25, 1]].map(([r, i]) => ({
  l: [roadSrc[r][i - 1], roadSrc[r][i]],
  w: r < PAVED ? 3.3 : 1.5
}));
const quayAt = (x, z) => {
  let e = 1e9;
  for (const q of quays) e = Math.min(e, segDist(x, z, q.l) - q.w);
  return e;
};

export const DECK = 9.66;
export const damRoad = (() => {
  const ctl = c => pts(c).map(riverPush);
  const lead = (t, o) => {
    const a = damAt(t, 0.4), b = damAt(t + o * 0.02, 0.4), l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [[a[0] + (a[0] - b[0]) / l * 7, a[1] + (a[1] - b[1]) / l * 7], [a[0], a[1]]];
  };
  const smooth = P => {
    const c = [0];
    for (let i = 1; i < P.length; i++) c.push(c[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const L = c[c.length - 1], n = Math.ceil(L / 1.4), o = [];
    for (let k = 0, i = 1; k <= n; k++) {
      const d = L * k / n;
      while (i < P.length - 1 && c[i] < d) i++;
      const t = clamp((d - c[i - 1]) / (c[i] - c[i - 1] || 1));
      o.push([0, 1].map(j => P[i - 1][j] + (P[i][j] - P[i - 1][j]) * t));
    }
    for (let pass = 0; pass < 14; pass++) {
      for (let k = 1; k < o.length - 3; k++) o[k] = [0, 1].map(j => o[k][j] * 0.5 + (o[k - 1][j] + o[k + 1][j]) * 0.25);
    }
    return o;
  };
  const west = smooth(spline([...ctl('985,242 960,180 950,140 985,108'), ...lead(0, 1)], 8));
  const east = smooth(spline([...ctl('1110,300 1160,270 1240,250 1274,225 1298,196 1291,164'), ...lead(1, -1)], 8));
  const climb = (l, from) => {
    let d = 0;
    const c = l.map((p, i) => d += i ? Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0);
    const L = c[c.length - 1], f = riverPush(pts(from)[0]);
    let s = 0, m = 1e9;
    l.forEach((p, i) => {
      const q = Math.hypot(p[0] - f[0], p[1] - f[1]);
      if (q < m) { m = q; s = c[i]; }
    });
    return l.map((p, i) => {
      const t = clamp((c[i] - s) / (L - s - 1.5));
      return { x: p[0], z: p[1], y: 1.92 + (DECK - 1.92) * (t * 0.7 + t * t * (3 - 2 * t) * 0.3) };
    });
  };
  const deck = [];
  for (let i = 1; i < 24; i++) {
    const [x, z] = damAt(i / 24, 0.4);
    deck.push({ x, z, y: DECK, deck: true });
  }
  return [...climb(west, '960,180'), ...deck, ...climb(east, '1240,250').reverse()];
})();

export const damPts = damRoad.map(p => [p.x, p.z]);
roadSrc.push(damPts);
const damBox = [0, 1].map(j => [Math.min(...damPts.map(p => p[j])) - 14, Math.max(...damPts.map(p => p[j])) + 14]);

export function damNear(x, z) {
  if (x < damBox[0][0] || x > damBox[0][1] || z < damBox[1][0] || z > damBox[1][1]) return null;
  let d = 1e9, y = 0, deck = false;
  for (let i = 1; i < damRoad.length; i++) {
    const a = damRoad[i - 1], b = damRoad[i], dx = b.x - a.x, dz = b.z - a.z;
    const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1));
    const q = Math.hypot(x - a.x - t * dx, z - a.z - t * dz);
    if (q < d) { d = q; y = a.y + (b.y - a.y) * t; deck = a.deck && b.deck; }
  }
  return { d, y, deck };
}

export function H0(x, z) {
  let h = land(x, z);
  for (const [px, pz, r, y] of pads) {
    const d = Math.hypot(x - px, z - pz);
    if (d < r * 1.8) {
      const k = clamp((r * 1.8 - d) / (r * 0.8));
      h += (y - h) * k;
    }
  }
  const dr = Math.min(segDist(x, z, rail), x > 135 ? trackDist(x, z) : 1e9);
  if (dr < 30) h = Math.min(h, Math.max(1.9, 1.9 + (dr - 5) * 1.5));
  { const q = Math.hypot(Math.max(0, STN.x0 - x, x - STN.x1), Math.max(0, STN.z0 - z, z - STN.z1)); if (q < 7) h += (1.9 - h) * clamp((7 - q) / 5); }
  { const q = Math.hypot(Math.max(0, DEPOT.x0 - x, x - DEPOT.x1), Math.max(0, DEPOT.z0 - z, z - DEPOT.z1)); if (q < 9) h += (1.9 - h) * clamp((9 - q) / 8); }
  { const q = Math.hypot(Math.max(0, HUB.x0 - x, x - HUB.x1), Math.max(0, HUB.z0 - z, z - HUB.z1)); if (q < 9) h += (1.9 - h) * clamp((9 - q) / 8); }
  if (x > 50 && x < 165 && z > 10 && z < 120) {
    if (inEstate(x, z)) h = 1.9;
    else {
      const q = segDist(x, z, estRing);
      if (q < 6) h += (1.9 - h) * clamp((6 - q) / 5);
    }
  }
  { const q = Math.hypot(Math.max(0, YARD.x0 - x, x - YARD.x1), Math.max(0, YARD.z0 - z, z - YARD.z1)); if (q < 9) h += (1.9 - h) * clamp((9 - q) / 8); }
  if (lake(x, z)) return Math.max(-2, 6.7 - segDist(x, z, bank) * 0.75 + Math.sin(x * 0.9) * Math.cos(z * 0.7) * 0.25);
  const db = nearLake(x, z) ? segDist(x, z, bank) : 99;
  if (db < 18) h = Math.max(h, db < 2.5 ? 6.7 + db * 0.8 : 1.9 + 6.8 * clamp((18 - db) / 10));
  const d = segDist(x, z, river), w = riverWidth(x, z);
  if (d < w + 4) {
    const k = Math.max(0, (d - w) / 4);
    h = -2.2 + (h + 2.2) * k;
    if (d > w - 4) {
      const e = quayAt(x, z);
      if (e < 3) h = Math.max(h, 1.9 - Math.max(0, e) * 1.6);
    }
  }
  return h;
}

let grade = null;
function buildGrade() {
  const g = new Map();
  roadSrc.forEach((l, ri) => {
    if (ri < PAVED || l === damPts) return;
    const P = [];
    for (let k = 1; k < l.length; k++) {
      const [ax, az] = l[k - 1], [bx, bz] = l[k], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.5) || 1;
      for (let j = 0; j < n; j++) P.push([ax + (bx - ax) * j / n, az + (bz - az) * j / n]);
    }
    P.push(l[l.length - 1]);
    const raw = P.map(p => H0(p[0], p[1]));
    const y = raw.slice();
    for (let pass = 0; pass < 4; pass++) {
      const o = y.slice();
      for (let i = 1; i < y.length - 1; i++) {
        const w = Math.min(5, i, y.length - 1 - i);
        let t = 0;
        for (let j = i - w; j <= i + w; j++) t += o[j];
        y[i] = t / (2 * w + 1);
      }
    }
    for (let i = 1; i < P.length; i++) {
      const [ax, az] = P[i - 1], [bx, bz] = P[i];
      if (raw[i] < 1.85 || raw[i - 1] < 1.85 || segDist(ax, az, rail) < 7) continue;
      const seg = [ax, az, bx, bz, y[i - 1], y[i]];
      for (let cx = Math.floor((Math.min(ax, bx) - 5) / 8); cx <= Math.floor((Math.max(ax, bx) + 5) / 8); cx++) {
        for (let cz = Math.floor((Math.min(az, bz) - 5) / 8); cz <= Math.floor((Math.max(az, bz) + 5) / 8); cz++) {
          const key = cx * 999 + cz;
          if (!g.has(key)) g.set(key, []);
          g.get(key).push(seg);
        }
      }
    }
  });
  return g;
}

export function H1(x, z) {
  const h = H0(x, z);
  if (!grade) grade = buildGrade();
  const c = grade.get(Math.floor(x / 8) * 999 + Math.floor(z / 8));
  if (!c || h < 1.85) return h;
  let d = 5, y = h;
  for (const [ax, az, bx, bz, ya, yb] of c) {
    const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1));
    const q = Math.hypot(x - ax - t * dx, z - az - t * dz);
    if (q < d) { d = q; y = ya + (yb - ya) * t; }
  }
  return Math.max(1.86, h + (y - h) * clamp((5 - d) / 2.6));
}

export function HD(x, z) {
  const h = H1(x, z), r = damNear(x, z);
  if (!r || lake(x, z)) return h;
  if (r.deck) return Math.min(h, 9.2 + Math.max(0, r.d - 3.6) * 1.6);
  const m = Math.max(0, r.d - 3.4) * 1.3;
  return Math.min(Math.max(h, r.y - 0.12 - m), r.y - 0.12 + m);
}

/* ---------- the highway: tunnel to tunnel, with two roundabout interchanges ---------- */
export const HZ = 142, EXITS = [0, 135], RIVX = -103, PORTAL = 221;
export const hwLine = (() => {
  const c = spline([[-262, 142], [-222, 142], [-170, 142], [-120, 141], [-60, 143.5], [0, 142], [65, 140.5], [135, 142], [185, 142.5], [222, 142], [262, 142]], 24);
  const out = [];
  const rise = (x, at, full, run) => { const t = clamp((full + run - Math.abs(x - at)) / run); return t * t * (3 - 2 * t); };
  for (let x = -PORTAL - 2, i = 0; x <= PORTAL + 2; x += 2) {
    while (c[i + 1][0] < x) i++;
    const [a, b] = [c[i], c[i + 1]], z = a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0] || 1);
    out.push({ x, z, y: 2 + Math.max(3.6 * rise(x, EXITS[0], 13, 28), 3.6 * rise(x, EXITS[1], 13, 28), 2.8 * rise(x, RIVX, 17, 22)) });
  }
  return out;
})();

export const hwAt = x => hwLine[Math.max(0, Math.min(hwLine.length - 1, Math.round((x - hwLine[0].x) / 2)))];

export const SLIPS = [];
for (const xi of EXITS) {
  for (const d of [1, -1]) {
    for (const kind of ['off', 'on']) {
      const s = (kind === 'off' ? -1 : 1) * d;
      const q = [[82, 4.4], [70, 6.0], [56, 7.2], [40, 10.2], [24, 13.8], [10, 15.6], [0, 16]].map(([a, b]) => {
        const x = xi + s * a;
        return [x, hwAt(x).z - d * b];
      });
      if (kind === 'on') q.reverse();
      SLIPS.push({ xi, d, kind, l: spline(q, 6) });
    }
  }
}

let hwGrid = null;
function buildHw() {
  const g = new Map();
  const add = (a, b, half) => {
    const seg = [a, b, half], r = half + 9;
    for (let cx = Math.floor((Math.min(a.x, b.x) - r) / 12); cx <= Math.floor((Math.max(a.x, b.x) + r) / 12); cx++) {
      for (let cz = Math.floor((Math.min(a.z, b.z) - r) / 12); cz <= Math.floor((Math.max(a.z, b.z) + r) / 12); cz++) {
        const k = cx * 999 + cz;
        if (!g.has(k)) g.set(k, []);
        g.get(k).push(seg);
      }
    }
  };
  hwLine.forEach((b, i) => {
    b.br = EXITS.some(e => Math.abs(b.x - e) < 7.5) || [-5, 0, 5].some(k => HD(b.x, b.z + k) < 1.55);
    if (i) add(hwLine[i - 1], b, 7.2);
  });
  for (const k of g.values()) for (let i = k.length - 1; i >= 0; i--) if (k[i][0].br || k[i][1].br) k.splice(i, 1);
  for (const sl of SLIPS) for (let i = 1; i < sl.l.length; i++) add({ x: sl.l[i - 1][0], z: sl.l[i - 1][1], y: 2 }, { x: sl.l[i][0], z: sl.l[i][1], y: 2 }, 3.0);
  for (const l of [roadSrc[PAVED - 2], roadSrc[PAVED - 1]]) for (let i = 1; i < l.length; i++) add({ x: l[i - 1][0], z: l[i - 1][1], y: 2 }, { x: l[i][0], z: l[i][1], y: 2 }, 3.8);
  for (const xi of EXITS) for (const d of [1, -1]) {
    const rz = hwAt(xi).z - d * 16;
    add({ x: xi - 2, z: rz, y: 2 }, { x: xi + 2, z: rz, y: 2 }, 8.5);
  }
  return g;
}

export const hwClear = (x, z, m) => {
  if (z < HZ - 34 - m || z > HZ + 34 + m) return false;
  const a = hwAt(x);
  if (Math.abs(x) < PORTAL && Math.abs(z - a.z) < 7 + m) return true;
  return SLIPS.some(sl => Math.abs(x - sl.xi) < 84 + m && segDist(x, z, sl.l) < 2.2 + m);
};

export function H(x, z) {
  const h = HD(x, z);
  if (!hwGrid) hwGrid = buildHw();
  const c = hwGrid.get(Math.floor(x / 12) * 999 + Math.floor(z / 12));
  if (!c) return h;
  let best = 9, y = 0;
  const open_ = EXITS.some(e => Math.abs(x - e) < 6.6);
  for (const [a, b, half] of c) {
    if (open_ && half > 6) continue;
    const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1));
    const e = Math.hypot(x - a.x - t * dx, z - a.z - t * dz) - half;
    if (e < best) { best = e; y = a.y + (b.y - a.y) * t; }
  }
  if (best >= 9) return h;
  const m = Math.max(0, best) * 1.1;
  return Math.min(Math.max(h, y - 0.15 - m), y - 0.15 + m);
}

export const roadY = (x, z) => {
  const r = damNear(x, z);
  return r && r.d < 3 ? r.y : Math.max(H(x, z), 1.9) + 0.02;
};

export const depthAt = (x, z) => (lake(x, z) ? 7 : 0.15) - H(x, z);
export const levelAt = (x, z) => (lake(x, z) ? 7 : 0.15);
