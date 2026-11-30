import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';

let currentAudio: HTMLAudioElement | null = null;

/**
 * Speak text using Gemini 3.8 Flash Lite TTS with Zephyr (Bright Voice)
 * Gemini natively detects language (Khmer, English, etc.) without explicit lang config.
 * Falls back automatically to on-device AVSpeechSynthesizer if offline.
 */
export async function speakGeminiVoice(text: string): Promise<boolean> {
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

    // If local dev, use window.location.origin
    const effectiveOrigin =
      typeof window !== 'undefined' && window.location.hostname === 'localhost'
        ? window.location.origin
        : origin;

    const url = `${effectiveOrigin}/api/tts?text=${encodeURIComponent(clean)}`;

    const audio = new Audio(url);
    currentAudio = audio;
    audio.playbackRate = 1.0;

    await new Promise<void>((resolve, reject) => {
      audio.onended = () => {
        currentAudio = null;
        resolve();
      };
      audio.onerror = (e) => {
        currentAudio = null;
        reject(e);
      };
      audio.play().catch(reject);
    });

    return true;
  } catch (err) {
    console.warn('[Gemini TTS] Audio play error, falling back to on-device TTS:', err);
    return false;
  }
}

// Keep alias for backwards compatibility
export const speakGoogleKhmer = speakGeminiVoice;

/**
 * Primary Speak function - Uses Gemini 3.8 Flash Lite TTS (Zephyr Voice) first,
 * with automatic fallback to native iOS/Android TTS if offline.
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

  // 1. Try Gemini 3.8 Flash Lite TTS (Zephyr Voice) first
  const geminiSuccess = await speakGeminiVoice(text);
  if (geminiSuccess) {
    return;
  }

  // 2. Native iOS/Android Fallback (if offline or error)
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
