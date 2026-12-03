import type { SoundPreset } from '../shared/types.ts';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.16,
  endFreq?: number,
) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
  }
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playPresetSound(preset: SoundPreset): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  switch (preset) {
    case 'coin-chime':
      playTone(ctx, 987.77, 0, 0.1, 'square', 0.1);
      playTone(ctx, 1318.51, 0.09, 0.35, 'triangle', 0.16);
      break;
    case 'cash-register':
      playTone(ctx, 1244.5, 0, 0.08, 'triangle', 0.14);
      playTone(ctx, 1864.6, 0.07, 0.12, 'triangle', 0.16);
      playTone(ctx, 2489.0, 0.15, 0.3, 'sine', 0.14);
      break;
    case 'airhorn':
      playTone(ctx, 415, 0, 0.14, 'sawtooth', 0.12);
      playTone(ctx, 415, 0.16, 0.14, 'sawtooth', 0.12);
      playTone(ctx, 415, 0.32, 0.45, 'sawtooth', 0.15, 390);
      break;
    case 'bruh-bass':
      playTone(ctx, 180, 0, 0.42, 'sawtooth', 0.18, 72);
      break;
    case 'fanfare':
      playTone(ctx, 523.25, 0, 0.12, 'triangle', 0.14);
      playTone(ctx, 659.25, 0.12, 0.12, 'triangle', 0.14);
      playTone(ctx, 783.99, 0.24, 0.12, 'triangle', 0.14);
      playTone(ctx, 1046.5, 0.36, 0.45, 'triangle', 0.18);
      break;
    case 'custom-voice':
      playTone(ctx, 660, 0, 0.09, 'sine', 0.1);
      break;
  }
}

export async function playAlertAudio(
  preset: SoundPreset,
  audioDataUrl?: string,
): Promise<void> {
  if (audioDataUrl && typeof Audio !== 'undefined') {
    try {
      const audio = new Audio(audioDataUrl);
      audio.volume = 0.9;
      await audio.play();
      return;
    } catch {
      // Fallback to preset chime if autoplay blocked or invalid blob
    }
  }
  playPresetSound(preset);
}
