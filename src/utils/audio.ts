/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { SimulationMapId, WeatherType } from '../types/jetbot';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private motorOsc: OscillatorNode | null = null;
  private motorFilter: BiquadFilterNode | null = null;
  private motorGain: GainNode | null = null;
  private lidarOsc: OscillatorNode | null = null;
  private lidarGain: GainNode | null = null;
  private weatherSource: AudioBufferSourceNode | null = null;
  private weatherFilter: BiquadFilterNode | null = null;
  private weatherGain: GainNode | null = null;
  private activeWeather: WeatherType = 'clear';
  private activeMapId: SimulationMapId = 'original';
  private lastSlipTime = 0;
  public isMuted = false;

  private initContext() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public startMotorSound() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx) return;

    if (!this.motorOsc) {
      try {
        this.motorOsc = this.ctx.createOscillator();
        this.motorOsc.type = 'sawtooth';
        this.motorOsc.frequency.setValueAtTime(60, this.ctx.currentTime);

        this.motorGain = this.ctx.createGain();
        this.motorGain.gain.setValueAtTime(0.0, this.ctx.currentTime);

        this.motorFilter = this.ctx.createBiquadFilter();
        this.motorFilter.type = 'lowpass';
        const cutoff =
          this.activeMapId === 'ocean'
            ? 250
            : this.activeMapId === 'moon'
            ? 340
            : this.activeMapId === 'christmas_forest'
            ? 390
            : this.activeMapId === 'racetrack'
            ? 620
            : 480;
        this.motorFilter.frequency.setValueAtTime(cutoff, this.ctx.currentTime);

        this.motorOsc.connect(this.motorFilter);
        this.motorFilter.connect(this.motorGain);
        this.motorGain.connect(this.ctx.destination);

        this.motorOsc.start();
      } catch (e) {
        console.warn('Audio not allowed yet:', e);
      }
    }

    if (!this.lidarOsc) {
      try {
        this.lidarOsc = this.ctx.createOscillator();
        this.lidarOsc.type = 'sine';
        this.lidarOsc.frequency.setValueAtTime(140, this.ctx.currentTime);

        this.lidarGain = this.ctx.createGain();
        this.lidarGain.gain.setValueAtTime(0.015, this.ctx.currentTime);

        this.lidarOsc.connect(this.lidarGain);
        this.lidarGain.connect(this.ctx.destination);
        this.lidarOsc.start();
      } catch {
        // ignore audio init rejection before gesture
      }
    }
  }

  public updateMotorSound(rpm: number) {
    if (this.isMuted || !this.ctx || !this.motorOsc || !this.motorGain) return;
    const absRpm = Math.abs(rpm);
    const targetFreq = 70 + absRpm * 1.8;
    const targetGain = absRpm > 5 ? Math.min(0.08, (absRpm / 200) * 0.08) : 0;

    const t = this.ctx.currentTime;
    this.motorOsc.frequency.setTargetAtTime(targetFreq, t, 0.05);
    this.motorGain.gain.setTargetAtTime(targetGain, t, 0.05);
  }

  public setWeatherAmbience(weather: WeatherType) {
    this.activeWeather = weather;
    if (weather === 'clear') {
      if (this.weatherGain && this.ctx) {
        this.weatherGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25);
      }
      return;
    }

    this.initContext();
    if (!this.ctx) return;

    if (!this.weatherSource) {
      try {
        const bufferSize = this.ctx.sampleRate * 2;
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        let lastOut = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          data[i] = (lastOut + 0.06 * white) / 1.06;
          lastOut = data[i];
          data[i] *= 2.8;
        }

        this.weatherSource = this.ctx.createBufferSource();
        this.weatherSource.buffer = buffer;
        this.weatherSource.loop = true;

        this.weatherFilter = this.ctx.createBiquadFilter();
        this.weatherFilter.type = 'bandpass';
        this.weatherFilter.frequency.setValueAtTime(950, this.ctx.currentTime);
        this.weatherFilter.Q.setValueAtTime(0.7, this.ctx.currentTime);

        this.weatherGain = this.ctx.createGain();
        this.weatherGain.gain.setValueAtTime(0, this.ctx.currentTime);

        this.weatherSource.connect(this.weatherFilter);
        this.weatherFilter.connect(this.weatherGain);
        this.weatherGain.connect(this.ctx.destination);
        this.weatherSource.start();
      } catch {
        return;
      }
    }

    if (this.weatherFilter && this.weatherGain) {
      const t = this.ctx.currentTime;
      if (weather === 'rain') {
        this.weatherFilter.frequency.setTargetAtTime(1400, t, 0.2);
        this.weatherFilter.Q.setTargetAtTime(0.5, t, 0.2);
        this.weatherGain.gain.setTargetAtTime(this.isMuted ? 0 : 0.055, t, 0.25);
      } else if (weather === 'dense_fog') {
        this.weatherFilter.frequency.setTargetAtTime(240, t, 0.25);
        this.weatherFilter.Q.setTargetAtTime(1.1, t, 0.25);
        this.weatherGain.gain.setTargetAtTime(this.isMuted ? 0 : 0.025, t, 0.25);
      } else if (weather === 'snow') {
        this.weatherFilter.frequency.setTargetAtTime(620, t, 0.25);
        this.weatherFilter.Q.setTargetAtTime(1.6, t, 0.25);
        this.weatherGain.gain.setTargetAtTime(this.isMuted ? 0 : 0.032, t, 0.25);
      } else if (weather === 'cyclone') {
        this.weatherFilter.frequency.setTargetAtTime(520, t, 0.15);
        this.weatherFilter.Q.setTargetAtTime(2.4, t, 0.15);
        this.weatherGain.gain.setTargetAtTime(this.isMuted ? 0 : 0.072, t, 0.2);
      } else {
        this.weatherFilter.frequency.setTargetAtTime(420, t, 0.2);
        this.weatherFilter.Q.setTargetAtTime(1.4, t, 0.2);
        this.weatherGain.gain.setTargetAtTime(this.isMuted ? 0 : 0.042, t, 0.25);
      }
    }
  }

  public setMapAcoustics(mapId: SimulationMapId) {
    this.activeMapId = mapId;
    if (this.motorFilter && this.ctx) {
      const cutoff =
        mapId === 'ocean'
          ? 250
          : mapId === 'moon'
          ? 340
          : mapId === 'christmas_forest'
          ? 390
          : mapId === 'racetrack'
          ? 620
          : 480;
      this.motorFilter.frequency.setTargetAtTime(cutoff, this.ctx.currentTime, 0.12);
    }
  }

  public playThunderRumble() {
    if (this.isMuted || !this.ctx || this.ctx.state !== 'running') return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(64, t);
      osc.frequency.exponentialRampToValueAtTime(30, t + 0.9);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(120, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.085, t + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.95);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 1.0);
    } catch {
      // ignore
    }
  }

  public playTireSlip(slipPercent: number) {
    if (this.isMuted || !this.ctx || this.ctx.state !== 'running' || slipPercent < 38) return;
    const now = performance.now();
    if (now - this.lastSlipTime < 280) return;
    this.lastSlipTime = now;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(
        this.activeWeather === 'rain' ? 320 : this.activeWeather === 'snow' ? 170 : 210,
        t
      );
      osc.frequency.exponentialRampToValueAtTime(140, t + 0.08);
      const vol = Math.min(0.035, (slipPercent / 100) * 0.04);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.1);
    } catch {
      // ignore
    }
  }

  public playCollisionThud() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx) return;

    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = this.ctx.currentTime;
      osc.frequency.setValueAtTime(135, t);
      osc.frequency.exponentialRampToValueAtTime(38, t + 0.14);

      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(t + 0.17);
    } catch {
      // ignore audio context failures
    }
  }

  public playObstacleAlert() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx) return;

    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1320, this.ctx.currentTime + 0.08);

      gain.gain.setValueAtTime(0.12, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.15);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.16);
    } catch {
      // ignore audio context failures
    }
  }

  public playClick() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx) return;

    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(400, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(150, this.ctx.currentTime + 0.04);

      gain.gain.setValueAtTime(0.08, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.05);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.06);
    } catch {
      // ignore audio context failures
    }
  }

  public toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    if (this.ctx) {
      const t = this.ctx.currentTime;
      if (this.isMuted) {
        if (this.motorGain) this.motorGain.gain.setTargetAtTime(0, t, 0.01);
        if (this.lidarGain) this.lidarGain.gain.setTargetAtTime(0, t, 0.01);
        if (this.weatherGain) this.weatherGain.gain.setTargetAtTime(0, t, 0.05);
      } else {
        if (this.lidarGain) this.lidarGain.gain.setTargetAtTime(0.015, t, 0.01);
        if (this.activeWeather !== 'clear') {
          this.setWeatherAmbience(this.activeWeather);
        }
      }
    }
    return this.isMuted;
  }
}

export const soundEngine = new SoundEngine();
