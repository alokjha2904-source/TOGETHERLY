export interface MusicTrack {
  id: string;
  title: string;
  subtitle: string;
  durationSec: number;
  bpm: number;
  chords: number[][];
}

export const ROMANTIC_TRACKS: MusicTrack[] = [
  {
    id: 'moonlight-piano',
    title: 'Moonlight Letters',
    subtitle: 'Soft Piano & Warm Pad',
    durationSec: 180,
    bpm: 64,
    chords: [
      [261.63, 329.63, 392.0, 493.88],
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 329.63],
      [196.0, 246.94, 293.66, 392.0],
    ],
  },
  {
    id: 'velvet-sunset',
    title: 'Velvet Pink Sunset',
    subtitle: 'Dreamy Lo-Fi Waltz',
    durationSec: 195,
    bpm: 72,
    chords: [
      [293.66, 349.23, 440.0, 523.25],
      [246.94, 293.66, 349.23, 440.0],
      [261.63, 329.63, 392.0, 493.88],
      [220.0, 277.18, 329.63, 440.0],
    ],
  },
  {
    id: 'midnight-promise',
    title: 'Across Every Mile',
    subtitle: 'Ambient Harp Reverie',
    durationSec: 210,
    bpm: 58,
    chords: [
      [246.94, 293.66, 369.99, 440.0],
      [196.0, 246.94, 293.66, 369.99],
      [220.0, 277.18, 329.63, 440.0],
      [164.81, 196.0, 246.94, 329.63],
    ],
  },
];

export type AmbienceSoundId = 'rain' | 'fireplace' | 'instrumental';

class RomanticAudioEngine {
  private ctx: AudioContext | null = null;
  private musicTimer: number | null = null;
  private musicGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private ambienceNodes: AudioNode[] = [];
  private ambienceTimers: number[] = [];
  private chordStep = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public playRomanticChime(kind: 'heart' | 'kiss' | 'hug' | 'love' | 'sparkles' | 'handhold'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const noteSets: Record<string, number[]> = {
      heart: [523.25, 659.25, 783.99],
      kiss: [587.33, 739.99, 880.0],
      hug: [392.0, 493.88, 587.33],
      love: [523.25, 659.25, 987.77],
      sparkles: [659.25, 783.99, 1046.5, 1318.5],
      handhold: [440.0, 554.37, 659.25, 880.0],
    };

    const notes = noteSets[kind] || noteSets.heart;
    const now = ctx.currentTime;

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.06, now + idx * 0.08 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 0.65);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.7);
    });
  }

  public startMusic(trackId: string, volume: number): void {
    this.stopMusic();
    const ctx = this.ensureContext();
    if (!ctx) return;

    const track = ROMANTIC_TRACKS.find((t) => t.id === trackId) || ROMANTIC_TRACKS[0];
    this.musicGain = ctx.createGain();
    this.musicGain.gain.setValueAtTime(Math.max(0.001, volume * 0.16), ctx.currentTime);
    this.musicGain.connect(ctx.destination);

    const playStep = () => {
      if (!this.ctx || !this.musicGain) return;
      const chord = track.chords[this.chordStep % track.chords.length];
      this.chordStep += 1;
      const beatSec = 60 / track.bpm;
      const now = this.ctx.currentTime;

      chord.forEach((freq, i) => {
        if (!this.ctx || !this.musicGain) return;
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        osc.type = i === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.22);
        env.gain.setValueAtTime(0.0001, now + i * 0.22);
        env.gain.exponentialRampToValueAtTime(i === 0 ? 0.28 : 0.18, now + i * 0.22 + 0.12);
        env.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.22 + beatSec * 3.4);
        osc.connect(env);
        env.connect(this.musicGain);
        osc.start(now + i * 0.22);
        osc.stop(now + i * 0.22 + beatSec * 3.5);
      });
    };

    playStep();
    this.musicTimer = window.setInterval(playStep, (60 / track.bpm) * 4000);
  }

  public setMusicVolume(volume: number): void {
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(Math.max(0.001, volume * 0.16), this.ctx.currentTime, 0.08);
    }
  }

  public stopMusic(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.musicGain) {
      try {
        this.musicGain.disconnect();
      } catch {
        // Ignore
      }
      this.musicGain = null;
    }
  }

  public startAmbience(kind: AmbienceSoundId, volume: number): void {
    this.stopAmbience();
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.ambienceGain = ctx.createGain();
    this.ambienceGain.gain.setValueAtTime(Math.max(0.001, volume * 0.22), ctx.currentTime);
    this.ambienceGain.connect(ctx.destination);

    if (kind === 'instrumental') {
      const chords = ROMANTIC_TRACKS[2].chords;
      let step = 0;
      const triggerPad = () => {
        if (!this.ctx || !this.ambienceGain) return;
        const chord = chords[step % chords.length];
        step += 1;
        const now = this.ctx.currentTime;
        chord.forEach((freq) => {
          if (!this.ctx || !this.ambienceGain) return;
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now);
          gain.gain.setValueAtTime(0.0001, now);
          gain.gain.exponentialRampToValueAtTime(0.14, now + 0.8);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 4.4);
          osc.connect(gain);
          gain.connect(this.ambienceGain);
          osc.start(now);
          osc.stop(now + 4.5);
        });
      };
      triggerPad();
      this.ambienceTimers.push(window.setInterval(triggerPad, 4000));
      return;
    }

    // Pink-ish noise buffer for rain or fireplace crackle
    const bufferSize = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      output[i] = (b0 + b1 + b2 + white * 0.1848) * 0.08;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    if (kind === 'rain') {
      filter.type = 'bandpass';
      filter.frequency.value = 1100;
      filter.Q.value = 0.65;
    } else {
      filter.type = 'lowpass';
      filter.frequency.value = 340;
      // Gentle hearth crackle pops
      const crackleTimer = window.setInterval(() => {
        if (!this.ctx || !this.ambienceGain) return;
        const now = this.ctx.currentTime;
        const popOsc = this.ctx.createOscillator();
        const popGain = this.ctx.createGain();
        popOsc.type = 'triangle';
        popOsc.frequency.setValueAtTime(220 + Math.random() * 900, now);
        popGain.gain.setValueAtTime(0.08 * Math.random(), now);
        popGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
        popOsc.connect(popGain);
        popGain.connect(this.ambienceGain);
        popOsc.start(now);
        popOsc.stop(now + 0.06);
      }, 380);
      this.ambienceTimers.push(crackleTimer);
    }

    noise.connect(filter);
    filter.connect(this.ambienceGain);
    noise.start();
    this.ambienceNodes.push(noise, filter);
  }

  public setAmbienceVolume(volume: number): void {
    if (this.ambienceGain && this.ctx) {
      this.ambienceGain.gain.setTargetAtTime(Math.max(0.001, volume * 0.22), this.ctx.currentTime, 0.08);
    }
  }

  public stopAmbience(): void {
    this.ambienceTimers.forEach((id) => clearInterval(id));
    this.ambienceTimers = [];
    this.ambienceNodes.forEach((node) => {
      try {
        if ('stop' in node && typeof (node as AudioBufferSourceNode).stop === 'function') {
          (node as AudioBufferSourceNode).stop();
        }
        node.disconnect();
      } catch {
        // Ignore
      }
    });
    this.ambienceNodes = [];
    if (this.ambienceGain) {
      try {
        this.ambienceGain.disconnect();
      } catch {
        // Ignore
      }
      this.ambienceGain = null;
    }
  }
}

export const romanticAudio = new RomanticAudioEngine();
