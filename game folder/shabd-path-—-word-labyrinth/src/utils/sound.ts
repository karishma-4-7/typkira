// Studio Hybrid Web Audio Engine:
// - Real CC0 recorded Foley samples (zombie groans, footsteps, crossbow shots, wood splinters)
// - Seamless looping dual-track Battle/Action Background Music with intensity crossfading & pause ducking
// - Master DynamicsCompressor bus + procedural synth fallback while MP3 buffers decode

type MusicTrack = 'battle' | 'action';

const AUDIO_FILES = {
  bgm_battle: '/audio/bgm_battle.mp3',
  bgm_action: '/audio/bgm_action.mp3',
  bow_shot: '/audio/bow_shot.mp3',
  impact_hit: '/audio/impact_hit.mp3',
  step_dirt_1: '/audio/step_dirt_1.mp3',
  step_dirt_2: '/audio/step_dirt_2.mp3',
  step_wood: '/audio/step_wood.mp3',
  wood_hit: '/audio/wood_hit.mp3',
  wood_break_1: '/audio/wood_break_1.mp3',
  wood_break_2: '/audio/wood_break_2.mp3',
  zombie_groan_1: '/audio/zombie_groan_1.mp3',
  zombie_groan_2: '/audio/zombie_groan_2.mp3',
  zombie_groan_3: '/audio/zombie_groan_3.mp3',
  zombie_heavy: '/audio/zombie_heavy.mp3',
  zombie_die: '/audio/zombie_die.mp3',
} as const;

