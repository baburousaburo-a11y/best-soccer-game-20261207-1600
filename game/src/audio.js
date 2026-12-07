// All sound is synthesized with WebAudio — no audio files, no network. The context is created
// on the first user gesture (browsers block audio before one), and every effect is a short
// oscillator/noise envelope: a kick thump, a referee's whistle, a goal cheer and a UI click.

export function createAudio() {
  let context = null;
  let muted = false;
  let noiseBuffer = null;

  function ensure() {
    if (context !== null) return context;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    context = new AudioContext();
    const length = Math.floor(context.sampleRate * 1.2);
    noiseBuffer = context.createBuffer(1, length, context.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1;
    return context;
  }

  /** Call from a user gesture so the browser lets audio start. */
  function unlock() {
    const ctx = ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function tone(freq, seconds, type, gainValue, when = 0, slideTo = null) {
    const ctx = ensure();
    if (!ctx || muted) return;
    const start = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), start + seconds);
    gain.gain.setValueAtTime(gainValue, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  function noise(seconds, gainValue, filterFreq, when = 0, sweepTo = null) {
    const ctx = ensure();
    if (!ctx || muted || !noiseBuffer) return;
    const start = ctx.currentTime + when;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, start);
    if (sweepTo !== null) filter.frequency.exponentialRampToValueAtTime(sweepTo, start + seconds);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(gainValue, start + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(start);
    source.stop(start + seconds + 0.05);
  }

  return {
    unlock,
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    /** Boot hitting leather: a low sine thump with a click of noise. */
    kick() {
      tone(140, 0.12, 'sine', 0.5, 0, 55);
      noise(0.05, 0.25, 900);
    },
    /** A soft pass: quieter and higher than a full kick. */
    pass() {
      tone(190, 0.09, 'sine', 0.3, 0, 80);
    },
    /** The referee's whistle: two quick peeps, or one long blast when `long` is set. */
    whistle(long = false) {
      if (long) {
        tone(2350, 0.55, 'square', 0.12);
        tone(2350, 0.55, 'square', 0.12, 0.65);
        tone(2350, 0.9, 'square', 0.12, 1.35);
      } else {
        tone(2350, 0.16, 'square', 0.12);
        tone(2350, 0.16, 'square', 0.12, 0.22);
      }
    },
    /** A goal: the crowd roars (filtered noise swelling up) over a little rising fanfare. */
    cheer() {
      noise(2.2, 0.5, 700, 0, 1400);
      tone(523, 0.22, 'triangle', 0.25, 0.05);
      tone(659, 0.22, 'triangle', 0.25, 0.25);
      tone(784, 0.5, 'triangle', 0.3, 0.45);
    },
    /** A save: glove on ball, a dull smack. */
    save() {
      noise(0.12, 0.35, 500);
      tone(110, 0.14, 'sine', 0.4, 0, 60);
    },
    /** Menu click. */
    click() {
      tone(660, 0.06, 'triangle', 0.18);
    },
  };
}
