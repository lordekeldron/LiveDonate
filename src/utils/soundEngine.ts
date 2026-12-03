import type { SoundPreset } from '../shared/types.ts';

export const CA_CHING_SFX_URL = '/assets/aistudio/Ca-ching_SFX_e5aa1144.m4a';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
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

function playCashRegisterFallback(ctx: AudioContext) {
  playTone(ctx, 1244.5, 0, 0.08, 'triangle', 0.14);
  playTone(ctx, 1864.6, 0.07, 0.12, 'triangle', 0.16);
  playTone(ctx, 2489.0, 0.15, 0.3, 'sine', 0.14);
}

export async function playAudioFile(url: string, waitForEnd = false): Promise<boolean> {
  if (typeof Audio === 'undefined') return false;
  try {
    const audio = new Audio(url);
    audio.volume = 0.95;
    if (!waitForEnd) {
      await audio.play();
      return true;
    }
    return await new Promise<boolean>((resolve) => {
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };
      const fallbackTimer = window.setTimeout(() => done(true), 1200);
      audio.onended = () => {
        window.clearTimeout(fallbackTimer);
        done(true);
      };
      audio.onerror = () => {
        window.clearTimeout(fallbackTimer);
        done(false);
      };
      audio.play().catch(() => {
        window.clearTimeout(fallbackTimer);
        done(false);
      });
    });
  } catch {
    return false;
  }
}

export function playPresetSound(preset: SoundPreset): void {
  if (preset === 'ca-ching') {
    void playAudioFile(CA_CHING_SFX_URL).then((ok) => {
      if (!ok) {
        const ctx = getAudioContext();
        if (ctx) playCashRegisterFallback(ctx);
      }
    });
    return;
  }

  const ctx = getAudioContext();
  if (!ctx) return;

  switch (preset) {
    case 'coin-chime':
      playTone(ctx, 987.77, 0, 0.1, 'square', 0.1);
      playTone(ctx, 1318.51, 0.09, 0.35, 'triangle', 0.16);
      break;
    case 'cash-register':
      playCashRegisterFallback(ctx);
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
  options?: { isDonation?: boolean },
): Promise<void> {
  if (options?.isDonation) {
    const hasSecondaryAudio = Boolean(audioDataUrl) || preset !== 'ca-ching';
    const played = await playAudioFile(CA_CHING_SFX_URL, hasSecondaryAudio);
    if (!played) {
      const ctx = getAudioContext();
      if (ctx) playCashRegisterFallback(ctx);
    }
    if (audioDataUrl) {
      await playAudioFile(audioDataUrl);
      return;
    }
    if (preset !== 'ca-ching') {
      playPresetSound(preset);
    }
    return;
  }

  if (audioDataUrl) {
    const played = await playAudioFile(audioDataUrl);
    if (played) return;
  }
  playPresetSound(preset);
}
