import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { V, rnd, X, Z } from './core/math.js';
import { river, roadSrc, damPts, damRoad, damAt, damNear, rail, lake, depthAt, H, roadY } from './world/terrain.js';
import { buildWorld } from './world/buildWorld.js';
import { buildWaterAndScenery } from './world/water.js';
import { buildTrainSystem } from './world/train.js';
import { createSky } from './engine/sky.js';
import { sound } from './engine/audio.js';
import { createBloom, createChimneySmoke } from './engine/fx.js';
import { SpatialGrid, RouteCache } from './sim/spatial.js';
import { createFolkSystem } from './sim/folk.js';
import { createTrafficSystem } from './sim/traffic.js';
import { createCitySystem } from './sim/city.js';
import { createBuilder } from './sim/builder.js';
import { createHud } from './ui/hud.js';

const $ = i => document.getElementById(i);
const DESK = matchMedia('(pointer:fine)').matches && Math.max(screen.width, screen.height) >= 1000;

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, DESK ? 2 : 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9cc3d8);
scene.fog = new THREE.Fog(0x9cc3d8, DESK ? 460 : 380, DESK ? 1250 : 1000);

const cam = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.3, 1500);
const ctl = new MapControls(cam, renderer.domElement);
ctl.target.set(-8, 0, 0);
cam.position.set(-8, 190, 170);
ctl.maxPolarAngle = 1.28;
ctl.minDistance = 20;
ctl.maxDistance = 420;
ctl.enableDamping = true;
if (innerWidth < innerHeight) cam.position.set(-8, 330, 270);

const hemi = new THREE.HemisphereLight(0xdcecff, 0x5a5038, 1.3);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d0, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(DESK ? Math.min(4096, renderer.capabilities.maxTextureSize) : 2048);
Object.assign(sun.shadow.camera, { left: -210, right: 210, top: 210, bottom: -210, far: 900 });
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.35;
sun.shadow.radius = 3;
scene.add(sun, sun.target);

const shade = new V();
let shadeSize = 210;

const wind = { value: 0 };
function sway(mat, amp) {
  mat.onBeforeCompile = h => {
    h.uniforms.uWind = wind;
    h.vertexShader = h.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
float ph=instanceMatrix[3].x*.21+instanceMatrix[3].z*.17;float bend=max(position.y,0.)*${amp.toFixed(3)};
transformed.x+=(sin(uWind*1.6+ph)+.4*sin(uWind*3.7+ph*2.3))*bend;transformed.z+=cos(uWind*1.2+ph)*bend*.6;
#endif`);
  };
  mat.customProgramCacheKey = () => 'sway' + amp;
  return mat;
}

const skySys = createSky(scene, sun, hemi, shade, cam);
const world = buildWorld({ scene, DESK, wind, sway });
const waterSys = buildWaterAndScenery({
  scene, renderer, cam, sun, hemi, sunDir: skySys.sunDir, DESK,
  greenery: world.greenery, sway, nearRoad: world.nearRoad
});

const lam = c => new THREE.MeshLambertMaterial({ color: c });
const dark = lam(0x17191c);
const part = (g, m, x, y, z, to) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); to.add(o); return o; };
const cube = (w, h, d, m, x, y, z, to) => part(new THREE.BoxGeometry(w, h, d), m, x, y, z, to);
const trainSys = buildTrainSystem({ scene, brush: world.brush, part, cube, lam, dark, semaphores: world.semaphores });

const chimneySmoke = createChimneySmoke(scene, world.chimneySpots);
const bloom = createBloom(renderer, scene, cam, DESK);

const nodes = world.nodes;
const nearest = (a, b) => {
  const x = X(a), z = Z(b);
  let m = 0, md = 1e9;
  nodes.forEach((n, i) => {
    const d = Math.hypot(n.x - x, n.z - z);
    if (d < md) { md = d; m = i; }
  });
  return m;
};
const key = (x, z) => {
  let i = nodes.findIndex(n => Math.hypot(n.x - x, n.z - z) < 3);
  if (i < 0) i = nodes.push({ x, z, e: new Set() }) - 1;
  return i;
};
const inSquare = n => n.x > X(668) && n.x < X(795) && n.z > Z(395) && n.z < Z(462);
const routeCache = new RouteCache(nodes, inSquare);

const inside = (b, x, z, m) => {
  const dx = x - b.x, dz = z - b.z, c = Math.cos(b.ry), s = Math.sin(b.ry);
  return Math.abs(dx * c - dz * s) < b.w / 2 + m && Math.abs(dx * s + dz * c) < b.d / 2 + m;
};

