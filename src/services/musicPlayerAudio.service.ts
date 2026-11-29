import type { MusicTrack } from '@/services/music.service';

let silentAudio: HTMLAudioElement | null = null;
let activeCommandHandler: ((command: string, arg?: any) => void) | null = null;
let isSessionActive = false;

function getOrCreateSilentAudio(): HTMLAudioElement {
  if (!silentAudio && typeof window !== 'undefined') {
    silentAudio = new Audio('/audio/silence.wav');
    silentAudio.loop = true;
    silentAudio.preload = 'auto';
    silentAudio.setAttribute('playsinline', 'true');
    silentAudio.setAttribute('webkit-playsinline', 'true');
    silentAudio.setAttribute('x-webkit-airplay', 'allow');
  }
  return silentAudio!;
}

function handleVisibility() {
  if (!isSessionActive) return;
  const audio = getOrCreateSilentAudio();
  if (document.hidden) {
    audio.play().catch(() => {});
    activeCommandHandler?.('playVideo');
    setTimeout(() => activeCommandHandler?.('playVideo'), 200);
    setTimeout(() => activeCommandHandler?.('playVideo'), 600);
  } else {
    activeCommandHandler?.('playVideo');
  }
}

export function registerMusicCommandHandler(
  handler: (command: string, arg?: any) => void
) {
  activeCommandHandler = handler;
}

export function unregisterMusicCommandHandler() {
  activeCommandHandler = null;
}

export function updateMusicMediaSession(
  track: MusicTrack,
  isPlaying: boolean,
  onPlay: () => void,
  onPause: () => void,
  onNext: () => void,
  onPrev: () => void,
  onSeek?: (time: number) => void
) {
  if (typeof window === 'undefined') return;

  isSessionActive = true;
  const audio = getOrCreateSilentAudio();
  audio.play().catch(() => {});

  document.removeEventListener('visibilitychange', handleVisibility);
  document.addEventListener('visibilitychange', handleVisibility);

  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist,
        album: track.album || 'Telegram Music',
        artwork: [
          { src: track.thumbnail, sizes: '512x512', type: 'image/jpeg' },
          { src: track.thumbnail, sizes: '256x256', type: 'image/jpeg' },
          { src: track.thumbnail, sizes: '128x128', type: 'image/jpeg' },
        ],
      });

      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';

      navigator.mediaSession.setActionHandler('play', () => {
        onPlay();
        navigator.mediaSession.playbackState = 'playing';
      });

      navigator.mediaSession.setActionHandler('pause', () => {
        onPause();
        navigator.mediaSession.playbackState = 'paused';
      });

      navigator.mediaSession.setActionHandler('nexttrack', () => {
        onNext();
      });

      navigator.mediaSession.setActionHandler('previoustrack', () => {
        onPrev();
      });

      if (onSeek) {
        navigator.mediaSession.setActionHandler('seekto', (details) => {
          if (details.seekTime !== undefined) {
            onSeek(details.seekTime);
          }
        });
      }
    } catch (err) {
      console.warn('Failed to register MediaSession handlers:', err);
    }
  }
}

export function stopMusicAudioSession() {
  isSessionActive = false;
  if (silentAudio) {
    silentAudio.pause();
    silentAudio.currentTime = 0;
  }
  if (typeof window !== 'undefined') {
    document.removeEventListener('visibilitychange', handleVisibility);
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = 'none';
    }
  }
}
