'use client';

type BgmType = 'lobby' | 'quiz' | null;
type SfxType =
  | 'playerJoin'
  | 'countdownBeep'
  | 'optionClick'
  | 'correctFanfare'
  | 'wrongBuzzer'
  | 'podiumFanfare';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private volume = 0.5;
  private currentBgm: BgmType = null;
  private bgmTimer: ReturnType<typeof setInterval> | null = null;
  private step = 0;
  private fastMode = false;
  private customAudio: HTMLAudioElement | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public resume(): void {
    this.ensureContext();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
    if (this.customAudio) {
      this.customAudio.muted = muted;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
    if (this.customAudio) {
      this.customAudio.volume = this.volume;
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainVal = 0.2,
    delay = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(gainVal, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playDrum(kind: 'kick' | 'hihat'): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    if (kind === 'kick') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(45, now + 0.12);
      g.gain.setValueAtTime(0.35, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.15);
    } else {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(900, now);
      g.gain.setValueAtTime(0.04, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.05);
    }
  }

  public startBgm(type: Exclude<BgmType, null>, fast = false): void {
    if (this.currentBgm === type && this.fastMode === fast) return;
    this.stopBgm();
    this.currentBgm = type;
    this.fastMode = fast;
    this.step = 0;

    // If NEXT_PUBLIC_CUSTOM_AUDIO=true is set and public/audio/{type}.mp3 exists, play it;
    // otherwise use the built-in Web Audio API sequencer with zero 404 requests.
    if (typeof window !== 'undefined' && process.env.NEXT_PUBLIC_CUSTOM_AUDIO === 'true') {
      const audio = new Audio(`/audio/${type}.mp3`);
      audio.loop = true;
      audio.volume = this.volume;
      audio.muted = this.muted;
      audio
        .play()
        .then(() => {
          this.customAudio = audio;
        })
        .catch(() => {
          this.startSequencer(type, fast);
        });
      return;
    }

    this.startSequencer(type, fast);
  }

  private startSequencer(type: Exclude<BgmType, null>, fast: boolean): void {
    if (this.bgmTimer) clearInterval(this.bgmTimer);
    const intervalMs = type === 'lobby' ? 230 : fast ? 200 : 250; // 1.25x faster when fast=true

    const lobbyBass = [130.81, 0, 164.81, 0, 196.0, 0, 164.81, 146.83];
    const lobbyLead = [523.25, 659.25, 783.99, 659.25, 587.33, 659.25, 523.25, 392.0];

    this.bgmTimer = setInterval(() => {
      if (this.muted || this.currentBgm !== type) return;
      const idx = this.step % 8;

      if (type === 'lobby') {
        if (idx % 2 === 0) this.playDrum('kick');
        else this.playDrum('hihat');

        const bass = lobbyBass[idx];
        if (bass > 0) this.playTone(bass, 0.18, 'triangle', 0.16);

        const lead = lobbyLead[idx];
        if (lead > 0) this.playTone(lead, 0.14, 'sine', 0.08);
      } else {
        // Quiz tick-tock tension rhythm
        const tickFreq = idx % 2 === 0 ? 880 : 660;
        this.playTone(tickFreq, 0.06, 'triangle', 0.12);
        if (idx % 4 === 0) this.playDrum('kick');
      }

      this.step += 1;
    }, intervalMs);
  }

  public stopBgm(): void {
    this.currentBgm = null;
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (this.customAudio) {
      this.customAudio.pause();
      this.customAudio = null;
    }
  }

  public playSfx(sfx: SfxType): void {
    if (this.muted) return;
    switch (sfx) {
      case 'playerJoin':
        this.playTone(523.25, 0.09, 'sine', 0.18, 0);
        this.playTone(659.25, 0.12, 'sine', 0.18, 0.07);
        break;
      case 'countdownBeep':
        this.playTone(880, 0.12, 'sine', 0.22, 0);
        break;
      case 'optionClick':
        this.playTone(440, 0.06, 'triangle', 0.18, 0);
        break;
      case 'correctFanfare':
        this.playTone(523.25, 0.12, 'triangle', 0.22, 0);
        this.playTone(659.25, 0.12, 'triangle', 0.22, 0.1);
        this.playTone(783.99, 0.25, 'triangle', 0.25, 0.2);
        break;
      case 'wrongBuzzer':
        this.playTone(185, 0.18, 'sawtooth', 0.16, 0);
        this.playTone(155, 0.28, 'sawtooth', 0.16, 0.15);
        break;
      case 'podiumFanfare':
        this.playTone(523.25, 0.14, 'triangle', 0.24, 0);
        this.playTone(659.25, 0.14, 'triangle', 0.24, 0.12);
        this.playTone(783.99, 0.14, 'triangle', 0.24, 0.24);
        this.playTone(1046.5, 0.45, 'triangle', 0.28, 0.36);
        break;
    }
  }
}

export const soundEngine = new SoundEngine();