const folkSys = createFolkSystem({
  scene, nodes, nearest, routeCache,
  cafes: world.cafes, doors: world.doors, free: world.free,
  nearRoad: world.nearRoad, solidGrid: world.solidGrid, inside,
  labelsEl: $('labels')
});

const trafficSys = createTrafficSystem({
  scene, nodes, nearest, inSquare, routeCache, key, move: folkSys.move
});

const citySys = createCitySystem({
  scene, boxes: world.boxes, nodes, cars: trafficSys.cars
});

const builder = createBuilder({
  scene, world, citySys, routeCache, key
});

const folkGrid = new SpatialGrid(12);
const carGrid = new SpatialGrid(12);

const state = {
  bob: 0,
  eye: 2,
  mode: 'fly',
  follow: null,
  showNames: true,
  paused: false,
  clock: 8,
  speed: 1,
  weather: 0,
  sel: null,
  yaw: Math.PI,
  pitch: -0.05,
  goTo: null,
  me: new V(X(660), 0, Z(510))
};

const hud = createHud({
  renderer, scene, cam, ctl, DESK, nodes, boxes: world.boxes,
  folk: folkSys.folk, cars: trafficSys.cars, memory: folkSys.memory,
  getActivityLabel: folkSys.getActivityLabel,
  waterSys, bloom, trainSys, citySys, builder,
  getState: () => state,
  setState: patch => Object.assign(state, patch)
});

const pin = new THREE.Mesh(
  new THREE.ConeGeometry(0.8, 1.6, 4).rotateX(Math.PI),
  new THREE.MeshBasicMaterial({ color: 0xffb020 })
);
scene.add(pin);

const walkableQuery = [];
const onDam = (x, z) => { const r = damNear(x, z); return !!r && r.d < 2.3; };
const walkable = (x, z) => {
  if (onDam(x, z)) return true;
  if (lake(x, z) || (H(x, z) <= 0.6 && !world.nearRoad(x, z, 1.8)) || Math.abs(x) >= 180 || z < -135 || z > 168) return false;
  world.solidGrid.query(x, z, 16, walkableQuery);
  for (let i = 0; i < walkableQuery.length; i++) {
    const b = walkableQuery[i];
    if (Math.abs(b.x - x) < 16 && Math.abs(b.z - z) < 16 && inside(b, x, z, 0.35)) return false;
  }
  return true;
};

const tmp2 = new V();

