import * as THREE from 'three';
import { rnd, pick } from '../core/math.js';
import { damPts, roadY, hwLine, SLIPS, EXITS, PORTAL } from '../world/terrain.js';

export function createTrafficSystem({ scene, nodes, nearest, inSquare, routeCache, key, move }) {
  const headMat = new THREE.MeshBasicMaterial({ color: 0x777766 });
  const tailDimMat = new THREE.MeshBasicMaterial({ color: 0x772222 });
  const tailBrakeMat = new THREE.MeshBasicMaterial({ color: 0xff2a1f });
  const amberMat = new THREE.MeshBasicMaterial({ color: 0xf09b28 });
  const taxiSignMat = new THREE.MeshBasicMaterial({ color: 0xffe680 });

  const tireG = new THREE.CylinderGeometry(0.33, 0.33, 0.24, 12).rotateZ(Math.PI / 2);
  const rimG = new THREE.CylinderGeometry(0.19, 0.19, 0.26, 10).rotateZ(Math.PI / 2);
  const hubG = new THREE.CylinderGeometry(0.08, 0.08, 0.27, 8).rotateZ(Math.PI / 2);

  const dark = new THREE.MeshLambertMaterial({ color: 0x17191c });
  const trimM = new THREE.MeshLambertMaterial({ color: 0x2a2e33 });
  const alloyM = new THREE.MeshPhongMaterial({ color: 0xc4cad0, shininess: 80 });
  const chromeM = new THREE.MeshPhongMaterial({ color: 0xd8dde2, shininess: 110 });
  const glassM = new THREE.MeshPhongMaterial({ color: 0x1f3648, shininess: 130, specular: 0x9ec0d8 });
  const blobG = new THREE.CircleGeometry(0.55, 14).rotateX(-Math.PI / 2);
  const blobM = new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.22, depthWrite: false });
  const lam = c => new THREE.MeshLambertMaterial({ color: c });

  const part = (g, m, x, y, z, to) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    to.add(o);
    return o;
  };
  const cube = (w, h, d, m, x, y, z, to) => part(new THREE.BoxGeometry(w, h, d), m, x, y, z, to);

  const addWheel = (x, y, z, to, scale = 1) => {
    const w = new THREE.Group();
    w.position.set(x, y, z);
    if (scale !== 1) w.scale.setScalar(scale);
    w.add(
      new THREE.Mesh(tireG, dark),
      new THREE.Mesh(rimG, alloyM),
      new THREE.Mesh(hubG, chromeM)
    );
    to.add(w);
  };

  const addMirrors = (halfW, y, z, paint, to) => {
    for (const s of [-1, 1]) {
      cube(0.14, 0.09, 0.12, paint, s * (halfW + 0.06), y, z, to);
    }
  };

  const addLights = (halfW, y, frontZ, rearZ, to, includeTails = true) => {
    const tails = [];
    for (const s of [-1, 1]) {
      cube(0.24, 0.14, 0.05, headMat, s * halfW, y, frontZ, to);
      cube(0.08, 0.12, 0.05, amberMat, s * (halfW + 0.14), y, frontZ - 0.01, to);
      if (includeTails) {
        tails.push(cube(0.26, 0.15, 0.05, tailDimMat, s * halfW, y, rearZ, to));
      } else {
        cube(0.26, 0.15, 0.05, tailDimMat, s * halfW, y, rearZ, to);
      }
    }
    return tails;
  };

  /**
   * Builds a detailed, realistic low-poly vehicle by body type.
   */
  function buildVehicle(kind, hue) {
    const g = new THREE.Group();
    g.rotation.order = 'YXZ';
    const paint = new THREE.MeshPhongMaterial({ color: hue, shininess: 65, specular: 0x404448 });

    if (kind === 'sedan' || kind === 'taxi') {
      const bodyPaint = kind === 'taxi' ? new THREE.MeshPhongMaterial({ color: 0xe8b92c, shininess: 65 }) : paint;
      // Lower chassis & bumpers
      cube(1.44, 0.36, 2.86, bodyPaint, 0, 0.48, 0, g);
      cube(1.46, 0.16, 0.14, trimM, 0, 0.34, 1.44, g);
      cube(1.46, 0.16, 0.14, trimM, 0, 0.34, -1.44, g);
      // Hood & trunk slope
      cube(1.38, 0.14, 0.85, bodyPaint, 0, 0.72, 0.92, g);
      cube(0.68, 0.14, 0.06, trimM, 0, 0.54, 1.45, g); // grille
      // Cabin with angled windscreen
      cube(1.26, 0.48, 1.24, glassM, 0, 0.96, -0.1, g);
      cube(1.28, 0.09, 1.04, bodyPaint, 0, 1.23, -0.14, g);
      // Pillars & mirrors
      addMirrors(0.7, 0.8, 0.48, bodyPaint, g);
      if (kind === 'taxi') {
        cube(0.46, 0.16, 0.22, taxiSignMat, 0, 1.35, -0.05, g);
        cube(1.46, 0.08, 2.2, trimM, 0, 0.54, 0, g);
      }
      part(blobG, blobM, 0, 0.07, 0, g).scale.set(1.75, 1, 3.2);
      for (const x of [-0.68, 0.68]) for (const z of [-0.92, 0.92]) addWheel(x, 0.33, z, g);
      const tails = addLights(0.48, 0.56, 1.45, -1.45, g);
      return { g, tails };
    }

    if (kind === 'hatch') {
      cube(1.4, 0.38, 2.48, paint, 0, 0.48, 0, g);
      cube(1.42, 0.14, 0.12, trimM, 0, 0.34, 1.25, g);
      cube(1.42, 0.14, 0.12, trimM, 0, 0.34, -1.25, g);
      cube(1.34, 0.12, 0.65, paint, 0, 0.72, 0.82, g);
      cube(0.62, 0.14, 0.05, trimM, 0, 0.54, 1.25, g);
      cube(1.24, 0.48, 1.34, glassM, 0, 0.96, -0.25, g);
      cube(1.26, 0.09, 1.22, paint, 0, 1.23, -0.28, g);
      cube(1.22, 0.06, 0.16, trimM, 0, 1.25, -0.94, g); // rear spoiler
      addMirrors(0.68, 0.8, 0.38, paint, g);
      part(blobG, blobM, 0, 0.07, 0, g).scale.set(1.7, 1, 2.8);
      for (const x of [-0.66, 0.66]) for (const z of [-0.82, 0.82]) addWheel(x, 0.32, z, g, 0.95);
      const tails = addLights(0.46, 0.58, 1.25, -1.25, g);
      return { g, tails };
    }

    if (kind === 'suv') {
      cube(1.52, 0.44, 2.95, paint, 0, 0.58, 0, g);
      cube(1.54, 0.18, 0.16, trimM, 0, 0.38, 1.48, g);
      cube(1.54, 0.18, 0.16, trimM, 0, 0.38, -1.48, g);
      cube(1.44, 0.16, 0.88, paint, 0, 0.86, 0.96, g);
      cube(0.76, 0.18, 0.06, chromeM, 0, 0.64, 1.49, g);
      cube(1.38, 0.54, 1.68, glassM, 0, 1.12, -0.34, g);
      cube(1.4, 0.1, 1.56, paint, 0, 1.42, -0.36, g);
      // Roof rails
      for (const x of [-0.54, 0.54]) cube(0.06, 0.07, 1.38, trimM, x, 1.5, -0.36, g);
      // Rear spare wheel
      part(tireG, dark, 0, 0.82, -1.56, g).rotation.y = Math.PI / 2;
      addMirrors(0.74, 0.96, 0.42, trimM, g);
      part(blobG, blobM, 0, 0.07, 0, g).scale.set(1.85, 1, 3.3);
      for (const x of [-0.72, 0.72]) for (const z of [-0.94, 0.94]) addWheel(x, 0.36, z, g, 1.08);
      const tails = addLights(0.52, 0.66, 1.49, -1.49, g);
      return { g, tails };
    }

    if (kind === 'pickup') {
      // Chassis & cab
      cube(1.5, 0.42, 3.1, paint, 0, 0.56, 0, g);
      cube(1.52, 0.16, 0.16, trimM, 0, 0.38, 1.56, g);
      cube(1.52, 0.16, 0.16, trimM, 0, 0.38, -1.56, g);
      cube(1.44, 0.16, 0.85, paint, 0, 0.84, 1.02, g);
      cube(0.76, 0.16, 0.06, chromeM, 0, 0.64, 1.57, g);
      cube(1.38, 0.52, 0.95, glassM, 0, 1.1, 0.2, g);
      cube(1.4, 0.1, 0.88, paint, 0, 1.39, 0.18, g);
      // Open cargo bed with wooden crate
      cube(1.26, 0.14, 1.16, trimM, 0, 0.76, -0.92, g);
      cube(0.7, 0.36, 0.64, lam(0xa67c4e), 0, 0.98, -0.92, g);
      addMirrors(0.74, 0.94, 0.54, trimM, g);
      part(blobG, blobM, 0, 0.07, 0, g).scale.set(1.85, 1, 3.4);
      for (const x of [-0.72, 0.72]) for (const z of [-0.98, 0.98]) addWheel(x, 0.35, z, g, 1.06);
      const tails = addLights(0.52, 0.64, 1.57, -1.57, g);
      return { g, tails };
    }

    // Delivery Van
    cube(1.48, 0.44, 3.1, paint, 0, 0.52, 0, g);
    cube(1.5, 0.16, 0.14, trimM, 0, 0.34, 1.56, g);
    cube(1.5, 0.16, 0.14, trimM, 0, 0.34, -1.56, g);
    cube(1.44, 0.92, 2.15, paint, 0, 1.18, -0.44, g);
    cube(1.38, 0.5, 0.72, glassM, 0, 1.12, 0.96, g);
    cube(1.4, 0.12, 0.55, paint, 0, 1.44, 0.88, g);
    cube(0.72, 0.16, 0.06, trimM, 0, 0.54, 1.57, g);
    // Roof rack
    for (const x of [-0.56, 0.56]) cube(0.05, 0.06, 1.8, trimM, x, 1.68, -0.44, g);
    addMirrors(0.74, 0.96, 1.02, trimM, g);
    part(blobG, blobM, 0, 0.07, 0, g).scale.set(1.8, 1, 3.4);
    for (const x of [-0.7, 0.7]) for (const z of [-0.98, 0.98]) addWheel(x, 0.33, z, g);
    const tails = addLights(0.5, 0.58, 1.57, -1.57, g);
    return { g, tails };
  }

  const fleetKinds = [
    ['sedan', 0x2d4a73],
    ['hatch', 0xb23a32],
    ['suv', 0x2f5d46],
    ['taxi', 0xe8b92c],
    ['van', 0xe6e3da],
    ['pickup', 0x7a4a32],
    ['sedan', 0x3b4248],
    ['hatch', 0x3f6f9f],
    ['suv', 0x8f8a7e],
    ['sedan', 0xd8d8d8],
    ['pickup', 0x2f7d5a],
    ['van', 0xc76b38],
    ['hatch', 0x6f588a],
    ['taxi', 0xe8b92c]
  ];

  const cars = [];
  for (let i = 0; i < fleetKinds.length; i++) {
    const [kind, hue] = fleetKinds[i];
    const { g, tails } = buildVehicle(kind, hue);
    scene.add(g);
    let n = nearest(400 + rnd() * 480, 260 + rnd() * 380);
    while (inSquare(nodes[n]) || !nodes[n].paved) n = nearest(400 + rnd() * 480, 260 + rnd() * 380);
    for (let t = 0; t < 40 && cars.some(o => Math.hypot(o.x - nodes[n].x, o.z - nodes[n].z) < 9); t++) {
      const m = nearest(100 + rnd() * 900, 230 + rnd() * 620);
      if (nodes[m].paved && !inSquare(nodes[m])) n = m;
    }
    g.position.set(nodes[n].x, 2, nodes[n].z);
    cars.push({ at: n, x: nodes[n].x, z: nodes[n].z, path: [], mesh: g, tails, off: 0.85, v: 5.8 + rnd() * 3 });
  }

  const pavedNodes = nodes.map((_, i) => i).filter(i => nodes[i].paved && nodes[i].z < 95 && !inSquare(nodes[i]) && nodes[i].e.size);
  const damChain = [];
  for (const q of damPts) {
    const k = key(q[0], q[1]);
    if (damChain[damChain.length - 1] !== k) damChain.push(k);
  }
  const damMid = damChain[damChain.length >> 1];
  const busStops = [nearest(560, 450), damMid, nearest(870, 420), nearest(190, 820)];

  /* Valley Coach / Bus */
  {
    const g = new THREE.Group(), paint = lam(0x236a72), cream = lam(0xf0e9d4);
    g.rotation.order = 'YXZ';
    cube(1.66, 0.56, 4.3, paint, 0, 0.62, 0, g);
    cube(1.68, 0.16, 0.16, trimM, 0, 0.36, 2.16, g);
    cube(1.68, 0.16, 0.16, trimM, 0, 0.36, -2.16, g);
    cube(1.58, 0.72, 4.05, glassM, 0, 1.24, 0, g);
    for (const z of [-2.0, -1.0, 0, 1.0, 2.0]) cube(1.64, 0.72, 0.12, cream, 0, 1.24, z, g);
    cube(1.68, 0.18, 4.25, cream, 0, 1.7, 0, g);
    // Roof A/C pods & front destination board
    cube(0.9, 0.16, 0.9, lam(0xd4d8dc), 0, 1.86, 0.7, g);
    cube(0.9, 0.16, 0.9, lam(0xd4d8dc), 0, 1.86, -0.9, g);
    cube(0.9, 0.16, 0.06, amberMat, 0, 1.62, 2.08, g);
    addMirrors(0.84, 1.05, 1.98, trimM, g);
    part(blobG, blobM, 0, 0.07, 0, g).scale.set(2.0, 1, 4.8);
    for (const x of [-0.78, 0.78]) for (const z of [-1.38, 1.38]) addWheel(x, 0.36, z, g, 1.08);
    const tails = addLights(0.56, 0.62, 2.17, -2.17, g);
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

  /* Cyclists */
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group(), shirt = lam([0xd8493a, 0x3f6fc4, 0xe0a920][i]);
    const rim = new THREE.TorusGeometry(0.34, 0.05, 6, 14).rotateY(Math.PI / 2);
    g.rotation.order = 'YXZ';
    for (const z of [-0.52, 0.52]) part(rim, dark, 0, 0.38, z, g);
    cube(0.06, 0.06, 1.05, shirt, 0, 0.56, 0, g);
    cube(0.06, 0.48, 0.06, shirt, 0, 0.65, -0.25, g);
    cube(0.06, 0.56, 0.06, dark, 0, 0.68, 0.44, g);
    cube(0.34, 0.06, 0.06, trimM, 0, 0.94, 0.44, g); // handlebars
    cube(0.34, 0.56, 0.26, shirt, 0, 1.2, -0.1, g);
    cube(0.11, 0.52, 0.13, dark, -0.1, 0.72, -0.12, g);
    cube(0.11, 0.52, 0.13, dark, 0.1, 0.72, -0.12, g);
    part(new THREE.SphereGeometry(0.19, 8, 6), lam(0xc79a7b), 0, 1.66, -0.02, g);
    part(new THREE.SphereGeometry(0.21, 8, 5, 0, 6.3, 0, 1.6), lam(0xeae6da), 0, 1.72, -0.02, g); // helmet
    const n = i ? nearest(...[[500, 470], [860, 550]][i - 1]) : damChain[2];
    scene.add(g);
    g.position.set(nodes[n].x, roadY(nodes[n].x, nodes[n].z), nodes[n].z);
    cars.push({ bike: true, at: n, x: nodes[n].x, z: nodes[n].z, path: [], mesh: g, off: 1.35, v: 3.8 + i * 0.3 });
  }

  /* Highway fleet: articulated semis, box lorries, SUVs & sedans */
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
    if (type === 'lorry') {
      const g = new THREE.Group(), paint = lam(hue), trailerM = lam(pick([0xebe7dc, 0xd4dae0, 0x3b5878, 0xb64b3a]));
      g.rotation.order = 'YXZ';
      // Chassis
      cube(1.86, 0.28, 6.2, dark, 0, 0.48, -0.2, g);
      // Cab-over tractor
      cube(1.94, 1.55, 1.55, paint, 0, 1.35, 2.15, g);
      cube(1.72, 0.58, 0.08, glassM, 0, 1.58, 2.94, g);
      cube(1.1, 0.38, 0.08, chromeM, 0, 0.92, 2.94, g); // grille
      cube(1.96, 0.2, 0.2, trimM, 0, 0.48, 2.94, g); // bumper
      // Exhaust stacks
      for (const x of [-0.9, 0.9]) cube(0.1, 1.5, 0.1, chromeM, x, 1.9, 1.35, g);
      // Freight trailer
      cube(2.04, 1.85, 4.3, trailerM, 0, 1.55, -1.05, g);
      for (let z = -3.0; z <= 0.9; z += 0.75) cube(2.08, 1.72, 0.08, trimM, 0, 1.55, z, g);
      for (const z of [2.15, -0.6, -1.8, -2.8]) for (const x of [-0.92, 0.92]) addWheel(x, 0.38, z, g, 1.15);
      addLights(0.66, 0.7, 2.95, -3.32, g, false);
      scene.add(g);
      return g;
    }
    const { g } = buildVehicle(type, hue);
    scene.add(g);
    return g;
  }

  function newTrip(c, start = 0) {
    const d = Math.random() < 0.5 ? 1 : -1;
    c.d = d;
    c.lane = c.type !== 'lorry' && Math.random() < 0.5 ? 1.65 : 3.85;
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
    const type = i % 3 === 0 ? 'lorry' : pick(['sedan', 'suv', 'pickup', 'van']);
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
        if (c.tails) { c.tails[0].material = tailBrakeMat; c.tails[1].material = tailBrakeMat; }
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
