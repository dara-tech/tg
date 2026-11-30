import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';

let currentAudio: HTMLAudioElement | null = null;

/**
 * Speak text using Google Khmer Voice TTS (Google Cambodian Khmer Neural Voice)
 * with automatic fallback to native iOS AVSpeechSynthesizer
 */
export async function speakGoogleKhmer(text: string): Promise<boolean> {
  if (!text || !text.trim()) return false;

  try {
    if (currentAudio) {
      currentAudio.pause();
      currentAudio.currentTime = 0;
      currentAudio = null;
    }

    const clean = text.trim();
    // Use same-origin proxy to bypass Google Referer blocking
    const origin = typeof window !== 'undefined' && window.location.origin ? window.location.origin : 'https://tg-teal-xi.vercel.app';
    const url = `${origin}/api/tts?text=${encodeURIComponent(clean)}`;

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
    console.warn('[Google Khmer TTS] Online audio play error, falling back to on-device TTS:', err);
    return false;
  }
}

/**
 * Primary Speak function - Uses Google Khmer voice first, with native fallback
 */
export async function speakText(
  text: string,
  lang = 'km-KH',
  options?: { rate?: number; pitch?: number; volume?: number }
) {
  if (!text || !text.trim()) return;

  const rate = options?.rate ?? 1.05;
  const pitch = options?.pitch ?? 1.05;
  const volume = options?.volume ?? 1.0;

  // 1. Try Google Khmer Voice first
  const googleSuccess = await speakGoogleKhmer(text);
  if (googleSuccess) {
    return;
  }

  // 2. Native iOS Fallback (if offline or blocked)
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
