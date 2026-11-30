import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';

/**
 * Speak text out loud using native iOS AVSpeechSynthesizer or Web Speech API
 */
export async function speakText(
  text: string,
  lang = 'en-US',
  options?: { rate?: number; pitch?: number; volume?: number }
) {
  if (!text || !text.trim()) return;

  const rate = options?.rate ?? 1.05;
  const pitch = options?.pitch ?? 1.1;
  const volume = options?.volume ?? 1.0;

  // Detect if text contains Khmer Unicode characters (U+1780 to U+17FF)
  const hasKhmer = /[\u1780-\u17FF]/.test(text);
  const selectedLang = hasKhmer ? 'km-KH' : lang;

  if (Capacitor.isNativePlatform()) {
    try {
      await TextToSpeech.stop();
      await TextToSpeech.speak({
        text: text.trim(),
        lang: selectedLang,
        rate,
        pitch,
        volume,
        category: 'ambient',
      });
      return;
    } catch (err) {
      console.warn('[TTS] Native speak attempt with lang failed, trying default lang:', err);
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

  // Web Speech API fallback (Safari, Chrome, WebKit)
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.trim());
    utterance.lang = selectedLang;
    utterance.rate = rate;
    utterance.pitch = pitch;
    window.speechSynthesis.speak(utterance);
  }
}

/**
 * Stop any active text-to-speech playback
 */
export async function stopSpeaking() {
  if (Capacitor.isNativePlatform()) {
    try {
      await TextToSpeech.stop();
    } catch {}
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
