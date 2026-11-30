import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';

let currentAudio: HTMLAudioElement | null = null;

/**
 * Fast Online Speech: Google / Edge Neural Khmer Voice
 * Uses blob prefetching for zero-buffering instant audio playback.
 */
export async function speakVoiceAudio(text: string): Promise<boolean> {
  if (!text || !text.trim()) return false;

  try {
    if (currentAudio) {
      currentAudio.pause();
      currentAudio.currentTime = 0;
      currentAudio = null;
    }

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

    const url = `${effectiveOrigin}/api/tts?text=${encodeURIComponent(clean)}`;

    // Prefetch audio as blob so WebKit plays instantly with 0ms buffering delay
    const res = await fetch(url);
    if (!res.ok) throw new Error(`TTS fetch failed: ${res.status}`);
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);

    const audio = new Audio(blobUrl);
    currentAudio = audio;
    audio.playbackRate = 1.0;

    await new Promise<void>((resolve, reject) => {
      audio.onended = () => {
        URL.revokeObjectURL(blobUrl);
        currentAudio = null;
        resolve();
      };
      audio.onerror = (e) => {
        URL.revokeObjectURL(blobUrl);
        currentAudio = null;
        reject(e);
      };
      audio.play().catch(reject);
    });

    return true;
  } catch (err) {
    console.warn('[TTS] Online audio play error, falling back to on-device TTS:', err);
    return false;
  }
}

// Backward compatible aliases
export const speakGeminiVoice = speakVoiceAudio;
export const speakGoogleKhmer = speakVoiceAudio;

/**
 * Primary Speak function - Plays online voice instantly with native on-device fallback
 */
export async function speakText(
  text: string,
  _lang?: string,
  options?: { rate?: number; pitch?: number; volume?: number }
) {
  if (!text || !text.trim()) return;

  const rate = options?.rate ?? 1.0;
  const pitch = options?.pitch ?? 1.0;
  const volume = options?.volume ?? 1.0;

  // 1. Try high-speed online voice first
  const onlineSuccess = await speakVoiceAudio(text);
  if (onlineSuccess) {
    return;
  }

  // 2. Native iOS/Android Fallback (instant on-device AVSpeechSynthesizer)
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
      return;
    } catch (err) {
      console.warn('[TTS] Native speak km-KH fallback failed, trying en-US:', err);
      try {
        await TextToSpeech.speak({
          text: text.trim(),
          lang: 'en-US',
          rate,
          pitch,
        });
        return;
      } catch (innerErr) {
        console.warn('[TTS] Native speak error:', innerErr);
      }
    }
  }

  // 3. Web Speech API fallback
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.trim());
    utterance.lang = 'km-KH';
    utterance.rate = rate;
    utterance.pitch = pitch;
    window.speechSynthesis.speak(utterance);
  }
}

/**
 * Stop any active text-to-speech playback
 */
export async function stopSpeaking() {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.currentTime = 0;
    currentAudio = null;
  }
  if (Capacitor.isNativePlatform()) {
    try {
      await TextToSpeech.stop();
    } catch {}
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
