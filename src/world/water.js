import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, rnd, clamp, X, Z, segDist } from '../core/math.js';
import { H, lake, nearLake, bank, reservoir, lakeBox, river, riverWidth, damAt, depthAt, levelAt } from './terrain.js';

export function buildWaterAndScenery({ scene, renderer, cam, sun, hemi, sunDir, DESK, greenery, sway, nearRoad }) {
  const WX = -200, WZ = -260, WW = 200, WD = 290;
  const info = new Uint8Array(WW * WD * 4);
  for (let j = 0; j < WD; j++) {
    for (let i = 0; i < WW; i++) {
      const x = WX + (i + 0.5) * 2, z = WZ + (j + 0.5) * 2;
      const still = nearLake(x, z) && (lake(x, z) || segDist(x, z, bank) < 3);
      const d = still || segDist(x, z, river) < 18 ? (still ? 7 : 0.15) - H(x, z) : -2;
      let fx = 0, fz = 0.12;
      if (!still && d > -2) {
        let m = 1e9;
        for (let k = 1; k < river.length; k++) {
          const [ax, az] = river[k - 1], [bx, bz] = river[k], dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1;
          const t = clamp(((x - ax) * dx + (z - az) * dz) / l);
          const q = Math.hypot(x - ax - t * dx, z - az - t * dz);
          if (q < m) { m = q; fx = dx / Math.sqrt(l); fz = dz / Math.sqrt(l); }
        }
        const v = Math.min(1, 7.5 / riverWidth(x, z)) * (1 - 0.5 * clamp((m - 3) / 6));
        fx *= v;
        fz *= v;
      }
      info.set([clamp((d + 2) / 8) * 255, (fx * 0.5 + 0.5) * 255, (fz * 0.5 + 0.5) * 255, 255], (j * WW + i) * 4);
    }
  }

  const data = (a, w, h, wrap) => {
    const t = new THREE.DataTexture(a, w, h);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = wrap ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    if (wrap) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.generateMipmaps = true;
    }
    t.needsUpdate = true;
    return t;
  };

  const waves = new Uint8Array(256 * 256 * 4);
  {
    const W = [[1, 2, 0.9], [3, 1, 0.55], [-2, 3, 0.5], [5, -2, 0.3], [4, 6, 0.22], [-7, 3, 0.18], [9, 5, 0.12], [-3, -11, 0.1]].map(w => [...w, rnd() * 6.28]);
    const V2 = [[3, 5], [7, -4], [-9, 8], [13, 11], [-17, -6]].map(w => [...w, rnd() * 6.28]);
    for (let j = 0; j < 256; j++) {
      for (let i = 0; i < 256; i++) {
        let sx = 0, sz = 0, n = 0;
        for (const [a, b, k, p] of W) {
          const c = Math.cos((a * i + b * j) / 256 * 6.2832 + p) * k / Math.hypot(a, b);
          sx += c * a;
          sz += c * b;
        }
        for (const [a, b, p] of V2) n += Math.sin((a * i + b * j) / 256 * 6.2832 + p + Math.sin((b * i - a * j) / 256 * 6.2832) * 1.5);
        waves.set([clamp(0.5 + sx * 0.2) * 255, clamp(0.5 + sz * 0.2) * 255, clamp(0.5 + n * 0.2) * 255, 255], (j * 256 + i) * 4);
      }
    }
  }

  const waveTex = data(waves, 256, 256, true);
  const POOL = damAt(0.5, 11);
  const WU = {
    tData: { value: data(info, WW, WD) },
    tWave: { value: waveTex },
    uTime: { value: 0 },
    uSun: { value: new V(0, 1, 0) },
    uSunCol: { value: new THREE.Color() },
    uSky: { value: new THREE.Color() },
    uLight: { value: 1 },
    uRain: { value: 0 },
    uPool: { value: new THREE.Vector2(POOL[0], POOL[1]) },
    uFish: { value: [new V(0, 0, 9), new V(0, 0, 9), new V(0, 0, 9)] }
  };

  const fogU = () => THREE.UniformsUtils.clone(THREE.UniformsLib.fog);
  const waterMat = new THREE.ShaderMaterial({
    transparent: true,
    fog: true,
    side: 2,
    uniforms: Object.assign(fogU(), WU),
    vertexShader: `varying vec3 wp;
#include <fog_pars_vertex>
void main(){wp=(modelMatrix*vec4(position,1.)).xyz;vec4 mvPosition=viewMatrix*vec4(wp,1.);gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: `uniform sampler2D tData,tWave;uniform float uTime,uLight,uRain;uniform vec3 uSun,uSunCol,uSky,uFish[3];uniform vec2 uPool;uniform sampler2D tRefl;uniform mat4 uRM;uniform float uHas;varying vec3 wp;
#include <fog_pars_fragment>
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.55);}
void main(){
 vec2 uv=(wp.xz-vec2(-200.,-260.))/vec2(400.,580.);vec4 t=texture2D(tData,uv);float d=t.r*8.-2.;vec2 fl=t.gb*2.-1.;
 if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.){d=4.;fl=vec2(-.2,.5);}
 if(d<.02)discard;
 float p1=fract(uTime*.22),p2=fract(uTime*.22+.5),w=abs(p1*2.-1.);
 vec4 a=texture2D(tWave,(wp.xz-fl*p1*13.)/15.),b=texture2D(tWave,(wp.xz-fl*p2*13.)/15.+.37),big=mix(a,b,w);
 vec4 fine=texture2D(tWave,wp.zx/6.+uTime*vec2(.031,.019)),swell=texture2D(tWave,wp.xz/53.-uTime*vec2(.006,.009));
 vec2 sl=(big.rg-.5)*(.22+.3*length(fl))+(fine.rg-.5)*(.13+.2*uRain)+(swell.rg-.5)*.12;
 float rings=0.;
 if(uRain>0.){vec2 c=floor(wp.xz/1.7),f=fract(wp.xz/1.7)-.5;float h=hash(c),ph=fract(uTime*1.3+h*7.);f-=(vec2(hash(c+3.1),hash(c+7.7))-.5)*.35;rings+=(1.-smoothstep(0.,.05,abs(length(f)-ph*.36)))*(1.-ph)*uRain;}
 for(int i=0;i<3;i++){float age=uFish[i].z;if(age<3.){vec2 o=wp.xz-uFish[i].xy;float r=length(o),k=(1.-smoothstep(0.,.3,abs(r-age*.8-.15)))*pow(1.-age/3.,2.);sl+=normalize(o+1e-4)*k*.3;rings+=k*.08;}}
 float near=1.-.72*smoothstep(45.,230.,length(cameraPosition-wp));sl*=near;
 vec3 n=normalize(vec3(-sl.x,1.,-sl.y)),eye=normalize(cameraPosition-wp),r=reflect(-eye,n);r.y=abs(r.y);
 float fr=.04+.96*pow(1.-max(dot(eye,n),0.),4.);
 vec3 sky=mix(uSky*1.12,uSky*vec3(.42,.6,.86),smoothstep(0.,.75,r.y));
 sky=mix(sky,vec3(.028,.07,.032)*uLight,(1.-smoothstep(.4,3.6,d+(big.b-.5)*1.6))*.75);
 if(uHas>.5){vec4 pj=uRM*vec4(wp,1.);vec2 ru=pj.xy/pj.w+sl*vec2(.09,.16);sky=texture2D(tRefl,clamp(ru,.002,.998)).rgb*vec3(.86,.92,.94);}
 vec3 body=mix(vec3(.13,.23,.15),vec3(.008,.075,.1),smoothstep(.1,3.4,d))*uLight;
 vec3 col=mix(body,sky,clamp(fr*1.15+.1+uHas*.24+((swell.b-.5)*.12+(big.b-.5)*.08)*near*near+(sin(wp.x*.047+wp.z*.031)+sin(wp.z*.073-wp.x*.019+uTime*.05))*.022,0.,.82));
 col+=uSunCol*(pow(max(dot(r,uSun),0.),200.)*1.1+pow(max(dot(r,uSun),0.),30.)*.12);
 col+=rings*.35*uLight;
 float al=max(mix(.3,.97,smoothstep(0.,2.4,d)),fr);
 float q=distance(wp.xz,uPool),lace=mix(a.b,b.b,w)*.55+fine.b*.25+texture2D(tWave,wp.xz/7.-uTime*vec2(.02,.09)).b*.2;
 float shore=(1.-smoothstep(0.,.4,d))*smoothstep(.45,.85,lace+.1*sin(uTime*1.3+d*14.))*.45;
 float churn=(1.-smoothstep(2.,11.,q))*(wp.y<1.?1.:0.),trail=(1.-smoothstep(10.,55.,q))*(wp.y<1.?1.:0.);
 float foam=clamp(shore+smoothstep(.66-churn*.4,.98-churn*.2,lace)*max(churn,trail*trail*.35)+churn*churn*churn*.3,0.,1.);
 col=mix(col,vec3(.78,.86,.88)*uLight,foam);al=max(al,foam*.92);
 gl_FragColor=vec4(col,al);
 #include <colorspace_fragment>
 #include <fog_fragment>
}`
  });

  const mirror = (y, box) => {
    const u = { tRefl: { value: null }, uRM: { value: new THREE.Matrix4() }, uHas: { value: 0 } };
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      fog: true,
      side: 2,
      uniforms: Object.assign({}, waterMat.uniforms, u),
      vertexShader: waterMat.vertexShader,
      fragmentShader: waterMat.fragmentShader
    });
    const rt = new THREE.WebGLRenderTarget(256, 512, { type: THREE.HalfFloatType });
    u.tRefl.value = rt.texture;
    return { y, box, u, mat, rt, ready: false };
  };

  const mirrors = [
    mirror(0.15),
    mirror(7, new THREE.Box3(new THREE.Vector3(lakeBox[0][0], 6.5, lakeBox[1][0]), new THREE.Vector3(lakeBox[0][1], 7.5, lakeBox[1][1])))
  ];
  const vcam = new THREE.PerspectiveCamera(), frus = new THREE.Frustum(), pv = new THREE.Matrix4(), rsize = new THREE.Vector2();
  let reflOn = true, turn = 0, smallThings = null, reflTick = 0;

  const water = new THREE.Mesh(new THREE.PlaneGeometry(900, 770, 2, 2).rotateX(-Math.PI / 2), mirrors[0].mat);
  water.position.y = 0.15;
  scene.add(water);

  const sh = new THREE.Shape();
  reservoir.forEach(([x, z], i) => sh[i ? 'lineTo' : 'moveTo'](x, z));
  const lakeWater = new THREE.Mesh(new THREE.ShapeGeometry(sh).rotateX(Math.PI / 2), mirrors[1].mat);
  lakeWater.position.y = 7;
  scene.add(lakeWater);

  const clouds = [];
  const cloudMats = [1, 2, 3, 4].map(seed => {
    const W = 128, H_ = 64, c = document.createElement('canvas');
    c.width = W; c.height = H_;
    const q = c.getContext('2d'), img = q.createImageData(W, H_), d = img.data;
    let n = seed * 977;
    const r = () => (n = n * 48271 % 2147483647) / 2147483647;
    const lat = Array.from({ length: 4096 }, r);
    const val = (x, y) => {
      const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
      const at = (p, q_) => lat[((p & 63) + (q_ & 63) * 64)];
      return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
    };
    const fbm = (x, y) => val(x, y) * 0.5 + val(x * 2.1, y * 2.1) * 0.27 + val(x * 4.3, y * 4.3) * 0.15 + val(x * 8.7, y * 8.7) * 0.08;
    const blobs = Array.from({ length: 11 }, () => {
      const x = 22 + r() * 83, mid = 1 - Math.abs(x - 64) / 45;
      return [x, 43 - mid * 15 * r() - r() * 4, 8 + mid * 11 * (0.5 + r())];
    });
    const dens = (x, y) => {
      let m = 0;
      for (const [bx, by, br] of blobs) {
        const k = 1 - Math.hypot(x - bx, (y - by) * 1.15) / br;
        if (k > m) m = k;
      }
      return (m + (fbm(x / 11, y / 11) - 0.5) * 1.15) * (y > 46 ? Math.max(0, 1 - (y - 46) / 8) : 1);
    };
    for (let y = 0; y < H_; y++) {
      for (let x = 0; x < W; x++) {
        const v = dens(x, y), i = (y * W + x) * 4;
        const al = Math.max(0, Math.min(1, (v - 0.04) * 2.6)), edge = Math.min(x, W - 1 - x, y, H_ - 1 - y) / 7;
        const lit_ = Math.max(0, Math.min(1, 0.62 + (v - dens(x - 2.5, y - 5.5)) * 1.3 - (y - 30) / 60));
        d[i] = 168 + lit_ * 87;
        d[i + 1] = 182 + lit_ * 72;
        d[i + 2] = 204 + lit_ * 51;
        d[i + 3] = al * 245 * Math.min(1, edge);
      }
    }
    q.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false });
  });
  cloudMats.forEach(m => { m.opacity = 0.95; });

  for (let i = 0; i < 22; i++) {
    const k = Array.from({ length: 30 }, () => rnd());
    const c = new THREE.Sprite(cloudMats[i % 4]);
    const w = 46 + k[0] * 34;
    c.scale.set(w, w * 0.5, 1);
    c.position.set(rnd() * 440 - 220, 68 + rnd() * 30, rnd() * 320 - 160);
    scene.add(c);
    clouds.push(c);
  }

  const birds = [];
  const tris = v => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); return g; };
  const flat = p => { const v = []; for (let i = 1; i < p.length - 1; i++) for (const [x, z] of [p[0], p[i], p[i + 1]]) v.push(x, 0, z); return tris(v); };
  const bodyGeo = mergeGeometries([
    new THREE.SphereGeometry(0.22, 8, 6).scale(0.8, 0.75, 2),
    new THREE.SphereGeometry(0.13, 8, 6).translate(0, 0.05, 0.5),
    new THREE.ConeGeometry(0.05, 0.2, 5).rotateX(Math.PI / 2).translate(0, 0.04, 0.7)
  ].map(g => { g = g.toNonIndexed(); g.deleteAttribute('uv'); g.deleteAttribute('normal'); return g; }).concat([flat([[0, -0.3], [-0.22, -0.82], [0, -0.72], [0.22, -0.82]])]));
  const armGeo = flat([[0, 0.24], [0.45, 0.3], [0.85, 0.2], [0.85, -0.14], [0.4, -0.24], [0, -0.2]]);
  const handGeo = flat([[0, 0.2], [0.55, 0.04], [1.05, -0.3], [0.7, -0.24], [0.75, -0.4], [0.42, -0.27], [0.3, -0.4], [0, -0.14]]);
  {
    const paint_ = c => new THREE.MeshBasicMaterial({ color: c, side: 2 });
    const kinds_ = [[paint_(0xf2f3f0), paint_(0x8d98a3), 0.8], [paint_(0x7a6a58), paint_(0x4e4338), 1], [paint_(0x262b31), paint_(0x1b1f24), 0.65]];
    for (let i = 0; i < 21; i++) {
      const f = i / 7 | 0, [bm, tip, sc] = kinds_[f], g = new THREE.Group();
      const wings = [1, -1].map(side => {
        const half = new THREE.Group(), arm = new THREE.Mesh(armGeo, bm), hand = new THREE.Group();
        hand.position.x = 0.85;
        hand.add(new THREE.Mesh(handGeo, tip));
        half.add(arm, hand);
        half.scale.x = side;
        half.position.x = side * 0.12;
        g.add(half);
        return { half, hand, side };
      });
      g.add(new THREE.Mesh(bodyGeo, bm));
      g.scale.setScalar(sc);
      g.rotation.order = 'YXZ';
      scene.add(g);
      birds.push({ g, wings, f, k: i % 7 });
    }
  }

  const drops = 1400, rainPos = new Float32Array(drops * 6), rainG = new THREE.BufferGeometry();
  for (let i = 0; i < drops; i++) {
    const x = rnd() * 120 - 60, y = rnd() * 60, z = rnd() * 120 - 60;
    rainPos.set([x, y, z, x + 0.15, y + 1.4, z], i * 6);
  }
  rainG.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rain = new THREE.LineSegments(rainG, new THREE.LineBasicMaterial({ color: 0xd5e6f5, transparent: true, opacity: 0.55 }));
  rain.frustumCulled = false;
  rain.visible = false;
  scene.add(rain);

  function scenery(dt, now, weather, mode, ctl) {
    clouds.forEach((c, i) => {
      c.visible = weather > 0 || i < 13;
      c.position.x += dt * (weather === 2 ? 6 : 2.5);
      if (c.position.x > 230) c.position.x = -230;
    });
    birds.forEach(b => {
      const { f, k } = b, T = now * 0.001, dir = f === 1 ? -1 : 1;
      const R = [24, 52, 34][f], speed = [0.16, 0.11, 0.2][f], cx = [105, 20, -95][f], cz = [-135, -10, -40][f], h = [21, 58, 34][f];
      const side = (k % 2 ? 1 : -1) * Math.ceil(k / 2), lag = f === 1 ? Math.abs(side) * 0.055 : k * 0.9;
      const r = f === 1 ? R + side * 2.2 : R + Math.sin(T * 0.23 + k * 2.1) * 9 + (k % 3) * 3;
      const t = T * speed * dir + f * 2.1 - dir * lag;
      b.g.position.set(cx + Math.cos(t) * r, h + Math.sin(T * 0.5 + k * 1.7) * (f === 1 ? 0.5 : 2.4) + (f === 1 ? 0 : (k % 4) * 1.3), cz + Math.sin(t) * r);
      b.g.rotation.set(0, Math.atan2(-Math.sin(t) * dir, Math.cos(t) * dir), -dir * (f === 1 ? 0.06 : 0.3));
      const beat = [7, 6, 11][f], work = f === 1 ? 1 : Math.max(0, Math.min(1, Math.sin(T * 0.55 + k * 1.9) * 2.2 + 0.4));
      const ph = T * beat + k * 0.8, up = Math.sin(ph) * 0.55 * work + 0.1 * (1 - work), tipUp = Math.sin(ph - 0.9) * 0.5 * work - 0.12 * (1 - work);
      for (const w of b.wings) { w.half.rotation.z = up * w.side; w.hand.rotation.z = tipUp; }
      b.g.visible = weather < 2;
    });
    rain.visible = weather === 2;
    if (rain.visible) {
      const c = mode === 'walk' ? cam.position : ctl.target;
      rain.position.set(c.x, 0, c.z);
      for (let i = 0; i < drops; i++) {
        let y = rainPos[i * 6 + 1] - dt * 45;
        if (y < 0) y += 60;
        rainPos[i * 6 + 1] = y;
        rainPos[i * 6 + 4] = y + 1.4;
      }
      rainG.attributes.position.needsUpdate = true;
    }
  }

  /* waterfall */
  const fallMat = new THREE.ShaderMaterial({
    transparent: true,
    fog: true,
    side: 2,
    depthWrite: false,
    uniforms: Object.assign(fogU(), { tWave: WU.tWave, uTime: WU.uTime, uLight: WU.uLight }),
    vertexShader: `varying vec2 vu;
