import * as THREE from 'three';
import { rnd, pick } from '../core/math.js';
import { damPts, roadY, hwLine, SLIPS, EXITS, PORTAL } from '../world/terrain.js';

export function createTrafficSystem({ scene, nodes, nearest, inSquare, routeCache, key, move }) {
  const headMat = new THREE.MeshBasicMaterial({ color: 0x777766 });
  const tailDimMat = new THREE.MeshBasicMaterial({ color: 0x772222 });
  const tailBrakeMat = new THREE.MeshBasicMaterial({ color: 0xff2a1f });
  const wheelG = new THREE.CylinderGeometry(0.33, 0.33, 0.25, 10).rotateZ(Math.PI / 2);
  const dark = new THREE.MeshLambertMaterial({ color: 0x17191c });
  const glassM = new THREE.MeshPhongMaterial({ color: 0x223a4c, shininess: 120 });
  const blobG = new THREE.CircleGeometry(0.55, 14).rotateX(-Math.PI / 2);
  const blobM = new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.22, depthWrite: false });
  const lam = c => new THREE.MeshLambertMaterial({ color: c });
  const part = (g, m, x, y, z, to) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); to.add(o); return o; };
  const cube = (w, h, d, m, x, y, z, to) => part(new THREE.BoxGeometry(w, h, d), m, x, y, z, to);

  const cars = [];
  for (let i = 0; i < 11; i++) {
    const g = new THREE.Group(), van = i % 4 === 3;
    const paint = new THREE.MeshPhongMaterial({ color: pick([0xe0b23a, 0xd8d8d8, 0xb23a32, 0x3a5f9a, 0x333333, 0x2f7d5a]), shininess: 60 });
    cube(1.35, 0.55, 2.6, paint, 0, 0.62, 0, g);
    if (van) {
      cube(1.35, 0.85, 1.9, paint, 0, 1.3, -0.3, g);
      cube(1.2, 0.5, 0.1, glassM, 0, 1.38, 0.67, g);
    } else {
      cube(1.18, 0.5, 1.35, glassM, 0, 1.13, -0.15, g);
      cube(1.2, 0.09, 1.05, paint, 0, 1.42, -0.2, g);
    }
    part(blobG, blobM, 0, 0.07, 0, g).scale.set(1.7, 1, 3);
    for (const x of [-0.68, 0.68]) for (const z of [-0.85, 0.85]) part(wheelG, dark, x, 0.34, z, g);
    const tails = [];
    for (const x of [-0.45, 0.45]) {
      cube(0.28, 0.18, 0.06, headMat, x, 0.68, 1.32, g);
      tails.push(cube(0.28, 0.18, 0.06, tailDimMat, x, 0.68, -1.32, g));
    }
    scene.add(g);
    let n = nearest(400 + rnd() * 480, 260 + rnd() * 380);
    while (inSquare(nodes[n]) || !nodes[n].paved) n = nearest(400 + rnd() * 480, 260 + rnd() * 380);
    for (let t = 0; t < 40 && cars.some(o => Math.hypot(o.x - nodes[n].x, o.z - nodes[n].z) < 9); t++) {
      const m = nearest(100 + rnd() * 900, 230 + rnd() * 620);
      if (nodes[m].paved && !inSquare(nodes[m])) n = m;
    }
    g.position.set(nodes[n].x, 2, nodes[n].z);
    g.rotation.order = 'YXZ';
    cars.push({ at: n, x: nodes[n].x, z: nodes[n].z, path: [], mesh: g, tails, off: 0.85, v: 6 + rnd() * 3 });
  }

  const pavedNodes = nodes.map((_, i) => i).filter(i => nodes[i].paved && nodes[i].z < 95 && !inSquare(nodes[i]) && nodes[i].e.size);
  const damChain = [];
  for (const q of damPts) {
    const k = key(q[0], q[1]);
    if (damChain[damChain.length - 1] !== k) damChain.push(k);
  }
  const damMid = damChain[damChain.length >> 1];
  const busStops = [nearest(560, 450), damMid, nearest(870, 420), nearest(190, 820)];

  {
    const g = new THREE.Group(), paint = lam(0x2f7f86), cream = lam(0xeee7d2);
    g.rotation.order = 'YXZ';
    cube(1.55, 0.6, 3.9, paint, 0, 0.68, 0, g);
    cube(1.45, 0.65, 3.7, glassM, 0, 1.3, 0, g);
    for (const z of [-1.82, -0.9, 0, 0.9, 1.82]) cube(1.53, 0.65, 0.12, cream, 0, 1.3, z, g);
    cube(1.58, 0.2, 3.9, cream, 0, 1.72, 0, g);
    part(blobG, blobM, 0, 0.07, 0, g).scale.set(1.9, 1, 4.4);
    for (const x of [-0.75, 0.75]) for (const z of [-1.3, 1.3]) part(wheelG, dark, x, 0.34, z, g);
    const tails = [];
    for (const x of [-0.5, 0.5]) {
      cube(0.28, 0.18, 0.06, headMat, x, 0.68, 1.96, g);
      tails.push(cube(0.28, 0.18, 0.06, tailDimMat, x, 0.68, -1.96, g));
    }
    const at = nodes[busStops[0]];
    scene.add(g);
    g.position.set(at.x, roadY(at.x, at.z), at.z);
    cars.push({ bus: true, leg: 1, at: busStops[0], x: at.x, z: at.z, path: [], mesh: g, tails, off: 0.9, v: 6 });
  }

  busStops.forEach(i => {
    const n = nodes[i], o = nodes[[...n.e][0]], l = Math.hypot(o.x - n.x, o.z - n.z) || 1;
    const x = n.x - (o.z - n.z) / l * 2.45, z = n.z + (o.x - n.x) / l * 2.45, y = roadY(n.x, n.z), g = new THREE.Group();
    g.position.set(x, y, z);
    cube(0.1, 2.4, 0.1, dark, 0, 1.2, 0, g);
    cube(0.55, 0.55, 0.55, lam(0xf0bb2a), 0, 2.55, 0, g);
    scene.add(g);
  });

  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group(), shirt = lam([0xd8493a, 0x3f6fc4, 0xe0a920][i]);
    const rim = new THREE.TorusGeometry(0.34, 0.06, 6, 14).rotateY(Math.PI / 2);
    g.rotation.order = 'YXZ';
    for (const z of [-0.52, 0.52]) part(rim, dark, 0, 0.4, z, g);
    cube(0.08, 0.08, 1.05, shirt, 0, 0.55, 0, g);
    cube(0.08, 0.5, 0.08, shirt, 0, 0.65, -0.25, g);
    cube(0.08, 0.6, 0.08, dark, 0, 0.7, 0.45, g);
    cube(0.34, 0.6, 0.28, shirt, 0, 1.22, -0.12, g);
    cube(0.12, 0.55, 0.14, dark, -0.1, 0.72, -0.12, g);
    cube(0.12, 0.55, 0.14, dark, 0.1, 0.72, -0.12, g);
    part(new THREE.SphereGeometry(0.2, 8, 6), lam(0xc79a7b), 0, 1.72, -0.02, g);
    const n = i ? nearest(...[[500, 470], [860, 550]][i - 1]) : damChain[2];
    scene.add(g);
    g.position.set(nodes[n].x, roadY(nodes[n].x, nodes[n].z), nodes[n].z);
    cars.push({ bike: true, at: n, x: nodes[n].x, z: nodes[n].z, path: [], mesh: g, off: 1.35, v: 3.8 + i * 0.3 });
  }

  /* highway traffic */
  const lanePath = (d, lane) => {
    const out = hwLine.map(p => ({ x: p.x, y: p.y, z: p.z - d * lane }));
    return d > 0 ? out : out.reverse();
  };
  function tripFor(d, lane, kind, xi) {
    const main = lanePath(d, lane);
    if (kind === 'through') return main;
    const sl = SLIPS.find(q => q.xi === xi && q.d === d && q.kind === kind);
    const pts_ = sl.l.map(([x, z]) => ({ x, z, y: 2 }));
    return kind === 'off' ? main.filter(p => (p.x - pts_[0].x) * d < 0).concat(pts_) : pts_.concat(main.filter(p => (p.x - pts_[pts_.length - 1].x) * d > 1));
  }
  function rig(type, hue) {
    const g = new THREE.Group(), paint = lam(hue);
    g.rotation.order = 'YXZ';
    if (type === 'lorry') {
      cube(1.8, 0.3, 5.2, dark, 0, 0.45, 0, g);
      cube(1.9, 1.4, 1.4, paint, 0, 1.25, 1.85, g);
      cube(1.6, 0.55, 0.1, glassM, 0, 1.45, 2.52, g);
      cube(1.95, 1.5, 3.6, lam(0xeae6da), 0, 1.35, -0.75, g);
      for (const z of [1.85, -1.1, -2.1]) for (const x of [-0.9, 0.9]) part(wheelG, dark, x, 0.34, z, g);
      for (const x of [-0.6, 0.6]) { cube(0.28, 0.18, 0.06, headMat, x, 0.68, 2.56, g); cube(0.28, 0.18, 0.06, tailDimMat, x, 0.68, -2.56, g); }
    } else {
      cube(1.35, 0.55, 2.6, paint, 0, 0.62, 0, g);
      cube(1.18, 0.5, 1.35, glassM, 0, 1.13, -0.15, g);
      cube(1.2, 0.09, 1.05, paint, 0, 1.42, -0.2, g);
      for (const x of [-0.68, 0.68]) for (const z of [-0.85, 0.85]) part(wheelG, dark, x, 0.34, z, g);
      for (const x of [-0.45, 0.45]) { cube(0.28, 0.18, 0.06, headMat, x, 0.68, 1.32, g); cube(0.28, 0.18, 0.06, tailDimMat, x, 0.68, -1.32, g); }
    }
    scene.add(g);
    return g;
  }
  function newTrip(c, start = 0) {
    const d = Math.random() < 0.5 ? 1 : -1;
    c.d = d;
    c.lane = c.type === 'car' && Math.random() < 0.5 ? 1.5 : 3.5;
    c.trip = tripFor(d, c.lane, Math.random() < 0.14 ? 'off' : Math.random() < 0.14 ? 'on' : 'through', EXITS[Math.random() < 0.5 ? 0 : 1]);
    c.i = Math.min(c.trip.length - 2, Math.floor(start * (c.trip.length - 2)));
    c.s = 0;
    c.v = c.type === 'lorry' ? 14 : 18 + Math.random() * 5;
    c.mesh.visible = true;
  }
  function hwStep(c, dt) {
    const P = c.trip, m = c.mesh, a = P[c.i], b = P[c.i + 1];
    const L = Math.hypot(b.x - a.x, b.z - a.z) || 1, f = Math.min(1, c.s / L);
    const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f, z = a.z + (b.z - a.z) * f;
    let ahead = 1e9;
    for (const o of cars) {
      if (!o.trip || o === c || o.d !== c.d || Math.abs(o.lane - c.lane) > 0.6) continue;
      const g = (o.mesh.position.x - x) * c.d;
      if (g > 0 && g < ahead) ahead = g;
    }
    const want = ahead < 10 ? 0 : ahead < 22 ? Math.max(4, c.v * (ahead - 10) / 12) : c.v;
    c.cur = (c.cur ?? c.v) + (want - (c.cur ?? c.v)) * Math.min(1, dt * 4);
    c.s += c.cur * dt;
    while (c.i < P.length - 2 && c.s >= Math.hypot(P[c.i + 1].x - P[c.i].x, P[c.i + 1].z - P[c.i].z)) {
      c.s -= Math.hypot(P[c.i + 1].x - P[c.i].x, P[c.i + 1].z - P[c.i].z);
      c.i++;
    }
    if (c.i >= P.length - 2 && c.s >= Math.hypot(P[c.i + 1].x - P[c.i].x, P[c.i + 1].z - P[c.i].z)) { newTrip(c); return; }
    const p = P[c.i], q = P[c.i + 1], l2 = Math.hypot(q.x - p.x, q.z - p.z) || 1, t = c.s / l2;
    m.position.set(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t, p.z + (q.z - p.z) * t);
    m.rotation.set(-Math.atan2(q.y - p.y, l2), Math.atan2(q.x - p.x, q.z - p.z), 0);
    m.visible = Math.abs(m.position.x) < PORTAL;
  }
  for (let i = 0; i < 16; i++) {
    const type = i % 3 === 0 ? 'lorry' : 'car';
    const c = { type, mesh: rig(type, pick([0xd9d6cc, 0x2d4a73, 0xb4513a, 0x3f7a4a, 0xe0b23a, 0x34383d, 0x7b3b44])) };
    newTrip(c, (i + Math.random() * 0.6) / 16);
    hwStep(c, 0);
    cars.push(c);
  }

  function drive(c) {
    if (c.bus) {
      c.path = routeCache.get(c.at, busStops[c.leg], true);
      if (!c.path.length) c.leg = (c.leg + 1) % busStops.length;
      return;
    }
    for (let t = 0; t < 30; t++) {
      const i = pick(pavedNodes);
      if (i !== c.at) { c.path = routeCache.get(c.at, i, true); if (c.path.length) break; }
    }
    if (!c.path.length && c.bike) {
      const e = [...nodes[c.at].e].filter(j => nodes[j].paved);
      if (e.length) c.path = [pick(e)];
    }
  }

  function respawn(c) {
    for (let t = 0; t < 30; t++) {
      const i = pick(pavedNodes), n = nodes[i];
      if (!cars.some(o => o !== c && Math.hypot(o.x - n.x, o.z - n.z) < 8)) {
        c.at = i; c.x = n.x; c.z = n.z; c.path = []; c.wait = 0;
        c.mesh.position.set(n.x, roadY(n.x, n.z), n.z);
        return;
      }
    }
  }

  const nearFolk = [];
  const nearCars = [];

  function stepTraffic(dt, mode, me, folkGrid, carGrid) {
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      if (c.trip) { hwStep(c, dt); continue; }
      if (c.dwell > 0) {
        c.dwell -= dt;
        c.moving = false;
        if (c.tails) { const m = tailBrakeMat; c.tails[0].material = m; c.tails[1].material = m; }
        continue;
      }
      if (!c.path.length) drive(c);
      if (c.trip) continue;

      const n = c.path.length ? nodes[c.path[0]] : c;
      const hx = n.x - c.x, hz = n.z - c.z, hl = Math.hypot(hx, hz), m = c.mesh;
      const dir = hl > 0.05 ? Math.atan2(hx, hz) : m.rotation.y;
      const fx = Math.sin(dir), fz = Math.cos(dir), px = c.x + fz * c.off, pz = c.z - fx * c.off;
      const ahead = (x, z, len, half) => {
        const dx = x - px, dz = z - pz, f = dx * fx + dz * fz;
        return f > 0 && f < len && Math.abs(dx * fz - dz * fx) < half;
      };

      folkGrid.query(px, pz, 6, nearFolk);
      let resident = false;
      for (let k = 0; k < nearFolk.length; k++) {
        const p = nearFolk[k];
        if (p.mesh.visible && ahead(p.mesh.position.x, p.mesh.position.z, 4.2, 1.35)) { resident = true; break; }
      }
      const person = resident || (mode === 'walk' && ahead(me.x, me.z, 4.6, 1.4));

      carGrid.query(px, pz, 6, nearCars);
      let car = false, solidAhead = false;
      for (let k = 0; k < nearCars.length; k++) {
        const o = nearCars[k];
        if (o === c) continue;
        const q = o.mesh.position;
        if (Math.abs(q.y - m.position.y) > 1.5) continue;
        const same = Math.cos(o.mesh.rotation.y - dir);
        if (!car) {
          if (same > 0.3) car = ahead(q.x, q.z, 3.8, 1.3);
          else if (same >= -0.6) car = o.idx < i ? ahead(q.x, q.z, 4, 2.2) : ahead(q.x, q.z, 2.6, 1.2);
        }
        const dx = q.x - px, dz = q.z - pz, now2 = Math.hypot(dx, dz);
        if (now2 < 2.6 && Math.hypot(dx - fx * dt * c.v, dz - fz * dt * c.v) < Math.min(now2, 1.5)) {
          solidAhead = true;
        }
        if (car && solidAhead) break;
      }

      c.moving = !person && !car && !solidAhead;
      c.wait = resident || car || solidAhead || c.stuck ? (c.wait || 0) + dt : 0;
      const old = { x: c.x, z: c.z, at: c.at, path: c.path.slice(), ry: m.rotation.y, p: m.position.clone() };
      move(c, c.moving ? dt * c.v : 0);
      if (c.wait > 7) respawn(c);
      const r = m.rotation.y;
      m.position.x += Math.cos(r) * c.off;
      m.position.z -= Math.sin(r) * c.off;
      {
        const sx = Math.sin(r) * 1.2, sz = Math.cos(r) * 1.2;
        m.rotation.x = -Math.atan2(roadY(c.x + sx, c.z + sz) - roadY(c.x - sx, c.z - sz), 2.4);
      }

      const closer = (q, near) => {
        const d = Math.hypot(q.x - m.position.x, q.z - m.position.z);
        return d < near && d < Math.hypot(q.x - old.p.x, q.z - old.p.z);
      };
      let stuckHit = false;
      if (c.moving) {
        carGrid.query(m.position.x, m.position.z, 4, nearCars);
        for (let k = 0; k < nearCars.length; k++) {
          const o = nearCars[k];
          if (o !== c && Math.abs(o.mesh.position.y - m.position.y) < 1.5 && closer(o.mesh.position, 1.4)) { stuckHit = true; break; }
        }
        if (!stuckHit) {
          folkGrid.query(m.position.x, m.position.z, 4, nearFolk);
          for (let k = 0; k < nearFolk.length; k++) {
            const p = nearFolk[k];
            if (p.mesh.visible && closer(p.mesh.position, 1.3)) { stuckHit = true; break; }
          }
        }
      }
      c.stuck = stuckHit;
      if (c.bus && c.moving && !c.path.length && c.at === busStops[c.leg]) {
        c.dwell = 3.5;
        c.leg = (c.leg + 1) % busStops.length;
      }
      if (c.stuck) {
        c.moving = false;
        c.x = old.x; c.z = old.z; c.at = old.at; c.path = old.path;
        m.rotation.y = old.ry; m.position.copy(old.p);
        c.wait += dt;
      }
      if (c.tails) {
        const tm = c.moving ? tailDimMat : tailBrakeMat;
        c.tails[0].material = tm;
        c.tails[1].material = tm;
      }
    }
  }

  cars.forEach((c, idx) => { c.idx = idx; });

  return { cars, headMat, tailDimMat, stepTraffic };
}
