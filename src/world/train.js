import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rail, railJ, siding, roadY } from './terrain.js';

export function buildTrainSystem({ scene, brush, part, cube, lam, dark, semaphores }) {
  const panel = (W, H, draw) => {
    const night = document.createElement('canvas');
    night.width = W; night.height = H;
    const n = night.getContext('2d');
    n.fillStyle = '#000';
    n.fillRect(0, 0, W, H);
    const map = brush(W, H, (q, w, h, r) => draw(q, n, r), false);
    const emissiveMap = new THREE.CanvasTexture(night);
    emissiveMap.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshPhongMaterial({ map, emissive: 0xffffff, emissiveMap, emissiveIntensity: 0, shininess: 35, specular: 0x33373c, side: THREE.DoubleSide });
  };

  const round = (q, x, y, w, h, rad, fill) => {
    q.fillStyle = fill;
    q.beginPath();
    q.roundRect(x, y, w, h, rad);
    q.fill();
  };

  const grime = (q, r, W, H) => {
    const g = q.createLinearGradient(0, H * 0.6, 0, H);
    g.addColorStop(0, 'rgba(60,45,30,0)');
    g.addColorStop(1, 'rgba(60,45,30,.45)');
    q.fillStyle = g;
    q.fillRect(0, 0, W, H);
    for (let i = 0; i < 900; i++) {
      q.fillStyle = `rgba(30,24,18,${r() * 0.09})`;
      q.fillRect(r() * W, r() * H, 1, 2 + r() * 14);
    }
  };

  const glassFill = (q, n, x, y, w, h, r, person) => {
    round(q, x - 4, y - 4, w + 8, h + 8, 10, '#c9ccc8');
    const g = q.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#5d7d96'); g.addColorStop(0.45, '#1f3143'); g.addColorStop(0.55, '#3b566b'); g.addColorStop(1, '#17242f');
    round(q, x, y, w, h, 7, g);
    q.fillStyle = 'rgba(255,255,255,.16)';
    q.fillRect(x + 6, y + 6, w * 0.35, h - 12);
    round(n, x + 2, y + 2, w - 4, h - 4, 5, '#ffd784');
    if (person) {
      q.fillStyle = 'rgba(18,22,28,.65)';
      q.beginPath(); q.arc(x + w * 0.5, y + h * 0.45, 9, 0, 7); q.fill();
      q.fillRect(x + w * 0.35, y + h * 0.58, w * 0.3, h * 0.38);
    }
  };

  const coachSide = panel(1024, 256, (q, n, r) => {
    q.fillStyle = '#1d4a68'; q.fillRect(0, 0, 1024, 256);
    q.fillStyle = '#e9e0c2'; q.fillRect(0, 38, 1024, 106);
    q.fillStyle = '#c9a13a'; q.fillRect(0, 144, 1024, 7); q.fillRect(0, 32, 1024, 5);
    q.fillStyle = '#7b8086'; q.fillRect(0, 0, 1024, 14);
    for (let i = 0; i < 6; i++) glassFill(q, n, 118 + i * 134, 48, 96, 82, r, r() < 0.65);
    for (const x of [24, 936]) {
      round(q, x, 24, 64, 214, 6, '#183f58');
      q.strokeStyle = '#0e283a'; q.lineWidth = 3; q.strokeRect(x + 3, 27, 58, 208);
      glassFill(q, n, x + 14, 44, 36, 70, r, false);
    }
    grime(q, r, 1024, 256);
  });

  const hoodSideOf = base => panel(1024, 256, (q, n, r) => {
    q.fillStyle = base; q.fillRect(0, 0, 1024, 256);
    q.fillStyle = '#f0dfae'; q.fillRect(0, 196, 1024, 22);
    for (let i = 0; i < 4; i++) {
      q.fillStyle = '#5a1915'; q.fillRect(72 + i * 210, 42, 152, 134);
      for (let k = 0; k < 14; k++) {
        q.fillStyle = '#1f2226'; q.fillRect(82 + i * 210 + k * 10, 50, 5, 118);
      }
    }
    q.strokeStyle = '#5a1915'; q.lineWidth = 3;
    for (let i = 0; i < 8; i++) q.strokeRect(36 + i * 120, 22, 114, 216);
    grime(q, r, 1024, 256);
  });

  const cabSideOf = base => panel(256, 256, (q, n, r) => {
    q.fillStyle = base; q.fillRect(0, 0, 256, 256);
    glassFill(q, n, 28, 40, 80, 72, r, true);
    glassFill(q, n, 148, 40, 70, 72, r, false);
    q.strokeStyle = '#4c120f'; q.lineWidth = 4; q.strokeRect(138, 26, 92, 218);
    q.fillStyle = '#f0dfae'; q.fillRect(0, 196, 256, 22);
    grime(q, r, 256, 256);
  });

  const hoodSide = hoodSideOf('#9c2f27'), cabSide = cabSideOf('#9c2f27');
  const paintM = (c, s = 40) => new THREE.MeshPhongMaterial({ color: c, shininess: s, specular: 0x33373c, side: THREE.DoubleSide });
  const roofM = paintM(0x848a90, 18), steelM = paintM(0x2a2e33, 30), redM = paintM(0x9c2f27);
  const endM = paintM(0x1d4a68), yellowM = paintM(0xe7b92e), silverM = paintM(0xb9bfc4, 80), blackM = paintM(0x17191c, 8);
  const windscreenM = new THREE.MeshPhongMaterial({ color: 0x24405a, shininess: 140, specular: 0xaac4d8, emissive: 0x1a1408, side: THREE.DoubleSide });

  function loft(g, prof, len, z0, sideM, topM, endsM) {
    const all = [...prof, ...prof.slice(0, -1).reverse().map(([x, y]) => [-x, y])];
    const eave = prof.findIndex(p => p[2]), ys = prof[0][1], ye = prof[eave][1], n = all.length;
    const z1 = z0 + len, vS = [], uS = [], vT = [], uT = [], vE = [];
    for (let i = 0; i < n; i++) {
      const a = all[i], b = all[(i + 1) % n], roof = i >= eave && i < n - 1 - eave, top = a[1] === ye && b[1] === ye;
      const v = roof ? vT : vS, u = roof ? uT : uS;
      v.push(a[0], a[1], z0, b[0], b[1], z0, a[0], a[1], z1, b[0], b[1], z0, b[0], b[1], z1, a[0], a[1], z1);
      if (roof) { u.push(0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1); }
      else {
        const y0 = 1 - (a[1] - ys) / (ye - ys || 1), y1 = 1 - (b[1] - ys) / (ye - ys || 1);
        u.push(0, y0, 0, y1, 1, y0, 0, y1, 1, y1, 1, y0);
      }
    }
    const mid = (all[0][1] + all[n >> 1][1]) / 2;
    for (const [z, dir] of [[z0, -1], [z1, 1]]) {
      for (let i = 0; i < n; i++) {
        const a = all[i], b = all[(i + 1) % n];
        if (dir > 0) vE.push(0, mid, z, a[0], a[1], z, b[0], b[1], z);
        else vE.push(0, mid, z, b[0], b[1], z, a[0], a[1], z);
      }
    }
    const emit = (v, u, m) => {
      if (!v.length) return;
      const q = new THREE.BufferGeometry();
      q.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      if (u) q.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
      q.computeVertexNormals();
      const o = new THREE.Mesh(q, m);
      o.castShadow = o.receiveShadow = true;
      g.add(o);
    };
    emit(vS, uS, sideM);
    emit(vT, uT, topM);
    emit(vE, null, endsM);
  }

  const wheelDisc = (() => {
    const face = brush(64, 64, q => {
      q.fillStyle = '#2b2f34'; q.fillRect(0, 0, 64, 64);
      q.fillStyle = '#8b9096'; q.beginPath(); q.arc(32, 32, 27, 0, 7); q.fill();
      q.fillStyle = '#3a3f45'; q.beginPath(); q.arc(32, 32, 21, 0, 7); q.fill();
      q.strokeStyle = '#9aa0a6'; q.lineWidth = 5;
      for (let i = 0; i < 6; i++) {
        q.beginPath(); q.moveTo(32, 32);
        q.lineTo(32 + Math.cos(i * 1.047) * 20, 32 + Math.sin(i * 1.047) * 20);
        q.stroke();
      }
      q.fillStyle = '#c4cacd'; q.beginPath(); q.arc(32, 32, 6, 0, 7); q.fill();
    }, false);
    const tread = new THREE.MeshPhongMaterial({ color: 0x26292d, shininess: 50, specular: 0x6a7076 });
    const disc = new THREE.MeshLambertMaterial({ map: face });
    return { g: new THREE.CylinderGeometry(0.36, 0.36, 0.12, 16).rotateZ(Math.PI / 2), m: [tread, disc, disc] };
  })();

  function fuse(g) {
    const by = new Map();
    for (const o of [...g.children]) {
      if (o.geometry === wheelDisc.g) continue;
      o.updateMatrix();
      const q = o.geometry.clone().applyMatrix4(o.matrix);
      q.clearGroups();
      if (!by.has(o.material)) by.set(o.material, []);
      by.get(o.material).push(q);
      g.remove(o);
    }
    for (const [m, list] of by) {
      const merged = mergeGeometries(list);
      const o = new THREE.Mesh(merged, m);
      o.castShadow = o.receiveShadow = true;
      g.add(o);
    }
  }

  const TRAIN_GAP = 7.5;
  const train = [0, 1, 2, 3].map(i => {
    const g = new THREE.Group();
    g.rotation.order = 'YXZ';
    const bogie = z => {
      cube(1.4, 0.22, 1.85, steelM, 0, 0.34, z, g);
      for (const dz of [-0.6, 0.6]) {
        part(new THREE.CylinderGeometry(0.06, 0.06, 1.4, 6).rotateZ(Math.PI / 2), steelM, 0, 0.36, z + dz, g);
        for (const x of [-0.71, 0.71]) part(wheelDisc.g, wheelDisc.m, x, 0.36, z + dz, g);
      }
      for (const x of [-0.82, 0.82]) cube(0.12, 0.26, 1.75, steelM, x, 0.36, z, g);
    };
    const under = () => {
      cube(1.82, 0.22, 6.7, steelM, 0, 0.56, 0, g);
      cube(1.25, 0.32, 2, blackM, 0, 0.28, 0, g);
      for (const z of [-2.1, 2.1]) bogie(z);
      for (const z of [-3.36, 3.36]) {
        cube(1.9, 0.2, 0.14, steelM, 0, 0.56, z, g);
        for (const x of [-0.55, 0.55]) part(new THREE.CylinderGeometry(0.08, 0.08, 0.32, 8).rotateX(Math.PI / 2), steelM, x, 0.56, z + Math.sign(z) * 0.16, g);
      }
    };
    under();
    if (i === 0) {
      loft(g, [[0.9, 0.68], [0.9, 2.12, 1], [0.58, 2.34], [0, 2.38]], 1.45, 1.65, cabSide, roofM, redM);
      loft(g, [[0.86, 0.68], [0.86, 2, 1], [0.56, 2.2], [0, 2.24]], 4.4, -2.75, hoodSide, roofM, redM);
      cube(1.82, 0.2, 0.9, yellowM, 0, 0.78, 3.1, g);
      cube(1.66, 0.08, 6.4, steelM, 0, 0.72, 0, g);
      for (const x of [-0.52, 0.52]) cube(0.62, 0.44, 0.04, windscreenM, x, 1.76, 3.12, g);
      for (const x of [-0.72, 0.72]) cube(0.05, 0.65, 0.12, steelM, x, 1.42, 3.12, g);
      cube(0.32, 0.24, 0.12, silverM, 0, 2.16, 3.09, g);
      cube(0.22, 0.16, 0.04, new THREE.MeshBasicMaterial({ color: 0xfff4c4 }), 0, 2.16, 3.16, g);
      for (const x of [-0.55, 0.55]) cube(0.22, 0.16, 0.08, yellowM, x, 0.92, 3.38, g);
      for (const x of [-0.88, 0.88]) {
        for (const z of [-2.8, -1.7, -0.6, 0.5, 1.6]) cube(0.04, 0.62, 0.04, yellowM, x, 1.03, z, g);
        cube(0.04, 0.04, 4.5, yellowM, x, 1.34, -0.6, g);
      }
      cube(0.45, 0.12, 0.8, steelM, 0, 2.27, -0.8, g);
      part(new THREE.CylinderGeometry(0.11, 0.13, 0.24, 10), blackM, 0, 2.38, -0.8, g);
    } else {
      loft(g, [[0.92, 0.68], [0.92, 2.1, 1], [0.65, 2.3], [0, 2.35]], 6.7, -3.35, coachSide, roofM, endM);
      for (const z of [-1.8, -0.6, 0.6, 1.8]) cube(0.48, 0.16, 0.68, steelM, 0, 2.34, z, g);
      cube(1.2, 1.35, 0.35, blackM, 0, 1.38, -3.45, g);
      cube(1.2, 1.35, 0.35, blackM, 0, 1.38, 3.45, g);
    }
    fuse(g);
    scene.add(g);
    return g;
  });

  const trainWheels = train.flatMap(t => t.children.filter(o => o.geometry === wheelDisc.g));

  const goodsLoco = (() => {
    const g = train[0].clone(), greenM = paintM(0x2f5d3f);
    const swap = new Map([[redM, greenM], [hoodSide, hoodSideOf('#2f5d3f')], [cabSide, cabSideOf('#2f5d3f')]]);
    g.traverse(o => { if (swap.has(o.material)) o.material = swap.get(o.material); });
    scene.add(g);
    return g;
  })();
  const goodsWheels = goodsLoco.children.filter(o => o.geometry === wheelDisc.g);

  const boxLoad = (colour, to) => {
    const g = new THREE.Group(), m = paintM(colour, 20), rib = paintM(0x2e3438);
    const b = (w, h, d, mm, x, y, z) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mm);
      o.position.set(x, y, z);
      o.castShadow = true;
      g.add(o);
    };
    b(1.75, 1.35, 4.6, m, 0, 0.68, 0);
    for (let z = -2; z <= 2.1; z += 0.5) b(1.8, 1.2, 0.08, rib, 0, 0.68, z);
    to.add(g);
    return g;
  };

  const wagons = [0xb4513a, 0x3f6296, 0xc7843a].map(colour => {
    const g = new THREE.Group();
    g.rotation.order = 'YXZ';
    const b = (w, h, d, m, x, y, z) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      o.position.set(x, y, z);
      g.add(o);
    };
    b(1.82, 0.22, 6.4, steelM, 0, 0.56, 0);
    for (const z of [-2.1, 2.1]) {
      b(1.4, 0.22, 1.85, steelM, 0, 0.34, z);
      for (const dz of [-0.6, 0.6]) for (const x of [-0.71, 0.71]) part(wheelDisc.g, wheelDisc.m, x, 0.36, z + dz, g);
    }
    for (const x of [-0.88, 0.88]) for (const z of [-2.6, -0.9, 0.9, 2.6]) b(0.08, 0.45, 0.08, steelM, x, 0.88, z);
    const load = boxLoad(colour, g);
    load.position.y = 0.67;
    scene.add(g);
    return { g, load, wheels: g.children.filter(o => o.geometry === wheelDisc.g) };
  });

  const gantry = new THREE.Group(), trolleyG = new THREE.Group(), lifted = new THREE.Group();
  {
    const yl = paintM(0xe0a920);
    const b = (w, h, d, m, x, y, z, to) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      o.position.set(x, y, z);
      o.castShadow = true;
      to.add(o);
      return o;
    };
    for (const x of [-6.8, 6.8]) for (const z of [-2.2, 2.2]) b(0.45, 8.2, 0.45, yl, x, 4.1, z, gantry);
    for (const x of [-6.8, 6.8]) { b(0.6, 0.6, 5.6, yl, x, 0.3, 0, gantry); b(0.4, 0.35, 5.2, yl, x, 8.1, 0, gantry); }
    for (const z of [-1.4, 1.4]) b(14.6, 0.65, 0.45, yl, 0, 8.5, z, gantry);
    b(3.2, 0.55, 2.4, steelM, 0, 9.05, 0, trolleyG);
    b(1.8, 1.3, 1.6, yl, 2, 7.6, 1.3, trolleyG);
  }
  const cables = [-0.8, 0.8].map(z => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1, 0.05), blackM); m.position.z = z; trolleyG.add(m); return m; });
  const spreader = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.16, 4.6), steelM);
  trolleyG.add(spreader);
  const hook = [0xb4513a, 0x3f6296, 0xc7843a].map(c => boxLoad(c, lifted));
  scene.add(gantry, trolleyG, lifted);

  const beamM = new THREE.MeshBasicMaterial({ color: 0xffedb8, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  {
    const c = new THREE.CylinderGeometry(0.15, 1.5, 9, 16, 1, true);
    c.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(c, beamM);
    m.position.set(0, 1.6, 8);
    m.rotation.x = 0.04;
    train[0].add(m);
  }

  const waiting = [[-7, 0xd8493a], [-2.6, 0x3f6fc4], [3.4, 0xe0a920], [8.8, 0x6a9a54], [12.6, 0x9a5a9a], [17, 0xd97a2b]].map(([z, c], i) => {
    const g = new THREE.Group();
    cube(0.36, 0.62, 0.26, lam(c), 0, 0.98, 0, g);
    for (const x of [-0.1, 0.1]) cube(0.14, 0.68, 0.16, dark, x, 0.34, 0, g);
    part(new THREE.SphereGeometry(0.2, 8, 6), lam(0xc79a7b), 0, 1.52, 0, g);
    g.position.set(170.4 + (i % 3) * 0.55, 2.52, z);
    g.rotation.y = Math.PI / 2 + (i % 2 ? 0.4 : -0.3);
    scene.add(g);
    return g;
  });

  const puffs = [];
  for (let i = 0; i < 30; i++) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: 0xbfbcb6, transparent: true, depthWrite: false }));
    scene.add(m);
    puffs.push({ m, u: i / 30, loco: i >= 18 });
  }

  function machines(now, clock) {
    const t = now * 0.001, night = clock < 6.5 || clock > 18;
    const glow = night ? 0.95 : 0;
    coachSide.emissiveIntensity = hoodSide.emissiveIntensity = cabSide.emissiveIntensity = glow;
    beamM.opacity = night && train[0].visible ? 0.22 : 0;
    const open = run.stop > 0 || (run.dir > 0 ? run.s > STOP - 35 && run.s < STOP + 12 : run.s < STOP + 35 && run.s > STOP - 12);
    semaphores.forEach(s => {
      const want = (open && s.dir === run.dir) ? -0.55 : 0;
      s.a += (want - s.a) * 0.08;
      s.arm.rotation.z = s.a * s.dir;
      s.lamp.material.color.setHex(Math.abs(s.a) > 0.25 ? 0x3bd854 : 0xff3b30);
    });
    const out = run.stop > 0 && run.stop < 6.5;
    waiting.forEach((p, i) => {
      p.position.x = 170.4 + (i % 3) * 0.55 + (out ? 1.8 : 0) + Math.sin(t * 2 + i) * 0.05;
      p.visible = !(run.stop > 1.5 && run.stop < 5);
    });
  }

  const lens = rail.slice(1).map((p, i) => Math.hypot(p[0] - rail[i][0], p[1] - rail[i][1]));
  const total = lens.reduce((a, b) => a + b);
  const onRail = s => {
    for (let i = 0; i < lens.length; i++) {
      if (s <= lens[i]) {
        const t = s / lens[i], a = rail[i], b = rail[i + 1];
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(b[0] - a[0], b[1] - a[1])];
      }
      s -= lens[i];
    }
    return null;
  };
  const STOP = (() => {
    let s = 0, best = 0, bd = 1e9;
    for (; s < total; s += 0.5) {
      const q = onRail(s), d = Math.hypot(q[0] - 174.5, q[1] - 5);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  })();

  const run = { dir: 1, s: STOP - 90, v: 11, stop: 0, done: false, last: 0 };
  const goodsPath = [...rail.slice(0, rail.indexOf(railJ)), ...siding];
  const gLens = goodsPath.slice(1).map((p, i) => Math.hypot(p[0] - goodsPath[i][0], p[1] - goodsPath[i][1]));
  const gTotal = gLens.reduce((a, b) => a + b);
  const sJ = gLens.slice(0, rail.indexOf(railJ)).reduce((a, b) => a + b);
  const gStop = gTotal - 10;
  const onGoods = s => {
    for (let i = 0; i < gLens.length; i++) {
      if (s <= gLens[i]) {
        if (s < 0) return null;
        const t = s / gLens[i], a = goodsPath[i], b = goodsPath[i + 1];
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      }
      s -= gLens[i];
    }
    return null;
  };

  const goods = { u: gStop, v: 0, state: 'load', k: 0, t: 0 };
  wagons.forEach(w => { w.load.visible = false; });

  const goodsOnMain = () => goods.u > -8 && goods.u - TRAIN_GAP * 3 < sJ + 12;
  const mainClear = () => (run.dir > 0 ? run.s - TRAIN_GAP * 3 > sJ + 14 : !run.done && run.s > sJ + 14);

  function runGoods(dt) {
    const g = goods;
    g.v = 0;
    const slot = k => gStop - TRAIN_GAP * (k + 1), bay = k => 144.8 + (k % 2 ? 1.4 : -1.4);
    const Z0 = slot(g.k), zOf = u => { const p = onGoods(u); return p ? p[1] : Z0; };
    const bayZ = zOf(Z0), railZ = zOf(gStop), bayY = 1.9 + 1.5;
    if (g.state === 'load') {
      g.t += dt;
      const t = g.t, z = t < 2 ? Z0 + (bayZ - Z0) * 0 : bayZ, x = t < 1.5 ? 148.2 + (bay(g.k) - 148.2) * t / 1.5 : t < 3.5 ? bay(g.k) : t < 5 ? bay(g.k) + (148.2 - bay(g.k)) * (t - 3.5) / 1.5 : 148.2;
      const drop = t < 1.5 ? 5.6 : t < 2.2 ? 5.6 - (t - 1.5) / 0.7 * (5.6 - bayY) : t < 3 ? bayY + (t - 2.2) / 0.8 * (5.6 - bayY) : t < 5.5 ? 5.6 : t < 6.4 ? 5.6 - (t - 5.5) / 0.9 * (5.6 - 3.2) : 5.6;
      const carry = t >= 2.2 && t < 6.4;
      const gz = t < 5 ? (z - (t < 1.5 ? 0 : 0)) : bayZ;
      gantry.position.set(148.2, 1.9, Math.max(-52, Math.min(-16, gz)));
      trolleyG.position.set(x, 1.9, gantry.position.z);
      spreader.position.y = drop;
      cables.forEach(c => { c.scale.y = 8.9 - drop; c.position.y = (8.9 + drop) / 2; });
      lifted.position.set(x, 1.9 + drop - 1.43, gantry.position.z);
      lifted.visible = carry;
      hook.forEach((h, i) => { h.visible = i === g.k; });
      if (t >= 6.4) {
        wagons[g.k].load.visible = true;
        g.k++;
        g.t = 0;
        if (g.k >= 3) g.state = 'waitOut';
      }
    } else {
      gantry.position.set(148.2, 1.9, Math.max(-52, Math.min(-16, railZ)));
      trolleyG.position.set(148.2, 1.9, gantry.position.z);
      spreader.position.y = 6.5;
      cables.forEach(c => { c.scale.y = 2.4; c.position.y = 7.7; });
      lifted.visible = false;
      if (g.state === 'waitOut') {
        if (mainClear()) g.state = 'out';
      } else if (g.state === 'out') {
        g.v = -9;
        g.u += g.v * dt;
        if (g.u < -12) { g.state = 'away'; g.t = 0; }
      } else if (g.state === 'away') {
        g.t += dt;
        if (g.t > 12 && mainClear()) {
          wagons.forEach(w => { w.load.visible = false; });
          g.state = 'in';
        }
      } else if (g.state === 'in') {
        g.v = 9;
        g.u += g.v * dt;
        if (g.u >= gStop) { g.u = gStop; g.state = 'load'; g.k = 0; g.t = 0; }
      }
    }
    [goodsLoco, ...wagons.map(w => w.g)].forEach((m, i) => {
      const s = g.u - i * TRAIN_GAP, p = onGoods(s), q = onGoods(s - 2.4);
      m.visible = !!p;
      if (!p) return;
      const y = roadY(p[0], p[1]) + 0.5, a = q ? Math.atan2(p[0] - q[0], p[1] - q[1]) : m.rotation.y;
      const ay = q ? roadY(q[0], q[1]) + 0.5 : y;
      m.position.set(p[0], y, p[1]);
      m.rotation.set(-Math.atan2(y - ay, 2.4), a, 0);
    });
    for (const w of goodsWheels) w.rotation.x += g.v * dt / 0.36;
    for (const wg of wagons) for (const w of wg.wheels) w.rotation.x += g.v * dt / 0.36;
  }

  function runTrain(now) {
    const dt = run.last ? Math.min(0.1, Math.max(0, (now - run.last) / 1000)) : 0;
    run.last = now;
    let speed = 0;
    if (run.done) {
      if ((run.stop += dt) > 10 && !goodsOnMain()) {
        run.done = false;
        run.stop = 0;
        run.dir = -run.dir;
        run.s = run.dir > 0 ? -15 : total + 15;
      }
    } else if (run.stop > 0) {
      if ((run.stop += dt) > 6.5) run.stop = -1;
    } else {
      const d = (STOP - run.s) * run.dir;
      if (run.stop === 0 && d >= 0 && d < 42) {
        speed = Math.max(1.8, Math.sqrt(2 * 1.4 * d));
        if (d < 0.4) { run.s = STOP; run.stop = 0.01; }
      } else {
        speed = run.v;
      }
      run.s += speed * dt * run.dir;
      if (run.dir > 0 && run.s > total + 30 || run.dir < 0 && run.s < -30) {
        run.done = true;
        run.stop = 0;
      }
    }
    const lead = onRail(run.s), out = [];
    train.forEach((c, i) => {
      const s = run.s - run.dir * i * TRAIN_GAP, p = onRail(s), q = onRail(s + run.dir * 2.4);
      c.visible = !!p;
      if (!p) return;
      const y = roadY(p[0], p[1]) + 0.5;
      c.position.set(p[0], y, p[1]);
      c.rotation.set(-Math.atan2((q ? roadY(q[0], q[1]) + 0.5 : y) - y, 2.4) * run.dir, p[2] + (run.dir < 0 ? Math.PI : 0), 0);
      if (i === 0) out[0] = c;
    });
    for (const w of trainWheels) w.rotation.x += speed * dt / 0.36;
    runGoods(dt);
    puffs.forEach(p => {
      const src = p.loco ? goodsLoco : train[0];
      p.u = (p.u + dt * (p.loco && goods.v ? 0.85 : !p.loco && speed ? 0.9 : 0.38)) % 1;
      p.m.visible = src.visible;
      if (!src.visible) return;
      const dir = p.loco ? -1 : run.dir;
      const f = new THREE.Vector3(0, 0, -0.8).applyQuaternion(src.quaternion);
      p.m.position.set(src.position.x + f.x * dir, src.position.y + 2.5 + p.u * 4.5, src.position.z + f.z * dir);
      p.m.position.x += Math.sin(p.u * 7 + p.loco * 2) * 0.4 * p.u;
      p.m.scale.setScalar(0.28 + p.u * 0.95);
      p.m.material.opacity = (1 - p.u) * (speed || goods.v ? 0.5 : 0.25);
    });
  }

  return {
    train,
    goodsLoco,
    machines,
    runTrain,
    get isStopped() { return run.stop > 0; }
  };
}
