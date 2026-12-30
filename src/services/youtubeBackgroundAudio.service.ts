import type { YouTubeVideo } from '@/store/youtube.store';

let bgAudio: HTMLAudioElement | null = null;
let activeVideoId: string | null = null;
let isAudioActive = false;
let audioUnlocked = false;
let autoStartedForBackground = false;
let currentActiveVideo: YouTubeVideo | null = null;
let activeCommandHandler: ((command: 'playVideo' | 'pauseVideo' | 'stopVideo') => void) | null = null;
let listeners: Array<(active: boolean) => void> = [];
// Last playback position reported by the YouTube iframe, in seconds. Used to
// resume the audio stream near where video playback stopped when the screen
// locks or Lock Screen Audio is enabled.
let lastKnownTimeSec = 0;

export function setPlaybackPosition(seconds: number): void {
  if (Number.isFinite(seconds) && seconds >= 0) {
    lastKnownTimeSec = Math.min(seconds, 86400);
  }
}

// A brief silent WAV played inside a user gesture "unlocks" the shared audio element,
// so the automatic screen-off start can call play() without another tap. Safari on iOS
// rejects programmatic play() on an element that was never activated by the user.
const SILENT_WAV =
  'data:audio/wav;base64,UklGRkQAAABXQVZFZm10IBAAAAABAAEAgD4AAAB9AAACABAAZGF0YSAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==';

export function subscribeLockScreenAudio(fn: (active: boolean) => void) {
  listeners.push(fn);
  return () => {
    listeners = listeners.filter((l) => l !== fn);
  };
}

function notifyListeners(active: boolean) {
  listeners.forEach((l) => l(active));
}

export function getOrCreateAudio(): HTMLAudioElement {
  if (!bgAudio && typeof window !== 'undefined') {
    bgAudio = new Audio();
    bgAudio.preload = 'auto';
    bgAudio.setAttribute('playsinline', 'true');
    bgAudio.setAttribute('webkit-playsinline', 'true');
    bgAudio.setAttribute('x-webkit-airplay', 'allow');
  }
  return bgAudio!;
}

/** Must be called from a user gesture (video tap); silently unlocks later play() calls. */
export function unlockAudioPlayback(): void {
  if (audioUnlocked || typeof window === 'undefined' || isAudioActive) return;
  try {
    const audio = getOrCreateAudio();
    audio.src = SILENT_WAV;
    audio.play().then(
      () => {
        audioUnlocked = true;
        if (!isAudioActive && audio.src === SILENT_WAV) {
          try {
            audio.pause();
            audio.removeAttribute('src');
            audio.load();
          } catch {}
        }
      },
      () => {
        if (!isAudioActive) {
          try {
            audio.removeAttribute('src');
            audio.load();
          } catch {}
        }
      }
    );
  } catch {}
}

/**
 * Start direct audio stream for YouTube video.
 * Continues playing on the iOS Lock Screen without stopping!
 */
