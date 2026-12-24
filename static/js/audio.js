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
    this.voices = true;
    this.lang = "en";
    this.tts = typeof speechSynthesis !== "undefined" ? speechSynthesis : null;
    this.voiceCache = {};
    this.voicePref = "";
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
  // Menü sesleri: kısa, yumuşak, sentetik
  uiTick() { this.tone({ type: "sine", f: 1800, f2: 1300, dur: 0.05, gain: 0.05 }); }
  uiHover() { this.tone({ type: "sine", f: 900, dur: 0.04, gain: 0.025 }); }
  bootUp() {
    if (!this.ctx) return;
    this.tone({ type: "sine", f: 60, f2: 220, dur: 1.4, gain: 0.22, attack: 0.3 });
    this.tone({ type: "triangle", f: 330, f2: 990, dur: 0.9, gain: 0.07, attack: 0.2, delay: 0.25 });
    this.burst({ dur: 0.9, f: 400, f2: 6000, type: "bandpass", q: 2, gain: 0.16 });
    this.tone({ type: "sine", f: 660, dur: 0.5, gain: 0.08, delay: 0.9 });
    this.tone({ type: "sine", f: 990, dur: 0.6, gain: 0.06, delay: 1.0 });
  }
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
    // elektrik çarpması, güç kesilirken alçalan inilti, çıtırtılar, yere çarpış ve takırtılar
    this.burst({ dur: 0.28, f: 6500, f2: 900, type: "highpass", gain: 0.55, vol, pan });
    this.tone({ type: "sawtooth", f: 520, f2: 35, dur: 1.5, gain: 0.3, vol, pan });
    this.tone({ type: "square", f: 170, f2: 40, dur: 1.2, gain: 0.12, vol, pan, delay: 0.1 });
    for (let i = 0; i < 7; i++) this.burst({ dur: 0.04, f: 3800 + Math.random() * 3500, type: "highpass", gain: 0.25, vol, pan, delay: 0.12 + i * 0.12 + Math.random() * 0.05 });
    this.burst({ dur: 0.2, f: 320, f2: 80, gain: 0.8, vol, pan, delay: 1.4 });
    this.tone({ type: "sine", f: 72, f2: 34, dur: 0.45, gain: 0.7, vol, pan, delay: 1.4 });
    this.tone({ type: "sine", f: 760, f2: 700, dur: 0.18, gain: 0.08, vol, pan, delay: 1.6 });
    this.tone({ type: "sine", f: 1180, f2: 1090, dur: 0.14, gain: 0.06, vol, pan, delay: 1.85 });
  }
  footstep(sprint) {
    this.burst({ dur: 0.07, f: sprint ? 500 : 350, gain: sprint ? 0.22 : 0.12 });
  }
  down() {
    this.tone({ type: "sine", f: 140, f2: 30, dur: 1.2, gain: 0.7 });
  }
  // Oyun sonu müzikleri: yumuşak sinüs akorları (sert testere dalgası yok), kısa ve kendiliğinden biter.
  win() {
    [0, 0.35, 0.7].forEach((d, i) => this.tone({ type: "sine", f: [392, 494, 587][i], dur: 1.6, gain: 0.14, delay: d, attack: 0.05 }));
  }
  lose() {
    [0, 0.5].forEach((d, i) => this.tone({ type: "sine", f: [110, 82][i], dur: 2.4, gain: 0.22, delay: d, attack: 0.1 }));
  }
  // Tüm sürekli sesleri kes: ortam, kalp atışı, basılı tutma, konuşma kuyruğu
  stopAll() {
    this.ambient(false);
    this.hold(false);
    this.beatT = 0;
    if (this.tts) try { this.tts.cancel(); } catch (e) { /* */ }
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
        if (r < 0.2) { const pn = Math.random() * 2 - 1; const n = 1 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) setTimeout(() => this.ambOn && this.drip(0.8, pn), i * (700 + Math.random() * 900)); }
        else if (r < 0.3) this.clang(0.45, Math.random() * 2 - 1);
        else if (r < 0.4) this.creak(0.7, Math.random() * 2 - 1);
        else if (r < 0.6) this.tone({ type: "sine", f: 180 + Math.random() * 400, f2: 120 + Math.random() * 100, dur: 1.6, gain: 0.05, pan: Math.random() * 2 - 1 });
        else if (r < 0.85) this.burst({ dur: 0.5, f: 800, q: 6, type: "bandpass", gain: 0.06, pan: Math.random() * 2 - 1 });
        else this.tone({ type: "sawtooth", f: 90, f2: 55, dur: 1.5, gain: 0.04, pan: Math.random() * 2 - 1 });
        this.ambTimer = setTimeout(loop, 2500 + Math.random() * 6000);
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

  // ---- yeni sesler
  // su birikintisine basış: ıslak şapırtı + damlacıklar
  splash(vol = 1, pan = 0) {
    this.burst({ dur: 0.26, f: 2200, f2: 380, q: 0.7, type: "bandpass", gain: 0.34, vol, pan });
    this.burst({ dur: 0.1, f: 600, f2: 200, gain: 0.3, vol, pan });
    this.tone({ type: "sine", f: 340, f2: 110, dur: 0.14, gain: 0.09, vol, pan });
    for (let i = 0; i < 3; i++) this.tone({ type: "sine", f: 900 + Math.random() * 900, f2: 400, dur: 0.05, gain: 0.04, vol, pan, delay: 0.1 + i * 0.06 + Math.random() * 0.05 });
  }
  drip(vol = 1, pan = 0) {
    const f = 1100 + Math.random() * 900;
    this.tone({ type: "sine", f, f2: f * 0.5, dur: 0.09, gain: 0.07, vol, pan, attack: 0.002 });
    this.tone({ type: "sine", f: f * 1.5, f2: f * 0.7, dur: 0.06, gain: 0.025, vol, pan, delay: 0.14 });
  }
  // kapı: kilit çözülme, hidrolik tıslama, motor inlemesi, kayış gürültüsü, sonda ağır çarpma
  door(vol = 1, pan = 0) {
    this.burst({ dur: 0.05, f: 2800, type: "highpass", gain: 0.35, vol, pan });                           // elektrikli kilit
    this.tone({ type: "square", f: 240, f2: 150, dur: 0.07, gain: 0.12, vol, pan, delay: 0.03 });
    this.burst({ dur: 0.5, f: 5500, f2: 2500, type: "bandpass", q: 0.8, gain: 0.2, vol, pan, delay: 0.1 });   // hidrolik tıslama
    this.tone({ type: "sawtooth", f: 90, f2: 150, dur: 0.9, gain: 0.1, vol, pan, attack: 0.15, delay: 0.12 });   // motor
    this.tone({ type: "sine", f: 420, f2: 640, dur: 0.7, gain: 0.025, vol, pan, attack: 0.2, delay: 0.15 });
    this.burst({ dur: 0.85, f: 260, f2: 140, q: 3, gain: 0.3, vol, pan, delay: 0.14 });                  // kanat sürtünmesi
    this.burst({ dur: 0.09, f: 400, f2: 80, gain: 0.45, vol, pan, delay: 0.98 });                       // son çarpma
    this.tone({ type: "sine", f: 70, f2: 35, dur: 0.3, gain: 0.3, vol, pan, delay: 0.98 });
  }
  // dolap: menteşe gıcırtısı + sürgü şakırtısı + içi boş kasa yankısı
  locker(vol = 1, pan = 0) {
    this.burst({ dur: 0.07, f: 2200, type: "bandpass", q: 4, gain: 0.4, vol, pan });                      // sürgü
    this.tone({ type: "square", f: 180, f2: 100, dur: 0.1, gain: 0.12, vol, pan, delay: 0.03 });
    this.tone({ type: "sawtooth", f: 380, f2: 620, dur: 0.38, gain: 0.07, vol, pan, attack: 0.08, delay: 0.1 });   // gıcırtı
    this.tone({ type: "sawtooth", f: 520, f2: 330, dur: 0.25, gain: 0.04, vol, pan, delay: 0.3 });
    this.burst({ dur: 0.25, f: 900, f2: 300, q: 5, type: "bandpass", gain: 0.2, vol, pan, delay: 0.42 });     // metal tınısı
    this.tone({ type: "sine", f: 150, f2: 110, dur: 0.35, gain: 0.1, vol, pan, delay: 0.42 });
  }
  // yerde duran sandık kapağı
  chestOpen(vol = 1, pan = 0) {
    this.burst({ dur: 0.08, f: 1500, type: "bandpass", q: 3, gain: 0.35, vol, pan });
    this.tone({ type: "sawtooth", f: 200, f2: 330, dur: 0.5, gain: 0.07, vol, pan, attack: 0.1, delay: 0.06 });
    this.burst({ dur: 0.12, f: 300, f2: 90, gain: 0.35, vol, pan, delay: 0.55 });
  }
  clang(vol = 1, pan = 0) {
    const f = 300 + Math.random() * 250;
    this.burst({ dur: 0.05, f: 3000, type: "highpass", gain: 0.3, vol, pan });
    this.tone({ type: "square", f, f2: f * 0.97, dur: 0.9, gain: 0.05, vol, pan });
    this.tone({ type: "sine", f: f * 2.76, dur: 0.6, gain: 0.04, vol, pan });
    this.tone({ type: "sine", f: f * 5.4, dur: 0.35, gain: 0.025, vol, pan });
  }
  creak(vol = 1, pan = 0) {
    this.tone({ type: "sawtooth", f: 140 + Math.random() * 60, f2: 260 + Math.random() * 120, dur: 1.1, gain: 0.04, vol, pan, attack: 0.3 });
  }
  // açılış: monitör açılır (röle tıkırtısı, CRT cızırtısı, oda uğultusu)
  introPower() {
    if (!this.ctx) return;
    this.tone({ type: "sine", f: 70, f2: 38, dur: 0.4, gain: 0.8 });
    this.burst({ dur: 0.14, f: 2600, f2: 300, gain: 0.55 });
    this.tone({ type: "sine", f: 2100, f2: 1500, dur: 0.9, gain: 0.04, delay: 0.1 });
    this.tone({ type: "sine", f: 50, dur: 3.6, gain: 0.14, attack: 0.6, delay: 0.1 });
    this.burst({ dur: 0.7, f: 1500, f2: 700, type: "bandpass", q: 1, gain: 0.12, delay: 0.1 });
    this.tone({ type: "sine", f: 2200, dur: 0.05, gain: 0.05, delay: 2.0 });
  }
  // ışıklar gidince: alçalan uğultu, kalp atışı, yaklaşan ağır adımlar, ince bir tiz
  introDark() {
    if (!this.ctx) return;
    this.tone({ type: "sine", f: 36, f2: 58, dur: 1.5, gain: 0.55, attack: 0.9 });
    this.tone({ type: "sine", f: 900, f2: 2600, dur: 1.4, gain: 0.035, attack: 1.1 });
    for (const d of [0.1, 0.34, 0.82, 1.06]) this.tone({ type: "sine", f: 75, f2: 38, dur: 0.17, gain: 0.7, delay: d });
    [[0.5, 0.35], [0.9, 0.55], [1.15, 0.85]].forEach(([d, v]) => {
      this.tone({ type: "sine", f: 85, f2: 32, dur: 0.22, gain: 0.8 * v, delay: d });
      this.burst({ dur: 0.08, f: 900, f2: 150, gain: 0.45 * v, delay: d });
    });
  }
  // robot lense atlayıp bağırır
  introScare() {
    if (!this.ctx) return;
    this.burst({ dur: 1.3, f: 9000, f2: 400, q: 0.7, gain: 1.0 });
    for (let i = 0; i < 30; i++) {
      const f = 500 + Math.random() * 1500;
      this.tone({ type: "sawtooth", f, f2: f * (0.55 + Math.random() * 0.9), dur: 0.1, gain: 0.26, delay: i * 0.05 });
    }
    this.tone({ type: "sawtooth", f: 1000, f2: 240, dur: 1.7, gain: 0.5 });
    this.tone({ type: "sawtooth", f: 1530, f2: 360, dur: 1.7, gain: 0.3 });
    this.tone({ type: "square", f: 210, f2: 85, dur: 1.8, gain: 0.4 });
    this.tone({ type: "sine", f: 52, f2: 24, dur: 2.0, gain: 1.0 });
    // dalgalı çığlık: hızlı titreyen ikinci katman
    for (let i = 0; i < 14; i++) this.tone({ type: "square", f: 1200 + (i % 2) * 380, f2: 900 + (i % 3) * 200, dur: 0.1, gain: 0.12, delay: 0.1 + i * 0.1 });
  }
  introCrack() {
    if (!this.ctx) return;
    this.burst({ dur: 0.25, f: 7000, f2: 2500, type: "highpass", gain: 0.9 });
    this.tone({ type: "sine", f: 110, f2: 30, dur: 0.5, gain: 1.0 });
    for (let i = 0; i < 7; i++) this.burst({ dur: 0.04, f: 4000 + Math.random() * 4000, type: "highpass", gain: 0.4, delay: 0.05 + i * 0.06 });
  }
  introCut() {
    if (!this.ctx) return;
    this.burst({ dur: 0.35, f: 6000, f2: 1500, gain: 0.7 });
    this.tone({ type: "sine", f: 110, f2: 20, dur: 0.6, gain: 0.8, delay: 0.1 });
  }
  lift(arrive) {
    if (arrive) {
      this.tone({ type: "sine", f: 880, dur: 0.5, gain: 0.2 });
      this.tone({ type: "sine", f: 660, dur: 0.6, gain: 0.15, delay: 0.35 });
    } else {
      this.tone({ type: "sawtooth", f: 55, f2: 70, dur: 3.4, gain: 0.2, attack: 0.4 });
      this.burst({ dur: 3.4, f: 200, q: 1, gain: 0.12 });
    }
  }
  sting() {
    this.tone({ type: "sawtooth", f: 90, f2: 60, dur: 1.4, gain: 0.35, attack: 0.02 });
    this.tone({ type: "square", f: 380, f2: 90, dur: 0.9, gain: 0.12 });
    this.burst({ dur: 0.7, f: 6000, f2: 300, gain: 0.25 });
  }
  jumpscare() {
    this.burst({ dur: 0.9, f: 7000, f2: 200, q: 0.7, gain: 0.9 });
    this.tone({ type: "sawtooth", f: 900, f2: 120, dur: 0.8, gain: 0.6 });
    this.tone({ type: "square", f: 233, f2: 80, dur: 1.0, gain: 0.45 });
    this.tone({ type: "sine", f: 50, f2: 30, dur: 1.4, gain: 0.8 });
  }
  bang(vol = 1, pan = 0) {
    this.burst({ dur: 0.3, f: 900, f2: 60, gain: 0.9, vol, pan });
    this.tone({ type: "sine", f: 90, f2: 30, dur: 0.4, gain: 0.7, vol, pan });
  }
  lights() {
    for (let i = 0; i < 4; i++) this.burst({ dur: 0.05, f: 3000, type: "highpass", gain: 0.3, delay: i * 0.12 });
    this.tone({ type: "sine", f: 120, f2: 60, dur: 0.6, gain: 0.3, delay: 0.5 });
  }
  powerup() {
    this.tone({ type: "sawtooth", f: 40, f2: 220, dur: 2.0, gain: 0.3, attack: 0.3 });
    this.burst({ dur: 1.6, f: 300, f2: 2500, q: 2, gain: 0.25 });
  }
  battery() {
    this.tone({ type: "triangle", f: 400, f2: 900, dur: 0.25, gain: 0.2 });
    this.burst({ dur: 0.08, f: 2500, type: "highpass", gain: 0.25 });
  }
  heal() {
    [0, 0.12, 0.24].forEach((d, i) => this.tone({ type: "sine", f: [440, 554, 659][i], dur: 0.3, gain: 0.15, delay: d }));
  }
  jump() { this.burst({ dur: 0.06, f: 500, gain: 0.12 }); }
  land(wet) { this.burst({ dur: 0.1, f: wet ? 1400 : 300, gain: wet ? 0.3 : 0.25 }); }
  dodge() { this.burst({ dur: 0.2, f: 300, f2: 1800, gain: 0.3 }); }
  hold(on) {
    if (on && !this._holdNode) {
      this._holdNode = setInterval(() => this.tone({ type: "square", f: 300 + Math.random() * 400, dur: 0.05, gain: 0.05 }), 90);
    } else if (!on && this._holdNode) {
      clearInterval(this._holdNode);
      this._holdNode = null;
    }
  }

  // ---- konuşma sentezi (tarayıcının kendi sesleri). En doğal sesleri seçer; istenirse oyuncu kendisi seçer.
  setSpeech(on, lang) {
    this.voices = !!on;
    if (lang) this.lang = lang;
    if (!on && this.tts) try { this.tts.cancel(); } catch (e) { /* */ }
  }
  setVoicePref(name) { this.voicePref = name || ""; }
  // Kalite puanı: "Natural/Neural/Online" ve Google sesleri robotik olanlardan çok daha insansıdır.
  rankVoices(lang) {
    if (!this.tts || !this.tts.getVoices) return [];
    const want = (lang || this.lang) === "tr" ? "tr" : "en";
    const bad = /espeak|compact|novelty|fred|albert|bad news|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|zarvox|junior|ralph|kathy/i;
    const score = (v) => {
      let sc = 0;
      if (/natural|neural|online|enhanced|premium|studio/i.test(v.name)) sc += 6;
      if (/google/i.test(v.name)) sc += 3;
      if (/microsoft/i.test(v.name)) sc += 1;
      if (/samantha|daniel|karen|serena|moira|oliver|aria|guy|jenny|davis|sonia|ryan|emel|ahmet|filiz/i.test(v.name)) sc += 2;
      if (!v.localService) sc += 1;
      if (want === "en" && /en[-_]US|en[-_]GB/i.test(v.lang)) sc += 1;
      if (bad.test(v.name)) sc -= 10;
      return sc;
    };
    return this.tts.getVoices().filter((v) => (v.lang || "").toLowerCase().startsWith(want)).sort((a, b) => score(b) - score(a));
  }
  speak(text, id = 0, vol = 1) {
    if (!this.voices || !this.tts || !text || vol < 0.05) return;
    try {
      if (this.tts.pending && this.tts.speaking) return;   // kuyrukta zaten bekleyen varsa biriktirme (takılan ses sorununu önler)
      const u = new SpeechSynthesisUtterance(text);
      const want = this.lang === "tr" ? "tr" : "en";
      u.lang = want === "tr" ? "tr-TR" : "en-US";
      const ranked = this.rankVoices(want);
      const pref = this.voicePref ? ranked.find((v) => v.name === this.voicePref) : null;
      // iyi sesler arasında oyuncuya göre dağıt; ses yetersizse perdeyi hafifçe değiştir
      const good = ranked.filter((v, i) => i < 3);
      u.voice = pref || (good.length ? good[Math.abs(id) % good.length] : null);
      const many = !pref && good.length >= 2;
      u.pitch = many ? 1.0 : [1.0, 0.88, 1.12, 0.94, 1.06, 0.82][Math.abs(id) % 6];
      u.rate = 0.93 + (Math.abs(id) % 3) * 0.04 + (Math.random() - 0.5) * 0.05;
      u.volume = Math.min(1, vol) * this.vol;
      this.tts.speak(u);
    } catch (e) { /* ses yoksa sessizce geç */ }
  }
}
