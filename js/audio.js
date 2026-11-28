// Web Audio API 기반 국풍 아케이드 BGM & 효과음 엔진 (외부 음원 깨짐 방지)
window.SoundEngine = {
  ctx: null,
  muted: false,
  bgmTimer: null,
  bgmMode: null,
  step: 0,

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  },

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) this.stopBgm();
    else if (this.bgmMode) this.startBgm(this.bgmMode);
    return this.muted;
  },

  playTone(freq, dur, type = 'triangle', vol = 0.12, slideTo = null) {
    if (this.muted) return;
    this.ensure();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur);
  },

  startBgm(mode) {
    this.bgmMode = mode;
    this.stopBgm();
    if (this.muted) return;
    // 한국 5음계 (D, E, G, A, B, D5)
    const lobbyNotes = [293.66, 329.63, 392.00, 440.00, 392.00, 329.63, 493.88, 440.00];
    const battleNotes = [293.66, 440.00, 392.00, 587.33, 493.88, 440.00, 392.00, 329.63];
    const tempoMs = mode === 'battle' ? 220 : 380;
    this.step = 0;

    this.bgmTimer = setInterval(() => {
      if (this.muted) return;
      const arr = mode === 'battle' ? battleNotes : lobbyNotes;
      const freq = arr[this.step % arr.length];
      this.playTone(freq, tempoMs / 1000 * 0.85, mode === 'battle' ? 'sawtooth' : 'triangle', 0.045);
      if (mode === 'battle' && this.step % 2 === 0) {
        this.playTone(110, 0.09, 'sine', 0.08, 55); // 장구/북 비트
      }
      this.step++;
    }, tempoMs);
  },

  stopBgm() {
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  },

  sfxShoot() { this.playTone(540, 0.09, 'square', 0.07, 220); },
  sfxHit() { this.playTone(190, 0.08, 'sawtooth', 0.08, 95); },
  sfxGem() {
    this.playTone(660, 0.09, 'sine', 0.1);
    setTimeout(() => this.playTone(990, 0.14, 'sine', 0.1), 70);
  },
  sfxUlt() {
    this.playTone(320, 0.28, 'sawtooth', 0.12, 880);
    setTimeout(() => this.playTone(640, 0.25, 'triangle', 0.11, 1180), 100);
  },
  sfxBuy() {
    this.playTone(523, 0.08, 'triangle', 0.1);
    setTimeout(() => this.playTone(784, 0.12, 'triangle', 0.11), 80);
    setTimeout(() => this.playTone(1046, 0.18, 'sine', 0.12), 160);
  },
  sfxWin() {
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.playTone(f, 0.18, 'triangle', 0.11), i * 110));
  },
  sfxLose() {
    [392, 349, 311, 261].forEach((f, i) => setTimeout(() => this.playTone(f, 0.2, 'sawtooth', 0.09), i * 130));
  }
};
