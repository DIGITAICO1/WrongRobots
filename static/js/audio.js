// Tamamen WebAudio ile üretilen sesler (dosya yok): ortam gürültüsü, silah, kalp atışı, alarm...
import { clamp } from "./shared.js";

export class Sound {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.vol = 0.7;
    this.noise = null;
    this.ambTimer = null;
    this.ambOn = false;
    this.beatT = 0;
    this.stepT = 0;
    this.nodes = [];
  }

  // Tarayıcılar sesi yalnızca kullanıcı tıkladıktan sonra açar.
  init() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.vol;
    this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
  }

  setVolume(v) {
    this.vol = v;
    if (this.master) this.master.gain.value = v;
  }

  _dest(pan, gain) {
    const g = this.ctx.createGain();
    g.gain.value = gain;
    if (this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      g.connect(p);
      p.connect(this.master);
    } else {
      g.connect(this.master);
    }
    return g;
  }

  tone({ type = "sine", f = 440, f2 = null, dur = 0.2, gain = 0.3, pan = 0, vol = 1, attack = 0.005, delay = 0 }) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t0);
    if (f2 !== null) o.frequency.exponentialRampToValueAtTime(Math.max(1, f2), t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * vol), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(this._dest(pan, 1));
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  burst({ dur = 0.15, f = 1200, q = 1, type = "lowpass", gain = 0.4, pan = 0, vol = 1, f2 = null, delay = 0 }) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const fl = this.ctx.createBiquadFilter();
    fl.type = type;
    fl.Q.value = q;
    fl.frequency.setValueAtTime(f, t0);
    if (f2 !== null) fl.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.0002, gain * vol), t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(fl);
    fl.connect(g);
    g.connect(this._dest(pan, 1));
    src.start(t0, Math.random());
    src.stop(t0 + dur + 0.05);
  }

  // mesafe (m) ve yatay açı (-1 sol, 1 sağ) ile ses düzeyi hesapla
  spatial(dist, maxd = 40) {
    return clamp(1 - dist / maxd, 0, 1) ** 1.5;
  }

  shot(vol = 1, pan = 0) {
    this.burst({ dur: 0.18, f: 3500, f2: 300, gain: 0.5, vol, pan });
    this.tone({ type: "square", f: 520, f2: 60, dur: 0.16, gain: 0.25, vol, pan });
  }
  dry() { this.tone({ type: "square", f: 180, dur: 0.04, gain: 0.12 }); }
  reload() {
    this.burst({ dur: 0.06, f: 2500, type: "highpass", gain: 0.25 });
    this.burst({ dur: 0.06, f: 1800, type: "highpass", gain: 0.3, delay: 0.7 });
    this.tone({ type: "triangle", f: 300, f2: 500, dur: 0.1, gain: 0.12, delay: 1.4 });
  }
  hurt() {
    this.tone({ type: "sine", f: 90, f2: 40, dur: 0.35, gain: 0.7 });
    this.burst({ dur: 0.25, f: 600, f2: 120, gain: 0.5 });
  }
  pickup() {
    this.tone({ type: "triangle", f: 520, dur: 0.1, gain: 0.2 });
    this.tone({ type: "triangle", f: 780, dur: 0.14, gain: 0.2, delay: 0.09 });
  }
  click() { this.burst({ dur: 0.03, f: 3000, type: "highpass", gain: 0.2 }); }
  insert() {
    this.tone({ type: "sawtooth", f: 80, f2: 200, dur: 0.5, gain: 0.25 });
    this.burst({ dur: 0.2, f: 900, gain: 0.35 });
    this.tone({ type: "triangle", f: 440, dur: 0.2, gain: 0.2, delay: 0.3 });
  }
  gate() {
    this.tone({ type: "sawtooth", f: 55, f2: 35, dur: 2.2, gain: 0.35, attack: 0.2 });
    this.burst({ dur: 2.0, f: 300, q: 2, gain: 0.3 });
  }
  alarm() {
    for (let i = 0; i < 6; i++) this.tone({ type: "sawtooth", f: 420, f2: 760, dur: 0.55, gain: 0.18, delay: i * 0.6 });
  }
  radio() {
    this.burst({ dur: 0.12, f: 2200, q: 4, type: "bandpass", gain: 0.25 });
    this.tone({ type: "sine", f: 1400, dur: 0.06, gain: 0.1, delay: 0.1 });
  }
  robotAlert(vol = 1, pan = 0) {
    this.tone({ type: "sawtooth", f: 220, f2: 90, dur: 0.5, gain: 0.35, vol, pan });
    this.burst({ dur: 0.4, f: 1500, f2: 200, q: 3, type: "bandpass", gain: 0.25, vol, pan });
  }
  robotSwing(vol = 1, pan = 0) {
    this.burst({ dur: 0.18, f: 400, f2: 1800, gain: 0.35, vol, pan });
  }
  robotDie(vol = 1, pan = 0) {
    this.tone({ type: "sawtooth", f: 300, f2: 30, dur: 0.9, gain: 0.35, vol, pan });
    this.burst({ dur: 0.5, f: 4000, f2: 200, gain: 0.45, vol, pan });
  }
  footstep(sprint) {
    this.burst({ dur: 0.07, f: sprint ? 500 : 350, gain: sprint ? 0.22 : 0.12 });
  }
  down() {
    this.tone({ type: "sine", f: 140, f2: 30, dur: 1.2, gain: 0.7 });
  }
  win() {
    [0, 0.25, 0.5, 0.9].forEach((d, i) => this.tone({ type: "triangle", f: [392, 523, 659, 784][i], dur: 0.6, gain: 0.25, delay: d }));
  }
  lose() {
    [0, 0.5, 1.0].forEach((d, i) => this.tone({ type: "sawtooth", f: [196, 156, 98][i], dur: 1.2, gain: 0.25, delay: d }));
  }

  // Yakındaki robot varsa kalp atışı. intensity 0..1
  heartbeat(dt, intensity) {
    if (!this.ctx || intensity <= 0.02) { this.beatT = 0; return; }
    this.beatT -= dt;
    if (this.beatT <= 0) {
      this.beatT = 1.15 - 0.65 * intensity;
      const v = 0.4 + 0.5 * intensity;
      this.tone({ type: "sine", f: 62, f2: 38, dur: 0.18, gain: 0.8 * v });
      this.tone({ type: "sine", f: 58, f2: 36, dur: 0.2, gain: 0.6 * v, delay: 0.17 });
    }
  }

  stepTick(dt, moving, sprint) {
    if (!moving) { this.stepT = 0; return; }
    this.stepT -= dt;
    if (this.stepT <= 0) {
      this.stepT = sprint ? 0.3 : 0.48;
      this.footstep(sprint);
    }
  }

  ambient(on) {
    if (!this.ctx) return;
    if (on && !this.ambOn) {
      this.ambOn = true;
      const mk = (type, f, gain) => {
        const o = this.ctx.createOscillator();
        o.type = type;
        o.frequency.value = f;
        const g = this.ctx.createGain();
        g.gain.value = gain;
        o.connect(g);
        g.connect(this.master);
        o.start();
        this.nodes.push(o, g);
      };
      mk("sine", 48, 0.06);
      mk("triangle", 49.3, 0.035);
      mk("sine", 96.5, 0.015);
      const src = this.ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const fl = this.ctx.createBiquadFilter();
      fl.type = "lowpass";
      fl.frequency.value = 160;
      const g = this.ctx.createGain();
      g.gain.value = 0.35;
      src.connect(fl);
      fl.connect(g);
      g.connect(this.master);
      src.start();
      this.nodes.push(src, fl, g);
      const loop = () => {
        if (!this.ambOn) return;
        const r = Math.random();
        if (r < 0.45) this.tone({ type: "sine", f: 180 + Math.random() * 400, f2: 120 + Math.random() * 100, dur: 1.6, gain: 0.05, pan: Math.random() * 2 - 1 });
        else if (r < 0.8) this.burst({ dur: 0.5, f: 800, q: 6, type: "bandpass", gain: 0.06, pan: Math.random() * 2 - 1 });
        else this.tone({ type: "sawtooth", f: 90, f2: 55, dur: 1.5, gain: 0.04, pan: Math.random() * 2 - 1 });
        this.ambTimer = setTimeout(loop, 4000 + Math.random() * 9000);
      };
      this.ambTimer = setTimeout(loop, 3000);
    } else if (!on && this.ambOn) {
      this.ambOn = false;
      clearTimeout(this.ambTimer);
      for (const n of this.nodes) {
        try { if (n.stop) n.stop(); n.disconnect(); } catch (e) {}
      }
      this.nodes = [];
    }
  }
}
