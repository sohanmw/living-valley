import * as THREE from 'three';
import { V, X, Z } from '../core/math.js';
import { MARKS_DATA, TIME_PRESETS, WEATHER_LABELS } from '../data/valleyData.js';
import { H, roadY } from '../world/terrain.js';
import { sound } from '../engine/audio.js';

export function createHud({
  renderer, cam, ctl, DESK, nodes, folk, getActivityLabel,
  getState, setState
}) {
  const $ = i => document.getElementById(i);
  const labelsEl = $('labels');

  const marks = MARKS_DATA.map(([n, a, b, h, story]) => {
    const s = document.createElement('span');
    s.textContent = n;
    labelsEl.append(s);
    return { n, el: s, p: new V(X(a), H(X(a), Z(b)) + h, Z(b)), story };
  });

  const fmt = t => `${String(Math.floor(t)).padStart(2, '0')}:${String(Math.floor((t % 1) * 60)).padStart(2, '0')}`;

  function card(t, x) {
    $('ct').textContent = t;
    $('cx').textContent = x;
    $('card').style.display = 'block';
  }

  function closeCard() {
    $('card').style.display = 'none';
    setState({ sel: null, follow: null });
  }

  $('close').onclick = closeCard;
  $('names').onclick = () => {
    const next = !getState().showNames;
    setState({ showNames: next });
    $('names').classList.toggle('on', next);
  };
  $('run').onclick = () => {
    const next = !getState().paused;
    setState({ paused: next });
    $('run').textContent = next ? 'Play' : 'Pause';
  };
  $('time').oninput = e => setState({ clock: +e.target.value % 24 });
  $('weather').onclick = () => {
    const next = (getState().weather + 1) % 3;
    setState({ weather: next });
    $('weather').textContent = WEATHER_LABELS[next];
  };
  $('sound').onclick = () => {
    const on = sound.toggle();
    $('sound').classList.toggle('on', on);
  };

  /* Time preset pills */
  const presetsEl = $('presets');
  if (presetsEl) {
    TIME_PRESETS.forEach(p => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'preset';
      b.textContent = p.label;
      b.onclick = () => {
        setState({ clock: p.clock });
        $('time').value = p.clock;
      };
      presetsEl.append(b);
    });
  }

  /* Resident Directory drawer */
  const dirEl = $('directory');
  const dirBtn = $('roster');
  const dirList = $('dir-list');
  let dirOpen = false;

  function renderDirectory() {
    if (!dirList || !dirOpen) return;
    const { sel } = getState();
    dirList.innerHTML = '';
    for (const p of folk) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'dir-item' + (sel === p ? ' on' : '');
      row.innerHTML = `<span><b>${p.name}</b> · ${p.job}</span><small>${getActivityLabel(p)}</small>`;
      row.onclick = () => {
        select(p);
        toggleDirectory(false);
      };
      dirList.append(row);
    }
  }

  function toggleDirectory(force) {
    dirOpen = force !== undefined ? force : !dirOpen;
    if (dirEl) dirEl.style.display = dirOpen ? 'block' : 'none';
    if (dirBtn) dirBtn.classList.toggle('on', dirOpen);
    if (dirOpen) renderDirectory();
  }

  if (dirBtn) dirBtn.onclick = () => toggleDirectory();
  if ($('dir-close')) $('dir-close').onclick = () => toggleDirectory(false);

  function setMode(m) {
    const { me } = getState();
    setState({ mode: m, follow: null });
    $('fly').classList.toggle('on', m === 'fly');
    $('walk').classList.toggle('on', m === 'walk');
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

  function select(p) {
    if (getState().mode !== 'fly') setMode('fly');
    setState({ sel: p, follow: p });
    ctl.target.set(p.x, roadY(p.x, p.z), p.z);
    cam.position.set(p.x, ctl.target.y + 48, p.z + 30);
  }

  let meetI = -1;
  $('meet').onclick = () => select(folk[meetI = (meetI + 5) % folk.length]);

  const tmp = new V();
  const toScreen = v => {
    tmp.copy(v).project(cam);
    return tmp.z < 1 ? [(tmp.x + 1) / 2 * innerWidth, (1 - tmp.y) / 2 * innerHeight] : null;
  };

  let down = null, look = null;
  const cv = renderer.domElement;
  const caster = new THREE.Raycaster(), floor = new THREE.Plane(new V(0, 1, 0), -2);

  cv.addEventListener('pointerdown', e => {
    down = [e.clientX, e.clientY];
    if (getState().mode === 'walk') look = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });

  addEventListener('pointermove', e => {
    const st = getState();
    if (look && e.pointerId === look.id && st.mode === 'walk') {
      setState({
        yaw: st.yaw + (e.clientX - look.x) * 0.005,
        pitch: Math.max(-0.8, Math.min(0.8, st.pitch + (e.clientY - look.y) * 0.004))
      });
      look.x = e.clientX;
      look.y = e.clientY;
    } else if (DESK && st.mode === 'fly' && !look && e.target === cv) {
      let over = false;
      for (const p of folk) {
        if (!p.mesh.visible) continue;
        const s = toScreen(p.mesh.position.clone().setY(p.mesh.position.y + 1));
        if (s && Math.hypot(s[0] - e.clientX, s[1] - e.clientY) < 28) { over = true; break; }
      }
      if (!over) {
        for (const k of marks) {
          const s = toScreen(k.p);
          if (s && Math.hypot(s[0] - e.clientX, s[1] - e.clientY) < 42) { over = true; break; }
        }
      }
      cv.style.cursor = over ? 'pointer' : '';
    }
  });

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
      else select(best);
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
      setState({ follow: null, sel: null });
      card(m.n, m.story);
    } else if (getState().mode === 'walk') {
      caster.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), cam);
      const hit = caster.ray.intersectPlane(floor, new V());
      if (hit && hit.distanceTo(cam.position) < 90) setState({ goTo: hit });
    }
  });

  const stick = { x: 0, y: 0, id: null };
  const setStick = e => {
    const r = $('stick').getBoundingClientRect();
    const x = (e.clientX - r.left - 52) / 40, y = (e.clientY - r.top - 52) / 40, l = Math.max(1, Math.hypot(x, y));
    stick.x = x / l;
    stick.y = y / l;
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
    else if (e.code === 'KeyR' && !e.shiftKey) { /* R is zoom in fly mode; keep P/Space for pause */ }
    if (e.code === 'KeyP' || e.code === 'Space') press('run');
    else if (e.code === 'KeyN') press('names');
    else if (e.code === 'KeyT') { if (getState().mode !== 'fly') setMode('fly'); ctl.autoRotate = !ctl.autoRotate; }
    else if (e.code === 'KeyH') document.body.classList.toggle('bare');
    else if (e.code === 'KeyG') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
    else if (e.code === 'Escape' && dirOpen) toggleDirectory(false);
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
    const help = document.createElement('div');
    help.id = 'help';
    help.innerHTML = '<b>Fly</b> W A S D move · Q E turn · R F zoom · drag to pan · Shift + drag to tilt and turn · T tour<br><b>Walk</b> W A S D · drag to look · Shift run<br>1 fly · 2 walk · M meet · Space pause · N places · H hide buttons · G full screen';
    document.body.append(help);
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
    const off = cam.position.clone().sub(ctl.target), d = off.length(), a = Math.atan2(off.x, off.z);
    const sp = Math.max(14, d * 0.8) * (keys.ShiftLeft || keys.ShiftRight ? 2.2 : 1) * dt;
    const mx = (-Math.sin(a) * f + Math.cos(a) * r) * sp, mz = (-Math.cos(a) * f - Math.sin(a) * r) * sp;
    ctl.target.x += mx;
    ctl.target.z += mz;
    off.applyAxisAngle(UPV, turn * dt * 1.4).setLength(Math.max(ctl.minDistance, Math.min(ctl.maxDistance, d * Math.exp(zoom * dt * 1.3))));
    cam.position.copy(ctl.target).add(off);
  }

  function updateMarks(showNames) {
    for (const k of marks) {
      const s = showNames ? toScreen(k.p) : null;
      k.el.style.display = s ? '' : 'none';
      if (s) { k.el.style.left = s[0] + 'px'; k.el.style.top = s[1] + 'px'; }
    }
  }

  return {
    $, fmt, card, closeCard, setMode, select, toScreen,
    stick, keys, flyKeys, updateMarks, marks, renderDirectory
  };
}
