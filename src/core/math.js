import * as THREE from 'three';

export const V = THREE.Vector3;
export const UP = new V(0, 1, 0);

let seed = 7;
export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export const pick = a => a[Math.floor(rnd() * a.length)];

let fseed = 7;
export const fr = (a = 0, b = 1) => a + ((fseed = (fseed * 48271) % 2147483647) / 2147483647) * (b - a);

/* Map coordinates are pixels on a 1448x1086 plan of the valley */
export const X = p => (p - 724) / 4;
export const Z = p => (p - 543) / 4;
export const pts = s => s.split(' ').map(q => {
  const [a, b] = q.split(',').map(Number);
  return [X(a), Z(b)];
});

export const clamp = v => Math.max(0, Math.min(1, v));
export const within = (t, a, b) => (a < b ? t >= a && t < b : t >= a || t < b);

export const segDist = (x, z, l) => {
  let m = 1e9;
  for (let i = 1; i < l.length; i++) {
    const [ax, az] = l[i - 1];
    const [bx, bz] = l[i];
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    m = Math.min(m, Math.hypot(x - ax - t * dx, z - az - t * dz));
  }
  return m;
};

export const spline = (P, n = 4) => {
  const out = [];
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[Math.max(0, i - 1)];
    const b = P[i];
    const c = P[i + 1];
    const d = P[Math.min(P.length - 1, i + 2)];
    for (let k = 0; k < n; k++) {
      const t = k / n;
      out.push([0, 1].map(j => 0.5 * (
        2 * b[j] +
        (c[j] - a[j]) * t +
        (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t +
        (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t
      )));
    }
  }
  out.push(P[P.length - 1]);
  return out;
};

export const inPoly = (x, z, P) => {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [ax, az] = P[i];
    const [bx, bz] = P[j];
    if ((az > z) !== (bz > z) && x < ax + (bx - ax) * (z - az) / (bz - az)) c = !c;
  }
  return c;
};
