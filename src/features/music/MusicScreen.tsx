'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, Search, Library, Compass, Sparkles } from 'lucide-react';
import { MusicReelStudio } from './components/MusicReelStudio';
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
  const [showStudio, setShowStudio] = useState(false);

  return (
    <div className="flex-1 flex flex-col h-full bg-tg-bg overflow-hidden select-none relative">
      {/* ── Top Header (Apple Music iOS Style - Borderless) ── */}
      <header className="sticky top-0 z-20 shrink-0 bg-tg-bg/95 backdrop-blur-2xl safe-top">
        <div className="relative flex items-center justify-between px-3 h-12">
          {/* Left: Back to Tools */}
          <button
            onClick={() => router.push('/tools')}
            className="w-8 h-8 rounded-full bg-tg-bg-secondary hover:bg-tg-surface text-tg-text flex items-center justify-center active:scale-95 transition-all z-10 cursor-pointer"
            title="Back to Tools"
            aria-label="Back to Tools"
          >
            <ChevronLeft className="w-4 h-4 stroke-[2.5] -ml-0.5" />
          </button>

          {/* Center: Title Centered (No Icon) */}
          <h1 className="absolute left-1/2 -translate-x-1/2 text-base font-bold text-tg-text tracking-tight pointer-events-none">
            Music
          </h1>

          {/* Right: Tab Selector Pills (Borderless) */}
          <div className="flex items-center gap-1.5 z-10">
            <button
              onClick={() => setActiveTab('explore')}
              className={clsx(
                'w-8 h-8 rounded-full flex items-center justify-center active:scale-95 transition-all cursor-pointer',
                activeTab === 'explore'
                  ? 'bg-rose-500 text-white font-bold'
                  : 'bg-tg-surface text-tg-text-secondary hover:text-tg-text'
              )}
              title="Explore Music"
            >
              <Compass className="w-4 h-4" />
            </button>

            <button
              onClick={() => setActiveTab('search')}
              className={clsx(
                'w-8 h-8 rounded-full flex items-center justify-center active:scale-95 transition-all cursor-pointer',
                activeTab === 'search'
                  ? 'bg-rose-500 text-white font-bold'
                  : 'bg-tg-surface text-tg-text-secondary hover:text-tg-text'
              )}
              title="Search Music"
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              onClick={() => {
                setShowStudio(false);
                setActiveTab('library');
              }}
              className={clsx(
                'w-8 h-8 rounded-full flex items-center justify-center active:scale-95 transition-all cursor-pointer',
                !showStudio && activeTab === 'library'
                  ? 'bg-rose-500 text-white font-bold'
                  : 'bg-tg-surface text-tg-text-secondary hover:text-tg-text'
              )}
              title="My Library"
            >
              <Library className="w-4 h-4" />
            </button>

            <button
              onClick={() => setShowStudio((v) => !v)}
              className={clsx(
                'w-8 h-8 rounded-full flex items-center justify-center active:scale-95 transition-all cursor-pointer',
                showStudio
                  ? 'bg-rose-500 text-white font-bold'
                  : 'bg-tg-surface text-tg-text-secondary hover:text-tg-text'
              )}
              title="Music Reel Studio"
            >
              <Sparkles className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* ── Scrollable Body ── */}
      <div className="flex-1 overflow-y-auto scrollbar-hide pt-3">
        {showStudio ? (
          <MusicReelStudio />
        ) : (
          <>
            {activeTab === 'explore' && <MusicExploreView />}
            {activeTab === 'search' && <MusicSearchView />}
            {activeTab === 'library' && <MusicLibraryView />}
          </>
        )}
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
