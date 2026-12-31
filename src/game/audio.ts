// 100% procedural Web Audio API sound engine for Indian trucks

class TruckAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private rumbleLfo: OscillatorNode | null = null;
  private rumbleGain: GainNode | null = null;

  private hornGain: GainNode | null = null;
  private hornOscA: OscillatorNode | null = null;
  private hornOscB: OscillatorNode | null = null;
  private hornPatternTimer = 0;

  private reverseTimer = 0;
  private muted = false;
  private initialized = false;
  private running = false;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.45;
      this.masterGain.connect(this.ctx.destination);

      // Diesel engine continuous loop
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 180;
      this.engineFilter.Q.value = 2.4;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;

      this.engineOsc1 = this.ctx.createOscillator();
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc1.frequency.value = 44;

      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'triangle';
      this.engineOsc2.frequency.value = 88;

      this.rumbleLfo = this.ctx.createOscillator();
      this.rumbleLfo.type = 'sine';
      this.rumbleLfo.frequency.value = 11;
      this.rumbleGain = this.ctx.createGain();
      this.rumbleGain.gain.value = 6;
      this.rumbleLfo.connect(this.rumbleGain);
      this.rumbleGain.connect(this.engineOsc1.frequency);

      this.engineOsc1.connect(this.engineFilter);
      this.engineOsc2.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.masterGain);

      this.engineOsc1.start();
      this.engineOsc2.start();
      this.rumbleLfo.start();

      // Indian dual-tone air horn
      this.hornGain = this.ctx.createGain();
      this.hornGain.gain.value = 0;
      this.hornOscA = this.ctx.createOscillator();
      this.hornOscA.type = 'sawtooth';
      this.hornOscA.frequency.value = 392; // G4
      this.hornOscB = this.ctx.createOscillator();
      this.hornOscB.type = 'sawtooth';
      this.hornOscB.frequency.value = 493.88; // B4
      const hornFilter = this.ctx.createBiquadFilter();
      hornFilter.type = 'bandpass';
      hornFilter.frequency.value = 850;
      hornFilter.Q.value = 0.9;
      this.hornOscA.connect(hornFilter);
      this.hornOscB.connect(hornFilter);
      hornFilter.connect(this.hornGain);
      this.hornGain.connect(this.masterGain);
      this.hornOscA.start();
      this.hornOscB.start();

      this.initialized = true;
    } catch {
      // gracefully ignore audio initialization failure
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.45, this.ctx.currentTime, 0.04);
    }
  }

  public setActive(active: boolean): void {
    this.running = active;
    if (!active && this.engineGain && this.ctx) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    }
    if (!active && this.hornGain && this.ctx) {
      this.hornGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    }
  }

  public update(
    dt: number,
    rpmRatio: number,
    throttle: number,
    gear: number,
    hornActive: boolean,
    speedKmh: number
  ): void {
    if (!this.initialized || !this.ctx || !this.running) return;
    const now = this.ctx.currentTime;

    if (this.engineOsc1 && this.engineOsc2 && this.engineFilter && this.engineGain && this.rumbleLfo) {
      const baseFreq = 34 + rpmRatio * 68;
      this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.05);
      this.engineOsc2.frequency.setTargetAtTime(baseFreq * 2.02, now, 0.05);
      this.rumbleLfo.frequency.setTargetAtTime(9 + rpmRatio * 18, now, 0.06);
      this.engineFilter.frequency.setTargetAtTime(140 + rpmRatio * 420 + throttle * 200, now, 0.06);
      const vol = 0.08 + throttle * 0.14 + Math.min(1, speedKmh / 90) * 0.08;
      this.engineGain.gain.setTargetAtTime(vol, now, 0.05);
    }

    // Authentic Indian melodic air horn cadence
    if (this.hornGain && this.hornOscA && this.hornOscB) {
      if (hornActive) {
        this.hornPatternTimer += dt;
        const step = Math.floor(this.hornPatternTimer * 5.2) % 4;
        const notesA = [392, 440, 392, 523.25];
        const notesB = [493.88, 554.37, 493.88, 659.25];
        this.hornOscA.frequency.setTargetAtTime(notesA[step], now, 0.015);
        this.hornOscB.frequency.setTargetAtTime(notesB[step], now, 0.015);
        this.hornGain.gain.setTargetAtTime(0.32, now, 0.02);
      } else {
        this.hornPatternTimer = 0;
        this.hornGain.gain.setTargetAtTime(0, now, 0.03);
      }
    }

    // Reverse warning beep
    if (gear === -1 && speedKmh > 0.6) {
      this.reverseTimer -= dt;
      if (this.reverseTimer <= 0) {
        this.playBeep(1180, 0.14, 0.11);
        this.reverseTimer = 0.58;
      }
    } else {
      this.reverseTimer = 0.1;
    }
  }

  public playGearShift(): void {
    this.playBeep(165, 0.06, 0.09, 'triangle');
  }

  public playAirBrake(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.22);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1800;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
  }

  public playImpact(strength = 0.6): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.22);
    gain.gain.setValueAtTime(0.28 * Math.min(1, strength), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playSuccessChime(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      window.setTimeout(() => this.playBeep(n, 0.22, 0.14, 'triangle'), idx * 95);
    });
  }

  public playServiceChime(): void {
    this.playBeep(587.33, 0.1, 0.11, 'sine');
    window.setTimeout(() => this.playBeep(880, 0.16, 0.11, 'sine'), 85);
  }

  private playBeep(freq: number, dur: number, vol: number, type: OscillatorType = 'sine'): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  public dispose(): void {
    try {
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.initialized = false;
  }
}

export const truckAudio = new TruckAudioEngine();
