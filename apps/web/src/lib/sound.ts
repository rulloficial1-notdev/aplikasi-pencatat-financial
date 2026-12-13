let audioCtx: AudioContext | null = null;

export function playCuteClickSound() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }

    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.07);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start(now);
    osc.stop(now + 0.085);
  } catch {
    // Ignore audio errors if blocked by browser policy
  }
}

export function playDingSound(volume = 0.85): void {
  try {
    const audio = new Audio('/sounds/ding-notifikasi.mp3');
    audio.volume = Math.max(0.1, Math.min(1.0, volume));
    void audio.play().catch(() => {
      // Ignore audio errors if blocked by browser autoplay policy
    });
  } catch {
    // Ignore audio errors
  }
}
