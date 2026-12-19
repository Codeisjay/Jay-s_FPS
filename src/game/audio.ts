/** Combines local sound assets with synthesised WebAudio effects. */
import { assetUrl } from '../utils/assets';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private music: HTMLAudioElement | null = null;
  private reloadSound: HTMLAudioElement | null = null;
  private enemyHurtSound: HTMLAudioElement | null = null;
  private gunfire: AudioBuffer | null = null;
  private explosionBuffer: AudioBuffer | null = null;
  private gunfireLoading = false;
  private gunfireFailed = false;
  private explosionLoading = false;
  private explosionFailed = false;
  enabled = true;

  init() {
    if (this.ctx) return;
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 1.2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noise = buf;
    } catch {
      this.ctx = null;
    }
  }

  resume() {
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
    this.preloadGunfire();
    this.preloadExplosion();
  }

  startMusic() {
    if (!this.music) {
      this.music = new Audio(assetUrl('assets/audio/bgm.mp3'));
      this.music.loop = true;
      this.music.preload = 'auto';
      this.music.volume = 0.1;
    }
    if (this.music.paused) {
      void this.music.play().catch((error: unknown) => {
        console.warn('Background music could not be played:', error);
      });
    }
  }

  pauseMusic() {
    this.music?.pause();
  }

  private preloadGunfire() {
    const context = this.ctx;
    if (!context || this.gunfire || this.gunfireLoading || this.gunfireFailed) return;
    this.gunfireLoading = true;
    void fetch(assetUrl('assets/audio/fire.mp3'))
      .then((response) => {
        if (!response.ok) throw new Error(`Gunfire audio request failed with status ${response.status}`);
        return response.arrayBuffer();
      })
      .then((data) => context.decodeAudioData(data))
      .then((buffer) => {
        this.gunfire = buffer;
      })
      .catch((error: unknown) => {
        this.gunfireFailed = true;
        console.warn('Gunfire sound could not be loaded:', error);
      })
      .finally(() => {
        this.gunfireLoading = false;
      });
  }

  private preloadExplosion() {
    const context = this.ctx;
    if (!context || this.explosionBuffer || this.explosionLoading || this.explosionFailed) return;
    this.explosionLoading = true;
    void fetch(assetUrl('assets/audio/explosion.mp3'))
      .then((response) => {
        if (!response.ok) throw new Error(`Grenade explosion audio request failed with status ${response.status}`);
        return response.arrayBuffer();
      })
      .then((data) => context.decodeAudioData(data))
      .then((buffer) => {
        this.explosionBuffer = buffer;
      })
      .catch((error: unknown) => {
        this.explosionFailed = true;
        console.warn('Grenade explosion sound could not be loaded:', error);
      })
      .finally(() => {
        this.explosionLoading = false;
      });
  }

  private playGunfire(kind: 'rifle' | 'dmr' | 'smg', distance: number) {
    if (!this.ctx || !this.master || !this.gunfire) return;
    const source = this.ctx.createBufferSource();
    source.buffer = this.gunfire;
    source.playbackRate.value = kind === 'dmr' ? 0.9 : kind === 'smg' ? 1.08 : 1;
    const gain = this.ctx.createGain();
    const attenuation = Math.max(0.06, 1 / (1 + distance * 0.045));
    gain.gain.value = (kind === 'dmr' ? 0.8 : kind === 'smg' ? 0.7 : 0.72) * attenuation;
    source.connect(gain).connect(this.master);
    const sampleStart = Math.min(0.5, Math.max(0, this.gunfire.duration - 0.02));
    const clipLength = Math.min(this.gunfire.duration - sampleStart, kind === 'dmr' ? 0.3 : 0.22);
    source.start(this.now(), sampleStart, clipLength);
  }

  reloadStart(isPlayer = false) {
    this.init();
    if (!isPlayer) {
      this.burst({ duration: 0.08, gain: 0.3, filter: 1800, filterEnd: 600, type: 'bandpass', rate: 1.6 });
      return;
    }

    if (!this.reloadSound) {
      this.reloadSound = new Audio(assetUrl('assets/audio/reload.mp3'));
      this.reloadSound.preload = 'auto';
      this.reloadSound.volume = 0.55;
    }
    this.reloadSound.currentTime = 0;
    void this.reloadSound.play().catch((error: unknown) => {
      console.warn('Reload sound could not be played:', error);
    });
  }

  enemyHurt(restart = false) {
    if (!this.enemyHurtSound) {
      this.enemyHurtSound = new Audio(assetUrl('assets/audio/hurt.mp3'));
      this.enemyHurtSound.preload = 'auto';
      this.enemyHurtSound.volume = 0.55;
    }
    if (!this.enemyHurtSound.paused && !restart) return;
    if (restart) this.enemyHurtSound.pause();
    this.enemyHurtSound.currentTime = 0;
    void this.enemyHurtSound.play().catch((error: unknown) => {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      console.warn('Enemy hurt sound could not be played:', error);
    });
  }

  setVolume(v: number) {
    if (this.master) this.master.gain.value = v;
  }

  private now(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  private burst(opts: {
    duration: number;
    gain: number;
    filter: number;
    filterEnd?: number;
    type?: BiquadFilterType;
    delay?: number;
    rate?: number;
  }) {
    if (!this.ctx || !this.master || !this.noise || !this.enabled) return;
    const t = this.now() + (opts.delay ?? 0);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = opts.rate ?? 1;
    const filt = this.ctx.createBiquadFilter();
    filt.type = opts.type ?? 'lowpass';
    filt.frequency.setValueAtTime(opts.filter, t);
    if (opts.filterEnd) filt.frequency.exponentialRampToValueAtTime(Math.max(60, opts.filterEnd), t + opts.duration);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(opts.gain, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + opts.duration);
    src.connect(filt).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + opts.duration + 0.05);
  }

  private tone(freq: number, freqEnd: number, duration: number, gain: number, type: OscillatorType = 'sine', delay = 0) {
    if (!this.ctx || !this.master || !this.enabled) return;
    const t = this.now() + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + duration);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  }

  shot(kind: 'rifle' | 'dmr' | 'smg', distance = 0) {
    this.init();
    this.preloadGunfire();
    if (this.gunfire) {
      this.playGunfire(kind, distance);
      return;
    }
    const att = Math.max(0.06, 1 / (1 + distance * 0.045));
    const variation = 0.92 + Math.random() * 0.16;
    const heavy = kind === 'dmr';
    const compact = kind === 'smg';
    this.burst({
      duration: heavy ? 0.055 : 0.035,
      gain: (heavy ? 0.72 : compact ? 0.48 : 0.62) * att,
      filter: heavy ? 7600 : 9200,
      filterEnd: heavy ? 1900 : 2400,
      type: 'highpass',
      rate: variation * (compact ? 1.25 : 1),
    });
    this.burst({
      duration: heavy ? 0.42 : compact ? 0.16 : 0.26,
      gain: (heavy ? 0.5 : compact ? 0.34 : 0.44) * att,
      filter: heavy ? 1200 : 1550,
      filterEnd: heavy ? 90 : 140,
      rate: variation * (heavy ? 0.7 : compact ? 1.08 : 0.88),
      delay: 0.006,
    });
    this.burst({
      duration: heavy ? 0.24 : 0.12,
      gain: (heavy ? 0.2 : 0.13) * att,
      filter: 2500,
      filterEnd: 700,
      type: 'bandpass',
      rate: variation * 0.8,
      delay: 0.035,
    });
    this.tone(heavy ? 118 : compact ? 175 : 145, 38, heavy ? 0.34 : 0.2, (heavy ? 0.36 : 0.26) * att, 'triangle', 0.008);
  }

  dryFire() {
    this.init();
    this.burst({ duration: 0.05, gain: 0.25, filter: 2600, filterEnd: 1200, type: 'highpass', rate: 2 });
  }

  reloadEnd() {
    this.init();
    this.burst({ duration: 0.09, gain: 0.34, filter: 2200, filterEnd: 700, type: 'bandpass', rate: 1.3, delay: 0.02 });
    this.tone(420, 180, 0.08, 0.14, 'square', 0.04);
  }

  hitMarker() {
    this.init();
    this.tone(1500, 900, 0.07, 0.2, 'square');
  }

  headshot() {
    this.init();
    this.tone(2100, 1300, 0.1, 0.24, 'square');
  }

  impact() {
    this.init();
    this.burst({ duration: 0.1, gain: 0.2, filter: 3200, filterEnd: 700, rate: 1.7 });
  }

  hurt() {
    this.init();
    this.burst({ duration: 0.22, gain: 0.34, filter: 900, filterEnd: 180, rate: 0.8 });
  }

  death(enemyKilledByPlayer = false) {
    this.init();
    if (enemyKilledByPlayer) {
      this.enemyHurt(true);
      this.scream(0.15);
      return;
    }
    this.tone(180, 48, 0.42, 0.2, 'triangle');
    this.burst({ duration: 0.28, gain: 0.23, filter: 900, filterEnd: 110, rate: 0.72 });
    this.scream();
  }

  private scream(delay = 0) {
    if (!this.ctx || !this.master || !this.enabled) return;
    const t = this.now() + 0.035 + delay;
    const duration = 0.68;
    const voice = this.ctx.createOscillator();
    voice.type = 'sawtooth';
    voice.frequency.setValueAtTime(175 + Math.random() * 35, t);
    voice.frequency.exponentialRampToValueAtTime(390 + Math.random() * 60, t + 0.18);
    voice.frequency.exponentialRampToValueAtTime(190 + Math.random() * 35, t + duration);

    for (const [formant, level] of [[720, 0.13], [1180, 0.1], [2350, 0.045]] as const) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = formant;
      filter.Q.value = 5;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(level, t + 0.06);
      gain.gain.setValueAtTime(level * 0.8, t + 0.28);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      voice.connect(filter).connect(gain).connect(this.master);
    }

    voice.start(t);
    voice.stop(t + duration + 0.02);
    this.burst({ duration: 0.4, gain: 0.075, filter: 1900, filterEnd: 850, type: 'bandpass', rate: 0.82, delay: 0.04 + delay });
  }

  explosion(distance = 0) {
    this.init();
    this.preloadExplosion();
    const attenuation = Math.max(0.08, 1 / (1 + distance * 0.09));
    if (this.ctx && this.master && this.explosionBuffer) {
      const source = this.ctx.createBufferSource();
      source.buffer = this.explosionBuffer;
      const gain = this.ctx.createGain();
      gain.gain.value = 0.85 * attenuation;
      source.connect(gain).connect(this.master);
      source.start(this.now());
      return;
    }
    this.burst({ duration: 0.72, gain: 0.85 * attenuation, filter: 900, filterEnd: 55, rate: 0.58 });
    this.burst({ duration: 0.16, gain: 0.5 * attenuation, filter: 7600, filterEnd: 900, type: 'highpass', rate: 0.82 });
    this.tone(88, 28, 0.55, 0.36 * attenuation, 'sine');
  }

  footstep(hard: boolean, distance = 0) {
    this.init();
    const att = Math.max(0, 1 - distance / 38);
    if (att < 0.025) return;
    const variation = 0.9 + Math.random() * 0.2;
    this.burst({
      duration: hard ? 0.12 : 0.16,
      gain: (hard ? 0.34 : 0.24) * att,
      filter: hard ? 1050 : 680,
      filterEnd: 120,
      rate: variation * (hard ? 1.12 : 0.86),
    });
    this.burst({
      duration: 0.045,
      gain: (hard ? 0.18 : 0.11) * att,
      filter: 3200,
      filterEnd: 1100,
      type: 'highpass',
      rate: variation * 1.65,
      delay: 0.008,
    });
    this.tone(hard ? 92 : 72, 38, 0.1, (hard ? 0.14 : 0.1) * att, 'triangle');
  }

  jump() {
    this.init();
    this.burst({ duration: 0.09, gain: 0.12, filter: 900, filterEnd: 300, rate: 1.4 });
  }

  captureTick(owner: 'blue' | 'red') {
    this.init();
    this.tone(owner === 'blue' ? 520 : 320, owner === 'blue' ? 780 : 200, 0.18, 0.16, 'sine');
  }

  objectiveTaken(owner: 'blue' | 'red') {
    this.init();
    this.tone(owner === 'blue' ? 420 : 300, owner === 'blue' ? 880 : 180, 0.4, 0.22, 'triangle');
    this.tone(owner === 'blue' ? 630 : 450, owner === 'blue' ? 1320 : 270, 0.5, 0.14, 'sine', 0.12);
  }

  uiClick() {
    this.init();
    this.tone(700, 400, 0.06, 0.12, 'square');
  }

  matchEnd(win: boolean) {
    this.init();
    if (win) {
      this.tone(440, 660, 0.5, 0.24, 'triangle');
      this.tone(660, 990, 0.7, 0.2, 'sine', 0.18);
    } else {
      this.tone(300, 120, 0.9, 0.24, 'sawtooth');
    }
  }
}

export const audio = new AudioEngine();
