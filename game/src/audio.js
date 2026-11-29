// Small WebAudio sounds, synthesized on the spot: no audio files, no network.
// The context is created lazily on the first user gesture (browsers block
// audio before that) and every call is guarded, so a missing or denied
// context never breaks the game. Shot mode never gestures, so it stays silent.

export function createAudio() {
  let context = null;
  let muted = false;
  let noiseBuffer = null;

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
      const length = Math.floor(context.sampleRate * 0.25);
      noiseBuffer = context.createBuffer(1, length, context.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      }
    } catch {
      context = null;
    }
    return context;
  }

  /** Call from any user gesture so later sounds are allowed to play. */
  function unlock() {
    const ctx = ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone(freq, dur, type, gainValue, slideTo) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
      gain.gain.setValueAtTime(gainValue, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch {
      // Sound is garnish: never let it break the game.
    }
  }

  function noise(dur, gainValue, cutoff) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx || !noiseBuffer) return;
    try {
      const source = ctx.createBufferSource();
      source.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = cutoff;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(gainValue, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start();
      source.stop(ctx.currentTime + dur);
    } catch {
      // Sound is garnish: never let it break the game.
    }
  }

  return {
    unlock,
    /** A soft thud when something lands hard. `hard` is 0..1. */
    thud(hard) {
      noise(0.12, 0.1 + 0.25 * Math.min(1, hard), 420);
    },
    /** A pop when a piece spawns. */
    pop() {
      tone(520, 0.09, 'sine', 0.12, 760);
    },
    /** A deep boom when a bomb goes off. */
    boom() {
      noise(0.5, 0.5, 240);
      tone(90, 0.45, 'sine', 0.3, 38);
    },
    /** A bright chime when points score. */
    chime() {
      tone(880, 0.16, 'sine', 0.14);
      tone(1318, 0.22, 'sine', 0.1);
    },
    /** A springy boing when a pad launches a body. */
    boing() {
      tone(180, 0.22, 'square', 0.07, 620);
    },
    /** A short click for toolbar and pin actions. */
    click() {
      tone(660, 0.05, 'square', 0.06);
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
  };
}