function step(dt, now, quiet) {
  const simDt = dt * state.speed;
  if (!state.paused) {
    state.clock = (state.clock + simDt / 25) % 24;
    $('time').value = state.clock;

    folkGrid.clear();
    for (const p of folkSys.folk) {
      if (p.mesh.visible) folkGrid.insertPoint(p, p.mesh.position.x, p.mesh.position.z);
    }
    carGrid.clear();
    for (const c of trafficSys.cars) {
      if (!c.trip && c.mesh.visible) carGrid.insertPoint(c, c.mesh.position.x, c.mesh.position.z);
    }

    folkSys.stepFolk(simDt, state.clock, state.weather, folkGrid, carGrid);
    trafficSys.stepTraffic(simDt, state.mode, state.me, folkGrid, carGrid);
    citySys.stepCity(simDt, state.clock, state.weather, folkSys.folk);
    trainSys.machines(now, state.clock);
    trainSys.runTrain(now);
    waterSys.cascade(now);
  }

  skySys.updateSky(state.clock, world.winMat, world.pools, world.halos, citySys.state.lightFactor);
  skySys.updateGloom(dt, state.weather);
  if (!state.paused) waterSys.scenery(dt, now, state.weather, state.mode, ctl);
  skySys.updateHeavens(dt, state.clock, state.weather, waterSys.cloudMats, waterSys.clouds, trafficSys.headMat, trafficSys.tailDimMat);
  if (!state.paused) {
    waterSys.waterLife(dt, now, state.weather, state.mode, state.me, ctl);
    chimneySmoke.update(now, state.clock, state.weather);
  }
  sound.update(now, { mode: state.mode, cam, ctl, weather: state.weather, clock: state.clock });

  if (state.mode === 'walk') {
    folkSys.greet(now, state.me);
    const f = -hud.stick.y + (hud.keys.KeyW || hud.keys.ArrowUp ? 1 : 0) - (hud.keys.KeyS || hud.keys.ArrowDown ? 1 : 0);
    const r = hud.stick.x + (hud.keys.KeyD || hud.keys.ArrowRight ? 1 : 0) - (hud.keys.KeyA || hud.keys.ArrowLeft ? 1 : 0);
    const pace = hud.keys.ShiftLeft || hud.keys.ShiftRight ? 19 : 9;
    state.yaw += ((hud.keys.KeyQ ? 1 : 0) - (hud.keys.KeyE ? 1 : 0)) * dt * 1.8;
    let vx = -Math.sin(state.yaw) * f + Math.cos(state.yaw) * r;
    let vz = -Math.cos(state.yaw) * f - Math.sin(state.yaw) * r;
    if (f || r) state.goTo = null;
    else if (state.goTo) {
      const dx = state.goTo.x - state.me.x, dz = state.goTo.z - state.me.z, d = Math.hypot(dx, dz);
      if (d < 1) state.goTo = null;
      else { vx = dx / d; vz = dz / d; }
    }
    const nx = state.me.x + vx * dt * pace, nz = state.me.z + vz * dt * pace;
    const stuck = !walkable(state.me.x, state.me.z);
    if (stuck || walkable(nx, state.me.z)) state.me.x = nx;
    if (stuck || walkable(state.me.x, nz)) state.me.z = nz;
    if (vx || vz) state.bob += dt * 9;
    state.eye += (roadY(state.me.x, state.me.z) - state.eye) * Math.min(1, dt * 8);
    cam.position.set(state.me.x, state.eye + 2.2 + Math.sin(state.bob) * 0.07, state.me.z);
    cam.rotation.set(state.pitch, state.yaw, 0, 'YXZ');
  } else {
    hud.flyKeys(dt);
    const t = ctl.target, cx = Math.max(-170, Math.min(170, t.x)), cz = Math.max(-130, Math.min(165, t.z));
    cam.position.x += cx - t.x;
    cam.position.z += cz - t.z;
    t.x = cx; t.z = cz;
    if (state.follow) {
      const d = new V(state.follow.x, roadY(state.follow.x, state.follow.z), state.follow.z).sub(ctl.target).multiplyScalar(Math.min(1, dt * 4));
      ctl.target.add(d);
      cam.position.add(d);
    }
    ctl.update();
  }

  if (state.sel) hud.personCard(state.sel);

  pin.visible = !!state.sel;
  if (state.sel) pin.position.set(state.sel.x, roadY(state.sel.x, state.sel.z) + 4 + Math.sin(now * 0.005) * 0.3, state.sel.z);
  hud.uiFrame(dt);

  if (quiet) return;
  waterSys.reflect();
  bloom.render(state.clock);
  folkSys.updateBubbles(dt, state.paused, cam, hud.toScreen, tmp2);
  hud.placePins();
}

window.claude?.hot?.snapshot(() => ({ clock: state.clock }));
const boot = d => { if (d?.clock != null) state.clock = d.clock; };
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data);

for (const p of folkSys.folk) {
  folkSys.plan(p, state.clock);
  folkSys.move(p, 20 + rnd() * 120);
}

const maxPR = Math.min(devicePixelRatio, DESK ? 2 : 1.75);
let pr = maxPR, frames = 0, since = performance.now(), shadowAt = -9, shadowWet = 0, slowFor = 0;

addEventListener('resize', () => {
  cam.aspect = innerWidth / innerHeight;
  cam.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  bloom.setSize(innerWidth, innerHeight, pr);
});

function tune(now) {
  wind.value = now * 0.001;
  {
    const f = state.mode === 'walk' ? state.me : ctl.target;
    const d = cam.position.distanceTo(ctl.target);
    const size = state.mode === 'walk' ? 60 : d < 80 ? 70 : d < 150 ? 115 : 210;
    if (size !== shadeSize || Math.hypot(f.x - shade.x, f.z - shade.z) > size * 0.25) {
      shadeSize = size;
      shade.set(size < 210 ? f.x : 0, 0, size < 210 ? f.z : 0);
      sun.target.position.copy(shade);
      Object.assign(sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size });
      sun.shadow.camera.updateProjectionMatrix();
      shadowAt = -9;
    }
  }
  if (Math.abs(state.clock - shadowAt) > 0.1 || Math.abs(skySys.wet - shadowWet) > 0.05) {
    shadowAt = state.clock;
    shadowWet = skySys.wet;
    renderer.shadowMap.needsUpdate = true;
  }
  if (window.__dbg?.freeze) return;
  if (++frames < 60) return;
  const fps = frames * 1000 / (now - since);
  frames = 0;
  since = now;
  if (fps < (DESK ? 40 : 27) && pr <= (DESK ? 1.26 : 1.01)) {
    if (++slowFor === 2 && bloom.enabled) bloom.enabled = false;
    else if (slowFor >= 3) waterSys.reflOn = false;
  } else slowFor = 0;
  const want = fps < (DESK ? 50 : 34) ? Math.max(DESK ? Math.min(1.25, maxPR) : 0.8, pr - 0.2) : fps > 55 ? Math.min(maxPR, pr + 0.1) : pr;
  if (want !== pr) {
    pr = want;
    renderer.setPixelRatio(pr);
    renderer.setSize(innerWidth, innerHeight);
    bloom.setSize(innerWidth, innerHeight, pr);
  }
}

