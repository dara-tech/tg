'use client';
import { useRouter } from 'next/navigation';
import { ChevronLeft, Search, Library, Compass } from 'lucide-react';
import { useMusicStore } from '@/store/music.store';
import { MusicExploreView } from './components/MusicExploreView';
import { MusicSearchView } from './components/MusicSearchView';
import { MusicLibraryView } from './components/MusicLibraryView';
import { MusicMiniPlayer } from './components/MusicMiniPlayer';
import { MusicFullPlayerModal } from './components/MusicFullPlayerModal';
import { MusicAudioController } from './components/MusicAudioController';
import clsx from 'clsx';

export default function MusicScreen() {
  const router = useRouter();
  const { activeTab, setActiveTab } = useMusicStore();

  return (
    <div className="flex-1 flex flex-col h-full bg-tg-bg overflow-hidden select-none relative">
      {/* ── Top Header (Apple Music iOS Style) ── */}
      <header className="sticky top-0 z-20 shrink-0 bg-tg-bg/95 backdrop-blur-2xl border-b border-tg-border/15 safe-top">
        <div className="flex items-center justify-between px-3 h-13">
          {/* Left: Back to Tools */}
          <button
            onClick={() => router.push('/tools')}
            className="w-8 h-8 rounded-full bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-text flex items-center justify-center active:scale-95 transition-all shadow-xs z-10 cursor-pointer"
            title="Back to Tools"
            aria-label="Back to Tools"
          >
            <ChevronLeft className="w-4 h-4 stroke-[2.5] -ml-0.5" />
          </button>

          {/* Center: Title & Icon */}
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-lg overflow-hidden shrink-0 shadow-xs">
              <img
                src="/icons/music.png"
                alt="Music"
                className="w-full h-full object-contain"
              />
            </div>
            <h1 className="text-sm font-bold text-tg-text tracking-tight">Music</h1>
          </div>

          {/* Right: Tab Selector Pills */}
          <div className="flex items-center gap-1 z-10">
            <button
              onClick={() => setActiveTab('explore')}
              className={clsx(
                'w-8 h-8 rounded-full flex items-center justify-center active:scale-95 transition-all cursor-pointer border',
                activeTab === 'explore'
                  ? 'bg-rose-500 text-white border-rose-500 shadow-xs'
                  : 'bg-tg-surface text-tg-text-secondary hover:text-tg-text border-tg-border/30'
              )}
              title="Explore Music"
            >
              <Compass className="w-4 h-4" />
            </button>

            <button
              onClick={() => setActiveTab('search')}
              className={clsx(
                'w-8 h-8 rounded-full flex items-center justify-center active:scale-95 transition-all cursor-pointer border',
                activeTab === 'search'
                  ? 'bg-rose-500 text-white border-rose-500 shadow-xs'
                  : 'bg-tg-surface text-tg-text-secondary hover:text-tg-text border-tg-border/30'
              )}
              title="Search Music"
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              onClick={() => setActiveTab('library')}
              className={clsx(
                'w-8 h-8 rounded-full flex items-center justify-center active:scale-95 transition-all cursor-pointer border',
                activeTab === 'library'
                  ? 'bg-rose-500 text-white border-rose-500 shadow-xs'
                  : 'bg-tg-surface text-tg-text-secondary hover:text-tg-text border-tg-border/30'
              )}
              title="My Library"
            >
              <Library className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* ── Scrollable Body ── */}
      <div className="flex-1 overflow-y-auto scrollbar-hide pt-3">
        {activeTab === 'explore' && <MusicExploreView />}
        {activeTab === 'search' && <MusicSearchView />}
        {activeTab === 'library' && <MusicLibraryView />}
      </div>

      {/* ── Floating Mini Player Bar ── */}
      <MusicMiniPlayer />

      {/* ── Full Player Modal ── */}
      <MusicFullPlayerModal />

      {/* ── Background Audio Controller ── */}
      <MusicAudioController />
    </div>
  );
}
