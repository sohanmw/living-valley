import * as THREE from 'three';
import { X, Z, clamp, segDist } from '../core/math.js';
import { H, river, lake } from '../world/terrain.js';

/**
 * City Simulation Core:
 * - Power Grid (Valley Dam -> Substation -> Buildings)
 * - Economy (Population, Jobs, Treasury, Tax vs. Upkeep, R/C/I Demand)
 * - Traffic Congestion Heatmap
 * - Instanced 3D Data Overlays ('none' | 'power' | 'traffic' | 'value')
 */
export function createCitySystem({ scene, boxes, nodes, cars }) {
  const DAM_POS = { x: X(1170), z: Z(115) };
  const SUB_POS = { x: X(1275), z: Z(782) };
  const SQUARE_POS = { x: X(730), z: Z(424) };

  function classifyBox(b, zoneOverride) {
    const px = b.x * 4 + 724;
    const pz = b.z * 4 + 543;
    let zone = zoneOverride || 'R';
    if (!zoneOverride) {
      if (b.tag === 'works' || px > 970) zone = 'I';
      else if (b.tag === 'cafe' || (px > 420 && px < 880 && pz > 260 && pz < 620 && (b.w * b.d > 26 || pz < 470))) zone = 'C';
    }
    const area = b.w * b.d;
    const pop = zone === 'R' ? Math.max(4, Math.round(area * 0.38)) : 0;
    const jobs = zone === 'C' ? Math.max(3, Math.round(area * 0.28)) : zone === 'I' ? Math.max(8, Math.round(area * 0.42)) : 0;
    const mw = +(zone === 'I' ? area * 0.045 : zone === 'C' ? area * 0.022 : area * 0.012).toFixed(2);
    const dSquare = Math.hypot(b.x - SQUARE_POS.x, b.z - SQUARE_POS.z);
    const dRiver = segDist(b.x, b.z, river);
    const dSub = Math.hypot(b.x - SUB_POS.x, b.z - SUB_POS.z);
    const dDam = Math.hypot(b.x - DAM_POS.x, b.z - DAM_POS.z);
    let value = 0.45 + Math.max(0, 1 - dSquare / 95) * 0.35 + Math.max(0, 1 - dRiver / 35) * 0.2;
    if (zone === 'I') value -= 0.25;
    if (b.z > 95) value -= 0.12;
    value = clamp(value);
    const powerDist = Math.min(dDam, dSub * 0.85);
    return { b, zone, pop, jobs, mw, value, powerDist, powered: true };
  }

  // Classify every building/workplace in the valley
  const parcels = [];
  for (const b of boxes) {
    if (b.tag !== 'building' && b.tag !== 'works' && b.tag !== 'cafe') continue;
    parcels.push(classifyBox(b));
  }

  // Sort parcels by distance to power sources so brownouts shed the farthest loads first
  const byPowerDist = [...parcels].sort((a, b) => a.powerDist - b.powerDist);

  // Per-node traffic heat (0..1)
  const nodeHeat = new Float32Array(nodes.length);

  // City state
  const state = {
    overlay: 'none', // 'none' | 'power' | 'traffic' | 'value'
    damCapacityMW: 26,
    supplyMW: 26,
    demandMW: 0,
    population: parcels.reduce((s, p) => s + p.pop, 0),
    jobs: parcels.reduce((s, p) => s + p.jobs, 0),
    treasury: 28500,
    netPerHour: 0,
    demand: { r: 62, c: 48, i: 55 },
    powerRatio: 1,
    brownout: false,
    lightFactor: 1
  };

  // --- 3D Instanced Overlays (pre-allocated headroom for dynamic city growth) ---
  const MAX_PARCELS = parcels.length + 256;
  const parcelOverlay = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.62, depthWrite: false }),
    MAX_PARCELS
  );
  parcelOverlay.count = parcels.length;
  parcelOverlay.visible = false;
  parcelOverlay.renderOrder = 4;
  scene.add(parcelOverlay);

  // Power transmission line: Dam -> Substation -> Town Square
  const linePts = [
    new THREE.Vector3(DAM_POS.x, 12.5, DAM_POS.z),
    new THREE.Vector3(SUB_POS.x, 7.5, SUB_POS.z),
    new THREE.Vector3(SQUARE_POS.x, 9.0, SQUARE_POS.z)
  ];
  const powerLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(linePts),
    new THREE.LineBasicMaterial({ color: 0x38e8ff, transparent: true, opacity: 0.9 })
  );
  powerLine.visible = false;
  scene.add(powerLine);

  // Traffic road-node overlay
  const pavedIdxs = nodes.map((n, i) => (n.paved ? i : -1)).filter(i => i >= 0);
  const trafficOverlay = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(2.4, 2.4, 0.28, 10),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.65, depthWrite: false }),
    Math.max(1, pavedIdxs.length)
  );
  trafficOverlay.visible = false;
  trafficOverlay.renderOrder = 4;
  scene.add(trafficOverlay);

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  // Pre-position traffic overlay discs
  pavedIdxs.forEach((ni, idx) => {
    const n = nodes[ni];
    dummy.position.set(n.x, Math.max(H(n.x, n.z), 1.9) + 0.18, n.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    trafficOverlay.setMatrixAt(idx, dummy.matrix);
    trafficOverlay.setColorAt(idx, col.setHex(0x3ad674));
  });
  trafficOverlay.instanceMatrix.needsUpdate = true;
  if (trafficOverlay.instanceColor) trafficOverlay.instanceColor.needsUpdate = true;

  function refreshOverlayColors() {
    if (state.overlay === 'none') {
      parcelOverlay.visible = false;
      powerLine.visible = false;
      trafficOverlay.visible = false;
      return;
    }

    if (state.overlay === 'power' || state.overlay === 'value') {
      parcelOverlay.count = Math.min(MAX_PARCELS, parcels.length);
      parcelOverlay.visible = true;
      powerLine.visible = state.overlay === 'power';
      trafficOverlay.visible = false;

      for (let i = 0; i < parcelOverlay.count; i++) {
        const p = parcels[i], b = p.b;
        const y = Math.max(H(b.x, b.z), 1.9);
        dummy.position.set(b.x, y + 0.35, b.z);
        dummy.rotation.set(0, b.ry, 0);
        dummy.scale.set(b.w + 0.8, 0.6, b.d + 0.8);
        dummy.updateMatrix();
        parcelOverlay.setMatrixAt(i, dummy.matrix);

        if (state.overlay === 'power') {
          col.setHex(p.powered ? 0x2fd8ff : 0xff493b);
        } else {
          // Red (low) -> Amber (mid) -> Emerald (high)
          col.setHSL(p.value * 0.36, 0.85, 0.52);
        }
        parcelOverlay.setColorAt(i, col);
      }
      parcelOverlay.instanceMatrix.needsUpdate = true;
      if (parcelOverlay.instanceColor) parcelOverlay.instanceColor.needsUpdate = true;
      powerLine.material.color.setHex(state.brownout ? 0xff9b38 : 0x38e8ff);
    } else if (state.overlay === 'traffic') {
      parcelOverlay.visible = false;
      powerLine.visible = false;
      trafficOverlay.visible = true;
      for (let idx = 0; idx < pavedIdxs.length; idx++) {
        const h = nodeHeat[pavedIdxs[idx]];
        // 0 = green, 0.5 = amber, 1 = red
        col.setHSL(0.35 * (1 - clamp(h)), 0.9, 0.5);
        trafficOverlay.setColorAt(idx, col);
      }
      if (trafficOverlay.instanceColor) trafficOverlay.instanceColor.needsUpdate = true;
    }
  }

  function setOverlay(mode) {
    state.overlay = mode;
    refreshOverlayColors();
  }

  let econTimer = 0;
  let overlayTimer = 0;

  function stepCity(dt, clock, weather, folk) {
    // 1. Update traffic node heat
    for (let i = 0; i < nodeHeat.length; i++) {
      nodeHeat[i] = Math.max(0, nodeHeat[i] - dt * 0.14);
    }
    for (const c of cars) {
      if (c.trip || c.at == null) continue;
      const add = c.moving === false ? dt * 0.85 : dt * 0.18;
      nodeHeat[c.at] = Math.min(1, nodeHeat[c.at] + add);
    }

    // 2. Power grid simulation (Dam output + time-of-day load curve)
    const nightLoad = clock < 6 || clock > 18 ? 1.22 : 0.94;
    const rainBoost = weather === 2 ? 1.15 : weather === 1 ? 1.05 : 1.0;
    state.supplyMW = +(state.damCapacityMW * rainBoost).toFixed(1);

    let demand = 0;
    for (const p of parcels) {
      // Industry runs busier during daytime; residential peaks in evening
      const mult = p.zone === 'I' ? (clock > 6 && clock < 19 ? 1.15 : 0.45) : p.zone === 'R' ? nightLoad : 1.0;
      demand += p.mw * mult;
    }
    state.demandMW = +demand.toFixed(1);
    state.powerRatio = state.supplyMW / Math.max(0.1, demand);
    state.brownout = state.demandMW > state.supplyMW;

    // Shed farthest buildings if overloaded
    let used = 0;
    for (const p of byPowerDist) {
      const mult = p.zone === 'I' ? (clock > 6 && clock < 19 ? 1.15 : 0.45) : p.zone === 'R' ? nightLoad : 1.0;
      used += p.mw * mult;
      p.powered = used <= state.supplyMW;
    }

    // Smooth brownout flicker for lamps & windows
    if (state.brownout) {
      const deficit = clamp(1 - state.powerRatio);
      const flicker = 0.92 + 0.08 * Math.sin(performance.now() * 0.017);
      state.lightFactor = Math.max(0.2, (1 - deficit * 1.4) * flicker);
    } else {
      state.lightFactor = 1;
    }

    // 3. Economy & R/C/I Demand tick (every 0.5s)
    econTimer += dt;
    if (econTimer >= 0.5) {
      const hrs = (econTimer / 25); // 25s = 1 sim hour
      econTimer = 0;
      const taxIncome = state.population * 1.4 + state.jobs * 2.1;
      const upkeep = state.damCapacityMW * 24 + pavedIdxs.length * 1.2 + cars.length * 6;
      state.netPerHour = Math.round(taxIncome - upkeep);
      state.treasury = Math.round(state.treasury + state.netPerHour * hrs);

      const jobRatio = state.jobs / Math.max(1, state.population * 0.65);
      const rDemand = clamp(0.45 + (jobRatio - 1) * 0.6) * (state.brownout ? 0.6 : 1);
      const cDemand = clamp(0.35 + (state.population / Math.max(1, state.jobs * 1.8) - 0.5) * 0.5);
      const iDemand = clamp(0.5 + (1 - jobRatio) * 0.55);
      state.demand.r = Math.round(rDemand * 100);
      state.demand.c = Math.round(cDemand * 100);
      state.demand.i = Math.round(iDemand * 100);
    }

    // 4. Refresh active overlay periodically
    if (state.overlay !== 'none') {
      overlayTimer += dt;
      if (overlayTimer >= 0.25) {
        overlayTimer = 0;
        refreshOverlayColors();
      }
    }
  }

  // Initial pass
  stepCity(0, 8, 0, []);

  function registerParcel(b, zone) {
    const p = classifyBox(b, zone);
    parcels.push(p);
    byPowerDist.push(p);
    byPowerDist.sort((a, c) => a.powerDist - c.powerDist);
    state.population += p.pop;
    state.jobs += p.jobs;
    if (state.overlay !== 'none') refreshOverlayColors();
    return p;
  }

  return {
    state,
    parcels,
    registerParcel,
    setOverlay,
    setDamCapacity(mw) {
      state.damCapacityMW = Math.max(6, Math.min(48, mw));
    },
    stepCity
  };
}
