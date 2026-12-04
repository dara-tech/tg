import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { useUIStore, type VoiceModelId } from '@/store/ui.store';

let currentAudio: HTMLAudioElement | null = null;
let currentAudioCleanup: (() => void) | null = null;
let currentPlayId = 0;
let speechQueue: Promise<boolean> = Promise.resolve(true);

function teardownCurrentAudio() {
  if (currentAudioCleanup) {
    const cleanup = currentAudioCleanup;
    currentAudioCleanup = null;
    cleanup();
  }
  if (currentAudio) {
    currentAudio.onpause = null;
    currentAudio.onended = null;
    currentAudio.onerror = null;
    currentAudio.pause();
    currentAudio.currentTime = 0;
    currentAudio = null;
  }
}

/**
 * Fast Online Speech: Google / Edge Neural Khmer Voice
 * Uses blob prefetching for zero-buffering instant audio playback.
 */
export async function speakVoiceAudio(
  text: string,
  playId?: number,
  model?: VoiceModelId
): Promise<boolean> {
  if (!text || !text.trim()) return false;

  const thisPlayId = playId ?? ++currentPlayId;

  try {
    // Cleanly tear down any active audio
    teardownCurrentAudio();

    const clean = text.trim();
    // Resolve origin for web, localhost dev, or Capacitor app
    const origin =
      typeof window !== 'undefined' &&
      window.location.origin &&
      !window.location.origin.startsWith('capacitor') &&
      !window.location.origin.startsWith('http://localhost')
        ? window.location.origin
        : 'https://tg-teal-xi.vercel.app';

    const effectiveOrigin =
      typeof window !== 'undefined' && window.location.hostname === 'localhost'
        ? window.location.origin
        : origin;

    const selectedModel = model || useUIStore.getState().voiceModel || 'edge-piseth';
    const url = `${effectiveOrigin}/api/tts?text=${encodeURIComponent(clean)}&model=${encodeURIComponent(selectedModel)}`;

    // Prefetch audio as blob so WebKit plays instantly with 0ms buffering delay
    const res = await fetch(url);
    if (!res.ok) throw new Error(`TTS fetch failed: ${res.status}`);

    // If another speech took over while fetching, abort cleanly
    if (thisPlayId !== currentPlayId) {
      return false;
    }

    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);

    if (thisPlayId !== currentPlayId) {
      URL.revokeObjectURL(blobUrl);
      return false;
    }

    const audio = new Audio(blobUrl);
    currentAudio = audio;
    audio.onpause = () => {
      if (currentAudio === audio && !audio.ended) {
        window.setTimeout(() => {
          if (currentAudio === audio && audio.paused && !audio.ended) {
            audio.play().catch(() => {});
          }
        }, 400);
      }
    };
    audio.playbackRate = 1.0;

    await new Promise<void>((resolve, reject) => {
      currentAudioCleanup = () => {
        URL.revokeObjectURL(blobUrl);
        resolve();
      };
      audio.onended = () => {
        currentAudioCleanup = null;
        URL.revokeObjectURL(blobUrl);
        if (currentAudio === audio) currentAudio = null;
        resolve();
      };
      audio.onerror = (e) => {
        currentAudioCleanup = null;
        URL.revokeObjectURL(blobUrl);
        if (currentAudio === audio) currentAudio = null;
        reject(e);
      };
      audio.play().catch((err) => {
        currentAudioCleanup = null;
        URL.revokeObjectURL(blobUrl);
        if (currentAudio === audio) currentAudio = null;
        reject(err);
      });
    });

    return true;
  } catch (err: any) {
    // If it was an intentional pause/abort or superseded by a newer play, return silently
    if (thisPlayId !== currentPlayId || err?.name === 'AbortError') {
      return false;
    }
    console.warn('[TTS] Online audio playback error:', err);
    return false;
  }
}

// Backward compatible aliases
export const speakGeminiVoice = speakVoiceAudio;
export const speakGoogleKhmer = speakVoiceAudio;

/**
 * Primary Speak function - Plays selected voice model
 * Queued sequentially to guarantee NO dual-voice conflicts or overlapping audio.
 */
export async function speakText(
  text: string,
  _lang?: string,
  options?: {
    rate?: number;
    pitch?: number;
    volume?: number;
    allowRobotFallback?: boolean;
    model?: VoiceModelId;
  }
): Promise<boolean> {
  if (!text || !text.trim()) return false;

  const currentModel = options?.model || useUIStore.getState().voiceModel || 'edge-piseth';

  // Chain sequentially onto speechQueue so calls never talk over each other
  const task = async (): Promise<boolean> => {
    // 1. Cleanly stop any previous speech before starting
    const playId = ++currentPlayId;
    if (currentAudio) {
      currentAudio.onpause = null;
      currentAudio.onended = null;
      currentAudio.onerror = null;
      currentAudio.pause();
      currentAudio.currentTime = 0;
      currentAudio = null;
    }
    if (Capacitor.isNativePlatform()) {
      try { await TextToSpeech.stop(); } catch {}
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    const rate = options?.rate ?? 1.0;
    const pitch = options?.pitch ?? 1.0;
    const volume = options?.volume ?? 1.0;

    // 2. If model is explicitly set to native device speech
    if (currentModel === 'native') {
      if (Capacitor.isNativePlatform()) {
        try {
          await TextToSpeech.speak({
            text: text.trim(),
            lang: 'km-KH',
            rate,
            pitch,
            volume,
            category: 'ambient',
          });
          return true;
        } catch {}
      } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const utterance = new SpeechSynthesisUtterance(text.trim());
        utterance.lang = 'km-KH';
        utterance.rate = rate;
        utterance.pitch = pitch;
        window.speechSynthesis.speak(utterance);
        return true;
      }
      return false;
    }

    // 3. Play high-quality online voice model (Edge Piseth, Gemini 3.8 Live, or Google Translate)
    const onlineSuccess = await speakVoiceAudio(text, playId, currentModel);
    if (onlineSuccess || playId !== currentPlayId) {
      return true;
    }

    // 4. Robotic Fallback (disabled by default to prevent robot voice conflict)
    if (!options?.allowRobotFallback) {
      return false;
    }

    if (Capacitor.isNativePlatform()) {
      try {
        await TextToSpeech.stop();
        await TextToSpeech.speak({
          text: text.trim(),
          lang: 'km-KH',
          rate,
          pitch,
          volume,
          category: 'ambient',
        });
        return true;
      } catch (err) {
        console.warn('[TTS] Native speak fallback failed:', err);
      }
    } else if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text.trim());
      utterance.lang = 'km-KH';
      utterance.rate = rate;
      utterance.pitch = pitch;
      window.speechSynthesis.speak(utterance);
      return true;
    }

    return false;
  };

  speechQueue = speechQueue.then(task, task);
  return speechQueue;
}

/**
 * Stop any active text-to-speech playback immediately
 */
export async function stopSpeaking() {
  currentPlayId++;
  teardownCurrentAudio();
  if (Capacitor.isNativePlatform()) {
    try {
      await TextToSpeech.stop();
    } catch {}
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
