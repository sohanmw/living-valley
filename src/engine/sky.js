import * as THREE from 'three';
import { V, rnd, clamp } from '../core/math.js';
import { sound } from './audio.js';

export function createSky(scene, sun, hemi, shade, cam) {
  const night = new THREE.Color(0x1b2c4e);
  const day = new THREE.Color(0x9cc3d8);
  const dusk = new THREE.Color(0xe0946a);
  const zenith = new THREE.Color();
  const sunDir = { value: new V(0, 1, 0) };

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1100, 32, 16),
    new THREE.ShaderMaterial({
      side: 1,
      depthWrite: false,
      fog: false,
      uniforms: {
        hor: { value: new THREE.Color() },
        top: { value: new THREE.Color() },
        glow: { value: new THREE.Color() },
        dir: { value: new V() },
        k: { value: 1 },
        t: { value: 0 },
        cover: { value: 0 },
        lum: { value: 1 },
        warm: { value: 0 }
      },
      vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform vec3 hor,top,glow,dir;uniform float k,t,cover,lum,warm;varying vec3 d;
float hs(vec2 p){p=fract(p*vec2(.1031,.1117));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+1.),f.x),f.y);}
float fbm(vec2 p){float a=.5,v=0.;for(int i=0;i<5;i++){v+=a*vn(p);p=p*2.07+19.1;a*=.5;}return v;}
void main(){vec3 n=normalize(d);float h=clamp(n.y,0.,1.),s=max(dot(n,dir),0.);
 vec3 c=mix(hor,top,pow(h,.5));
 c=mix(c,hor*1.12,pow(1.-h,9.)*.6);
 c=mix(c,vec3(1.,.42,.16),warm*pow(1.-h,4.)*pow(s,2.)*.8);
 c=mix(c,vec3(.55,.25,.42),warm*pow(1.-h,3.)*(1.-s)*.22);
 vec2 p=n.xz/(n.y+.16);
 float wisp=fbm(p*vec2(1.1,2.6)+vec2(t*.008,0.)),heap=fbm(p*1.7+vec2(t*.012,t*.004)+fbm(p*3.)*.8);
 float a=max(smoothstep(.52,.82,wisp)*.6,smoothstep(.6-cover*.42,.86-cover*.3,heap)*(.7+cover*.3))*smoothstep(0.,.14,n.y);
 vec3 cloud=mix(hor*1.05,vec3(1.,.98,.95),.72)*lum;cloud=mix(cloud,vec3(1.,.55,.3),warm*.6*(.4+s));cloud*=1.-cover*.32*smoothstep(.55,.9,heap);
 c=mix(c,cloud,a);
 c+=glow*(smoothstep(.99955,.99975,s)*3.+pow(s,500.)*.7+pow(s,12.)*.22)*k*(1.-a*.7);
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
}`
    })
  );
  dome.renderOrder = -1;
  scene.add(dome);

  const starPos = [];
  for (let i = 0; i < 700; i++) {
    const a = rnd() * 6.283, e = 0.08 + rnd() * 1.4;
    starPos.push(Math.cos(a) * Math.cos(e) * 900, Math.sin(e) * 900, Math.sin(a) * Math.cos(e) * 900);
  }
  const stars = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3)),
    new THREE.PointsMaterial({ color: 0xffffff, size: 1.8, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false })
  );
  scene.add(stars);

  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(16, 20, 14),
    new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false })
  );
  scene.add(moon);
  {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    const q = c.getContext('2d');
    q.fillStyle = '#e6eaf4';
    q.fillRect(0, 0, 256, 128);
    let n = 5;
    const r = () => (n = n * 48271 % 2147483647) / 2147483647;
    for (let i = 0; i < 150; i++) {
      const big = i < 9;
      q.fillStyle = `rgba(110,118,142,${big ? 0.22 : 0.1 + r() * 0.2})`;
      q.beginPath();
      q.arc(r() * 256, 20 + r() * 88, big ? 10 + r() * 16 : 1 + r() * 4, 0, 6.3);
      q.fill();
    }
    moon.material.map = new THREE.CanvasTexture(c);
    moon.material.map.colorSpace = THREE.SRGBColorSpace;
  }

  let flash = 0, nextFlash = 6, wet = 0;
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

  function updateSky(clock, winMat, pools, halos, lightFactor = 1) {
    const a = (clock - 6) / 12 * Math.PI;
    const el = Math.sin(a);
    const k = Math.max(0, Math.min(1, el * 2.5 + 0.15));
    const d = Math.max(0, 1 - Math.abs(el) * 4);
    scene.background.copy(night).lerp(day, k).lerp(dusk, d * 0.6);
    scene.fog.color.copy(scene.background);
    sun.position.set(Math.cos(a) * 250, Math.max(30, el * 260), 90);
    sunDir.value.copy(sun.position).normalize();
    sun.position.add(shade);
    sun.intensity = 2.3 * k;
    sun.color.set(0xfff0d0).lerp(dusk, d);
    hemi.intensity = 0.9 + 0.5 * k;
    winMat.emissiveIntensity = (1 - k) * 0.9 * lightFactor;
    pools.material.opacity = (1 - k) * 0.22 * lightFactor;
    halos.opacity = (1 - k) * 0.85 * lightFactor;
  }

  function updateGloom(dt, weather) {
    wet += ([0, 0.45, 0.8][weather] - wet) * Math.min(1, dt * 2);
    const g = new THREE.Color(0x6d7884).multiplyScalar(0.3 + 0.7 * Math.min(1, hemi.intensity - 0.4));
    scene.background.lerp(g, wet);
    scene.fog.color.copy(scene.background);
    sun.intensity *= 1 - wet * 0.8;
    return wet;
  }

  function updateHeavens(dt, clock, weather, cloudMats, clouds, headMat, tailDimMat) {
    const a = (clock - 6) / 12 * Math.PI;
    const el = Math.sin(a);
    const light = Math.max(0, Math.min(1, el * 2.5 + 0.15));
    const u = dome.material.uniforms;
    u.hor.value.copy(scene.background);
    zenith.set(0x070d20).lerp(new THREE.Color(0x4d86c2), light).lerp(scene.background, wet);
    u.top.value.copy(zenith);
    u.dir.value.set(Math.cos(a) * 250, el * 260, -190).normalize();
    const low = Math.max(0, 1 - Math.abs(el) * 3.2) * (1 - wet);
    u.warm.value = low;
    u.t.value = (performance.now() * 0.001) % 4000;
    u.cover.value = Math.min(1, wet * 1.35);
    u.lum.value = Math.max(0.1, light) * (1 - wet * 0.45);
    for (const m of cloudMats) {
      m.color.setRGB(1, 1 - low * 0.24, 1 - low * 0.42).multiplyScalar(Math.max(0.14, light, low * 0.92) * (1 - wet * 0.45));
    }
    u.glow.value.set(0xffd9a0);
    u.k.value = el > -0.05 ? 1 - wet : 0;
    dome.position.copy(cam.position);
    stars.position.copy(cam.position);
    stars.material.opacity = (1 - light) * (1 - wet);
    moon.position.set(cam.position.x - Math.cos(a) * 600, cam.position.y - el * 520, cam.position.z - 600);
    moon.visible = el < 0 && wet < 0.6;
    headMat.color.set(light < 0.6 ? 0xfff3c0 : 0x777766);
    tailDimMat.color.set(light < 0.6 ? 0xff3a2a : 0x772222);
    if (weather === 2 && !calm) {
      nextFlash -= dt;
      if (nextFlash < 0) {
        flash = 0.25;
        nextFlash = 7 + rnd() * 12;
        sound.thunder();
      }
    }
    flash = Math.max(0, flash - dt);
    if (flash > 0.12 || (flash > 0 && flash < 0.06)) hemi.intensity += 2.5;
    for (const m of cloudMats) m.opacity = 0.95 - 0.8 * clamp((cam.position.y - 52) / 36);
    for (const c of clouds) {
      const d = cam.position.distanceTo(c.position);
      c.visible = c.visible && d > 85;
    }
  }

  return {
    sunDir,
    get wet() { return wet; },
    updateSky,
    updateGloom,
    updateHeavens
  };
}
