import * as THREE from 'three';
import { rnd, pick, X, Z, within } from '../core/math.js';
import { PLACES, WHO, INDOOR_JOBS } from '../data/valleyData.js';
import { H, roadY } from '../world/terrain.js';

export function createFolkSystem({ scene, nodes, nearest, routeCache, cafes, doors, free, nearRoad, solidGrid, inside, labelsEl }) {
  const places = { ...PLACES };
  for (const c of cafes) places[c.name] = [c.a, c.b];

  const homes = Object.keys(places).filter(k => k.startsWith('home'));
  const lam = c => new THREE.MeshLambertMaterial({ color: c });
  const part = (g, m, x, y, z, to) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    to.add(o);
    return o;
  };
  const limbGeo = (r, l) => new THREE.CapsuleGeometry(r, l, 2, 6).translate(0, -l / 2 - r * 0.5, 0);
  const blobG = new THREE.CircleGeometry(0.55, 14).rotateX(-Math.PI / 2);
  const blobM = new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.22, depthWrite: false });
  const legG = limbGeo(0.14, 0.55), armG = limbGeo(0.1, 0.5), torsoG = new THREE.CapsuleGeometry(0.3, 0.45, 3, 8);
  const headG = new THREE.SphereGeometry(0.27, 10, 8), hairG = new THREE.SphereGeometry(0.29, 10, 6, 0, 6.3, 0, 1.5), eyeG = new THREE.SphereGeometry(0.04, 6, 4);

  const person = color => {
    const g = new THREE.Group();
    const shirt = lam(color);
    const skin = lam(pick([0xc99673, 0x8d5a3c, 0xe2b08c, 0xa8714d]));
    const trouser = lam(pick([0x2b3448, 0x4a3b2c, 0x333333, 0x55606e]));
    const hair = lam(pick([0x1c130d, 0x3b2414, 0x8a6a42, 0x9a9a9a]));
    const legs = [-0.16, 0.16].map(x => part(legG, trouser, x, 0.86, 0, g));
    const arms = [-0.42, 0.42].map(x => part(armG, shirt, x, 1.55, 0, g));
    arms.forEach(a => part(eyeG, skin, 0, -0.68, 0, a).scale.setScalar(2.4));
    part(torsoG, shirt, 0, 1.27, 0, g);
    part(headG, skin, 0, 1.98, 0, g);
    part(hairG, hair, 0, 2.02, -0.03, g);
    for (const x of [-0.1, 0.1]) part(eyeG, lam(0x111111), x, 2.0, 0.25, g);
    part(blobG, blobM, 0, 0.08, 0, g);
    g.userData = { legs, arms, step: rnd() * 6 };
    g.scale.setScalar(0.95 + rnd() * 0.12);
    scene.add(g);
    return g;
  };

  const bubbles = [0, 1, 2, 3].map(() => {
    const e = document.createElement('span');
    e.style.display = 'none';
    labelsEl.append(e);
    return { e, p: null, t: 0, wait: 0 };
  });

  const folk = WHO.map(([name, job, work], i) => {
    const home = homes[i % homes.length];
    const n = nearest(...places[home]);
    return {
      id: i,
      lane: ((i % 5) - 2) * 0.45,
      name,
      job,
      work,
      home,
      at: n,
      x: nodes[n].x,
      z: nodes[n].z,
      path: [],
      goal: home,
      mesh: person(new THREE.Color().setHSL((i * 0.137) % 1, 0.65, 0.55)),
      start: job === 'night watchman' ? 19 : 6.5 + rnd() * 2,
      end: job === 'night watchman' ? 6 : 16 + rnd() * 2,
      fun: pick(['the town square', 'the river bridge', 'the market street', 'the old monastery'])
    };
  });

  const queryBuf = [];
  const clearLine = (x, z, x2, z2) => {
    const n = Math.ceil(Math.hypot(x2 - x, z2 - z) / 0.4);
    for (let i = 1; i <= n; i++) {
      const px = x + (x2 - x) * i / n, pz = z + (z2 - z) * i / n;
      solidGrid.query(px, pz, 14, queryBuf);
      for (let k = 0; k < queryBuf.length; k++) {
        const b = queryBuf[k];
        if (Math.abs(b.x - px) < 16 && Math.abs(b.z - pz) < 16 && inside(b, px, pz, 0.05)) return false;
      }
    }
    return true;
  };

  const doorNear = (x, z, max) => {
    let best = null, bd = max;
    for (const o of doors) {
      const d = Math.hypot(o.x - x, o.z - z);
      if (d < bd && clearLine(x, z, o.x, o.z)) { bd = d; best = o; }
    }
    return best;
  };

  folk.forEach((p, i) => {
    p.cafe = cafes.length ? cafes[i % cafes.length] : null;
    p.lunch = 11.6 + (i % 3) * 0.35;
    if (i % 3 === 0 && p.cafe && p.job !== 'night watchman') p.fun = p.cafe.name;
  });

  function spot(p) {
    const key = p.x.toFixed(0) + ',' + p.z.toFixed(0);
    if (p.spotKey !== key) {
      p.spotKey = key;
      p.spot = [p.x, p.z];
      search: for (let r = 2.8; r < 8; r += 0.6) {
        for (let i = 0; i < 16; i++) {
          const a = p.id * 2.4 + i * 0.393, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
          if (!nearRoad(x, z, 2.4) && free(x, z, 0) && H(x, z) > 1.5) {
            p.spot = [x, z];
            break search;
          }
        }
      }
    }
    return p.spot;
  }

  function arrive(p) {
    const n = nodes[p.at], c = cafes.find(cc => cc.name === p.goal);
    if (c) { const q = c.seats[p.id % c.seats.length]; return { type: 'seat', x: q.x, z: q.z, face: q.face }; }
    if (p.goal === p.home || (p.goal === p.work && INDOOR_JOBS.includes(p.job))) {
      const d = doorNear(n.x, n.z, 22);
      if (d) return { type: 'door', x: d.x, z: d.z, face: d.ry + Math.PI };
    }
    if (p.goal === 'the town square') {
      const a = (p.id % 8) / 8 * 6.283 + 0.39;
      return { type: 'seat', x: X(730) + Math.cos(a) * 4.8, z: Z(423) + Math.sin(a) * 3.7, face: Math.atan2(Math.cos(a), Math.sin(a)) };
    }
    const s = spot(p);
    return { type: 'spot', x: s[0], z: s[1] };
  }

  function animate(p, dt, moving) {
    const u = p.mesh.userData;
    if (moving) u.step += dt * 9;
    const w = moving ? Math.sin(u.step) * 0.7 : 0, chat = p.chat > 0;
    const idle = !moving && !p.path.length && !chat;
    if (!p.path.length) p.stop = arrive(p);
    p.k = Math.max(0, Math.min(1, (p.k || 0) + (!p.path.length ? dt * 0.7 : -dt * 1.2)));
    let sit = false;
    const st = p.stop;
    if (p.k > 0 && st) {
      p.mesh.position.x += (st.x - p.mesh.position.x) * p.k;
      p.mesh.position.z += (st.z - p.mesh.position.z) * p.k;
      sit = st.type === 'seat' && p.k > 0.95 && idle;
      if (sit) { p.mesh.rotation.y = st.face; p.mesh.position.y -= 0.2; }
      else if (st.type === 'door' && !p.path.length) { p.mesh.rotation.y = st.face; }
      else if (idle && p.k > 0.95) p.mesh.rotation.y += Math.sin(performance.now() * 0.0006 + p.id * 3) * dt * 0.6;
    }
    p.inside = !!st && st.type === 'door' && p.k > 0.97;
    p.mesh.visible = !p.inside;
    u.legs[0].rotation.x = sit ? -1.5 : w;
    u.legs[1].rotation.x = sit ? -1.5 : -w;
    u.arms[0].rotation.x = -w * 0.8;
    u.arms[1].rotation.x = chat ? -1 + Math.sin(u.step += dt * 7) * 0.4 : w * 0.8;
    p.mesh.position.y += moving ? Math.abs(Math.cos(u.step)) * 0.07 : 0;
    const town = nodes[p.at].paved && (!p.path.length || nodes[p.path[0]].paved);
    p.side = (p.side ?? 2.25) + ((town ? 2.25 : 0.5) - (p.side ?? 2.25)) * Math.min(1, dt * 3);
    const r = p.mesh.rotation.y, o = p.side * (1 - p.k), q = p.mesh.position;
    const sx = q.x + Math.cos(r) * o, sz = q.z - Math.sin(r) * o;
    if (H(sx, sz) > 1.6) { q.x = sx; q.z = sz; }
    if (!sit) q.y = roadY(q.x, q.z) + (moving ? Math.abs(Math.cos(u.step)) * 0.07 : 0);
  }

  const doorway = new THREE.MeshBasicMaterial({ color: 0xffd58a });
  const doorPool = [0, 1, 2, 3, 4, 5].map(() => {
    const o = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.75), doorway);
    o.visible = false;
    scene.add(o);
    return o;
  });

  function openDoors() {
    let n = 0;
    for (const p of folk) {
      const st = p.stop;
      if (!st || st.type !== 'door' || p.k < 0.55 || p.k > 0.999 || n >= doorPool.length) continue;
      const o = doorPool[n++], ry = st.face - Math.PI;
      o.position.set(st.x - Math.sin(ry) * 0.34, H(st.x, st.z) + 0.9, st.z - Math.cos(ry) * 0.34);
      o.rotation.y = ry;
      o.visible = true;
    }
    for (; n < doorPool.length; n++) doorPool[n].visible = false;
  }

  const say = (p, text, t = 5, wait = 0) => {
    const f = bubbles.find(q => q.t <= 0);
    if (f) { f.p = p; f.t = t + wait; f.wait = wait; f.e.textContent = text; }
  };

  function banter(clock, weather) {
    const hello = clock < 11 ? ['Morning!', 'Morning. Coffee yet?'] : clock < 17 ? ['Good afternoon.', 'Hello there.'] : ['Good evening.', 'Long day?'];
    const sets = [
      [pick(hello), pick(['Morning to you.', 'Hello! All well?', 'Good to see you.'])],
      ['The river is high today.', 'The dam gates will be busy.'],
      ['The bakery has fresh bread.', 'Say no more, I am going.'],
      ['Have you walked past the café?', 'Save me a seat at lunch.'],
      ['The clock was slow again.', 'I will take a look.'],
      ['Did you hear the radio show?', 'Every word of it.']
    ];
    if (weather === 2) sets.push(['Terrible weather.', 'At least the farms are happy.'], ['No umbrella?', 'I like the rain.']);
    return pick(sets);
  }

  let memory = {};
  try { memory = JSON.parse(localStorage.getItem('lv-met')) || {}; } catch (e) {}

  function greet(now, me) {
    for (const p of folk) {
      if (!p.mesh.visible || p.greetAgain > now || Math.hypot(p.mesh.position.x - me.x, p.mesh.position.z - me.z) > 4.5) continue;
      p.greetAgain = now + 45000;
      const n = memory[p.name] || 0;
      memory[p.name] = n + 1;
      try { localStorage.setItem('lv-met', JSON.stringify(memory)); } catch (e) {}
      say(p, n === 0 ? "Hello, I'm " + p.name + '. New here?' : n < 4 ? 'Good to see you again.' : pick(['You know this valley well by now.', 'Our regular visitor!']), 4.5);
      p.chat = 3;
      p.mesh.rotation.y = Math.atan2(me.x - p.mesh.position.x, me.z - p.mesh.position.z);
    }
  }

  function meetings(dt, clock, weather, folkGrid) {
    for (const p of folk) {
      p.chat = Math.max(0, (p.chat || 0) - dt);
      p.cool = Math.max(0, (p.cool || 0) - dt);
    }
    const near = [];
    for (let i = 0; i < folk.length; i++) {
      const a = folk[i];
      if (a.cool || !a.mesh.visible || (a.stop && !a.path.length && a.stop.type === 'door')) continue;
      folkGrid.query(a.x, a.z, 4, near);
      for (let k = 0; k < near.length; k++) {
        const b = near[k];
        if (b.id <= a.id || b.cool || !b.mesh.visible || Math.hypot(a.x - b.x, a.z - b.z) > 2.6) continue;
        a.chat = b.chat = 5;
        a.cool = b.cool = 25;
        a.mesh.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
        b.mesh.rotation.y = a.mesh.rotation.y + Math.PI;
        const [one, two] = banter(clock, weather);
        say(a, one, 3.2);
        say(b, two, 3, 1.8);
        break;
      }
    }
  }

  function plan(p, t) {
    const goal = p.cafe && p.id % 2 === 0 && p.job !== 'night watchman' && within(t, p.lunch, p.lunch + 1.6)
      ? p.cafe.name
      : within(t, p.start, p.end)
        ? p.work
        : within(t, p.end, p.end + 2.5) && p.job !== 'night watchman'
          ? p.fun
          : p.home;
    if (goal !== p.goal) {
      p.goal = goal;
      const next = p.path.length ? p.path[0] : p.at;
      p.path = routeCache.get(next, nearest(...places[goal]), false);
    }
  }

  function move(o, dist) {
    while (dist > 0 && o.path.length) {
      const n = nodes[o.path[0]], dx = n.x - o.x, dz = n.z - o.z, d = Math.hypot(dx, dz);
      if (d > 0.001) {
        let t = Math.atan2(dx, dz) - o.mesh.rotation.y;
        t = Math.atan2(Math.sin(t), Math.cos(t));
        o.mesh.rotation.y += t * Math.min(1, dist * 2.5);
      }
      if (d <= dist) { o.x = n.x; o.z = n.z; o.at = o.path.shift(); dist -= d; }
      else { o.x += dx / d * dist; o.z += dz / d * dist; dist = 0; }
    }
    o.mesh.position.set(o.x, roadY(o.x, o.z), o.z);
  }

  const carQuery = [];
  function stepFolk(dt, clock, weather, folkGrid, carGrid) {
    meetings(dt, clock, weather, folkGrid);
    for (const p of folk) {
      plan(p, clock);
      const q = p.mesh.position, r = p.mesh.rotation.y;
      carGrid.query(q.x, q.z, 4, carQuery);
      let danger = false;
      for (let i = 0; i < carQuery.length; i++) {
        const c = carQuery[i];
        const dx = c.mesh.position.x - q.x, dz = c.mesh.position.z - q.z;
        if (Math.hypot(dx, dz) < (c.moving ? 2.6 : 1.9) && dx * Math.sin(r) + dz * Math.cos(r) > 0) {
          danger = true;
          break;
        }
      }
      const moving = !p.chat && !danger && p.path.length > 0;
      move(p, moving ? dt * 3.2 : 0);
      animate(p, dt, moving);
    }
    openDoors();
  }

  function updateBubbles(dt, paused, cam, toScreen, tmp2) {
    for (const q of bubbles) {
      q.t -= paused ? 0 : dt;
      q.wait -= paused ? 0 : dt;
      const s = q.p && q.t > 0 && !(q.wait > 0) && q.p.mesh.visible && cam.position.distanceTo(q.p.mesh.position) < 90
        ? toScreen(tmp2.copy(q.p.mesh.position).setY(q.p.mesh.position.y + 2.8))
        : null;
      q.e.style.display = s ? '' : 'none';
      if (s) {
        const half = q.e.offsetWidth / 2 + 6;
        q.e.style.left = Math.max(half, Math.min(innerWidth - half, s[0])) + 'px';
        q.e.style.top = s[1] + 'px';
      }
    }
  }

  function getActivityLabel(p) {
    return p.inside ? 'Indoors at ' + p.goal
      : p.chat ? 'Stopped for a chat'
        : p.stop && !p.path.length && p.stop.type === 'seat' ? 'Sitting at ' + p.goal
          : p.path.length ? 'Walking to ' + p.goal
            : p.goal === p.work ? 'At work at ' + p.work
              : p.goal === p.home ? 'At ' + p.home
                : 'Relaxing at ' + p.goal;
  }

  return { folk, bubbles, memory, clearLine, move, plan, stepFolk, greet, updateBubbles, getActivityLabel };
}
