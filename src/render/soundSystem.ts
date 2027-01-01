import type { GamePhase } from '../data/gameConfig';
import type { SimulationState } from '../simulation/types';

// Pure Web Audio procedural synthesizer (lives strictly in src/render/, zero asset files).
export class SoundSystem {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  private lastVfxSeq = 0;
  private lastMuzzleTimer = 0;
  private lastAuxMuzzleTimer = 0;
  private lastBoosting = false;
  private lastBoltCount = 0;
  private lastLevelUpOpen = false;
  private lastPhase: GamePhase = 'menu';
  private xpStreak = 0;
  private lastXpTimeMs = 0;
  private readonly lastPlayedMs = new Map<string, number>();

  private readonly onUnlockBound: () => void;

  constructor() {
    this.onUnlockBound = () => this.unlock();
    window.addEventListener('pointerdown', this.onUnlockBound, { passive: true });
    window.addEventListener('keydown', this.onUnlockBound, { passive: true });
  }

  public unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtor) {
      return;
    }
    const ctx = new AudioCtor();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 18;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.14;

    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.28;
    master.connect(compressor);
    compressor.connect(ctx.destination);

    // Pre-build 0.5s white noise buffer reused for gunfire, crashes, wood, thunder
    const sampleCount = Math.floor(ctx.sampleRate * 0.5);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }

    this.ctx = ctx;
    this.masterGain = master;
    this.noiseBuffer = buffer;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : 0.28,
        this.ctx.currentTime,
        0.02,
      );
    }
  }

  public toggleMuted(): boolean {
    this.setMuted(!this.muted);
    return !this.muted;
  }

  private canPlay(key: string, minIntervalMs: number): boolean {
    if (this.muted || !this.ctx || !this.masterGain || this.ctx.state !== 'running') {
      return false;
    }
    const now = performance.now();
    const prev = this.lastPlayedMs.get(key) ?? 0;
    if (now - prev < minIntervalMs) {
      return false;
    }
    this.lastPlayedMs.set(key, now);
    return true;
  }

  public playUiClick(): void {
    if (!this.canPlay('ui', 40)) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(280, t + 0.05);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    osc.connect(g);
    g.connect(this.masterGain!);
    osc.start(t);
    osc.stop(t + 0.06);
  }

  public playShoot(level = 1): void {
    if (!this.canPlay('shoot', 55) || !this.noiseBuffer) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;

    // Punchy bandpass noise snap
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1150 + level * 140, t);
    filter.Q.value = 1.4;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.24, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
    src.connect(filter);
    filter.connect(ng);
    ng.connect(this.masterGain!);
    src.start(t);
    src.stop(t + 0.07);

    // Low-mid thump
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(175 + level * 12, t);
    osc.frequency.exponentialRampToValueAtTime(58, t + 0.075);
    og.gain.setValueAtTime(0.26, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    osc.connect(og);
    og.connect(this.masterGain!);
    osc.start(t);
    osc.stop(t + 0.085);
  }

  public playHit(): void {
    if (!this.canPlay('hit', 45)) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240 + Math.random() * 50, t);
    osc.frequency.exponentialRampToValueAtTime(95, t + 0.045);
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    osc.connect(g);
    g.connect(this.masterGain!);
    osc.start(t);
    osc.stop(t + 0.055);
  }

  public playKill(heavy: boolean): void {
    if (!this.canPlay('kill', 55)) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(heavy ? 180 : 290, t);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 48 : 80, t + (heavy ? 0.16 : 0.1));
    g.gain.setValueAtTime(heavy ? 0.34 : 0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (heavy ? 0.17 : 0.11));
    osc.connect(g);
    g.connect(this.masterGain!);
    osc.start(t);
    osc.stop(t + (heavy ? 0.18 : 0.12));
  }

  public playRam(): void {
    if (!this.canPlay('ram', 90) || !this.noiseBuffer) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, t);
    filter.frequency.exponentialRampToValueAtTime(220, t + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain!);
    src.start(t);
    src.stop(t + 0.16);
  }

  public playSlam(): void {
    if (!this.canPlay('slam', 120) || !this.noiseBuffer) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.35);
    og.gain.setValueAtTime(0.45, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    osc.connect(og);
    og.connect(this.masterGain!);
    osc.start(t);
    osc.stop(t + 0.4);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(420, t);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.28, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    src.connect(f);
    f.connect(ng);
    ng.connect(this.masterGain!);
    src.start(t);
    src.stop(t + 0.34);
  }

  public playXp(): void {
    if (!this.canPlay('xp', 55)) return;
    const now = performance.now();
    this.xpStreak = now - this.lastXpTimeMs < 550 ? Math.min(8, this.xpStreak + 1) : 0;
    this.lastXpTimeMs = now;

    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    const baseFreq = 640 + this.xpStreak * 65;
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.28, t + 0.08);
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(g);
    g.connect(this.masterGain!);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  public playHeal(): void {
    if (!this.canPlay('heal', 120)) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    for (let i = 0; i < notes.length; i += 1) {
      const start = t + i * 0.065;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(notes[i], start);
      g.gain.setValueAtTime(0.2, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.3);
    }
  }

  public playTreeBreak(): void {
    if (!this.canPlay('tree', 90) || !this.noiseBuffer) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(520, t);
    f.Q.value = 1.8;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.32, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    src.connect(f);
    f.connect(ng);
    ng.connect(this.masterGain!);
    src.start(t);
    src.stop(t + 0.22);

    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.16);
    og.gain.setValueAtTime(0.16, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(og);
    og.connect(this.masterGain!);
    osc.start(t);
    osc.stop(t + 0.19);
  }

  public playLightning(): void {
    if (!this.canPlay('zap', 95) || !this.noiseBuffer) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;

    // Electric chirp snap
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1450, t);
    osc.frequency.exponentialRampToValueAtTime(220, t + 0.11);
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(g);
    g.connect(this.masterGain!);
    osc.start(t);
    osc.stop(t + 0.13);

    // Crisp high-frequency electric crackle noise
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2400, t);
    bp.Q.value = 1.6;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.22, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain!);
    src.start(t);
    src.stop(t + 0.14);

    // Brief low thunder punch
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(135, t);
    sub.frequency.exponentialRampToValueAtTime(46, t + 0.16);
    sg.gain.setValueAtTime(0.2, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
    sub.connect(sg);
    sg.connect(this.masterGain!);
    sub.start(t);
    sub.stop(t + 0.18);
  }

  public playExplosion(): void {
    if (!this.canPlay('boom', 110) || !this.noiseBuffer) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(750, t);
    lp.frequency.exponentialRampToValueAtTime(120, t + 0.3);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.36, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    src.connect(lp);
    lp.connect(ng);
    ng.connect(this.masterGain!);
    src.start(t);
    src.stop(t + 0.34);
  }

  public playShockwave(): void {
    if (!this.canPlay('wave', 140)) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, t);
    osc.frequency.exponentialRampToValueAtTime(72, t + 0.28);
    g.gain.setValueAtTime(0.26, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(g);
    g.connect(this.masterGain!);
    osc.start(t);
    osc.stop(t + 0.32);
  }

  public playRevive(): void {
    if (!this.canPlay('revive', 250)) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880];
    for (let i = 0; i < notes.length; i += 1) {
      const s = t + i * 0.055;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(notes[i], s);
      g.gain.setValueAtTime(0.22, s);
      g.gain.exponentialRampToValueAtTime(0.001, s + 0.38);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(s);
      osc.stop(s + 0.4);
    }
  }

  public playBoost(): void {
    if (!this.canPlay('boost', 250)) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(95, t);
    osc.frequency.exponentialRampToValueAtTime(280, t + 0.24);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(750, t);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(f);
    f.connect(g);
    g.connect(this.masterGain!);
    osc.start(t);
    osc.stop(t + 0.3);
  }

  public playLevelUp(): void {
    if (!this.canPlay('lvl', 200)) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    // Nusantara slendro-inspired rising pentatonic chime
    const notes = [392.0, 440.0, 523.25, 659.25, 783.99];
    for (let i = 0; i < notes.length; i += 1) {
      const start = t + i * 0.06;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(notes[i], start);
      g.gain.setValueAtTime(0.22, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.34);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.36);
    }
  }

  public playVictory(): void {
    if (!this.canPlay('win', 500)) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const notes = [392.0, 523.25, 659.25, 783.99, 1046.5];
    for (let i = 0; i < notes.length; i += 1) {
      const start = t + i * 0.1;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(notes[i], start);
      g.gain.setValueAtTime(0.24, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.58);
    }
  }

  public playDefeat(): void {
    if (!this.canPlay('lose', 500)) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const notes = [220.0, 196.0, 146.83];
    for (let i = 0; i < notes.length; i += 1) {
      const start = t + i * 0.18;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(520, start);
      osc.frequency.setValueAtTime(notes[i], start);
      g.gain.setValueAtTime(0.2, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
      osc.connect(f);
      f.connect(g);
      g.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.48);
    }
  }

  public updateFromState(
    state: Readonly<SimulationState>,
    focusVehicleId?: string | null,
  ): void {
    // Handle VFX ring-buffer events
    if (state.vfxSeq < this.lastVfxSeq) {
      this.lastVfxSeq = state.vfxSeq;
    } else if (state.vfxSeq > this.lastVfxSeq) {
      const pool = state.vfxEvents;
      const len = pool.length;
      const start = Math.max(this.lastVfxSeq + 1, state.vfxSeq - len + 1);
      for (let seq = start; seq <= state.vfxSeq; seq += 1) {
        const ev = pool[(seq - 1) & (len - 1)];
        if (ev.seq !== seq) continue;
        if (ev.kind === 'hit') this.playHit();
        else if (ev.kind === 'kill') this.playKill(ev.scale >= 1.4);
        else if (ev.kind === 'ram') this.playRam();
        else if (ev.kind === 'slam') this.playSlam();
        else if (ev.kind === 'xp') this.playXp();
        else if (ev.kind === 'heal') this.playHeal();
        else if (ev.kind === 'tree_break') this.playTreeBreak();
        else if (ev.kind === 'explosion') this.playExplosion();
        else if (ev.kind === 'shockwave') this.playShockwave();
        else if (ev.kind === 'revive') this.playRevive();
      }
      this.lastVfxSeq = state.vfxSeq;
    }

    const primary =
      (focusVehicleId
        ? state.vehicles.find((v) => v.id === focusVehicleId)
        : undefined) ?? state.vehicles[0];
    if (primary) {
      if (primary.muzzleFlashTimer > this.lastMuzzleTimer && primary.muzzleFlashTimer > 0) {
        this.playShoot(primary.weaponLevel);
      }
      this.lastMuzzleTimer = primary.muzzleFlashTimer;

      if (
        primary.auxTurretFlashTimer > this.lastAuxMuzzleTimer &&
        primary.auxTurretFlashTimer > 0
      ) {
        this.playShoot(Math.max(1, primary.weaponLevel - 1));
      }
      this.lastAuxMuzzleTimer = primary.auxTurretFlashTimer;

      if (primary.isBoosting && !this.lastBoosting) {
        this.playBoost();
      }
      this.lastBoosting = primary.isBoosting;
    }

    let boltCount = 0;
    const bolts = state.lightningBolts;
    for (let i = 0; i < bolts.length; i += 1) {
      if (bolts[i].active) boltCount += 1;
    }
    if (boltCount > this.lastBoltCount) {
      this.playLightning();
    }
    this.lastBoltCount = boltCount;

    const lvlOpen = state.phase === 'playing' && state.isPausedForLevelUp;
    if (lvlOpen && !this.lastLevelUpOpen) {
      this.playLevelUp();
    }
    this.lastLevelUpOpen = lvlOpen;

    if (state.phase !== this.lastPhase) {
      if (state.phase === 'victory') {
        this.playVictory();
      } else if (state.phase === 'defeat') {
        this.playDefeat();
      }
      this.lastPhase = state.phase;
    }
  }

  public dispose(): void {
    window.removeEventListener('pointerdown', this.onUnlockBound);
    window.removeEventListener('keydown', this.onUnlockBound);
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