if (location.search.includes('debug')) {
  window.__dbg = {
    renderer, scene, cam, sun, greenery: world.greenery, mirrors: waterSys.mirrors, halos: world.halos,
    set refl(v) { waterSys.reflOn = v; },
    set bloom(v) { bloom.enabled = v; },
    set res(v) { pr = v; renderer.setPixelRatio(v); renderer.setSize(innerWidth, innerHeight); bloom.setSize(innerWidth, innerHeight, v); },
    freeze: false,
    get pr() { return pr; }
  };
}

let last = performance.now();
renderer.setAnimationLoop(now => {
  tune(now);
  step(Math.max(0, Math.min(0.05, (now - last) / 1000)), now);
  last = now;
});
$('status').style.display = 'none';

const audit = () => {
  const out = [], tag = b => b.tag + '@' + Math.round(b.x * 4 + 724) + ',' + Math.round(b.z * 4 + 543);
  world.boxes.forEach((a, i) => {
    for (const b of world.boxes.slice(i + 1)) {
      if (world.overlap(a, b, -0.15) && ![a.tag, b.tag].some(t => t === 'site' || t === 'open')) out.push('overlap ' + tag(a) + ' ' + tag(b));
    }
    if (a.tag !== 'site' && a.tag !== 'open') {
      const f = world.fault(a, { street: 2.6, track: 0.95, slope: a.tag === 'tower' ? 2.6 : 1.4, gap: -9 });
      if (f && f !== 'overlap' && !a.hand) out.push(f + ' ' + tag(a));
    }
  });
  const segs = [];
  roadSrc.forEach((l, r) => { for (let i = 1; i < l.length; i++) segs.push([l[i - 1], l[i], r]); });
  segs.forEach(([a, b, r], i) => {
    let wet = 0; const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let t = 0; t < L; t++) if (H(a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L) < 0.5) wet++;
    if (wet > 24) out.push('long bridge road ' + r + ' ' + wet);
    for (const [c, d, r2] of segs.slice(i + 1)) {
      const den = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]);
      if (!den) continue;
      const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den;
      const u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / den;
      if (t > 0.01 && t < 0.99 && u > 0.01 && u < 0.99) {
        const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
        if (H(x, z) < 1) out.push('bridges cross roads ' + r + ',' + r2 + ' at ' + Math.round(x * 4 + 724) + ',' + Math.round(z * 4 + 543));
      }
    }
  });
  for (let i = 1; i < rail.length; i++) {
    for (let t = 0; t <= 1; t += 0.05) {
      const x = rail[i - 1][0] + (rail[i][0] - rail[i - 1][0]) * t, z = rail[i - 1][1] + (rail[i][1] - rail[i - 1][1]) * t;
      if (Math.abs(H(x, z) - 1.9) > 0.3) { out.push('rail not level ' + Math.round(x * 4 + 724) + ',' + Math.round(z * 4 + 543)); break; }
    }
  }
  return {
    things: world.boxes.length,
    towers: world.boxes.filter(b => b.tag === 'tower').length,
    buildings: world.boxes.filter(b => b.tag === 'building').length,
    fields: world.fields.length,
    faults: out
  };
};

window.__valley = {
  audit, damRoad, roadY, H, roadSrc, river, lake, depthAt,
  flocks: waterSys.flocks, boats: waterSys.boats, damAt,
  clearLine: folkSys.clearLine, nodes, me: state.me, walkable,
  doors: world.doors, cafes: world.cafes,
  clock: () => state.clock,
  walkTo: (x, z, a) => { state.me.set(x, 0, z); state.yaw = a; },
  cars: trafficSys.cars,
  sim: n => { for (let i = 0; i < n; i++) step(0.033, performance.now() + i * 33, true); },
  look: (a, b, c, d, e) => { hud.setMode('fly'); hud.closeCard(); ctl.target.set(a, 2, b); cam.position.set(c, d, e); },
  select: hud.select,
  setMode: hud.setMode,
  folk: folkSys.folk,
  city: citySys,
  build: builder,
  set: t => { state.clock = t; }
};
