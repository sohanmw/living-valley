import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { X, Z, segDist } from '../core/math.js';
import { H, roadY, roadSrc } from '../world/terrain.js';

/**
 * Dynamic District & Zoning Builder:
 * Allows growing the city programmatically (via Mayor/Code or Auto-Grow)
 * with new paved roads and R/C/I zoned buildings that plug into the live
 * power grid, economy, spatial collision grid, and 3D overlays.
 */
export function createBuilder({ scene, world, citySys, routeCache, key }) {
  const { boxes, solidAt, solidGrid, fault, winMat, nodes } = world;

  const solidMat = new THREE.MeshLambertMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    flatShading: true
  });

  const pickOne = arr => arr[Math.floor(Math.random() * arr.length)];

  function addColoredPart(bucket, g, color, x, y, z, ry = 0) {
    if (g.index) g = g.toNonIndexed();
    g.deleteAttribute('uv');
    g.rotateY(ry);
    g.translate(x, y, z);
    const c = new THREE.Color(color);
    const n = g.attributes.position.count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    bucket.push(g);
  }

  function buildZone(x, z, zone = 'R', ry = 0, cost = 1200) {
    const dims = zone === 'I'
      ? { w: 7 + Math.random() * 3, d: 5.5 + Math.random() * 2, h: 3.6 + Math.random() * 1.4 }
      : zone === 'C'
        ? { w: 4.8 + Math.random() * 1.8, d: 4.8 + Math.random() * 1.6, h: 5.2 + Math.random() * 3.8 }
        : { w: 4.2 + Math.random() * 1.4, d: 4.4 + Math.random() * 1.2, h: 2.8 + Math.random() * 1.0 };

    const b = { x, z, w: dims.w, d: dims.d, ry, tag: zone === 'I' ? 'works' : 'building' };
    if (fault(b, { street: 2.8, track: 1.3, slope: 1.35, gap: 0.45 })) return null;
    if (citySys.state.treasury < cost) return null;

    citySys.state.treasury -= cost;

    const y = H(x, z) - 0.2;
    const sBucket = [];
    const gBucket = [];

    const wallCol = zone === 'I'
      ? pickOne([0xb4ada0, 0x9aa3ab, 0xc7a86a, 0xa9604a])
      : zone === 'C'
        ? pickOne([0xd9b98c, 0xe6dcc2, 0x8fa5a0, 0xd6a079])
        : pickOne([0xf0e6d2, 0xe2cfb0, 0xd5dcdc, 0xf3efe6]);

    const roofCol = zone === 'I'
      ? pickOne([0x4a525a, 0x6c7884, 0x8a4a36])
      : zone === 'C'
        ? pickOne([0x6f7378, 0x9a958c, 0xb4543a])
        : pickOne([0xa4483a, 0x5c5f66, 0x8a5140]);

    // Main mass
    addColoredPart(sBucket, new THREE.BoxGeometry(dims.w, dims.h, dims.d), wallCol, x, y + dims.h / 2, z, ry);

    if (zone === 'R') {
      const rh = Math.min(dims.w, dims.d) * 0.45;
      const roof = new THREE.ConeGeometry(Math.SQRT1_2, rh, 4);
      roof.rotateY(Math.PI / 4);
      roof.scale(dims.w + 0.6, 1, dims.d + 0.6);
      addColoredPart(sBucket, roof, roofCol, x, y + dims.h + rh / 2, z, ry);
      // Chimney
      const sn = Math.sin(ry), cs = Math.cos(ry);
      addColoredPart(
        sBucket,
        new THREE.BoxGeometry(0.5, 1.4, 0.5),
        0x8c4a38,
        x + dims.w * 0.22 * cs - dims.d * 0.15 * sn,
        y + dims.h + 0.8,
        z - dims.w * 0.22 * sn - dims.d * 0.15 * cs,
        ry
      );
    } else {
      addColoredPart(sBucket, new THREE.BoxGeometry(dims.w + 0.3, 0.35, dims.d + 0.3), roofCol, x, y + dims.h + 0.17, z, ry);
      addColoredPart(sBucket, new THREE.BoxGeometry(dims.w * 0.3, 0.7, dims.d * 0.25), 0x8f8f8b, x, y + dims.h + 0.6, z, ry);
      if (zone === 'C') {
        const aw = pickOne([0xc8453a, 0x2f7d74, 0xe0a33a, 0x3d5a98]);
        const sn = Math.sin(ry), cs = Math.cos(ry);
        const lz = dims.d / 2 + 0.35;
        addColoredPart(sBucket, new THREE.BoxGeometry(dims.w * 0.9, 0.16, 0.7), aw, x + lz * sn, y + 1.6, z + lz * cs, ry);
      }
    }

    // Windows wired to shared winMat
    const sn = Math.sin(ry), cs = Math.cos(ry);
    for (let fy = 1.1; fy < dims.h - 0.6; fy += 1.6) {
      for (const side of [-1, 1]) {
        for (let u = -dims.w / 2 + 0.9; u <= dims.w / 2 - 0.8; u += 1.5) {
          const lz = side * (dims.d / 2 + 0.03);
          addColoredPart(gBucket, new THREE.BoxGeometry(0.65, 0.85, 0.08), 0x2c3a48, x + u * cs + lz * sn, y + fy + 0.4, z - u * sn + lz * cs, ry);
        }
      }
    }

    const bodyMesh = new THREE.Mesh(mergeGeometries(sBucket), solidMat);
    bodyMesh.castShadow = bodyMesh.receiveShadow = true;
    scene.add(bodyMesh);

    if (gBucket.length) {
      const winMesh = new THREE.Mesh(mergeGeometries(gBucket), winMat);
      scene.add(winMesh);
    }

    boxes.push(b);
    solidAt.push(b);
    solidGrid.insertBox(b, b.x, b.z, b.w / 2, b.d / 2);
    const parcel = citySys.registerParcel(b, zone);
    return parcel;
  }

  function addRoad(points) {
    if (!points || points.length < 2) return false;
    roadSrc.push(points);
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1], [bx, bz] = points[i];
      const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 5) || 1;
      let prev = key(ax, az);
      for (let k = 1; k <= n; k++) {
        const cur = key(ax + (bx - ax) * k / n, az + (bz - az) * k / n);
        if (cur !== prev) {
          nodes[prev].e.add(cur);
          nodes[cur].e.add(prev);
        }
        nodes[prev].paved = nodes[cur].paved = true;
        prev = cur;
      }
    }
    routeCache.cache.clear();

    // Render paved road strip
    const paveV = [], tarV = [];
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1], [bx, bz] = points[i];
      const L = Math.hypot(bx - ax, bz - az) || 1;
      const steps = Math.ceil(L / 1.5);
      const nx = -(bz - az) / L, nz = (bx - ax) / L;
      for (let k = 0; k < steps; k++) {
        const t0 = k / steps, t1 = (k + 1) / steps;
        const p0x = ax + (bx - ax) * t0, p0z = az + (bz - az) * t0, p0y = roadY(p0x, p0z);
        const p1x = ax + (bx - ax) * t1, p1z = az + (bz - az) * t1, p1y = roadY(p1x, p1z);
        const pushQuad = (arr, half, lift) => {
          const a0 = [p0x - nx * half, p0y + lift, p0z - nz * half];
          const a1 = [p0x + nx * half, p0y + lift, p0z + nz * half];
          const b0 = [p1x - nx * half, p1y + lift, p1z - nz * half];
          const b1 = [p1x + nx * half, p1y + lift, p1z + nz * half];
          arr.push(...a0, ...a1, ...b0, ...a1, ...b1, ...b0);
        };
        pushQuad(paveV, 2.7, 0.06);
        pushQuad(tarV, 1.8, 0.13);
      }
    }
    const bucket = [];
    const emit = (v, c) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      g.computeVertexNormals();
      addColoredPart(bucket, g, c, 0, 0, 0);
    };
    emit(paveV, 0xaaa597);
    emit(tarV, 0x4f5257);
    const m = new THREE.Mesh(mergeGeometries(bucket), solidMat);
    m.receiveShadow = true;
    scene.add(m);
    return true;
  }

  const ANCHORS = {
    R: [[180, 720], [120, 620], [280, 690], [320, 770], [80, 810]],
    C: [[620, 540], [790, 480], [510, 500], [660, 340], [840, 360]],
    I: [[1120, 740], [1240, 620], [1040, 660], [1300, 540], [1180, 820]]
  };

  function nearestRoadAngle(x, z) {
    let best = 1e9, ang = 0;
    for (const l of roadSrc) {
      for (let i = 1; i < l.length; i++) {
        const d = segDist(x, z, [l[i - 1], l[i]]);
        if (d < best) {
          best = d;
          ang = Math.atan2(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]) + Math.PI / 2;
        }
      }
    }
    return ang;
  }

  function growByDemand(count = 1) {
    const built = [];
    for (let k = 0; k < count; k++) {
      const d = citySys.state.demand;
      const zone = d.r >= d.c && d.r >= d.i ? 'R' : d.c >= d.i ? 'C' : 'I';
      const [ax, az] = pickOne(ANCHORS[zone]);
      const cx = X(ax), cz = Z(az);
      let placed = null;
      for (let r = 4; r <= 44 && !placed; r += 2.5) {
        for (let i = 0; i < 12 && !placed; i++) {
          const ang = (i / 12) * Math.PI * 2 + Math.random() * 0.4;
          const px = cx + Math.cos(ang) * r;
          const pz = cz + Math.sin(ang) * r;
          placed = buildZone(px, pz, zone, nearestRoadAngle(px, pz));
        }
      }
      if (placed) built.push(placed);
    }
    return built;
  }

  const DISTRICTS = {
    'West Ridge': {
      road: [[X(100), Z(600)], [X(60), Z(550)], [X(45), Z(490)]],
      zone: 'R'
    },
    'Riverside Market': {
      road: [[X(640), Z(575)], [X(650), Z(645)], [X(690), Z(665)]],
      zone: 'C'
    },
    'East Logistics': {
      road: [[X(1180), Z(545)], [X(1250), Z(545)], [X(1320), Z(545)]],
      zone: 'I'
    }
  };

  function expandDistrict(name) {
    const spec = DISTRICTS[name];
    if (!spec) return [];
    addRoad(spec.road);
    const built = [];
    for (const [rx, rz] of spec.road.slice(1)) {
      for (const side of [-1, 1]) {
        const p = buildZone(rx + side * 6.5, rz + 2, spec.zone, 0);
        if (p) built.push(p);
      }
    }
    return built;
  }

  return {
    buildZone,
    addRoad,
    growByDemand,
    expandDistrict,
    districts: Object.keys(DISTRICTS)
  };
}
