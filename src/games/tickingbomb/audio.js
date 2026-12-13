import { safeStorage } from '../../store/storage.js';

/* ---------- Ticking Bomb · Ton (Web Audio, ohne Dateien) ---------- */

const TbAudio = {
  ctx: null,
  muted: !!safeStorage.get('tb_muted', false),
  flip: false,
  ensure() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    } catch (e) {
      return null;
    }
  },
  setMuted(m) {
    this.muted = !!m;
    safeStorage.set('tb_muted', this.muted);
  },
  /* leises, gleichmäßiges Ticken: die Taktung verrät nichts über die Restzeit */
  tick() {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      this.flip = !this.flip;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = this.flip ? 1500 : 1050;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.045, t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.07);
    } catch (e) {
      /* Ton ist nur eine Zugabe */
    }
  },
  boom() {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    try {
      const t = ctx.currentTime;
      const len = Math.floor(ctx.sampleRate * 1.2);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3200, t);
      filter.frequency.exponentialRampToValueAtTime(140, t + 1.0);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.5, t);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 1.15);
      noise.connect(filter);
      filter.connect(ng);
      ng.connect(ctx.destination);
      noise.start(t);
      const thump = ctx.createOscillator();
      const tg = ctx.createGain();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(130, t);
      thump.frequency.exponentialRampToValueAtTime(36, t + 0.5);
      tg.gain.setValueAtTime(0.6, t);
      tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      thump.connect(tg);
      tg.connect(ctx.destination);
      thump.start(t);
      thump.stop(t + 0.6);
    } catch (e) {
      /* Ton ist nur eine Zugabe */
    }
  },
};

export { TbAudio };
