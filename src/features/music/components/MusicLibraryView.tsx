'use client';
import { useState } from 'react';
import { Play, Heart, Trash2, CloudCheck, Music, History, FolderHeart, Sparkles } from 'lucide-react';
import { useMusicStore } from '@/store/music.store';
import { type MusicTrack } from '@/services/music.service';
import { toast } from '@/components/ui/Toast';
import clsx from 'clsx';

export function MusicLibraryView() {
  const [subTab, setSubTab] = useState<'telegram' | 'favorites' | 'history'>('telegram');

  const {
    savedTracks,
    favorites,
    history,
    currentTrack,
    isPlaying,
    playTrack,
    removeTrackFromTelegram,
    toggleFavorite,
    clearHistory,
  } = useMusicStore();

  const activeList: MusicTrack[] =
    subTab === 'telegram' ? savedTracks : subTab === 'favorites' ? favorites : history;

  const handleRemoveSaved = (e: React.MouseEvent, trackId: string) => {
    e.stopPropagation();
    removeTrackFromTelegram(trackId);
    toast('Removed from Telegram Cloud Music', 'info');
  };

  return (
    <div className="space-y-4 px-4 pb-28">
      {/* ── Sub Navigation Tabs ── */}
      <div className="flex items-center gap-1.5 p-1 bg-tg-surface rounded-2xl border border-tg-border/30">
        <button
          onClick={() => setSubTab('telegram')}
          className={clsx(
            'flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer',
            subTab === 'telegram'
              ? 'bg-tg-bg text-rose-500 shadow-xs'
              : 'text-tg-text-hint hover:text-tg-text'
          )}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Telegram ({savedTracks.length})</span>
        </button>

        <button
          onClick={() => setSubTab('favorites')}
          className={clsx(
            'flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer',
            subTab === 'favorites'
              ? 'bg-tg-bg text-rose-500 shadow-xs'
              : 'text-tg-text-hint hover:text-tg-text'
          )}
        >
          <FolderHeart className="w-3.5 h-3.5" />
          <span>Favorites ({favorites.length})</span>
        </button>

        <button
          onClick={() => setSubTab('history')}
          className={clsx(
            'flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer',
            subTab === 'history'
              ? 'bg-tg-bg text-rose-500 shadow-xs'
              : 'text-tg-text-hint hover:text-tg-text'
          )}
        >
          <History className="w-3.5 h-3.5" />
          <span>History</span>
        </button>
      </div>

      {/* ── Banner when on Telegram tab ── */}
      {subTab === 'telegram' && (
        <div className="bg-gradient-to-r from-sky-500/10 via-rose-500/10 to-tg-surface p-3.5 rounded-2xl border border-sky-500/20 flex items-center justify-between">
          <div className="space-y-0.5">
            <h4 className="text-xs font-bold text-tg-text">Telegram Cloud Storage</h4>
            <p className="text-[11px] text-tg-text-hint">
              Unlimited permanent cloud storage for your music collection.
            </p>
          </div>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/20 text-sky-500 shrink-0">
            Unlimited
          </span>
        </div>
      )}

      {/* ── Clear history button ── */}
      {subTab === 'history' && history.length > 0 && (
        <div className="flex justify-end">
          <button
            onClick={clearHistory}
            className="text-xs text-rose-500 hover:underline cursor-pointer flex items-center gap-1"
          >
            <Trash2 className="w-3 h-3" />
            <span>Clear History</span>
          </button>
        </div>
      )}

      {/* ── Empty State ── */}
      {activeList.length === 0 ? (
        <div className="py-20 text-center space-y-3 bg-tg-surface/40 rounded-3xl border border-tg-border/20 p-6">
          <div className="w-16 h-16 rounded-3xl bg-rose-500/10 text-rose-500 flex items-center justify-center mx-auto shadow-xs">
            {subTab === 'telegram' ? (
              <Music className="w-8 h-8" />
            ) : subTab === 'favorites' ? (
              <Heart className="w-8 h-8" />
            ) : (
              <History className="w-8 h-8" />
            )}
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-tg-text">
              {subTab === 'telegram'
                ? 'No Telegram Music Saved'
                : subTab === 'favorites'
                ? 'No Favorite Songs'
                : 'No Listening History'}
            </h3>
            <p className="text-xs text-tg-text-hint max-w-xs mx-auto leading-relaxed">
              {subTab === 'telegram'
                ? 'Tap the cloud icon on any track to permanently save it to your private Telegram storage.'
                : subTab === 'favorites'
                ? 'Tap the heart icon on any song you love to add it to your personal favorites.'
                : 'Songs you play will appear here so you can easily replay them anytime.'}
            </p>
          </div>
        </div>
      ) : (
        /* ── Track List ── */
        <div className="space-y-1.5">
          {activeList.map((track, idx) => {
            const isCurrent = currentTrack?.id === track.id;
            const isPlayingThis = isCurrent && isPlaying;
            const isFav = favorites.some((t) => t.id === track.id);

            return (
              <div
                key={`${track.id}-${idx}`}
                onClick={() => playTrack(track, activeList)}
                className={clsx(
                  'flex items-center justify-between p-2.5 rounded-2xl transition-all cursor-pointer group active:scale-[0.99] border',
                  isCurrent
                    ? 'bg-rose-500/10 border-rose-500/30'
                    : 'bg-tg-surface/60 hover:bg-tg-surface border-tg-border/20'
                )}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="relative w-12 h-12 rounded-xl overflow-hidden bg-tg-bg-secondary shrink-0 shadow-xs border border-tg-border/20">
                    <img
                      src={track.thumbnail}
                      alt={track.title}
                      className="w-full h-full object-cover"
                    />
                    <div
                      className={clsx(
                        'absolute inset-0 bg-black/40 flex items-center justify-center transition-opacity',
                        isPlayingThis ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                      )}
                    >
                      <Play className="w-5 h-5 text-white fill-current ml-0.5" />
                    </div>
                  </div>

                  <div className="min-w-0 flex-1">
                    <h4
                      className={clsx(
                        'text-xs font-bold truncate',
                        isCurrent ? 'text-rose-500' : 'text-tg-text'
                      )}
                    >
                      {track.title}
                    </h4>
                    <p className="text-[11px] text-tg-text-hint truncate font-medium">
                      {track.artist}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 pl-2">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFavorite(track);
                    }}
                    className={clsx(
                      'p-1.5 rounded-full transition-colors cursor-pointer',
                      isFav ? 'text-rose-500' : 'text-tg-text-hint hover:text-tg-text'
                    )}
                    aria-label="Favorite"
                  >
                    <Heart className={clsx('w-4 h-4', isFav && 'fill-current')} />
                  </button>

                  {subTab === 'telegram' && (
                    <button
                      onClick={(e) => handleRemoveSaved(e, track.id)}
                      className="p-1.5 rounded-full text-tg-text-hint hover:text-rose-500 transition-colors cursor-pointer"
                      title="Remove from Telegram Library"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
