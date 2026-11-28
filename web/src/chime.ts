// Two soft notes when an approval comes in, so the room notices.
// Browsers keep audio locked until the first click; main.tsx unlocks it.
let ctx: AudioContext | null = null;

export function unlockAudio() {
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
  } catch {
    /* no audio, no problem */
  }
}

export function chime() {
  try {
    ctx ??= new AudioContext();
    const c = ctx;
    const t = c.currentTime;
    [660, 990].forEach((freq, i) => {
      const start = t + i * 0.13;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.2, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.4);
      osc.connect(gain).connect(c.destination);
      osc.start(start);
      osc.stop(start + 0.45);
    });
  } catch {
    /* ignore */
  }
}
