class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  init() {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(val) {
    this.muted = val;
  }

  playTone(freq, duration = 0.08, type = "sine", volume = 0.08, slideTo = null) {
    if (this.muted || typeof window === "undefined") return;
    this.init();
    if (!this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
      }
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    } catch {
      // Safe fallback if audio blocked
    }
  }

  cardSnap() {
    this.playTone(420, 0.045, "triangle", 0.07, 160);
  }

  cardDeal() {
    this.playTone(280, 0.06, "sine", 0.05, 520);
  }

  chipClick() {
    this.playTone(1350, 0.05, "sine", 0.06, 980);
  }

  turnAlert() {
    this.playTone(660, 0.09, "sine", 0.06, 880);
  }

  winFanfare() {
    if (this.muted) return;
    [523, 659, 784, 1046].forEach((f, idx) => {
      setTimeout(() => this.playTone(f, 0.16, "triangle", 0.09), idx * 95);
    });
  }

  loseTone() {
    if (this.muted) return;
    [340, 260, 190].forEach((f, idx) => {
      setTimeout(() => this.playTone(f, 0.15, "sawtooth", 0.05), idx * 110);
    });
  }
}

export const soundFX = new SoundEngine();
