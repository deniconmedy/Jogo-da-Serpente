import { EnvironmentId, FoodType, GameSettings } from '../types/game';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;

  private sfxEnabled = true;
  private sfxVolume = 0.75;
  private musicEnabled = true;
  private musicVolume = 0.45;
  private currentEnv: EnvironmentId = 'floresta_tropical';
  private musicPlaying = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain.connect(this.ctx.destination);
      this.musicGain.connect(this.ctx.destination);
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public syncSettings(settings: GameSettings, envId: EnvironmentId): void {
    this.sfxEnabled = settings.sfxEnabled;
    this.sfxVolume = settings.sfxVolume;
    this.musicEnabled = settings.musicEnabled;
    this.musicVolume = settings.musicVolume;
    this.currentEnv = envId;
    this.applyVolumes();

    if (this.musicEnabled && this.musicPlaying) {
      this.startMusicLoop();
    } else if (!this.musicEnabled) {
      this.stopMusicLoop();
    }
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.sfxGain || !this.musicGain) return;
    const now = this.ctx.currentTime;
    this.sfxGain.gain.setTargetAtTime(this.sfxEnabled ? this.sfxVolume : 0, now, 0.03);
    this.musicGain.gain.setTargetAtTime(this.musicEnabled ? this.musicVolume * 0.35 : 0, now, 0.08);
  }

  public playUiClick(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.045);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playEat(type: FoodType): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    if (type === 'maca_vermelha') {
      this.playTone(440, 680, 0.11, 'triangle', 0.28, now);
      this.playTone(660, 880, 0.09, 'sine', 0.18, now + 0.04);
    } else if (type === 'maca_dourada') {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
        this.playTone(freq, freq * 1.02, 0.18, 'sine', 0.22, now + idx * 0.045);
      });
    } else if (type === 'fruta_especial') {
      [493.88, 622.25, 739.99, 987.77].forEach((freq, idx) => {
        this.playTone(freq, freq * 1.06, 0.16, 'triangle', 0.2, now + idx * 0.04);
      });
    } else {
      // item_bonus crystal shimmer
      [659.25, 880, 1174.66, 1567.98].forEach((freq, idx) => {
        this.playTone(freq, freq * 1.01, 0.25, 'sine', 0.2, now + idx * 0.035);
      });
    }
  }

  public playLevelUp(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const notes = [392.0, 493.88, 587.33, 783.99];
    notes.forEach((f, i) => {
      this.playTone(f, f, 0.22, 'triangle', 0.22, now + i * 0.075);
    });
  }

  public playDamage(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    this.playTone(190, 72, 0.26, 'sawtooth', 0.28, now);
    this.playNoiseBurst(0.18, 800, now);
  }

  public playGameOver(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    this.playNoiseBurst(0.24, 650, now);
    [329.63, 293.66, 246.94, 196.0].forEach((f, i) => {
      this.playTone(f, f * 0.94, 0.28, 'sawtooth', 0.16, now + i * 0.11);
    });
  }

  public playPause(paused: boolean): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    if (paused) {
      this.playTone(520, 340, 0.12, 'sine', 0.16, now);
    } else {
      this.playTone(340, 560, 0.12, 'sine', 0.16, now);
    }
  }

  private playTone(
    startFreq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    vol: number,
    startTime: number,
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    if (startFreq !== endFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);
    }
    g.gain.setValueAtTime(vol, startTime);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private playNoiseBurst(duration: number, filterFreq: number, startTime: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const bufferSize = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, startTime);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, startTime);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(startTime);
  }

  public startMusic(): void {
    this.musicPlaying = true;
    if (this.musicEnabled) {
      this.ensureContext();
      this.startMusicLoop();
    }
  }

  public stopMusic(): void {
    this.musicPlaying = false;
    this.stopMusicLoop();
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null) return;
    const scales: Record<EnvironmentId, number[]> = {
      floresta_tropical: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25],
      jardim_natural: [293.66, 329.63, 369.99, 440.0, 493.88, 587.33],
      selva: [220.0, 261.63, 293.66, 329.63, 392.0, 440.0],
      deserto: [246.94, 261.63, 311.13, 349.23, 392.0, 493.88],
      floresta_noturna: [196.0, 233.08, 261.63, 311.13, 392.0, 466.16],
      pedras_e_grama: [261.63, 329.63, 392.0, 440.0, 493.88, 587.33],
    };

    const tick = () => {
      if (!this.musicEnabled || !this.musicPlaying) return;
      const ctx = this.ctx;
      if (!ctx || !this.musicGain || ctx.state !== 'running') return;

      const scale = scales[this.currentEnv];
      const pattern = [0, 2, 4, 3, 5, 2, 1, 4];
      const noteFreq = scale[pattern[this.musicStep % pattern.length]];
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = this.currentEnv === 'floresta_noturna' ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(noteFreq, now);

      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.18, now + 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.62);

      osc.connect(g);
      g.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.65);

      // Gentle bass drone every 4 beats
      if (this.musicStep % 4 === 0) {
        const bass = ctx.createOscillator();
        const bg = ctx.createGain();
        bass.type = 'sine';
        bass.frequency.setValueAtTime(scale[0] * 0.5, now);
        bg.gain.setValueAtTime(0.001, now);
        bg.gain.linearRampToValueAtTime(0.16, now + 0.15);
        bg.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
        bass.connect(bg);
        bg.connect(this.musicGain);
        bass.start(now);
        bass.stop(now + 1.45);
      }

      this.musicStep++;
    };

    this.musicTimer = window.setInterval(tick, 480);
  }

  private stopMusicLoop(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public dispose(): void {
    this.stopMusic();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
