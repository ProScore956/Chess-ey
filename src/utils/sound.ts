let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function playTone(
  frequency: number,
  duration: number,
  volume: number,
  type: OscillatorType = 'triangle',
  endFrequency?: number,
  delay = 0
): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(frequency, now);
  if (endFrequency !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFrequency), now + duration);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.01);
}

export type SoundKind = 'move' | 'capture' | 'castle' | 'check' | 'gameOver' | 'select';

export function playChessSound(kind: SoundKind, enabled: boolean): void {
  if (!enabled) return;

  switch (kind) {
    case 'select':
      playTone(420, 0.04, 0.035, 'sine', 360);
      break;
    case 'move':
      // Crisp wooden knock
      playTone(235, 0.065, 0.14, 'triangle', 110);
      playTone(620, 0.025, 0.035, 'sine', 380);
      break;
    case 'capture':
      // Heavier wooden capture thud
      playTone(170, 0.095, 0.19, 'triangle', 68);
      playTone(390, 0.04, 0.05, 'sawtooth', 140);
      break;
    case 'castle':
      playTone(225, 0.06, 0.12, 'triangle', 105);
      playTone(270, 0.065, 0.12, 'triangle', 120, 0.09);
      break;
    case 'check':
      playTone(540, 0.14, 0.09, 'sine', 520);
      playTone(720, 0.16, 0.07, 'sine', 690, 0.06);
      break;
    case 'gameOver':
      playTone(392, 0.22, 0.09, 'triangle');
      playTone(493.88, 0.22, 0.09, 'triangle', undefined, 0.11);
      playTone(587.33, 0.38, 0.11, 'triangle', undefined, 0.22);
      break;
  }
}