export function startLockScreenAudio(video: YouTubeVideo): void {
  if (typeof window === 'undefined') return;

  currentActiveVideo = video;
  const audio = getOrCreateAudio();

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

  const streamUrl = `${effectiveOrigin}/api/youtube/stream?id=${video.id}`;

  const resumeAt = lastKnownTimeSec;

  if (activeVideoId !== video.id) {
    audio.src = streamUrl;
    activeVideoId = video.id;
  }

  isAudioActive = true;
  notifyListeners(true);

  // The stream starts from byte 0; seek to the last known video position once
  // metadata loads (byte-range seeking works now that the endpoint serves 206s).
  if (resumeAt > 3) {
    const seekOnce = () => {
      audio.removeEventListener('loadedmetadata', seekOnce);
      if (Math.abs(audio.currentTime - resumeAt) > 2) {
        try {
          audio.currentTime = resumeAt;
        } catch {}
      }
    };
    audio.addEventListener('loadedmetadata', seekOnce);
    if (audio.readyState >= 1) {
      setTimeout(seekOnce, 0);
    }
  }

  audio.play().catch((err) => {
    console.warn('[LockScreen Audio] Audio play notice:', err);
  });

  // Setup Native MediaSession (iOS Lock Screen / Control Center / Apple Watch)
  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: video.title || 'YouTube Audio',
        artist: video.channel || 'Telegram YouTube Media',
        album: 'Telegram Media Player',
        artwork: [
          { src: video.thumbnail, sizes: '512x512', type: 'image/jpeg' },
          { src: video.thumbnail, sizes: '256x256', type: 'image/jpeg' },
          { src: video.thumbnail, sizes: '128x128', type: 'image/jpeg' },
        ],
      });

      navigator.mediaSession.playbackState = 'playing';

      navigator.mediaSession.setActionHandler('play', () => {
        audio.play().catch(() => {});
        navigator.mediaSession.playbackState = 'playing';
        activeCommandHandler?.('playVideo');
      });

      navigator.mediaSession.setActionHandler('pause', () => {
        audio.pause();
        navigator.mediaSession.playbackState = 'paused';
        activeCommandHandler?.('pauseVideo');
      });

      navigator.mediaSession.setActionHandler('stop', () => {
        stopLockScreenAudio();
        activeCommandHandler?.('stopVideo');
      });

      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (details.seekTime !== undefined && audio) {
          audio.currentTime = details.seekTime;
        }
      });

      navigator.mediaSession.setActionHandler('seekbackward', (details) => {
        if (audio) {
          audio.currentTime = Math.max(0, audio.currentTime - (details.seekOffset || 10));
        }
      });

      navigator.mediaSession.setActionHandler('seekforward', (details) => {
        if (audio) {
          audio.currentTime = Math.min(audio.duration || 99999, audio.currentTime + (details.seekOffset || 10));
        }
      });

      // Synchronize timeline progress scrubber on iOS Lock Screen
      audio.ontimeupdate = () => {
        if (
          'setPositionState' in navigator.mediaSession &&
          audio.duration &&
          !isNaN(audio.duration) &&
          audio.duration > 0
        ) {
          try {
            navigator.mediaSession.setPositionState({
              duration: audio.duration,
              playbackRate: audio.playbackRate || 1.0,
              position: Math.min(audio.currentTime, audio.duration),
            });
          } catch {}
        }
      };
    } catch (e) {
      console.warn('[LockScreen Audio] MediaSession setup notice:', e);
    }
  }
}

/**
 * Stop Lock Screen background audio
 */
export function stopLockScreenAudio(): void {
  if (bgAudio) {
    try {
      bgAudio.pause();
      bgAudio.currentTime = 0;
    } catch {}
  }
  isAudioActive = false;
  activeVideoId = null;
  autoStartedForBackground = false;
  notifyListeners(false);

  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.playbackState = 'none';
      navigator.mediaSession.metadata = null;
    } catch {}
  }
}

export function isLockScreenAudioActive(): boolean {
  return isAudioActive;
}

function handleVisibility() {
  if (document.hidden) {
    // When screen locks or app moves to background:
    // If user has not started Lock Screen Audio yet, automatically start audio stream so playback doesn't stop!
    if (!isAudioActive && currentActiveVideo) {
      autoStartedForBackground = true;
      // Silence the video embed so only the audio stream plays while off-screen.
      activeCommandHandler?.('pauseVideo');
      startLockScreenAudio(currentActiveVideo);
    } else if (bgAudio && bgAudio.paused && isAudioActive) {
      bgAudio.play().catch(() => {});
    }
  } else if (autoStartedForBackground) {
    // Back on screen: hand playback back to the video player instead of doubling audio.
    autoStartedForBackground = false;
    stopLockScreenAudio();
    activeCommandHandler?.('playVideo');
  }
}

export function pauseBackgroundAudio(): void {
  activeCommandHandler?.('pauseVideo');
  if (!isAudioActive) return;
  try {
    bgAudio?.pause();
  } catch {}
  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.playbackState = 'paused';
    } catch {}
  }
}

export function resumeBackgroundAudio(): void {
  activeCommandHandler?.('playVideo');
  if (!isAudioActive) return;
  bgAudio?.play().catch(() => {});
  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.playbackState = 'playing';
    } catch {}
  }
}

/**
 * Backward-compatible session initializer
 */
export function unlockAndStartBackgroundAudio(
  video: YouTubeVideo,
  onCommand?: (command: 'playVideo' | 'pauseVideo' | 'stopVideo') => void
) {
  currentActiveVideo = video;
  if (onCommand) {
    activeCommandHandler = onCommand;
  }

  unlockAudioPlayback();

  document.removeEventListener('visibilitychange', handleVisibility);
  document.addEventListener('visibilitychange', handleVisibility);
}

export function setBackgroundAudioCommandHandler(
  handler: (command: 'playVideo' | 'pauseVideo' | 'stopVideo') => void
) {
  activeCommandHandler = handler;
}

export function stopBackgroundAudioSession() {
  stopLockScreenAudio();
  currentActiveVideo = null;
  activeCommandHandler = null;
  document.removeEventListener('visibilitychange', handleVisibility);
}