type AudioKey = keyof typeof AUDIO_FILES;

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;

  private buffers = new Map<AudioKey, AudioBuffer>();
  private loadingStarted = false;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private musicActive = false;
  private musicPaused = false;
  private desiredTrack: MusicTrack = 'battle';
  private activeMusicTrack: MusicTrack | null = null;
  private musicSource: AudioBufferSourceNode | null = null;
  private musicTrackGain: GainNode | null = null;

  private lastZombieStepAt = 0;
  private lastWoodStepAt = 0;
  private lastGrowlAt = 0;

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.9, this.ctx.currentTime, 0.03);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock() {
    this.ensureContext();
    this.preloadAll();
  }

  private ensureContext(): {
    ctx: AudioContext;
    sfxOut: AudioNode;
    musicOut: AudioNode;
  } | null {
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, ctx.currentTime);
      compressor.knee.setValueAtTime(16, ctx.currentTime);
      compressor.ratio.setValueAtTime(4, ctx.currentTime);
      compressor.attack.setValueAtTime(0.004, ctx.currentTime);
      compressor.release.setValueAtTime(0.18, ctx.currentTime);

      const master = ctx.createGain();
      master.gain.setValueAtTime(this.muted ? 0 : 0.9, ctx.currentTime);

      const sfxBus = ctx.createGain();
      sfxBus.gain.setValueAtTime(0.95, ctx.currentTime);

      const musicBus = ctx.createGain();
      musicBus.gain.setValueAtTime(this.musicPaused ? 0.08 : 0.28, ctx.currentTime);

      sfxBus.connect(compressor);
      musicBus.connect(compressor);
      compressor.connect(master);
      master.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = master;
      this.sfxBus = sfxBus;
      this.musicBus = musicBus;
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (!this.sfxBus || !this.musicBus) return null;
    return { ctx: this.ctx, sfxOut: this.sfxBus, musicOut: this.musicBus };
  }

  private getActiveSfxContext(): { ctx: AudioContext; out: AudioNode } | null {
    const nodes = this.ensureContext();
    if (!nodes || this.muted) return null;
    this.preloadAll();
    return { ctx: nodes.ctx, out: nodes.sfxOut };
  }

  private preloadAll() {
    if (this.loadingStarted || !this.ctx) return;
    this.loadingStarted = true;
    const ctx = this.ctx;

    const entries = Object.entries(AUDIO_FILES) as Array<[AudioKey, string]>;
    entries.forEach(([key, url]) => {
      fetch(url)
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.arrayBuffer();
        })
        .then((buf) => ctx.decodeAudioData(buf))
        .then((decoded) => {
          this.buffers.set(key, decoded);
          // Start queued background music the moment the track finishes decoding
          if (
            this.musicActive &&
            ((this.desiredTrack === 'battle' && key === 'bgm_battle') ||
              (this.desiredTrack === 'action' && key === 'bgm_action'))
          ) {
            this.tryStartMusicLoop(this.desiredTrack);
          }
        })
        .catch(() => {
          // Non-fatal: procedural fallback handles missing/failed audio cleanly
        });
    });
  }

  private playSample(
    key: AudioKey,
    volume = 0.7,
    rateMin = 0.94,
    rateMax = 1.06
  ): boolean {
    const audio = this.getActiveSfxContext();
    if (!audio) return false;
    const buffer = this.buffers.get(key);
    if (!buffer) return false;

    const { ctx, out } = audio;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const rate = rateMin + Math.random() * (rateMax - rateMin);
    src.playbackRate.setValueAtTime(rate, ctx.currentTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime);

    src.connect(gain);
    gain.connect(out);
    src.start(ctx.currentTime);
    return true;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.8);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  // =========================================================================
  // BACKGROUND MUSIC CONTROLLER (Looping CC0 Score with Smooth Crossfade)
  // =========================================================================

  public startMusic(track: MusicTrack = 'battle') {
    this.musicActive = true;
    this.musicPaused = false;
    this.desiredTrack = track;

    const nodes = this.ensureContext();
    if (!nodes) return;
    this.preloadAll();

    if (nodes.musicOut instanceof GainNode) {
      nodes.musicOut.gain.setTargetAtTime(0.28, nodes.ctx.currentTime, 0.25);
    }

    this.tryStartMusicLoop(track);
  }

  public setMusicIntensity(intense: boolean) {
    const target: MusicTrack = intense ? 'action' : 'battle';
    if (this.desiredTrack === target && this.activeMusicTrack === target) return;
    this.desiredTrack = target;
    if (this.musicActive) {
      this.tryStartMusicLoop(target);
    }
  }

  public setMusicPaused(paused: boolean) {
    this.musicPaused = paused;
    if (this.musicBus && this.ctx) {
      this.musicBus.gain.setTargetAtTime(paused ? 0.08 : 0.28, this.ctx.currentTime, 0.2);
    }
  }

  public stopMusic() {
    this.musicActive = false;
    this.activeMusicTrack = null;
    this.fadeOutCurrentMusic(0.25);
  }

  private fadeOutCurrentMusic(fadeSec = 0.45) {
    if (!this.ctx) return;
    const oldSrc = this.musicSource;
    const oldGain = this.musicTrackGain;
    this.musicSource = null;
    this.musicTrackGain = null;

    if (oldSrc && oldGain) {
      const now = this.ctx.currentTime;
      oldGain.gain.cancelScheduledValues(now);
      oldGain.gain.setValueAtTime(oldGain.gain.value, now);
      oldGain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
      try {
        oldSrc.stop(now + fadeSec + 0.05);
      } catch {
        // Ignore already stopped source
      }
    }
  }

  private tryStartMusicLoop(track: MusicTrack) {
    if (!this.musicActive) return;
    const nodes = this.ensureContext();
    if (!nodes) return;

    const key: AudioKey = track === 'action' ? 'bgm_action' : 'bgm_battle';
    const buf = this.buffers.get(key) || this.buffers.get('bgm_battle');
    if (!buf) return;

    // Avoid restarting identical running track
    const resolvedTrack: MusicTrack = this.buffers.get(key) ? track : 'battle';
    if (this.activeMusicTrack === resolvedTrack && this.musicSource) return;

    this.fadeOutCurrentMusic(0.5);

    const { ctx, musicOut } = nodes;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const tGain = ctx.createGain();
    tGain.gain.setValueAtTime(0.001, now);
    tGain.gain.linearRampToValueAtTime(1.0, now + 0.65);

    src.connect(tGain);
    tGain.connect(musicOut);
    src.start(now);

    this.musicSource = src;
    this.musicTrackGain = tGain;
    this.activeMusicTrack = resolvedTrack;
  }

  // =========================================================================
  // GAMEPLAY FOLEY & SFX
  // =========================================================================

  /** Crisp repeating crossbow shot + subtle punch */
  public playLaserBolt() {
    if (this.playSample('bow_shot', 0.62, 0.93, 1.09)) {
      return;
    }
    const audio = this.getActiveSfxContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const woodOsc = ctx.createOscillator();
    const woodGain = ctx.createGain();
    woodOsc.type = 'triangle';
    woodOsc.frequency.setValueAtTime(380, now);
    woodOsc.frequency.exponentialRampToValueAtTime(110, now + 0.075);
    woodGain.gain.setValueAtTime(0.28, now);
    woodGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    woodOsc.connect(woodGain);
    woodGain.connect(out);
    woodOsc.start(now);
    woodOsc.stop(now + 0.09);
  }

  /** Road treasure chest hit or opened reward chime */
  public playRewardHit(completed = false) {
    this.playSample('impact_hit', completed ? 0.55 : 0.42, 1.02, 1.14);

    const audio = this.getActiveSfxContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const freqs = completed ? [659.25, 880, 1174.66] : [740];
    freqs.forEach((f, idx) => {
      const t = now + idx * 0.06;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(completed ? 0.24 : 0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (completed ? 0.28 : 0.1));
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + (completed ? 0.3 : 0.12));
    });
  }

  /** Crisp target lock notch */
  public playTargetLock() {
    const audio = this.getActiveSfxContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(560, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.045);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  /** Dull wooden tap on mistyped key */
  public playMismatchKey() {
    const audio = this.getActiveSfxContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(155, now);
    osc.frequency.exponentialRampToValueAtTime(82, now + 0.075);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  /** Real dirt & gravel footsteps as zombies march along roads */
  public playZombieFootstep(heavy = false) {
    const nowMs = performance.now();
    if (nowMs - this.lastZombieStepAt < 230) return;
    this.lastZombieStepAt = nowMs;

    const key: AudioKey = Math.random() < 0.5 ? 'step_dirt_1' : 'step_dirt_2';
    if (
      this.playSample(
        key,
        heavy ? 0.32 : 0.2,
        heavy ? 0.78 : 0.9,
        heavy ? 0.92 : 1.08
      )
    ) {
      return;
    }

    const audio = this.getActiveSfxContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const crunch = ctx.createBufferSource();
    crunch.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(heavy ? 650 : 950, now);
    const cGain = ctx.createGain();
    cGain.gain.setValueAtTime(heavy ? 0.1 : 0.07, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    crunch.connect(bp);
    bp.connect(cGain);
    cGain.connect(out);
    crunch.start(now);
    crunch.stop(now + 0.065);
  }

  /** Real wooden bridge deck footsteps as the Ranger glides between lanes */
  public playWoodFootstep() {
    const nowMs = performance.now();
    if (nowMs - this.lastWoodStepAt < 185) return;
    this.lastWoodStepAt = nowMs;

    if (this.playSample('step_wood', 0.28, 0.92, 1.1)) {
      return;
    }

    const audio = this.getActiveSfxContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(185, now);
    osc.frequency.exponentialRampToValueAtTime(88, now + 0.05);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  /** Real recorded undead zombie groans, snarls & heavy brute roars */
  public playZombieGrowl(heavy = false, force = false) {
    const nowMs = performance.now();
    if (!force && nowMs - this.lastGrowlAt < 900) return;
    this.lastGrowlAt = nowMs;

    const lightPool: AudioKey[] = ['zombie_groan_1', 'zombie_groan_2', 'zombie_groan_3'];
    const key: AudioKey = heavy
      ? 'zombie_heavy'
      : lightPool[Math.floor(Math.random() * lightPool.length)];

    if (
      this.playSample(
        key,
        heavy ? 0.62 : 0.48,
        heavy ? 0.86 : 0.92,
        heavy ? 0.98 : 1.08
      )
    ) {
      return;
    }

    const audio = this.getActiveSfxContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filt = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(heavy ? 76 : 102, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.4);
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(900, now);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc.connect(filt);
    filt.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.44);
  }

  /** Real zombie death groan + crisp confirm chime */
  public playZombieDefeated() {
    this.playSample('zombie_die', 0.56, 0.92, 1.08);
    this.playSample('impact_hit', 0.35, 0.96, 1.08);

    const audio = this.getActiveSfxContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const pop = ctx.createOscillator();
    const popGain = ctx.createGain();
    pop.type = 'triangle';
    pop.frequency.setValueAtTime(520, now + 0.03);
    pop.frequency.exponentialRampToValueAtTime(740, now + 0.14);
    popGain.gain.setValueAtTime(0.16, now + 0.03);
    popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    pop.connect(popGain);
    popGain.connect(out);
    pop.start(now + 0.03);
    pop.stop(now + 0.17);
  }

  /** Real heavy wood bash & splintering timber when zombies attack the fence */
  public playBarricadeHit() {
    const breakKeys: AudioKey[] = ['wood_break_1', 'wood_break_2', 'wood_hit'];
    const picked = breakKeys[Math.floor(Math.random() * breakKeys.length)];
    const playedBreak = this.playSample(picked, 0.72, 0.9, 1.08);
    const playedHit = this.playSample('wood_hit', 0.42, 0.84, 0.96);

    if (Math.random() < 0.6) {
      this.playZombieGrowl(true, false);
    }
    if (playedBreak || playedHit) return;

    const audio = this.getActiveSfxContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const thump = ctx.createOscillator();
    const tGain = ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(140, now);
    thump.frequency.exponentialRampToValueAtTime(44, now + 0.2);
    tGain.gain.setValueAtTime(0.36, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    thump.connect(tGain);
    tGain.connect(out);
    thump.start(now);
    thump.stop(now + 0.23);
  }

  /** Dramatic multi-plank wooden gate shatter when a lane barricade breaks open */
  public playWoodShatter() {
    this.playSample('wood_break_1', 0.92, 0.85, 0.96);
    this.playSample('wood_break_2', 0.85, 0.88, 1.02);
    this.playSample('zombie_heavy', 0.68, 0.88, 0.98);

    const audio = this.getActiveSfxContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1100, now);
    lp.frequency.exponentialRampToValueAtTime(180, now + 0.35);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    noise.connect(lp);
    lp.connect(g);
    g.connect(out);
    noise.start(now);
    noise.stop(now + 0.4);
  }

  /** Scary lunge & strike sound when a breached zombie catches the Ranger */
  public playSurvivorAttacked() {
    this.playSample('zombie_heavy', 0.88, 0.86, 0.95);
    this.playSample('impact_hit', 0.8, 0.72, 0.85);

    const audio = this.getActiveSfxContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.32);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  /** Ascending golden star reveal chimes (1..3 stars) */
  public playStarEarned(starCount: 1 | 2 | 3) {
    const audio = this.getActiveSfxContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const freqs = [587.33, 783.99, 1046.5].slice(0, starCount);
    freqs.forEach((f, idx) => {
      const t = ctx.currentTime + 0.16 + idx * 0.14;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.24, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  }

  public playWaveClear() {
    const audio = this.getActiveSfxContext();
    if (!audio) return;
    const { ctx, out } = audio;

    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const now = ctx.currentTime + idx * 0.08;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.36);
    });
  }

  public playGameOver() {
    const audio = this.getActiveSfxContext();
    if (!audio) return;
    const { ctx, out } = audio;

    this.playZombieGrowl(true, true);
    const notes = [246.94, 196.0, 146.83];
    notes.forEach((freq, idx) => {
      const now = ctx.currentTime + idx * 0.18;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.26, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.4);
    });
  }

  /** Crystalline ice chime when Lane Freeze or All Freeze activates */
  public playFreezeChime(isAllFreeze = false) {
    const audio = this.getActiveSfxContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const freqs = isAllFreeze ? [987.77, 1318.51, 1567.98, 1975.53] : [880, 1174.66, 1480];
    freqs.forEach((f, idx) => {
      const t = ctx.currentTime + idx * 0.045;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.18, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  /** Heavy hammer & timber restoration chime when Door Heal rebuilds barricades */
  public playDoorRepair() {
    this.playSample('wood_hit', 0.55, 1.04, 1.15);
    const audio = this.getActiveSfxContext();
    if (!audio) return;
    const { ctx, out } = audio;
    [392.0, 523.25, 659.25].forEach((f, idx) => {
      const t = ctx.currentTime + idx * 0.06;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.2, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  /** Deep tactical shockwave boom when All-Clear Bomb eliminates all zombies */
  public playMegaClearBoom() {
    this.playSample('impact_hit', 0.9, 0.72, 0.84);
    const audio = this.getActiveSfxContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(155, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.48);
    subGain.gain.setValueAtTime(0.42, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    sub.connect(subGain);
    subGain.connect(out);
    sub.start(now);
    sub.stop(now + 0.54);

    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1600, now);
    lp.frequency.exponentialRampToValueAtTime(140, now + 0.45);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.36, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    noise.connect(lp);
    lp.connect(nGain);
    nGain.connect(out);
    noise.start(now);
    noise.stop(now + 0.48);
  }
}

export const soundEngine = new SoundEngine();
