// 《武侠的日常》轻量程序化音频：五声音阶拨弦氛围 + 交互音效，无外部音频资源。
// 所有节点都在首次用户手势后惰性创建；不支持 WebAudio 的环境下静默降级。

const SCALE = [146.83, 174.61, 196.0, 220.0, 261.63, 293.66, 349.23, 392.0, 440.0, 523.25, 587.33, 698.46];
// D 羽调式（D F G A C）为主，带一点清冷江湖气。
const LOOP = [2, -1, 4, 5, 4, -1, 2, 3, -1, 5, 7, 6, 5, 4, -1, 2, 4, -1, 6, 5, 3, -1, 4, 2];

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.unlocked = false;
    this.musicTimer = null;
    this.musicOn = false;
    this.step = 0;
    this.padNodes = [];
    this.noise = null;
  }

  init() {
    if (this.ctx) return this.ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.72;
      this.master.connect(this.ctx.destination);
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.62;
      this.musicBus.connect(this.master);
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.9;
      this.sfxBus.connect(this.master);
      const len = this.ctx.sampleRate * 0.5;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  unlock() {
    const ctx = this.init();
    if (!ctx) return;
    this.unlocked = true;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (this.enabled) this.startMusic();
  }

  setEnabled(value) {
    this.enabled = !!value;
    if (!this.enabled) {
      this.stopMusic();
    } else {
      const ctx = this.init();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
      if (this.unlocked) this.startMusic();
    }
  }

  // ---------- 基础发声 ----------
  tone({ freq = 440, type = 'triangle', dur = 0.25, vol = 0.12, when = 0, slideTo = null, attack = 0.008, bus = 'sfx' }) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(bus === 'music' ? this.musicBus : this.sfxBus);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  noiseBurst({ dur = 0.12, vol = 0.06, when = 0, freq = 1600, q = 0.8, type = 'bandpass' }) {
    if (!this.ctx || !this.noise) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);
    src.start(t);
    src.stop(t + dur + 0.03);
  }

  // 古琴式拨弦：主体三角波 + 八度泛音 + 低通，余韵衰减
  pluck(freq, when = 0, vol = 0.075, dur = 2.4) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.012);
    out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    out.connect(this.musicBus);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1500, t);
    filter.frequency.exponentialRampToValueAtTime(360, t + dur);
    filter.Q.value = 0.6;
    filter.connect(out);

    const o1 = ctx.createOscillator();
    o1.type = 'triangle';
    o1.frequency.setValueAtTime(freq, t);
    const g1 = ctx.createGain();
    g1.gain.value = 0.8;
    o1.connect(g1);
    g1.connect(filter);

    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.setValueAtTime(freq * 2.004, t);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.24, t);
    g2.gain.exponentialRampToValueAtTime(0.02, t + dur * 0.7);
    o2.connect(g2);
    g2.connect(filter);

    o1.start(t);
    o2.start(t);
    o1.stop(t + dur + 0.06);
    o2.stop(t + dur + 0.06);
  }

  startPad() {
    if (!this.ctx || this.padNodes.length) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const freqs = [73.42, 110.0, 146.83];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = i === 2 ? 'sine' : 'triangle';
      osc.frequency.value = f;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(i === 2 ? 0.014 : 0.022, t + 4.5);
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.06 + i * 0.025;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.009;
      lfo.connect(lfoGain);
      lfoGain.connect(gain.gain);
      osc.connect(gain);
      gain.connect(this.musicBus);
      osc.start(t);
      lfo.start(t);
      this.padNodes.push({ osc, gain, lfo });
    });
  }

  stopPad() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.padNodes.forEach(({ osc, gain, lfo }) => {
      try {
        gain.gain.cancelScheduledValues(t);
        gain.gain.setValueAtTime(gain.gain.value || 0.001, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
        osc.stop(t + 1.35);
        lfo.stop(t + 1.35);
      } catch { /* 已停止的节点忽略 */ }
    });
    this.padNodes = [];
  }

  startMusic() {
    if (!this.ctx || !this.enabled || this.musicTimer) return;
    this.musicOn = true;
    this.startPad();
    const playStep = () => {
      if (!this.enabled || !this.musicOn || !this.ctx) return;
      const idx = LOOP[this.step % LOOP.length];
      if (idx >= 0) {
        const freq = SCALE[idx];
        this.pluck(freq, 0.04, 0.062 + (this.step % 4 === 0 ? 0.018 : 0), 2.8);
        if (this.step % 8 === 0) this.pluck(freq / 2, 0.1, 0.04, 3.6);
        if (this.step % 8 === 4) this.pluck(freq * 2, 0.35, 0.022, 2.2);
      }
      this.step++;
    };
    playStep();
    this.musicTimer = window.setInterval(playStep, 2350);
  }

  stopMusic() {
    this.musicOn = false;
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    this.stopPad();
  }

  // ---------- 交互音效 ----------
  sfx(name = 'click') {
    if (!this.enabled) return;
    const ctx = this.init();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    switch (name) {
      case 'click':
        this.tone({ freq: 680, type: 'triangle', dur: 0.08, vol: 0.045 });
        this.noiseBurst({ dur: 0.045, vol: 0.018, freq: 2400, q: 1.2 });
        break;
      case 'tab':
        this.tone({ freq: 520, type: 'triangle', dur: 0.12, vol: 0.045, slideTo: 640 });
        break;
      case 'coin':
        this.tone({ freq: 880, type: 'triangle', dur: 0.16, vol: 0.08 });
        this.tone({ freq: 1318.5, type: 'sine', dur: 0.28, vol: 0.07, when: 0.07 });
        this.noiseBurst({ dur: 0.08, vol: 0.02, freq: 3200, q: 1.4, when: 0.02 });
        break;
      case 'paper':
        this.noiseBurst({ dur: 0.18, vol: 0.045, freq: 1900, q: 0.5 });
        this.noiseBurst({ dur: 0.12, vol: 0.03, freq: 900, q: 0.6, when: 0.06 });
        break;
      case 'success':
        [0, 0.09, 0.18, 0.28].forEach((when, i) => {
          this.tone({ freq: [293.66, 440, 587.33, 698.46][i], type: 'triangle', dur: 0.55, vol: 0.06, when });
        });
        this.tone({ freq: 146.83, type: 'sine', dur: 1.1, vol: 0.05 });
        break;
      case 'chapter':
        this.tone({ freq: 146.83, type: 'sine', dur: 1.8, vol: 0.11 });
        this.tone({ freq: 220, type: 'triangle', dur: 1.4, vol: 0.055, when: 0.05 });
        this.tone({ freq: 587.33, type: 'sine', dur: 1.1, vol: 0.05, when: 0.18 });
        this.tone({ freq: 880, type: 'sine', dur: 0.9, vol: 0.035, when: 0.28 });
        this.noiseBurst({ dur: 0.4, vol: 0.015, freq: 5200, q: 0.6, when: 0.1 });
        break;
      case 'tea':
        [0, 0.11, 0.22, 0.36].forEach((when, i) => {
          this.tone({ freq: [261.63, 392, 440, 523.25][i], type: 'triangle', dur: 0.7, vol: 0.055, when });
        });
        this.noiseBurst({ dur: 0.35, vol: 0.025, freq: 1100, q: 0.5, when: 0.04 });
        break;
      case 'open':
        this.noiseBurst({ dur: 0.28, vol: 0.035, freq: 700, q: 0.5 });
        this.tone({ freq: 196, type: 'sine', dur: 0.6, vol: 0.05, when: 0.05 });
        break;
      case 'error':
        this.tone({ freq: 160, type: 'sawtooth', dur: 0.16, vol: 0.035, slideTo: 120 });
        break;
      default:
        this.tone({ freq: 600, type: 'triangle', dur: 0.1, vol: 0.04 });
    }
  }
}

export const audio = new AudioEngine();
export default audio;
