import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, UP, rnd, fr, pick, X, Z, segDist } from '../core/math.js';
import { H, lake, bank, rail, river, hwClear } from './terrain.js';

export function buildFoliage({ scene, DESK, sway, nearRoad, free, fields, cyl, put }) {
  const sprite = draw => {
    const S = 256, c = document.createElement('canvas');
    c.width = c.height = S;
    const q = c.getContext('2d');
    draw(q, S);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };

  const grey = (v, w = 0) => `rgb(${v + w | 0},${v | 0},${v - w * 1.6 | 0})`;
  const blade = (q, x, y, a, l, w, col) => {
    q.save();
    q.translate(x, y);
    q.rotate(a);
    q.fillStyle = col;
    q.beginPath();
    q.moveTo(0, 0);
    q.quadraticCurveTo(w, l * 0.45, 0, l);
    q.quadraticCurveTo(-w, l * 0.45, 0, 0);
    q.fill();
    q.restore();
  };

  const leafTex = sprite(q => {
    for (let i = 0; i < 190; i++) {
      const a = fr(0, 6.28), r = Math.sqrt(fr()) * 96;
      blade(q, 128 + Math.cos(a) * r, 128 + Math.sin(a) * r, a - 1.57 + fr(-1, 1), fr(20, 34), fr(9, 15), grey(150 + i * 0.5 + fr(-25, 15), fr(0, 12)));
    }
  });

  const needleTex = sprite(q => {
    q.lineCap = 'round';
    for (let i = 0; i < 240; i++) {
      const y = fr(34, 240), s = fr() < 0.5 ? -1 : 1, len = fr(42, 74) * (1 - (y - 34) / 360), a = s * fr(0.42, 0.96);
      q.strokeStyle = grey(120 + (240 - y) * 0.42 + fr(-22, 22), fr(0, 10));
      q.lineWidth = fr(3, 5.5);
      q.beginPath();
      q.moveTo(128 + s * fr(0, 8), y);
      q.lineTo(128 + Math.sin(a) * len, y - Math.cos(a) * len);
      q.stroke();
    }
  });

  const grassTex = sprite(q => {
    for (let i = 0; i < 60; i++) {
      const x = 128 + fr(-75, 75), a = Math.PI + (x - 128) / 190 + fr(-0.3, 0.3);
      blade(q, x, 256, a, fr(110, 240), fr(5, 8), grey(160 + fr(-35, 75), fr(0, 14)));
    }
  });

  function leafCard(o, c, u, v, n, sh, sh2 = sh) {
    const P = [[-1, -1, 0, 0, sh2], [1, -1, 1, 0, sh2], [1, 1, 1, 1, sh], [-1, 1, 0, 1, sh]];
    for (const k of [0, 1, 2, 0, 2, 3]) {
      const [a, b, tu, tv, l] = P[k];
      o.p.push(c.x + u.x * a + v.x * b, c.y + u.y * a + v.y * b, c.z + u.z * a + v.z * b);
      o.n.push(n.x, n.y, n.z);
      o.t.push(tu, 1 - tv);
      o.c.push(l, l, l);
    }
  }

  const cards = fill => {
    const o = { p: [], n: [], t: [], c: [] };
    fill(o);
    const g = new THREE.BufferGeometry();
    for (const [k, a, m] of [['position', o.p, 3], ['normal', o.n, 3], ['uv', o.t, 2], ['color', o.c, 3]]) {
      g.setAttribute(k, new THREE.Float32BufferAttribute(a, m));
    }
    return g;
  };

  function crownCards(o, cx, cy, cz, rx, ry, n, size) {
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n, yy = 1 - 2 * k, a = i * 2.4 + fr(-0.4, 0.4), h = Math.sqrt(1 - yy * yy);
      const d = new V(Math.cos(a) * h, yy, Math.sin(a) * h), depth = fr(0.55, 1);
      const c = new V(cx + d.x * rx * depth, cy + d.y * ry * depth, cz + d.z * rx * depth);
      const r = new V(fr(-1, 1), fr(-1, 1), fr(-1, 1)).normalize();
      const u = new V().crossVectors(d, r).normalize().multiplyScalar(size * fr(0.75, 1.3));
      const v = new V().crossVectors(u, d).normalize().multiplyScalar(size * fr(0.75, 1.3));
      leafCard(o, c, u, v, d.clone().addScaledVector(UP, 0.45).normalize(), 0.72 + (yy + 1) * 0.24 + (depth - 0.55) * 0.25);
    }
  }

  function bough(o, y, a, l, roll, sh) {
    const out = new V(Math.cos(a), 0, Math.sin(a));
    const side = new V(-out.z, roll, out.x).normalize();
    const pts_ = [[0, 0, 0.14, 0.55], [0.55, -0.3, 0.46, 0.85], [1, -0.22, 0.34, 1.2]];
    const n = out.clone().multiplyScalar(0.75).add(UP).normalize();
    for (let i = 1; i < pts_.length; i++) {
      const [u0, y0, w0, s0] = pts_[i - 1], [u1, y1, w1, s1] = pts_[i];
      const A = new V(0, y + y0 * l, 0).addScaledVector(out, u0 * l);
      const B = new V(0, y + y1 * l, 0).addScaledVector(out, u1 * l);
      const P = [
        A.clone().addScaledVector(side, -w0 * l), A.clone().addScaledVector(side, w0 * l),
        B.clone().addScaledVector(side, w1 * l), B.clone().addScaledVector(side, -w1 * l)
      ];
      const T = [[0, u0], [1, u0], [1, u1], [0, u1]], S = [s0, s0, s1, s1];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        o.p.push(P[k].x, P[k].y, P[k].z);
        o.n.push(n.x, n.y, n.z);
        o.t.push(T[k][0], T[k][1]);
        o.c.push(sh * S[k], sh * S[k], sh * S[k]);
      }
    }
  }

  function pineCards(o, base, top, wide, tiers, per) {
    for (let t = 0; t < tiers; t++) {
      const k = t / tiers, y = base + (top - base) * Math.pow(k, 0.92), len = wide * (1 - k * 0.9) * fr(0.82, 1.12) + 0.12;
      const n = Math.max(3, Math.round(per * (1 - k * 0.6)));
      for (let i = 0; i < n; i++) bough(o, y, t * 2.1 + i * 6.283 / n + fr(-0.22, 0.22), len, fr(-0.28, 0.28), 0.72 + k * 0.35);
    }
  }

  function leafy(tex, bend) {
    const m = new THREE.MeshLambertMaterial({ map: tex, alphaTest: tex === needleTex ? 0.3 : 0.42, side: THREE.DoubleSide, vertexColors: true });
    if (bend) sway(m, bend);
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (h, r) => {
      prev.call(m, h, r);
      h.fragmentShader = h.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
    };
    m.customProgramCacheKey = () => 'leaf' + bend;
    return m;
  }

  const limb = (x0, y0, z0, x1, y1, z1, r0, r1) => {
    const a = new V(x0, y0, z0), d = new V(x1, y1, z1).sub(a), L = d.length();
    const g = new THREE.CylinderGeometry(r1, r0, L, 5, 1, true).translate(0, L / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
    g.translate(x0, y0, z0);
    g.deleteAttribute('uv');
    return g.toNonIndexed();
  };

  const barkMat = sway(new THREE.MeshLambertMaterial({ flatShading: true }), 0.014);
  const boughs = (h, r, n, reach) => mergeGeometries([
    limb(0, 0, 0, 0, h, 0, r, r * 0.6),
    ...Array.from({ length: n }, (_, i) => {
      const a = i * 2.4;
      return limb(0, h * (0.55 + i * 0.09), 0, Math.cos(a) * reach, h * (0.95 + i * 0.12), Math.sin(a) * reach, r * 0.45, r * 0.15);
    })
  ]);
  const greenery = [];

  /* rocks, trees, blossom */
  for (let i = 0; i < 2600; i++) {
    const x = (rnd() - 0.5) * 370, z = (rnd() - 0.5) * 280, h = H(x, z);
    const s = Math.abs(H(x + 2, z) - h) + Math.abs(H(x, z + 2) - h);
    const rr = 0.6 + rnd() * (h > 5 ? 2.6 : 1);
    if ((s > 1.3 || (h < 0.6 && h > -1.5)) && !lake(x, z) && !nearRoad(x, z, rr + 1.4) && free(x, z, rr)) {
      put(new THREE.DodecahedronGeometry(rr), pick([0x84827a, 0x97958c, 0x74736d]), x, h, z, rnd() * 6);
    }
  }

  {
    const spots = [];
    const forest = [[0, 0, 500, 240], [240, 0, 560, 200], [0, 240, 110, 560], [900, 0, 1070, 250], [1260, 150, 1448, 420], [0, 880, 330, 1086], [380, 950, 1060, 1086], [1150, 900, 1448, 1086], [1380, 560, 1448, 900]];
    for (let i = 0; i < 9000 && spots.length < 2600; i++) {
      let a, b;
      if (i % 3) {
        const f = pick(forest);
        a = f[0] + rnd() * (f[2] - f[0]);
        b = f[1] + rnd() * (f[3] - f[1]);
      } else {
        a = rnd() * 1448;
        b = rnd() * 1086;
      }
      const x = X(a), z = Z(b), h = H(x, z);
      if (h < 1 || h > 24 || hwClear(x, z, 3) || lake(x, z) || segDist(x, z, bank) < 1.5 || nearRoad(x, z, 3.6) || !free(x, z, 1.3)) continue;
      if ((a > 385 && a < 895 && b > 240 && b < 665) || (a > 970 && a < 1420 && b > 290 && b < 645) || (a < 390 && a > 40 && b > 575 && b < 870) || (a > 590 && a < 975 && b > 740 && b < 945) || (a > 650 && a < 960 && b > 60 && b < 200)) continue;
      spots.push([x, h, z, 0.7 + rnd() * 0.7]);
    }
    const m = new THREE.Matrix4(), c = new THREE.Color();
    const kinds = [
      [() => boughs(4.7, 0.19, 0, 0), 0x4a382a, o => pineCards(o, 0.95, 5.9, 1.9, 13, 6), needleTex, [0x4a6e4c, 0x557a50, 0x3d6048, 0x627f4a]],
      [() => boughs(2.7, 0.32, 4, 1), 0x6b5340, o => { crownCards(o, 0, 3.6, 0, 1.55, 1.35, 46, 0.62); crownCards(o, 0.9, 2.9, 0.3, 0.85, 0.7, 12, 0.5); crownCards(o, -0.8, 3, -0.5, 0.9, 0.75, 12, 0.5); }, leafTex, [0x6f9a44, 0x85a84a, 0x5c8a40, 0x9aa84e]],
      [() => boughs(2, 0.2, 2, 0.3), 0x6b5340, o => crownCards(o, 0, 3.3, 0, 0.8, 2.45, 52, 0.5), leafTex, [0x668f42, 0x7da04a, 0x567e40]],
      [() => boughs(3.5, 0.15, 3, 0.6), 0xddd9ce, o => { crownCards(o, 0, 3.9, 0, 1, 1.25, 30, 0.45); crownCards(o, 0.4, 3, 0.2, 0.7, 0.6, 9, 0.4); }, leafTex, [0x9cbc52, 0xb2c25a, 0xd2bc50]]
    ];
    const which = spots.map(([x, y]) => {
      const n = Math.sin(x * 0.07) + Math.cos(0.09 - x * 0.04), r = rnd();
      return y > 6 ? (r < 0.85 ? 0 : 2) : n > 0.5 ? (r < 0.7 ? 1 : r < 0.85 ? 3 : 0) : n < -0.6 ? (r < 0.6 ? 3 : r < 0.8 ? 2 : 1) : (r < 0.6 ? 0 : r < 0.8 ? 1 : 2);
    });
    const planted = (geo, mat, list, shadow) => {
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach(([mx, col], i) => { im.setMatrixAt(i, mx); im.setColorAt(i, col); });
      im.castShadow = shadow;
      scene.add(im);
      return im;
    };
    kinds.forEach(([trunk, bark, crown, tex, cols], k) => {
      const list = spots.filter((_, i) => which[i] === k).map(([x, y, z, s]) => {
        const mx = new THREE.Matrix4().makeRotationY(rnd() * 6).scale(new V(s, s * (0.85 + rnd() * 0.35), s)).setPosition(x, y - 0.3, z);
        return [mx, new THREE.Color(pick(cols))];
      });
      const leaves = leafy(tex, 0.014), wood = new THREE.Color(bark);
      planted(trunk(), barkMat, list.map(([mx]) => [mx, wood]), true);
      const blocks = {};
      for (const item of list) {
        const e = item[0].elements;
        (blocks[Math.floor(e[12] / 95) + ',' + Math.floor(e[14] / 95)] ||= []).push(item);
      }
      const shapes = [0, 1, 2].map(() => cards(crown));
      for (const block of Object.values(blocks)) {
        for (let v = 0; v < 3; v++) {
          const some = block.filter((_, i) => i % 3 === v);
          if (some.length) planted(shapes[v], leaves, some, true);
        }
      }
    });

    const scatter = (geo, cols, count, ok, scale, bend = 0, own) => {
      const mat = own || new THREE.MeshLambertMaterial({ flatShading: true });
      const im = new THREE.InstancedMesh(geo, own ? mat : bend ? sway(mat, bend) : mat, count);
      let n = 0;
      for (let i = 0; i < count * 14 && n < count; i++) {
        const a = rnd() * 1448, b = rnd() * 1086, x = X(a), z = Z(b), h = H(x, z);
        if (!ok(x, z, h, a, b)) continue;
        const s = scale();
        im.setMatrixAt(n, m.makeRotationY(rnd() * 6).scale(new V(s, s, s)).setPosition(x, h, z));
        im.setColorAt(n, c.set(pick(cols)));
        n++;
      }
      im.count = n;
      scene.add(im);
      return im;
    };

    const wild = (x, z, h, a, b) => !lake(x, z) && segDist(x, z, bank) > 1.2 && h > 1.75 && h < 9 && !nearRoad(x, z, 3.5) && free(x, z, 0.6) && !(a > 385 && a < 895 && b > 240 && b < 665) && !(a > 970 && a < 1420 && b > 290 && b < 645) && !(a > 590 && a < 790 && b > 840 && b < 945) && !fields.some(f => Math.abs(x - X(f[0])) < f[2] / 2 + 1 && Math.abs(z - Z(f[1])) < f[3] / 2 + 1);
    const bush = cards(o => { crownCards(o, 0, 0.75, 0, 0.95, 0.7, 20, 0.45); crownCards(o, 0.75, 0.5, 0.3, 0.55, 0.45, 7, 0.36); });
    const bushes = scatter(bush, [0x729c44, 0x86a84a, 0x5f8c40, 0x98ac50, 0xb89c48], 520, wild, () => 0.7 + rnd() * 0.6, 0.025, leafy(leafTex, 0.025));
    bushes.castShadow = true;

    const tuft = cards(o => {
      for (let j = 0; j < 3; j++) {
        const a = j * 1.047 + 0.3, x = new V(Math.cos(a), 0, Math.sin(a));
        leafCard(o, new V(x.z * 0.08, 0.33, -x.x * 0.08), x.multiplyScalar(0.45), new V(0, 0.35, 0), UP, 1.1, 0.6);
      }
    });
    const meadow = leafy(grassTex, 0.34);
    greenery.push(scatter(tuft, [0x8fb04c, 0xa6b958, 0x78a044, 0xb4b462], 6500, wild, () => 0.5 + rnd() * 0.55, 0.34, meadow));

    {
      const m2 = new THREE.Matrix4(), c2 = new THREE.Color(), im = new THREE.InstancedMesh(tuft, meadow, 7000);
      let n = 0;
      for (let i = 0; i < 60000 && n < 7000; i++) {
        const a = fr(0, 1448), b = fr(0, 1086), x = X(a), z = Z(b), h = H(x, z);
        if (!wild(x, z, h, a, b)) continue;
        const many = Math.min(5, 7000 - n);
        for (let k = 0; k < many; k++) {
          const gx = x + fr(-1, 1), gz = z + fr(-1, 1), k2 = fr(0.4, 1.15);
          im.setMatrixAt(n, m2.makeRotationY(fr(0, 6)).scale(new V(k2, k2 * fr(0.7, 1.3), k2)).setPosition(gx, H(gx, gz), gz));
          im.setColorAt(n, c2.set([0x86a848, 0x9db354, 0x6f9640][n % 3]));
          n++;
        }
      }
      im.count = n;
      scene.add(im);
      greenery.push(im);
    }

    if (DESK) {
      let q = 77;
      const die = () => (q = q * 48271 % 2147483647) / 2147483647;
      const m2 = new THREE.Matrix4(), c2 = new THREE.Color(), MAX = 14000, im = new THREE.InstancedMesh(tuft, meadow, MAX);
      let n = 0;
      for (let i = 0; i < 120000 && n < MAX; i++) {
        const a = die() * 1448, b = die() * 1086, x = X(a), z = Z(b), h = H(x, z);
        if (!wild(x, z, h, a, b)) continue;
        for (let k = 0; k < 5 && n < MAX; k++) {
          const gx = x - 1.2 + die() * 2.4, gz = z - 1.2 + die() * 2.4, k2 = 0.35 + die() * 0.6;
          im.setMatrixAt(n, m2.makeRotationY(die() * 6).scale(new V(k2, k2 * (0.7 + die() * 0.6), k2)).setPosition(gx, H(gx, gz), gz));
          im.setColorAt(n++, c2.set([0x86a848, 0x9db354, 0x6f9640, 0xa8ac5c][die() * 4 | 0]));
        }
      }
      im.count = n;
      im.receiveShadow = true;
      scene.add(im);
      greenery.push(im);
    }

    const bloom = mergeGeometries([0, 1, 2, 3, 4].map(i => new THREE.IcosahedronGeometry(0.055, 0).translate(Math.cos(i * 2.4) * 0.05 * i, 0.14 + (i % 3) * 0.08, Math.sin(i * 2.4) * 0.05 * i)));
    greenery.push(scatter(bloom, [0xf2e45a, 0xf4f4f4, 0xd86a8a, 0x9a7ad0], 1500, wild, () => 0.7 + rnd() * 0.6, 0.5));
    const shore = (x, z, h) => h > -0.1 && h < 1.2 && segDist(x, z, river) < 13;
    scatter(new THREE.DodecahedronGeometry(0.7, 0), [0x8d8a80, 0xa29d90, 0x6f6c64], 650, shore, () => 0.5 + rnd());
    scatter(mergeGeometries([0, 1, 2, 3, 4].map(i => new THREE.CylinderGeometry(0.03, 0.05, 1.3 + i * 0.15, 3).translate(Math.cos(i * 2.4) * 0.25, 0.7, Math.sin(i * 2.4) * 0.25))), [0x8c9a4a, 0xa89c55], 500, shore, () => 0.8 + rnd() * 0.5, 0.11);

    for (const s of '232,610 70,625 310,705 232,672 290,757 35,710'.split(' ')) {
      const [a, b] = s.split(',').map(Number);
      const x = X(a), z = Z(b);
      if (nearRoad(x, z, 3.6)) continue;
      const y = H(x, z);
      cyl(0.25, 0.4, 2.6, 0x6b4a34, x, y, z, 6);
      const msh = new THREE.Mesh(cards(o => { crownCards(o, 0, 0, 0, 1.8, 1.35, 52, 0.55); }), leafy(leafTex, 0));
      msh.material.color.set(0xffb4cc);
      msh.position.set(x, y + 3.5, z);
      msh.castShadow = true;
      scene.add(msh);
    }
  }

  function plantOuterPines() {
    const spots = [];
    for (let i = 0; i < 9000 && spots.length < 3200; i++) {
      const x = (rnd() - 0.5) * 640, z = (rnd() - 0.5) * 520;
      if (Math.abs(x) < 191 && Math.abs(z) < 146) continue;
      const h = H(x, z);
      if (h < 1.6 || h > 25 || hwClear(x, z, 4) || segDist(x, z, rail) < 5 || segDist(x, z, river) < 14 || lake(x, z)) continue;
      spots.push([x, h, z, 0.9 + rnd()]);
    }
    const tones = spots.map(() => pick([0x4a6e4c, 0x557a50, 0x3d6048, 0x627f4a]));
    const near = ([x, , z]) => Math.max(Math.abs(x) - 191, Math.abs(z) - 146) < 50;
    const shapes = [cards(o => pineCards(o, 0.9, 5.6, 1.9, 8, 5)), cards(o => pineCards(o, 0.9, 5.6, 2.15, 6, 4))];
    const spruceMat = leafy(needleTex, 0), stem = boughs(4.3, 0.2, 0, 0), stemMat = new THREE.MeshLambertMaterial({ color: 0x4a382a });
    const blocks = {}, mx = new THREE.Matrix4(), col = new THREE.Color();
    spots.forEach((q, i) => (blocks[(near(q) ? 0 : 1) + ',' + Math.floor(q[0] / 110) + ',' + Math.floor(q[2] / 110)] ||= []).push([q, tones[i]]));
    for (const [key, list] of Object.entries(blocks)) {
      const a = new THREE.InstancedMesh(shapes[+key[0]], spruceMat, list.length);
      const b = new THREE.InstancedMesh(stem, stemMat, list.length);
      list.forEach(([[x, y, z, k], tone], i) => {
        mx.makeRotationY(i * 2.4).scale(new V(k, k * (0.85 + i % 7 * 0.06), k)).setPosition(x, y - 0.4, z);
        a.setMatrixAt(i, mx); b.setMatrixAt(i, mx); a.setColorAt(i, col.set(tone));
      });
      scene.add(a, b);
    }
  }

  return {
    greenery,
    plantOuterPines
  };
}