#include <fog_pars_vertex>
void main(){vu=uv;vec4 mvPosition=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: `uniform sampler2D tWave;uniform float uTime,uLight;varying vec2 vu;
#include <fog_pars_fragment>
void main(){float v=sqrt(vu.y),x=vu.x,low=smoothstep(.1,.9,vu.y);
 x+=(texture2D(tWave,vec2(vu.x*.7,v*.5-uTime*.5)).r-.5)*.13*low;
 float s=texture2D(tWave,vec2(x*1.9,v*.3-uTime*.55)).b,f=texture2D(tWave,vec2(x*4.6+.3,v*.55-uTime*1.05)).b,clump=texture2D(tWave,vec2(x*1.1+.6,v*1.3-uTime*1.2)).b;
 float strand=s*.5+f*.3+clump*.35;
 float white=smoothstep(.5,.82,strand+v*.26-.12);
 white=clamp(white+smoothstep(.86,1.,vu.y)*(.2+clump*.6),0.,1.);
 vec3 c=mix(vec3(.07,.2,.21),vec3(.76,.85,.88),white)*uLight;
 float ragged=(clump-.5)*.22*low;
 x=fract(vu.x)+(x-vu.x);
 float edge=smoothstep(0.,.16,x+ragged)*smoothstep(1.,.84,x-ragged);
 float holes=mix(1.,smoothstep(.4,.6,strand),low*.92);
 gl_FragColor=vec4(c,clamp(mix(.82,.5+.5*white,low)*edge*holes+smoothstep(.88,1.,vu.y)*.5*edge,0.,1.));
 #include <colorspace_fragment>
 #include <fog_fragment>
}`
  });

  {
    const prof = [[-1.9, 7.03], [0.4, 7.05], [2.1, 6.8], [2.75, 6.2], [3.15, 5.2], [3.7, 3.9], [4.35, 2.5], [5.2, 1.2], [6.2, 0.22]], across = 8;
    for (const [i0, out, lag] of [[9, 0.12, 0], [11, 0.12, 0.37], [13, 0.12, 0.71], [9, 0.55, 0.19], [11, 0.55, 0.55], [13, 0.55, 0.89]]) {
      const pos = [], uv = [], idx = [];
      prof.forEach(([o, y], r) => {
        for (let k = 0; k <= across; k++) {
          const t = (i0 + 0.33 + 1.34 * k / across) / 24;
          const [x, z] = damAt(t, o + out + (out > 0.2 ? (r / (prof.length - 1)) * 0.5 : 0));
          pos.push(x, y, z);
          uv.push(k / across * 0.999 + Math.round(lag * 3), r / (prof.length - 1));
        }
      });
      for (let r = 0; r < prof.length - 1; r++) {
        for (let k = 0; k < across; k++) {
          const a = r * (across + 1) + k, b = a + across + 1;
          idx.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      const m = new THREE.Mesh(g, fallMat);
      m.renderOrder = 2;
      scene.add(m);
    }
  }

  const soft = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const q = c.getContext('2d'), g = q.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    q.fillStyle = g;
    q.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();

  const droplets = (n, size, opacity) => {
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const m = new THREE.PointsMaterial({ map: soft, size, transparent: true, opacity, depthWrite: false });
    const o = new THREE.Points(g, m);
    o.frustumCulled = false;
    o.renderOrder = 3;
    scene.add(o);
    const seeds = [...Array(n)].map((_, i) => ({ t: (9.3 + 2 * (i % 3) + rnd() * 1.4) / 24, u: rnd(), a: rnd() - 0.5, b: rnd() }));
    return { o, seeds };
  };

  const spray = droplets(420, 0.7, 0.7), mist = droplets(70, 6.5, 0.16);
  spray.o.geometry.setDrawRange(0, 300);

  function cascade(now) {
    const T = now * 0.001, a = spray.o.geometry.attributes.position, b = mist.o.geometry.attributes.position;
    spray.seeds.forEach((p, i) => {
      const u = (p.u + T * (0.7 + p.b * 0.6)) % 1;
      const [x, z, nx, nz] = damAt(p.t, 6 + u * (1 + p.b * 3.5));
      a.setXYZ(i, x + p.a * u * 2.4 * nz, 0.25 + Math.sin(u * 3.14159) * (0.4 + p.b * p.b * 2.4), z - p.a * u * 2.4 * nx);
    });
    mist.seeds.forEach((p, i) => {
      const u = (p.u + T * (0.05 + p.b * 0.05)) % 1;
      const [x, z] = damAt(p.t, 6.5 + u * 9);
      b.setXYZ(i, x + p.a * 7 * u + u * 2.5, 0.4 + u * (4 + p.b * 5), z + p.a * 3);
    });
    a.needsUpdate = b.needsUpdate = true;
    spray.o.material.color.setScalar(WU.uLight.value);
    mist.o.material.color.setScalar(WU.uLight.value);
  }

  /* reeds, lilies, ducks, boats */
  const tidy = g => { if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv'); return g; };
  const paint = (g, col) => {
    g = tidy(g);
    const c = new THREE.Color(col), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g;
  };
  const lit = c => new THREE.MeshLambertMaterial({ color: c, flatShading: true });
  const painted = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

  const wet_ = (lo, hi, inLake) => {
    for (let k = 0; k < 400; k++) {
      let x, z;
      if (inLake) {
        const q = bank[Math.floor(rnd() * bank.length)], c = [X(1175), Z(-30)], f = rnd() * 0.16;
        x = q[0] + (c[0] - q[0]) * f;
        z = q[1] + (c[1] - q[1]) * f;
        if (!lake(x, z)) continue;
      } else {
        const i = 8 + Math.floor(rnd() * (river.length - 22)), [ax, az] = river[i], s = rnd() < 0.5 ? -1 : 1, [bx, bz] = river[i + 1];
        const l = Math.hypot(bx - ax, bz - az) || 1, o = s * (3 + rnd() * 8);
        x = ax - (bz - az) / l * o;
        z = az + (bx - ax) / l * o;
        if (lake(x, z)) continue;
      }
      const d = depthAt(x, z);
      if (d > lo && d < hi && !nearRoad(x, z, 3)) return [x, z];
    }
    return null;
  };

  {
    const pad = paint(new THREE.CircleGeometry(0.55, 10, 0.35, 5.7).rotateX(-Math.PI / 2), 0x4d7a2e);
    const bloom = paint(new THREE.ConeGeometry(0.2, 0.26, 6).translate(0.1, 0.15, 0), 0xf1d9e4);
    const flower = mergeGeometries([pad.clone(), bloom]);
    const reed = paint(mergeGeometries([0, 1, 2, 3, 4, 5].map(i => tidy(new THREE.CylinderGeometry(0.02, 0.05, 1.4 + i % 3 * 0.4, 3).translate(Math.cos(i * 2.4) * 0.28, 0.5, Math.sin(i * 2.4) * 0.28)))), 0x8f9a46);
    const head = paint(new THREE.CylinderGeometry(0.08, 0.08, 0.35, 5).translate(0.14, 1.7, 0.1), 0x6a4528);
    const cattail = mergeGeometries([reed.clone(), head]);
    const place_ = (geo, mat, list, sc) => {
      const im = new THREE.InstancedMesh(geo, mat, list.length), m = new THREE.Matrix4();
      list.forEach(([x, y, z], i) => {
        const k = sc();
        im.setMatrixAt(i, m.makeRotationY(rnd() * 6.28).scale(new V(k, k, k)).setPosition(x, y, z));
      });
      scene.add(im);
    };
    const cluster = (n, lo, hi, per, spread, y) => {
      const out = [];
      for (let i = 0; i < n; i++) {
        const c = wet_(lo, hi, i % 3 < 2);
        if (!c) continue;
        for (let j = 0; j < per; j++) {
          const x = c[0] + (rnd() - 0.5) * spread, z = c[1] + (rnd() - 0.5) * spread, d = depthAt(x, z);
          if (d > lo * 0.6 && d < hi * 1.5) out.push([x, y === 'bed' ? levelAt(x, z) - d : levelAt(x, z) + 0.04, z]);
        }
      }
      return out;
    };
    place_(pad, painted, cluster(20, 0.5, 2.2, 9, 5, 'top'), () => 0.6 + rnd() * 0.7);
    place_(flower, painted, cluster(10, 0.5, 1.8, 3, 4, 'top'), () => 0.7 + rnd() * 0.4);
    const swayMat = sway(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.1);
    place_(reed, swayMat, cluster(46, 0.08, 0.8, 7, 3, 'bed'), () => 0.75 + rnd() * 0.5);
    place_(cattail, swayMat, cluster(24, 0.1, 0.8, 4, 2.4, 'bed'), () => 0.8 + rnd() * 0.4);
  }

  const flocks = [];
  {
    const parts = [
      paint(new THREE.SphereGeometry(0.42, 8, 6).scale(1, 0.7, 1.45), 0x8a7050),
      paint(new THREE.SphereGeometry(0.22, 8, 6).translate(0, 0.42, 0.48), 0x1f5c42),
      paint(new THREE.ConeGeometry(0.09, 0.26, 5).rotateX(Math.PI / 2).translate(0, 0.4, 0.76), 0xe6a020),
      paint(new THREE.ConeGeometry(0.18, 0.42, 5).rotateX(-1.9).translate(0, 0.14, -0.68), 0x6d573e)
    ];
    const duck = mergeGeometries(parts);
    for (let f = 0; f < 4; f++) {
      let c = null;
      for (let k = 0; k < 60 && !c; k++) {
        const q = wet_(1.4, 9, f < 2);
        if (q && [0, 1, 2, 3, 4, 5].every(a => depthAt(q[0] + Math.cos(a) * 3.5, q[1] + Math.sin(a) * 3.5) > 0.6)) c = q;
      }
      if (!c) continue;
      const birds_ = [0, 1, 2, 3].map(i => { const m = new THREE.Mesh(duck, painted); m.scale.setScalar(i ? 0.65 : 1); scene.add(m); return m; });
      flocks.push({ c, birds_, y: levelAt(...c), f });
    }
  }

  const boats = [];
  {
    const hull = () => {
      const g = new THREE.Group(), wood = lit(0x8a4a30), dk = lit(0x5a3424);
      const sh2 = new THREE.Shape();
      sh2.moveTo(-0.9, -1.6); sh2.lineTo(0.9, -1.6); sh2.quadraticCurveTo(1.15, 0.4, 0, 2.2); sh2.quadraticCurveTo(-1.15, 0.4, -0.9, -1.6);
      const body = new THREE.Mesh(new THREE.ExtrudeGeometry(sh2, { depth: 0.55, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, 0.45, 0), wood);
      g.add(body);
      for (const z of [-0.7, 0.5]) {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.35), dk);
        seat.position.set(0, 0.55, z);
        g.add(seat);
      }
      g.traverse(o => { o.castShadow = true; });
      scene.add(g);
      return g;
    };
    const shoreAt = bank.find(([x, z]) => z > Z(-40) && x < X(1100)) || bank[bank.length - 8];
    const cx = X(1175), cz = Z(-20), dx = cx - shoreAt[0], dz = cz - shoreAt[1], l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, ry = Math.atan2(ux, uz);
    const planks = [];
    for (let k = -4; k < 12; k++) {
      const x = shoreAt[0] + ux * k * 0.7, z = shoreAt[1] + uz * k * 0.7;
      const g = new THREE.BoxGeometry(2.2, 0.16, 0.62);
      g.rotateY(ry);
      g.translate(x, 7.55, z);
      planks.push(paint(g, k % 2 ? 0x8b6a46 : 0x7a5c3c));
      if (k % 3 === 0) {
        for (const sd of [-1, 1]) {
          const p = new THREE.CylinderGeometry(0.14, 0.14, 3.4, 6);
          p.translate(x + uz * sd, 6.2, z - ux * sd);
          planks.push(paint(p, 0x4f3b28));
        }
      }
    }
    const jetty = new THREE.Mesh(mergeGeometries(planks), painted);
    jetty.castShadow = true;
    scene.add(jetty);
    const at = (k, o) => [shoreAt[0] + ux * k + uz * o, shoreAt[1] + uz * k - ux * o];
    const [bx, bz] = at(6.5, 2.4);
    boats.push({ g: hull(), x: bx, z: bz, y: 7, ry });
    const rv = wet_(1.6, 9, false);
    if (rv) boats.push({ g: hull(), x: rv[0], z: rv[1], y: 0.15, ry: 1.2 });
  }

  let nextFish = 0, fishAt = 0;
  function waterLife(dt, now, weather, mode, me, ctl) {
    const T = now * 0.001;
    WU.uTime.value = T % 3600;
    WU.uSun.value.copy(sunDir.value);
    WU.uSky.value.copy(scene.background);
    const light = Math.min(1.1, Math.max(0.1, sun.intensity * 0.3 + hemi.intensity * 0.4 - 0.05));
    WU.uLight.value = light;
    WU.uSunCol.value.copy(sun.color).multiplyScalar(Math.max(0, sun.intensity - 0.5) * 0.55);
    WU.uRain.value = weather === 2 ? 1 : 0;
    for (const f of WU.uFish.value) f.z += dt;
    if (now > nextFish) {
      nextFish = now + 900 + Math.random() * 2200;
      const m = mode === 'walk' ? me : ctl.target;
      for (let k = 0; k < 30; k++) {
        const x = m.x + (Math.random() - 0.5) * 90, z = m.z + (Math.random() - 0.5) * 90;
        if (depthAt(x, z) > 1) { WU.uFish.value[fishAt++ % 3].set(x, z, 0); break; }
      }
    }
    for (const fl of flocks) {
      fl.birds_.forEach((d, i) => {
        const a = T * (0.16 + fl.f * 0.015) * (fl.f % 2 ? -1 : 1) - i * (fl.f % 2 ? -0.42 : 0.42);
        const R = 2.6 + Math.sin(T * 0.2 + fl.f) * 0.5 + (i ? Math.sin(i * 5) * 0.35 : 0);
        d.position.set(fl.c[0] + Math.cos(a) * R, fl.y + 0.14 + Math.sin(T * 2 + i * 2) * 0.03, fl.c[1] + Math.sin(a) * R);
        d.rotation.y = (fl.f % 2 ? Math.PI : 0) - a;
      });
    }
    boats.forEach((b, i) => {
      b.g.position.set(b.x + Math.sin(T * 0.3 + i) * 0.25, b.y - 0.12 + Math.sin(T * 1.3 + i * 2) * 0.06, b.z + Math.cos(T * 0.23 + i) * 0.2);
      b.g.rotation.set(Math.sin(T * 1.1 + i) * 0.025, b.ry + Math.sin(T * 0.17 + i) * 0.12, Math.sin(T * 0.9 + i) * 0.05, 'YXZ');
    });
  }

  function reflect() {
    if (!reflOn) { mirrors.forEach(m => { m.u.uHas.value = 0; }); return; }
    cam.updateMatrixWorld();
    frus.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const eye = cam.position;
    const seen = mirrors.filter(m => eye.y > m.y + 0.2 && (!m.box || frus.intersectsBox(m.box)));
    mirrors.forEach(m => { if (!seen.includes(m)) { m.u.uHas.value = 0; m.ready = false; } });
    if (!seen.length) return;
    if (DESK && reflTick++ % 2 && seen.every(m => m.ready)) { seen.forEach(m => { m.u.uHas.value = 1; }); return; }
    const m = seen.find(mm => !mm.ready) || seen[turn++ % seen.length];
    renderer.getDrawingBufferSize(rsize);
    const w = Math.max(64, rsize.x * (DESK ? 0.55 : 0.42) | 0);
    const h = Math.max(64, rsize.y * (DESK ? 0.55 : 0.42) | 0);
    if (m.rt.width !== w || m.rt.height !== h) m.rt.setSize(w, h);
    const fwd = cam.getWorldDirection(new THREE.Vector3()), at = eye.clone().add(fwd);
    vcam.position.set(eye.x, 2 * m.y - eye.y, eye.z);
    vcam.up.set(0, 1, 0).applyQuaternion(cam.quaternion);
    vcam.up.y *= -1;
    vcam.lookAt(at.x, 2 * m.y - at.y, at.z);
    vcam.far = cam.far;
    vcam.updateMatrixWorld();
    vcam.projectionMatrix.copy(cam.projectionMatrix);
    m.u.uRM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse);
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(m.y + 0.04)).applyMatrix4(vcam.matrixWorldInverse);
    const c = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = vcam.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    c.multiplyScalar(2 / c.dot(q));
    e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w;
    if (DESK && !smallThings) {
      smallThings = [];
      scene.traverse(o => {
        if (o.isMesh && !o.isInstancedMesh) {
          o.geometry.boundingSphere || o.geometry.computeBoundingSphere();
          if (o.geometry.boundingSphere.radius < 6) smallThings.push(o);
        }
      });
    }
    const hide = [water, lakeWater, rain, ...greenery, ...(smallThings || [])].filter(o => o && o.visible);
    hide.forEach(o => { o.visible = false; });
    renderer.setRenderTarget(m.rt);
    renderer.clear();
    renderer.render(scene, vcam);
    renderer.setRenderTarget(null);
    hide.forEach(o => { o.visible = true; });
    m.ready = true;
    m.u.uHas.value = 1;
  }

  return {
    mirrors,
    clouds,
    cloudMats,
    flocks,
    boats,
    get reflOn() { return reflOn; },
    set reflOn(v) { reflOn = v; },
    reflect,
    scenery,
    cascade,
    waterLife
  };
}
