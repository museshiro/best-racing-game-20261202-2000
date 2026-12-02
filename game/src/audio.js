// Synthesised sound: no audio files, everything is WebAudio oscillators and noise.
// Engine hum follows speed, skid is filtered noise, boost is a rising whoosh,
// laps chime and the finish plays a short fanfare. M toggles mute.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let noiseBuf = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      engineOsc2 = ctx.createOscillator();
      engineOsc2.type = 'square';
      engineOsc2.frequency.value = 28;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineOsc.connect(filter);
      engineOsc2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      engineOsc2.start();
      started = true;
      return true;
    } catch {
      return false;
    }
  }

  /** Call from a user gesture (Enter / click) so the browser allows audio. */
  function unlock() {
    if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function blip(freq, dur, type, vol, when = 0) {
    if (!ctx || muted) return;
    try {
      const t = ctx.currentTime + when;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch { /* sound is decoration; never break the game */ }
  }

  function noiseBurst(dur, vol, filterFreq, sweepTo = null) {
    if (!ctx || muted || !noiseBuf) return;
    try {
      const t = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(filterFreq, t);
      if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
      filter.Q.value = 1.1;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(t);
      src.stop(t + dur + 0.02);
    } catch { /* decoration only */ }
  }

  return {
    unlock,
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = muted ? 0 : 0.05;
      return muted;
    },
    /** Engine pitch and volume follow the player's speed (0..1). */
    setEngine(speedRatio, racing) {
      if (!ctx || muted || !engineGain) return;
      try {
        const f = 52 + speedRatio * 165;
        engineOsc.frequency.setTargetAtTime(f, ctx.currentTime, 0.06);
        engineOsc2.frequency.setTargetAtTime(f / 2, ctx.currentTime, 0.06);
        engineGain.gain.setTargetAtTime(racing ? 0.045 + speedRatio * 0.05 : 0.02, ctx.currentTime, 0.1);
      } catch { /* decoration only */ }
    },
    skid() { noiseBurst(0.28, 0.12, 1400, 700); },
    boost() { noiseBurst(0.7, 0.22, 500, 3200); blip(220, 0.5, 'sine', 0.1); },
    bump() { noiseBurst(0.12, 0.2, 300); blip(90, 0.12, 'triangle', 0.18); },
    chime() { blip(880, 0.35, 'sine', 0.16); blip(1318, 0.5, 'sine', 0.12, 0.09); },
    countBeep(final) { blip(final ? 1320 : 660, final ? 0.5 : 0.18, 'square', 0.12); },
    fanfare() {
      // Short original fanfare: C E G C' in a rising line.
      [523, 659, 784, 1046].forEach((f, i) => blip(f, 0.5, 'triangle', 0.16, i * 0.13));
      blip(1318, 0.9, 'triangle', 0.12, 0.55);
    },
    /** Silence the engine (title screen, pause) without killing the context. */
    idleEngine() {
      if (engineGain && ctx) {
        try { engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.08); } catch { /* ignore */ }
      }
    },
  };
}
