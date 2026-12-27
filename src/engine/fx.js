import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/**
 * Subtle post-processing bloom (auto-disabled if frame rate drops on slower GPUs)
 * and an instanced chimney smoke system.
 */
export function createBloom(renderer, scene, cam, desk) {
  let composer = null;
  let bloomPass = null;
  let enabled = desk;

  if (desk) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, cam));
    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(innerWidth, innerHeight),
      0.22, // subtle strength
      0.45, // radius
      0.84  // high threshold so only bright lamps, windows, headlights glow
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
  }

  return {
    get enabled() { return enabled && !!composer; },
    set enabled(v) { enabled = !!v && !!composer; },
    setSize(w, h, pr) {
      if (!composer) return;
      composer.setPixelRatio(pr);
      composer.setSize(w, h);
    },
    render(clock) {
      if (enabled && composer) {
        // Slightly stronger glow at dusk/night, gentler during bright midday
        const a = (clock - 6) / 12 * Math.PI;
        const daylight = Math.max(0, Math.min(1, Math.sin(a) * 2.5 + 0.15));
        bloomPass.strength = 0.12 + (1 - daylight) * 0.22;
        composer.render();
      } else {
        renderer.render(scene, cam);
      }
    }
  };
}

/**
 * Lightweight instanced smoke puffs rising from chimneys and bakery stacks.
 */
export function createChimneySmoke(scene, sources) {
  const perSource = 4;
  const count = Math.min(80, sources.length * perSource);
  if (count === 0) return { update() {} };

  const geo = new THREE.IcosahedronGeometry(0.45, 0);
  const mat = new THREE.MeshLambertMaterial({
    color: 0xe6e4de,
    transparent: true,
    opacity: 0.42,
    depthWrite: false
  });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  scene.add(mesh);

  const dummy = new THREE.Object3D();
  const seeds = Array.from({ length: count }, (_, i) => ({
    src: sources[i % sources.length],
    phase: (i / count + (i % perSource) * 0.23) % 1,
    drift: (Math.sin(i * 3.17) * 0.5 + 0.5) * 0.6 + 0.4
  }));

  return {
    update(now, clock, weather) {
      // Chimneys smoke mostly in morning/evening/night or overcast/storm weather
      const active = weather > 0 || clock < 10.5 || clock > 16.5;
      mesh.visible = active;
      if (!active) return;

      const t = now * 0.00028;
      for (let i = 0; i < count; i++) {
        const s = seeds[i];
        const u = (s.phase + t * s.drift) % 1;
        const scale = Math.sin(u * Math.PI) * (0.55 + u * 1.1);
        dummy.position.set(
          s.src[0] + u * 2.2 + Math.sin(u * 5 + i) * 0.35,
          s.src[1] + u * 5.2,
          s.src[2] + u * 1.1 + Math.cos(u * 4 + i) * 0.25
        );
        dummy.scale.setScalar(Math.max(0.01, scale));
        dummy.rotation.set(u * 2, i + u * 3, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
}
