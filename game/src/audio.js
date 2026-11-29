// Synthesised sounds for CRASHYARD, made with WebAudio alone: no audio
// files, no network, nothing to load. Each effect is a short voice built
// from one oscillator or one burst of filtered noise, shaped by an envelope
// and then forgotten.
let audioCtx = null;
let muted = false;

/** True when sound is off (the player can toggle it from the toolbar). */
export function isMuted() {
  return muted;
}

export function toggleMuted() {
  muted = !muted;
  return muted;
}

function ctx() {
  if (muted) return null;
  try {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AC();
    }
    if (audioCtx.state === 'suspended') void audioCtx.resume();
    return audioCtx;
  } catch {
    return null;
  }
}

/**
 * One oscillator voice: a tone of `freq` Hz for `seconds`, of `type`,
 * sliding down to `slideTo` when given, fading out under an envelope
 * that peaks at `peak` gain.
 */
function voice(freq, seconds, type, peak, slideTo) {
  const ac = ctx();
  if (!ac) return;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  const now = ac.currentTime;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
  gain.gain.setValueAtTime(peak, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
  osc.connect(gain);
  gain.connect(ac.destination);
  osc.start(now);
  osc.stop(now + seconds);
}

/**
 * One noise voice: `seconds` of white noise through a low-pass filter at
 * `cutoff` Hz, at `peak` gain, fading out over its length.
 */
function hiss(seconds, peak, cutoff) {
  const ac = ctx();
  if (!ac) return;
  const length = Math.max(1, Math.floor(ac.sampleRate * seconds));
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  }
  const source = ac.createBufferSource();
  source.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  const gain = ac.createGain();
  gain.gain.value = peak;
  source.connect(filter);
  filter.connect(gain);
  gain.connect(ac.destination);
  source.start();
}

/** A low thud for a hard impact; `strength` 0..1 scales it. */
export function playThud(strength) {
  const s = Math.min(1, strength);
  if (s < 0.25) return;
  hiss(0.12, 0.25 * s, 300);
  voice(90, 0.12, 'sine', 0.3 * s, 45);
}

/** The bomb's boom. */
export function playBoom() {
  hiss(0.5, 0.5, 500);
  voice(70, 0.45, 'sine', 0.5, 30);
}

/** A bright pop when a piece spawns. */
export function playPop() {
  voice(520, 0.07, 'triangle', 0.12, 780);
}

/** A little chime when a target goes down. */
export function playChime() {
  voice(880, 0.16, 'sine', 0.16);
  window.setTimeout(() => voice(1318, 0.22, 'sine', 0.14), 90);
}

/** The fanfare when a challenge is won. */
export function playFanfare() {
  [523, 659, 784, 1046].forEach((freq, i) => {
    window.setTimeout(() => voice(freq, 0.3, 'triangle', 0.18), i * 110);
  });
}

/** A soft click for toolbar buttons. */
export function playClick() {
  voice(700, 0.05, 'square', 0.06);
}
