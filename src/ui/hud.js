import * as THREE from 'three';
import { V, X, Z } from '../core/math.js';
import { MARKS_DATA, PAVED } from '../data/valleyData.js';
import { H, roadY, reservoir, river, EST, roadSrc, rail } from '../world/terrain.js';
import { sound } from '../engine/audio.js';

export function createHud({
  renderer, scene, cam, ctl, DESK, nodes, boxes, folk, cars, memory,
  getActivityLabel, waterSys, bloom, trainSys, citySys, builder, getState, setState
}) {
  const $ = i => document.getElementById(i);
  const labelsEl = $('labels');
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

  function icon(n) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + ({
      menu: '<path d="M4 7h16M4 12h10M4 17h16"/>',
      x: '<path d="M6 6l12 12M18 6L6 18"/>',
      pause: '<path d="M9 5v14M15 5v14"/>',
      play: '<path d="M7 5l12 7-12 7z"/>',
      fly: '<path d="M2 14l20-9-7 16-3-6z"/>',
      walk: '<circle cx="13" cy="4.5" r="1.8"/><path d="M10 21l2-6-2-3 1-4 4 2 3 1M14 14l2 3v4M10 9l-3 2v3"/>',
      tour: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
      pin: '<path d="M12 21s7-6.2 7-11.5A7 7 0 005 9.500C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.5"/>',
      people: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M16 5a3.3 3.3 0 010 6.3M17 14.5c2.5.6 4 2.7 4 5.5"/>',
      sound: '<path d="M4 9v6h4l5 4V5L8 9zM16.500 9a4 4 0 010 6M19 6.500a8 8 0 010 11"/>',
      mute: '<path d="M4 9v6h4l5 4V5L8 9zM17 9.500l5 5M22 9.500l-5 5"/>',
      camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
      help: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 114 2c-1 .8-1.500 1.200-1.500 2.500M12 17.500v.1"/>',
      prev: '<path d="M15 5l-7 7 7 7"/>',
      next: '<path d="M9 5l7 7-7 7"/>',
      eye: '<path d="M2 12s3.500-7 10-7 10 7 10 7-3.500 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
      turn: '<path d="M20 12a8 8 0 11-2.300-5.600M20 4v5h-5"/>'
    })[n] + '</svg>';
  }
  for (const e of document.querySelectorAll('[data-i]')) e.insertAdjacentHTML('afterbegin', icon(e.dataset.i));

  const kinds = {
    town: ['#f6b95c', 'Town'],
    land: ['#8fd08a', 'Countryside'],
    work: ['#8ec5ff', 'Work'],
    way: ['#d7a6f5', 'Travel']
  };
  const kindOf = {
    'Valley station': 'way', 'The highway': 'way', 'Town Hall': 'town', 'Monastery': 'town',
    'Radio station': 'town', 'Valley Dam': 'work', 'Food park': 'work', 'Timber yard': 'work',
    'Workers\u2019 hub': 'work', 'Lorry depot': 'way', 'Steel mill': 'work', 'Cement plant': 'work',
    'Lanka Apparel': 'work', 'Industrial yard': 'work', 'Blossom Lanes': 'town',
    'North farm': 'land', 'Ranger camp': 'land', 'Castle ruins': 'land'
  };

  const marks = MARKS_DATA.map(([n, a, b, h, story]) => {
    const k = kindOf[n] || 'town';
    const btn = document.createElement('button');
    btn.style.setProperty('--c', kinds[k][0]);
    const e = document.createElement('em');
    e.textContent = n;
    btn.append(e, document.createElement('u'));
    labelsEl.append(btn);
    const m = { n, k, el: btn, p: new V(X(a), H(X(a), Z(b)) + h, Z(b)), story };
    btn.onclick = () => (getState().mode === 'walk' ? showPlace(m) : visit(m));
    return m;
  });

  const fmt = t => `${String(Math.floor(t)).padStart(2, '0')}:${String(Math.floor((t % 1) * 60)).padStart(2, '0')}`;
  const cap = t => t[0].toUpperCase() + t.slice(1);

  let uiFlight = null, uiTour = null, panelWanted = true;

  function showPanel(open) {
    $('side').classList.toggle('shut', !open);
    $('panel').classList.toggle('on', open);
    document.body.classList.toggle('wide', !open);
  }

  function card(kind, t, x, acts = [], day) {
    $('card').classList.add('show');
    for (const [id, v] of [['ck', kind], ['ct', t], ['cx', x]]) {
      if ($(id).textContent !== v) $(id).textContent = v;
    }
    const k = t + '|' + acts.map(a => a[1]).join();
    if ($('cacts').dataset.k !== k) {
      $('cacts').dataset.k = k;
      $('cacts').replaceChildren(...acts.map(([ic, label, fn]) => {
        const q = document.createElement('button');
        q.innerHTML = icon(ic);
        q.append(label);
        q.onclick = fn;
        return q;
      }));
    }
    $('cday').style.display = day ? 'block' : 'none';
    if (day) {
      const { clock } = getState();
      const [a, b] = day, len = (b - a + 24) % 24, done = (clock - a + 24) % 24;
      $('cfill').style.width = (done < len ? done / len * 100 : 0) + '%';
      const w = $('cwhen').children;
      w[0].textContent = 'Starts ' + fmt(a);
      w[1].textContent = 'Ends ' + fmt(b);
    }
  }

  function closeCard() {
    $('card').classList.remove('show');
    setState({ sel: null, follow: null });
    markRow(null);
  }
  $('close').onclick = closeCard;

  $('names').onclick = () => {
    const next = !getState().showNames;
    setState({ showNames: next });
    $('names').classList.toggle('on', next);
  };
  $('names').classList.toggle('on', getState().showNames);

  $('run').onclick = () => {
    const paused = !getState().paused;
    setState({ paused });
    $('run').innerHTML = icon(paused ? 'play' : 'pause');
    $('run').classList.toggle('on', paused);
    $('run').dataset.tip = paused ? 'Play (Space)' : 'Pause (Space)';
  };

  $('time').oninput = e => setState({ clock: +e.target.value % 24 });

  for (const b of document.querySelectorAll('#wx button')) {
    b.onclick = () => {
      setState({ weather: +b.dataset.wx });
      for (const o of b.parentNode.children) o.classList.toggle('on', o === b);
    };
  }

  $('sound').onclick = () => {
    const on = sound.toggle();
    $('sound').classList.toggle('on', on);
    $('sound').innerHTML = icon(on ? 'sound' : 'mute');
  };

  function setMode(m) {
    const { me } = getState();
    setState({ mode: m, follow: null });
    uiFlight = null;
    if (uiTour) endTour();
    $('fly').classList.toggle('on', m === 'fly');
    $('walk').classList.toggle('on', m === 'walk');
    showPanel(m === 'fly' && panelWanted);
    $('stick').style.display = m === 'walk' ? 'block' : 'none';
    ctl.enabled = m === 'fly';
    cam.fov = m === 'walk' ? 70 : 45;
    cam.updateProjectionMatrix();
    if (m === 'walk') {
      closeCard();
      const t = ctl.target;
      const n = nodes.reduce((a, b) => Math.hypot(b.x - t.x, b.z - t.z) < Math.hypot(a.x - t.x, a.z - t.z) ? b : a);
      me.set(n.x, 0, n.z);
      const nb = nodes[[...n.e][0]];
      setState({ yaw: Math.atan2(-(nb.x - n.x), -(nb.z - n.z)), pitch: 0 });
    } else {
      ctl.target.set(me.x, 0, me.z);
      cam.position.set(me.x, 110, me.z + 100);
    }
  }
  $('walk').onclick = () => getState().mode !== 'walk' && setMode('walk');
  $('fly').onclick = () => getState().mode !== 'fly' && setMode('fly');

  const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  function glide(to, dist, az, pol = 0.95, dur = 2) {
    if (getState().mode !== 'fly') setMode('fly');
    setState({ follow: null });
    const off = cam.position.clone().sub(ctl.target), a = new THREE.Spherical().setFromVector3(off);
    az = az ?? a.theta;
    const turn = Math.atan2(Math.sin(az - a.theta), Math.cos(az - a.theta));
    uiFlight = { t: 0, dur: calm ? 0.01 : dur, from: ctl.target.clone(), to: to.clone(), a, r: dist, theta: a.theta + turn, phi: pol };
  }
  function glideStep(dt) {
    const f = uiFlight;
    if (!f) return;
    f.t = Math.min(1, f.t + dt / f.dur);
    const k = ease(f.t), far = f.from.distanceTo(f.to), hop = Math.sin(Math.PI * k) * Math.min(90, far * 0.35);
    ctl.target.lerpVectors(f.from, f.to, k);
    const s = new THREE.Spherical(f.a.radius + (f.r - f.a.radius) * k + hop, f.a.phi + (f.phi - f.a.phi) * k, f.a.theta + (f.theta - f.a.theta) * k);
    cam.position.setFromSpherical(s).add(ctl.target);
    if (f.t >= 1) {
      uiFlight = null;
      if (f.person) setState({ follow: f.person });
    }
  }

  const groundAt = m => new V(m.p.x, Math.max(2, H(m.p.x, m.p.z)), m.p.z);
  const viewDist = m => (/highway|Blossom|farm/.test(m.n) ? 85 : 62);

  function showPlace(m) {
    setState({ sel: null, follow: null });
    markRow(m);
    card(kinds[m.k][1], m.n, m.story, [
      ['walk', 'Walk here', () => walkFrom(m.p.x, m.p.z, m)],
      ['turn', 'Circle round', () => { if (getState().mode !== 'fly') visit(m); ctl.autoRotate = !ctl.autoRotate; }]
    ]);
  }
  function visit(m) {
    if (uiTour) endTour();
    ctl.autoRotate = false;
    glide(groundAt(m), viewDist(m));
    showPlace(m);
  }
  function walkFrom(x, z, m) {
    const { me } = getState();
    ctl.autoRotate = false;
    ctl.target.set(x, 2, z);
    setMode('walk');
    if (m) {
      setState({ yaw: Math.atan2(me.x - x, me.z - z) });
      showPlace(m);
    }
  }

  function personCard(p) {
    const { follow, me } = getState();
    card(
      cap(p.job),
      p.name,
      getActivityLabel(p) + '.' + (memory[p.name] ? ' You have said hello ' + memory[p.name] + (memory[p.name] === 1 ? ' time.' : ' times.') : ''),
      [
        ['eye', follow === p ? 'Following' : 'Follow', () => { if (follow === p) setState({ follow: null }); else meet(p); }],
        ['walk', 'Walk beside', () => { walkFrom(p.x, p.z); setState({ yaw: Math.atan2(me.x - p.x, me.z - p.z), sel: p }); }]
      ],
      [p.start, p.end]
    );
  }

  function meet(p) {
    if (uiTour) endTour();
    ctl.autoRotate = false;
    glide(new V(p.x, roadY(p.x, p.z), p.z), 34, null, 0.98, 1.6);
    uiFlight.person = p;
    setState({ sel: p });
    markRow(p);
  }

  function select(p) {
    meet(p);
  }

  let meetI = -1;
  $('meet').onclick = () => meet(folk[meetI = (meetI + 5) % folk.length]);

  /* explore panel */
  let tab = 'places';
  const rows = new Map();
  function markRow(o) { for (const [k, r] of rows) r.classList.toggle('on', k === o); }
  function fill() {
    rows.clear();
    const items = tab === 'places' ? [...marks].sort((a, b) => Object.keys(kinds).indexOf(a.k) - Object.keys(kinds).indexOf(b.k)) : folk;
    const { sel } = getState();
    $('list').replaceChildren(...items.map(o => {
      const r = document.createElement('button'), d = document.createElement('span'), t = document.createElement('span'), b = document.createElement('b'), sm = document.createElement('small');
      r.className = 'row'; d.className = 'dot';
      if (tab === 'places') {
        d.style.background = kinds[o.k][0]; d.innerHTML = icon('pin'); b.textContent = o.n; sm.textContent = kinds[o.k][1]; r.onclick = () => visit(o);
      } else {
        d.style.background = '#' + o.mesh.children[2].material.color.getHexString(); d.textContent = o.name[0]; b.textContent = o.name; sm.textContent = getActivityLabel(o); r.onclick = () => meet(o);
      }
      t.append(b, sm); r.append(d, t); rows.set(o, r);
      return r;
    }));
    markRow(sel);
  }
  $('tabPlaces').onclick = () => { tab = 'places'; $('tabPlaces').classList.add('on'); $('tabPeople').classList.remove('on'); fill(); };
  $('tabPeople').onclick = () => { tab = 'people'; $('tabPeople').classList.add('on'); $('tabPlaces').classList.remove('on'); fill(); };
  $('panel').onclick = () => { const open = $('side').classList.contains('shut'); if (getState().mode === 'fly') panelWanted = open; showPanel(open); };
  fill();

  /* time presets, speed, overlays */
  for (const b of document.querySelectorAll('#presets button')) {
    b.onclick = () => { setState({ clock: +b.dataset.t }); $('time').value = b.dataset.t; };
  }
  for (const b of document.querySelectorAll('#speed button')) {
    b.onclick = () => { setState({ speed: +b.dataset.s }); for (const o of b.parentNode.children) o.classList.toggle('on', o === b); };
  }
  for (const b of document.querySelectorAll('#overlays button')) {
    b.onclick = () => {
      const ov = b.dataset.ov;
      citySys.setOverlay(ov);
      for (const o of b.parentNode.children) o.classList.toggle('on', o === b);
      $('damctl').classList.toggle('show', ov === 'power');
    };
  }
  $('dam-dec').onclick = () => {
    citySys.setDamCapacity(citySys.state.damCapacityMW - 4);
    $('dam-mw').textContent = citySys.state.damCapacityMW + ' MW';
  };
  $('dam-inc').onclick = () => {
    citySys.setDamCapacity(citySys.state.damCapacityMW + 4);
    $('dam-mw').textContent = citySys.state.damCapacityMW + ' MW';
  };
  $('grow').onclick = () => {
    const built = builder.growByDemand(1);
    if (built.length) {
      const p = built[0];
      const label = p.zone === 'R' ? 'Residential cottage' : p.zone === 'C' ? 'Commercial shop' : 'Industrial works';
      announce(`Built new ${label}`, () => glide(new V(p.b.x, Math.max(2, H(p.b.x, p.b.z)), p.b.z), 46), 'Fly there');
    } else {
      announce('Need $1,200 or open space to grow', () => {}, 'OK');
    }
  };

  /* guided tour */
  const stops = ['Town Hall', 'Valley Dam', 'Monastery', 'North farm', 'Valley station', 'Steel mill', 'Workers\u2019 hub', 'Blossom Lanes', 'Castle ruins']
    .map(n => marks.find(m => m.n === n)).filter(Boolean);

  function tourStop(i) {
    const u = uiTour;
    u.i = (i + stops.length) % stops.length;
    u.wait = 9;
    const m = stops[u.i];
    closeCard();
    glide(groundAt(m), viewDist(m) * 0.95, 0.5 + u.i * 1.3, 1.02, 3);
    $('tn').textContent = m.n;
    $('tx').textContent = m.story;
    [...$('tdots').children].forEach((d, n) => d.classList.toggle('on', n === u.i));
  }
  function startTour() {
    ctl.autoRotate = false;
    if (getState().mode !== 'fly') setMode('fly');
    uiTour = { i: 0, wait: 0 };
    $('tdots').replaceChildren(...stops.map(() => document.createElement('i')));
    $('tour').style.display = 'block';
    $('tourbtn').classList.add('on');
    tourStop(0);
  }
  function endTour() {
    if (!uiTour) return;
    uiTour = null; uiFlight = null;
    $('tour').style.display = 'none';
    $('tourbtn').classList.remove('on');
  }
  $('tourbtn').onclick = () => (uiTour ? endTour() : startTour());
  $('tnext').onclick = () => tourStop(uiTour.i + 1);
  $('tprev').onclick = () => tourStop(uiTour.i - 1);
  $('tend').onclick = endTour;

  /* live minimap */
  const MW = 400, MH = 300, mx = x => (x + 184) / 368 * MW, mz = z => (z + 138) / 276 * MH;
  const base = (() => {
    const c = document.createElement('canvas'); c.width = MW; c.height = MH;
    const q = c.getContext('2d');
    q.fillStyle = '#6f9a5a'; q.fillRect(0, 0, MW, MH);
    const path = l => { q.beginPath(); l.forEach(([x, z], i) => (i ? q.lineTo(mx(x), mz(z)) : q.moveTo(mx(x), mz(z)))); };
    q.lineJoin = q.lineCap = 'round';
    q.fillStyle = '#4f93b8'; path(reservoir); q.fill();
    q.strokeStyle = '#4f93b8'; q.lineWidth = 11; path(river); q.stroke();
    q.fillStyle = '#c6bfae'; path(EST); q.fill();
    roadSrc.forEach((l, i) => { q.strokeStyle = i < PAVED ? '#f1ebdd' : '#c3a878'; q.lineWidth = i < PAVED ? 2.6 : 1.6; path(l); q.stroke(); });
    q.strokeStyle = '#3c3530'; q.lineWidth = 2.4; q.setLineDash([5, 2]); path(rail); q.stroke(); q.setLineDash([]);
    q.fillStyle = '#a4503e';
    for (const b of boxes) {
      if (b.tag !== 'building' && b.tag !== 'tower') continue;
      q.save(); q.translate(mx(b.x), mz(b.z)); q.rotate(-b.ry);
      q.fillRect(-b.w * 0.55, -b.d * 0.55, b.w * 1.1, b.d * 1.1);
      q.restore();
    }
    return c;
  })();
  const mq = $('mapc').getContext('2d');
  function drawMap() {
    const { mode, me, yaw, sel } = getState();
    mq.drawImage(base, 0, 0);
    for (const c of cars) { mq.fillStyle = '#fff'; mq.fillRect(mx(c.mesh.position.x) - 2, mz(c.mesh.position.z) - 2, 4, 4); }
    for (const p of folk) {
      if (!p.mesh.visible) continue;
      mq.fillStyle = p === sel ? '#fff' : '#ffd23f';
      mq.beginPath(); mq.arc(mx(p.x), mz(p.z), p === sel ? 6 : 3, 0, 7); mq.fill();
    }
    const walk = mode === 'walk', x = walk ? me.x : ctl.target.x, z = walk ? me.z : ctl.target.z;
    const a = walk ? yaw : Math.atan2(cam.position.x - x, cam.position.z - z);
    const r = walk ? 26 : Math.max(20, Math.min(90, cam.position.distanceTo(ctl.target) * 0.42));
    mq.save(); mq.translate(mx(x), mz(z)); mq.rotate(-a);
    mq.fillStyle = 'rgba(255,255,255,.28)'; mq.strokeStyle = '#fff'; mq.lineWidth = 2;
    mq.beginPath(); mq.moveTo(0, 0); mq.lineTo(-r * 0.6, -r); mq.lineTo(r * 0.6, -r); mq.closePath(); mq.fill(); mq.stroke();
    mq.fillStyle = '#ff6b4a'; mq.beginPath(); mq.arc(0, 0, 6, 0, 7); mq.fill(); mq.stroke();
    mq.restore();
  }
  $('mapc').onclick = e => {
    const r = e.target.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 368 - 184, z = (e.clientY - r.top) / r.height * 276 - 138;
    if (uiTour) endTour();
    if (getState().mode === 'walk') {
      const n = nodes.reduce((a, b) => Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a);
      getState().me.set(n.x, 0, n.z);
      setState({ goTo: null });
    } else {
      closeCard();
      glide(new V(x, 2, z), Math.min(110, cam.position.distanceTo(ctl.target)), null, 0.9, 1.4);
    }
  };

  /* pointer & keyboard */
  const tmp = new V(), tmp2 = new V();
  const toScreen = v => { tmp.copy(v).project(cam); return tmp.z < 1 ? [(tmp.x + 1) / 2 * innerWidth, (1 - tmp.y) / 2 * innerHeight] : null; };
  let down = null, look = null, mouse = null;
  const cv = renderer.domElement;
  const caster = new THREE.Raycaster(), floor = new THREE.Plane(new V(0, 1, 0), -2);

  cv.addEventListener('pointerdown', e => {
    uiFlight = null;
    if (uiTour) endTour();
    down = [e.clientX, e.clientY];
    if (getState().mode === 'walk') look = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  addEventListener('pointermove', e => {
    const st = getState();
    if (look && e.pointerId === look.id && st.mode === 'walk') {
      setState({ yaw: st.yaw + (e.clientX - look.x) * 0.005, pitch: Math.max(-0.8, Math.min(0.8, st.pitch + (e.clientY - look.y) * 0.004)) });
      look.x = e.clientX; look.y = e.clientY;
    }
  });
  cv.addEventListener('pointermove', e => { mouse = e.pointerType === 'mouse' && !e.buttons ? [e.clientX, e.clientY] : null; });
  cv.addEventListener('pointerleave', () => { mouse = null; });
  addEventListener('pointercancel', () => { look = null; });

  cv.addEventListener('pointerup', e => {
    look = null;
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8) return;
    let best = null, bd = 34;
    for (const p of folk) {
      const s = toScreen(p.mesh.position.clone().setY(p.mesh.position.y + 1));
      if (s && p.mesh.visible) {
        const d = Math.hypot(s[0] - e.clientX, s[1] - e.clientY);
        if (d < bd) { bd = d; best = p; }
      }
    }
    if (best) {
      if (getState().mode === 'walk') setState({ sel: best });
      else meet(best);
      return;
    }
    let m = null, md = 50;
    for (const k of marks) {
      const s = toScreen(k.p);
      if (s) {
        const d = Math.hypot(s[0] - e.clientX, s[1] - e.clientY);
        if (d < md) { md = d; m = k; }
      }
    }
    if (m) {
      if (getState().mode === 'walk') { setState({ follow: null, sel: null }); showPlace(m); }
      else visit(m);
    } else if (getState().mode === 'walk') {
      caster.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), cam);
      const hit = caster.ray.intersectPlane(floor, new V());
      if (hit && hit.distanceTo(cam.position) < 90) setState({ goTo: hit });
    }
  });

  function hover() {
    let best = null, bd = 26, at;
    if (mouse) {
      for (const p of folk) {
        if (!p.mesh.visible || cam.position.distanceTo(p.mesh.position) > 190) continue;
        const s = toScreen(tmp2.copy(p.mesh.position).setY(p.mesh.position.y + 1.2));
        if (s) { const d = Math.hypot(s[0] - mouse[0], s[1] - mouse[1]); if (d < bd) { bd = d; best = p; at = s; } }
      }
    }
    const t = $('tip');
    t.style.display = best ? 'block' : 'none';
    cv.style.cursor = best ? 'pointer' : '';
    if (best) {
      t.innerHTML = '';
      const b = document.createElement('b'), m = document.createElement('small');
      b.textContent = best.name + ', ' + best.job;
      m.textContent = getActivityLabel(best);
      t.append(b, m);
      t.style.left = Math.min(innerWidth - t.offsetWidth - 8, at[0] + 16) + 'px';
      t.style.top = (at[1] - 20) + 'px';
    }
  }

  let panels = [];
  function measurePanels() {
    panels = [];
    for (const id of ['top', 'side', 'card', 'map', 'bar', 'tour']) {
      const e = $(id);
      if (id === 'side' && e.classList.contains('shut')) continue;
      const r = e.getBoundingClientRect();
      if (r.width) panels.push(r);
    }
    for (const m of marks) m.w = m.el.firstChild.offsetWidth || m.w || m.n.length * 7 + 22;
  }
  function placePins() {
    const taken = [...panels], walk = getState().mode === 'walk', showNames = getState().showNames;
    const list = marks.map(m => ({ m, d: cam.position.distanceTo(m.p) })).sort((a, b) => a.d - b.d);
    for (const { m, d } of list) {
      const s = showNames && !uiTour && d < (walk ? 110 : 520) ? toScreen(m.p) : null;
      let ok = !!s;
      if (ok) {
        const w = (m.w || 100) / 2 + 2, r = { left: s[0] - w, right: s[0] + w, top: s[1] - 40, bottom: s[1] + 2 };
        ok = r.left > 0 && r.right < innerWidth && r.top > 0 && r.bottom < innerHeight && !taken.some(o => r.left < o.right && r.right > o.left && r.top < o.bottom && r.bottom > o.top);
        if (ok) taken.push(r);
      }
      if (m.shown !== ok) { m.shown = ok; m.el.style.display = ok ? '' : 'none'; }
      if (ok) {
        const t = `translate(${s[0].toFixed(1)}px,${s[1].toFixed(1)}px) translate(-50%,-100%)`;
        if (m.t !== t) { m.t = t; m.el.style.transform = t; }
      }
    }
  }

  /* news */
  let news = null, toastT = 0, trainWas = false, hourWas = -1;
  function announce(text, go, label = 'Watch') {
    news = go; $('toastx').textContent = text; $('toastgo').textContent = label; $('toast').classList.add('show'); toastT = 8;
  }
  $('toastgo').onclick = () => { $('toast').classList.remove('show'); news?.(); };
  function newsDesk(dt) {
    if (toastT > 0 && (toastT -= dt) <= 0) $('toast').classList.remove('show');
    if (uiTour || getState().mode !== 'fly' || !$('intro').classList.contains('gone')) return;
    const stopped = trainSys.isStopped;
    if (stopped && !trainWas) announce('A train has pulled into Valley station', () => visit(marks[0]));
    trainWas = stopped;
    const h = Math.floor(getState().clock);
    if (h !== hourWas) {
      hourWas = h;
      const w = {
        7: ['The valley is heading to work', 'Food park'],
        12: ['Lunch time at the workers\u2019 hub', 'Workers\u2019 hub'],
        17: ['Work is finishing for the day', 'Lanka Apparel'],
        19: ['The lamps are coming on', 'Town Hall']
      }[h];
      if (w) announce(w[0], () => { const m = marks.find(x => x.n === w[1]); if (m) visit(m); });
    }
  }

  /* photo, help, welcome */
  $('photo').onclick = () => {
    waterSys.reflect();
    bloom.render(getState().clock);
    cv.toBlob(b => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = 'living-valley-' + fmt(getState().clock).replace(':', '') + '.png';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      announce('Photo saved to your downloads', () => {}, 'OK');
    }, 'image/png');
  };
  $('helpbtn').onclick = () => $('help').classList.toggle('gone');
  $('helpok').onclick = () => $('help').classList.add('gone');
  $('help').onclick = e => { if (e.target === $('help')) $('help').classList.add('gone'); };
  $('intro').classList.remove('gone');
  $('goFree').onclick = () => $('intro').classList.add('gone');
  $('goTour').onclick = () => { $('intro').classList.add('gone'); startTour(); };

  const stick = { x: 0, y: 0, id: null };
  const setStick = e => {
    const r = $('stick').getBoundingClientRect();
    const x = (e.clientX - r.left - 52) / 40, y = (e.clientY - r.top - 52) / 40, l = Math.max(1, Math.hypot(x, y));
    stick.x = x / l; stick.y = y / l;
    $('knob').style.transform = `translate(${stick.x * 34}px,${stick.y * 34}px)`;
  };
  $('stick').onpointerdown = e => { stick.id = e.pointerId; $('stick').setPointerCapture(e.pointerId); setStick(e); };
  $('stick').onpointermove = e => { if (e.pointerId === stick.id) setStick(e); };
  $('stick').onpointerup = $('stick').onpointercancel = () => { stick.id = null; stick.x = 0; stick.y = 0; $('knob').style.transform = ''; };

  const keys = {};
  const release = () => { for (const k in keys) keys[k] = 0; };
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) { release(); return; }
    keys[e.code] = 1;
    if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
    if (e.repeat) return;
    const press = id => $(id)?.click();
    if (e.code === 'Digit1') press('fly');
    else if (e.code === 'Digit2') press('walk');
    else if (e.code === 'KeyM') press('meet');
    else if (e.code === 'KeyP' || e.code === 'Space') press('run');
    else if (e.code === 'KeyN') press('names');
    else if (e.code === 'KeyT') press('tourbtn');
    else if (e.code === 'KeyC') press('photo');
    else if (e.code === 'Slash') press('helpbtn');
    else if (e.code === 'Escape') { if (uiTour) endTour(); $('help').classList.add('gone'); $('intro').classList.add('gone'); closeCard(); }
    else if (e.code === 'KeyH') document.body.classList.toggle('bare');
    else if (e.code === 'KeyG') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
  });
  addEventListener('keyup', e => { keys[e.code] = 0; if (e.key === 'Meta') release(); });
  addEventListener('blur', release);
  addEventListener('click', e => e.target.closest?.('button')?.blur());

  ctl.autoRotateSpeed = 0.6;
  if (DESK) {
    document.body.classList.add('desk');
    ctl.zoomToCursor = true;
    ctl.minDistance = 9;
    ctl.maxPolarAngle = 1.4;
  }

  const UPV = new V(0, 1, 0);
  function flyKeys(dt) {
    const k = c => (keys[c] ? 1 : 0);
    const f = k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown');
    const r = k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft');
    const turn = k('KeyQ') - k('KeyE');
    const zoom = k('KeyF') + k('Minus') - k('KeyR') - k('Equal');
    if (!(f || r || turn || zoom)) return;
    setState({ follow: null });
    uiFlight = null;
    if (uiTour) endTour();
    const off = cam.position.clone().sub(ctl.target), d = off.length(), a = Math.atan2(off.x, off.z);
    const sp = Math.max(14, d * 0.8) * (keys.ShiftLeft || keys.ShiftRight ? 2.2 : 1) * dt;
    const mx = (-Math.sin(a) * f + Math.cos(a) * r) * sp, mz = (-Math.cos(a) * f - Math.sin(a) * r) * sp;
    ctl.target.x += mx; ctl.target.z += mz;
    off.applyAxisAngle(UPV, turn * dt * 1.4).setLength(Math.max(ctl.minDistance, Math.min(ctl.maxDistance, d * Math.exp(zoom * dt * 1.3))));
    cam.position.copy(ctl.target).add(off);
  }

  let slow = 0;
  function uiFrame(dt) {
    const { clock, mode, paused } = getState();
    const t = fmt(clock);
    if ($('clock').textContent !== t) $('clock').textContent = t;
    if (mode === 'fly') {
      glideStep(dt);
      const f = uiFlight?.person;
      if (f) uiFlight.to.set(f.x, roadY(f.x, f.z), f.z);
      if (uiTour && !uiFlight && !paused) {
        uiTour.wait -= dt;
        if (!calm) {
          const o = cam.position.clone().sub(ctl.target).applyAxisAngle(UPV, dt * 0.07);
          cam.position.copy(ctl.target).add(o);
        }
        if (uiTour.wait <= 0) tourStop(uiTour.i + 1);
      }
    }
    newsDesk(dt);
    hover();
    if ((slow -= dt) > 0) return;
    slow = 0.2;
    drawMap();
    measurePanels();
    $('daypart').textContent = clock < 5 ? 'Night' : clock < 7 ? 'Dawn' : clock < 12 ? 'Morning' : clock < 17 ? 'Afternoon' : clock < 19.2 ? 'Evening' : 'Night';
    const cs = citySys.state;
    $('s1').textContent = cs.population;
    $('s2').textContent = '$' + cs.treasury.toLocaleString();
    $('s3').textContent = cs.demandMW.toFixed(0) + '/' + cs.supplyMW.toFixed(0);
    $('s3').classList.toggle('warn', cs.brownout);
    $('rci-r').style.width = cs.demand.r + '%';
    $('rci-c').style.width = cs.demand.c + '%';
    $('rci-i').style.width = cs.demand.i + '%';
    $('dam-mw').textContent = cs.damCapacityMW + ' MW';
    if (tab === 'people') {
      for (const p of folk) {
        const r = rows.get(p);
        if (r) { const sm = r.querySelector('small'), d = getActivityLabel(p); if (sm.textContent !== d) sm.textContent = d; }
      }
    }
  }

  return {
    fmt, closeCard, setMode, select, personCard, toScreen,
    stick, keys, flyKeys, placePins, uiFrame, marks
  };
}
