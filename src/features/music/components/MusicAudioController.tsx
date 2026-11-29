'use client';
import { useEffect, useRef } from 'react';
import { useMusicStore } from '@/store/music.store';
import {
  updateMusicMediaSession,
  registerMusicCommandHandler,
  unregisterMusicCommandHandler,
  stopMusicAudioSession,
} from '@/services/musicPlayerAudio.service';

export function MusicAudioController() {
  const {
    currentTrack,
    isPlaying,
    currentTime,
    volume,
    playNext,
    playPrevious,
    togglePlay,
    pause,
    resume,
    seekTo,
    updateProgress,
  } = useMusicStore();

  const iframeRef = useRef<HTMLIFrameElement>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Listen to postMessage from YouTube iframe
  useEffect(() => {
    const handleMessage = (e: MessageEvent) => {
      try {
        const data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
        if (data?.event === 'onStateChange') {
          // 1: playing, 2: paused, 3: buffering, 0: ended
          if (data.info === 1) {
            useMusicStore.getState().setIsLoading(false);
          } else if (data.info === 3) {
            useMusicStore.getState().setIsLoading(true);
          } else if (data.info === 0) {
            useMusicStore.getState().playNext();
          }
        } else if (data?.event === 'initialDelivery') {
          useMusicStore.getState().setIsLoading(false);
        }
      } catch {}
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  // Send command to YouTube iframe via postMessage
  const sendCommand = (func: string, args: any = '') => {
    try {
      iframeRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: 'command', func, args }),
        '*'
      );
    } catch {}
  };

  // Register command handler for background audio lockscreen actions
  useEffect(() => {
    registerMusicCommandHandler((cmd, arg) => {
      if (cmd === 'playVideo') resume();
      else if (cmd === 'pauseVideo') pause();
      else if (cmd === 'seekTo') sendCommand('seekTo', [arg, true]);
    });
    return () => {
      unregisterMusicCommandHandler();
    };
  }, [resume, pause]);

  // Listen to music:seek and music:volume custom events from sliders
  useEffect(() => {
    const handleSeek = (e: any) => {
      const time = e.detail?.time;
      if (typeof time === 'number') {
        sendCommand('seekTo', [time, true]);
      }
    };

    const handleVolume = (e: any) => {
      const vol = e.detail?.volume;
      if (typeof vol === 'number') {
        if (vol === 0) {
          sendCommand('mute');
          sendCommand('setVolume', [0]);
        } else {
          sendCommand('unMute');
          sendCommand('setVolume', [Math.round(vol * 100)]);
        }
      }
    };

    window.addEventListener('music:seek', handleSeek as EventListener);
    window.addEventListener('music:volume', handleVolume as EventListener);
    return () => {
      window.removeEventListener('music:seek', handleSeek as EventListener);
      window.removeEventListener('music:volume', handleVolume as EventListener);
    };
  }, []);

  // Synchronize play/pause state with iframe
  useEffect(() => {
    if (isPlaying) {
      sendCommand('playVideo');
    } else {
      sendCommand('pauseVideo');
    }
  }, [isPlaying]);

  // Synchronize volume
  useEffect(() => {
    if (volume === 0) {
      sendCommand('mute');
      sendCommand('setVolume', [0]);
    } else {
      sendCommand('unMute');
      sendCommand('setVolume', [Math.round(volume * 100)]);
    }
  }, [volume]);

  // Update MediaSession on iOS/Android lockscreen
  useEffect(() => {
    if (currentTrack) {
      updateMusicMediaSession(
        currentTrack,
        isPlaying,
        resume,
        pause,
        playNext,
        playPrevious,
        (seekTime) => {
          seekTo(seekTime);
          sendCommand('seekTo', [seekTime, true]);
        }
      );
    } else {
      stopMusicAudioSession();
    }
  }, [currentTrack, isPlaying, resume, pause, playNext, playPrevious, seekTo]);

  // Progress ticker for smooth timeline scrubber
  useEffect(() => {
    if (timerRef.current) clearInterval(timerRef.current);

    if (isPlaying && currentTrack) {
      timerRef.current = setInterval(() => {
        const cur = useMusicStore.getState().currentTime;
        const dur = useMusicStore.getState().duration || currentTrack.durationSec || 200;

        if (cur >= dur) {
          // Track completed -> auto advance to next
          playNext();
        } else {
          updateProgress(cur + 1, dur);
        }
      }, 1000);
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isPlaying, currentTrack?.id, playNext, updateProgress]);

  if (!currentTrack) return null;

  // Hidden 1x1 iframe for YouTube audio stream
  const embedUrl = `https://www.youtube-nocookie.com/embed/${currentTrack.id}?autoplay=1&enablejsapi=1&modestbranding=1&rel=0&playsinline=1&controls=0&origin=${typeof window !== 'undefined' ? window.location.origin : ''}`;

  return (
    <div
      className="fixed pointer-events-none opacity-0 -z-50 overflow-hidden w-1 h-1 left-0 top-0"
      aria-hidden="true"
    >
      <iframe
        ref={iframeRef}
        src={embedUrl}
        title="Music Audio Stream"
        allow="autoplay; encrypted-media; picture-in-picture"
        className="w-full h-full border-0"
      />
    </div>
  );
}
