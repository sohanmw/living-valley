import { segDist } from '../core/math.js';
import { river, damAt } from '../world/terrain.js';

const POOL = damAt(0.5, 11);

/**
 * Procedural Web Audio soundscape (river, waterfall, wind, rain, birds/crickets, thunder).
 * No external audio files are downloaded.
 */
export const sound = (() => {
  let ac = null, on = false, river_, fall_, wind, rainG_, nextChirp = 0, master;

  const noise = () => {
    const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      last = (last + Math.random() * 0.08 - 0.04) * 0.98;
      d[i] = last * 2 + (Math.random() - 0.5) * 0.25;
    }
    return b;
  };

  const bed = (type, freq) => {
    const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = noise();
    src.loop = true;
    f.type = type;
    f.frequency.value = freq;
    g.gain.value = 0;
    src.connect(f).connect(g).connect(master);
    src.start(0, Math.random());
    return g.gain;
  };

  const tone = (f1, f2, len, vol, when = 0) => {
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + when;
    o.frequency.setValueAtTime(f1, t);
    o.frequency.exponentialRampToValueAtTime(f2, t + len);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + len);
  };

  return {
    toggle() {
      if (!ac) {
        ac = new AudioContext();
        master = ac.createGain();
        master.connect(ac.destination);
        river_ = bed('bandpass', 900);
        fall_ = bed('lowpass', 750);
        wind = bed('lowpass', 300);
        rainG_ = bed('highpass', 1800);
      }
      on = !on;
      ac.resume();
      master.gain.value = on ? 1 : 0;
      return on;
    },
    thunder() {
      if (!on) return;
      const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime + 0.4;
      src.buffer = noise();
      f.type = 'lowpass';
      f.frequency.value = 140;
      g.gain.setValueAtTime(1.4, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.8);
      src.connect(f).connect(g).connect(master);
      src.start(t);
      src.stop(t + 2);
    },
    update(now, { mode, cam, ctl, weather, clock }) {
      if (!on) return;
      const c = mode === 'walk' ? cam.position : ctl.target;
      const near = Math.max(0, 1 - segDist(c.x, c.z, river) / 45);
      const high = mode === 'walk' ? 0 : Math.min(1, cam.position.distanceTo(ctl.target) / 350);
      river_.value = near * 0.35 * (1 - high * 0.6);
      const far = Math.hypot(c.x - POOL[0], c.z - POOL[1]);
      fall_.value = Math.pow(Math.max(0, 1 - far / 110), 2) * 1.3 * (1 - high * 0.7);
      wind.value = 0.12 + high * 0.45 + (weather ? 0.15 : 0);
      rainG_.value = weather === 2 ? 0.4 : 0;
      if (now > nextChirp) {
        nextChirp = now + 600 + Math.random() * 2600;
        const day = clock > 5.5 && clock < 18.5;
        if (day && weather < 2) {
          const f = 2200 + Math.random() * 1800;
          for (let i = 0; i < 3; i++) tone(f, f * (1.2 + Math.random() * 0.3), 0.09, 0.05, i * 0.13);
        } else if (!day) {
          for (let i = 0; i < 5; i++) tone(4300, 4250, 0.035, 0.018, i * 0.06);
          nextChirp = now + 700;
        }
      }
    }
  };
})();
