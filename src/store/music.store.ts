import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { MusicTrack } from '@/services/music.service';

export type RepeatMode = 'off' | 'all' | 'one';

interface MusicState {
  currentTrack: MusicTrack | null;
  queue: MusicTrack[];
  queueIndex: number;
  isPlaying: boolean;
  isLoading: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isShuffle: boolean;
  repeatMode: RepeatMode;

  // View state
  isFullPlayerOpen: boolean;
  activeTab: 'explore' | 'search' | 'library' | 'telegram';

  // Persisted user data
  favorites: MusicTrack[];
  savedTracks: MusicTrack[]; // Tracks saved to Telegram Cloud Channel
  history: MusicTrack[];

  // Actions
  playTrack: (track: MusicTrack, newQueue?: MusicTrack[]) => void;
  setIsLoading: (loading: boolean) => void;
  togglePlay: () => void;
  pause: () => void;
  resume: () => void;
  playNext: () => void;
  playPrevious: () => void;
  seekTo: (seconds: number) => void;
  updateProgress: (currentTime: number, duration?: number) => void;
  setVolume: (volume: number) => void;
  toggleShuffle: () => void;
  toggleRepeat: () => void;
  setFullPlayerOpen: (open: boolean) => void;
  setActiveTab: (tab: 'explore' | 'search' | 'library' | 'telegram') => void;

  // Library & Cloud actions
  toggleFavorite: (track: MusicTrack) => void;
  isFavorite: (trackId: string) => boolean;
  saveTrackToTelegram: (track: MusicTrack, channelId?: string | number) => void;
  removeTrackFromTelegram: (trackId: string) => void;
  isTrackSavedToTelegram: (trackId: string) => boolean;
  clearHistory: () => void;
}

export const useMusicStore = create<MusicState>()(
  persist(
    (set, get) => ({
      currentTrack: null,
      queue: [],
      queueIndex: -1,
      isPlaying: false,
      isLoading: false,
      currentTime: 0,
      duration: 0,
      volume: 1,
      isShuffle: false,
      repeatMode: 'off',
      isFullPlayerOpen: false,
      activeTab: 'explore',
      favorites: [],
      savedTracks: [],
      history: [],

      setIsLoading: (loading) => set({ isLoading: loading }),

      playTrack: (track, newQueue) => {
        const currentQueue = newQueue && newQueue.length > 0 ? newQueue : get().queue;
        let trackIndex = currentQueue.findIndex((t) => t.id === track.id);

        let finalQueue = currentQueue;
        if (trackIndex === -1) {
          finalQueue = [track, ...currentQueue];
          trackIndex = 0;
        }

        // Add to history
        const updatedHistory = [
          { ...track, addedAt: Date.now() },
          ...get().history.filter((t) => t.id !== track.id),
        ].slice(0, 50);

        set({
          currentTrack: track,
          queue: finalQueue,
          queueIndex: trackIndex,
          isPlaying: true,
          isLoading: true,
          currentTime: 0,
          duration: track.durationSec || 200,
          history: updatedHistory,
        });
      },

      togglePlay: () => set((state) => ({ isPlaying: !state.isPlaying })),
      pause: () => set({ isPlaying: false }),
      resume: () => set({ isPlaying: true }),

      playNext: () => {
        const { queue, queueIndex, isShuffle, repeatMode } = get();
        if (queue.length === 0) return;

        if (repeatMode === 'one') {
          set({ currentTime: 0, isPlaying: true });
          return;
        }

        let nextIndex = queueIndex + 1;
        if (isShuffle) {
          nextIndex = Math.floor(Math.random() * queue.length);
        } else if (nextIndex >= queue.length) {
          if (repeatMode === 'all') {
            nextIndex = 0;
          } else {
            set({ isPlaying: false });
            return;
          }
        }

        const nextTrack = queue[nextIndex];
        if (nextTrack) {
          set({
            currentTrack: nextTrack,
            queueIndex: nextIndex,
            currentTime: 0,
            duration: nextTrack.durationSec || 200,
            isPlaying: true,
          });
        }
      },

      playPrevious: () => {
        const { queue, queueIndex, currentTime } = get();
        if (queue.length === 0) return;

        // If played more than 3 seconds, replay current track from start
        if (currentTime > 3) {
          set({ currentTime: 0, isPlaying: true });
          return;
        }

        const prevIndex = queueIndex > 0 ? queueIndex - 1 : queue.length - 1;
        const prevTrack = queue[prevIndex];
        if (prevTrack) {
          set({
            currentTrack: prevTrack,
            queueIndex: prevIndex,
            currentTime: 0,
            duration: prevTrack.durationSec || 200,
            isPlaying: true,
          });
        }
      },

      seekTo: (seconds) => {
        set({ currentTime: seconds });
      },

      updateProgress: (currentTime, duration) => {
        set((state) => ({
          currentTime,
          duration: duration !== undefined ? duration : state.duration,
          isLoading: currentTime > 0 ? false : state.isLoading,
        }));
      },

      setVolume: (volume) => set({ volume }),
      toggleShuffle: () => set((state) => ({ isShuffle: !state.isShuffle })),
      toggleRepeat: () =>
        set((state) => {
          const next: RepeatMode =
            state.repeatMode === 'off' ? 'all' : state.repeatMode === 'all' ? 'one' : 'off';
          return { repeatMode: next };
        }),

      setFullPlayerOpen: (open) => set({ isFullPlayerOpen: open }),
      setActiveTab: (tab) => set({ activeTab: tab }),

      toggleFavorite: (track) =>
        set((state) => {
          const exists = state.favorites.some((t) => t.id === track.id);
          const nextFavorites = exists
            ? state.favorites.filter((t) => t.id !== track.id)
            : [{ ...track, addedAt: Date.now() }, ...state.favorites];
          return { favorites: nextFavorites };
        }),

      isFavorite: (trackId) => get().favorites.some((t) => t.id === trackId),

      saveTrackToTelegram: (track, channelId) =>
        set((state) => {
          const exists = state.savedTracks.some((t) => t.id === track.id);
          if (exists) return state;
          const newTrack: MusicTrack = {
            ...track,
            savedToTelegram: true,
            channelId: channelId || 'default',
            addedAt: Date.now(),
          };
          return { savedTracks: [newTrack, ...state.savedTracks] };
        }),

      removeTrackFromTelegram: (trackId) =>
        set((state) => ({
          savedTracks: state.savedTracks.filter((t) => t.id !== trackId),
        })),

      isTrackSavedToTelegram: (trackId) =>
        get().savedTracks.some((t) => t.id === trackId),

      clearHistory: () => set({ history: [] }),
    }),
    {
      name: 'telegram-music-storage-v1',
      partialize: (state) => ({
        favorites: state.favorites,
        savedTracks: state.savedTracks,
        history: state.history,
        volume: state.volume,
        isShuffle: state.isShuffle,
        repeatMode: state.repeatMode,
      }),
    }
  )
);
