'use client';
import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useYouTubeStore, type YouTubeVideo, type YouTubeChannel } from '@/store/youtube.store';
import { useDialogsStore } from '@/store/dialogs.store';
import {
  extractYouTubeId,
  fetchYouTubeMetadata,
  searchYouTubeVideos,
  fetchDynamicCategoryVideos,
  fetchCategoryVideosPage,
  fetchYouTubeChannelDetails,
  fetchRelatedVideos,
  fetchChannelVideos,
} from '@/services/youtube.service';
import { unlockAndStartBackgroundAudio } from '@/services/youtubeBackgroundAudio.service';

import { YouTubeHeader } from './components/YouTubeHeader';
import { CategoryTabs, type CategoryFilter } from './components/CategoryTabs';
import { YouTubeFeedView } from './components/YouTubeFeedView';
import { YouTubeChannelView } from './components/YouTubeChannelView';
import { YouTubePlayerView } from './components/YouTubePlayerView';

export default function YouTubeScreen() {
  const router = useRouter();
  const {
    currentVideo,
    playerMode,
    playVideo,
    closePlayer,
    setPlayerMode,
    favorites,
    toggleFavorite,
    isFavorite,
    history,
    channels,
    toggleLike,
    isLiked,
    toggleChannelSubscription,
    isChannelSubscribed,
  } = useYouTubeStore();

  const dialogs = useDialogsStore((s) => s.dialogs);

  // Search state
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [isResolving, setIsResolving] = useState(false);
  const [liveResults, setLiveResults] = useState<YouTubeVideo[] | null>(null);
  const searchSeqRef = useRef(0);

  const cancelSearch = useCallback(() => {
    searchSeqRef.current += 1;
    setIsSearching(false);
  }, []);

  // Determine current active view (declared before effects to avoid TDZ ReferenceError)
  // 'bar' is the minimized mini player, so it does not occupy the watch view.
  const isWatchView = Boolean(currentVideo && (playerMode === 'pip' || playerMode === 'expanded'));

  // Feed state
  const [activeCategory, setActiveCategory] = useState<CategoryFilter>('all');
  const [categoryVideos, setCategoryVideos] = useState<YouTubeVideo[]>([]);
  const [isLoadingFeed, setIsLoadingFeed] = useState(false);
  const [feedPage, setFeedPage] = useState(0);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);

  // Channel state
  const [selectedChannel, setSelectedChannel] = useState<{
    name: string;
    avatar?: string;
    id?: string;
    url?: string;
    cover?: string;
    subscribers?: string;
  } | null>(null);
  const [channelVideos, setChannelVideos] = useState<YouTubeVideo[]>([]);
  const [isLoadingChannel, setIsLoadingChannel] = useState(false);
  const [relatedVideos, setRelatedVideos] = useState<YouTubeVideo[]>([]);

  // Real related videos from YouTube for the currently playing video
  useEffect(() => {
    const id = currentVideo?.id;
    if (!id) {
      setRelatedVideos([]);
      return;
    }
    let cancelled = false;
    setRelatedVideos([]);
    fetchRelatedVideos(id)
      .then((vids) => {
        if (!cancelled) setRelatedVideos(vids);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [currentVideo?.id]);

  // Scroll and Player Refs
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const playerContainerRef = useRef<HTMLDivElement>(null);

  // ── Bulletproof Instant Scroll to Top ──
  const scrollToTop = useCallback(() => {
    const snap = () => {
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
      }
      window.scrollTo(0, 0);
      if (document.documentElement) document.documentElement.scrollTop = 0;
      if (document.body) document.body.scrollTop = 0;
    };

    snap();
    requestAnimationFrame(snap);
    setTimeout(snap, 30);
    setTimeout(snap, 100);
  }, []);

  // Guarantee that entering watch mode resets scroll directly to top
  useEffect(() => {
    if (isWatchView) {
      scrollToTop();
      const t1 = setTimeout(scrollToTop, 50);
      const t2 = setTimeout(scrollToTop, 150);
      const t3 = setTimeout(scrollToTop, 300);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
        clearTimeout(t3);
      };
    }
  }, [currentVideo?.id, isWatchView, scrollToTop]);

  // ── Video Play Handler ──
  const handlePlayVideo = useCallback(
    (video: YouTubeVideo) => {
      unlockAndStartBackgroundAudio(video);
      setSelectedChannel(null);
      setIsSearchOpen(false);
      playVideo(video, 'pip');
      scrollToTop();
      try {
        window.history.pushState({ view: 'watch', videoId: video.id }, '');
      } catch {}
    },
    [playVideo, scrollToTop]
  );

  // ── Channel Navigation Handler ──
  const openChannel = useCallback(
    async (channel: {
      name: string;
      avatar?: string;
      id?: string;
      url?: string;
      cover?: string;
      subscribers?: string;
    }) => {
      setSelectedChannel(channel);
      setIsLoadingChannel(true);
      scrollToTop();
      try {
        window.history.pushState({ view: 'channel', name: channel.name }, '');
      } catch {}

      try {
        const [vids, channelDetails] = await Promise.all([
          fetchChannelVideos(channel.id || '', channel.url || '', channel.name),
          fetchYouTubeChannelDetails(channel.id || '', channel.name),
        ]);

        setChannelVideos(vids);

        if (channelDetails) {
          setSelectedChannel((prev) =>
            prev
              ? {
                  ...prev,
                  avatar: channelDetails.avatar || prev.avatar || (vids.length > 0 ? vids[0].channelAvatar : undefined),
                  cover: channelDetails.cover || prev.cover || (vids.length > 0 ? vids[0].thumbnail : undefined),
                  id: channelDetails.id || prev.id,
                  subscribers: channelDetails.subscribers || prev.subscribers,
                }
              : null
          );
        } else if (vids.length > 0) {
          setSelectedChannel((prev) =>
            prev
              ? {
                  ...prev,
                  avatar: prev.avatar || vids[0].channelAvatar,
                  cover: prev.cover || vids[0].thumbnail,
                }
              : null
          );
        }
      } catch {
        setChannelVideos([]);
      } finally {
        setIsLoadingChannel(false);
      }
    },
    [scrollToTop]
  );

  // ── Unified, Conflict-Free Navigation Back Handler ──
  const handleBack = useCallback(() => {
    if (isSearchOpen) {
      setIsSearchOpen(false);
      return;
    }
    if (selectedChannel) {
      setSelectedChannel(null);
      scrollToTop();
      return;
    }
    if (currentVideo && playerMode !== 'closed') {
      closePlayer();
      scrollToTop();
      return;
    }
    if (liveResults !== null || isSearching) {
      cancelSearch();
      setLiveResults(null);
      scrollToTop();
      return;
    }
    // Return to Tools screen smoothly
    router.push('/tools');
  }, [
    isSearchOpen,
    selectedChannel,
    currentVideo,
    playerMode,
    liveResults,
    isSearching,
    cancelSearch,
    closePlayer,
    scrollToTop,
    router,
  ]);

  // ── Sync with Device / Browser PopState ──
  useEffect(() => {
    const handlePopState = () => {
      if (isSearchOpen) {
        setIsSearchOpen(false);
      } else if (selectedChannel) {
        setSelectedChannel(null);
      } else if (currentVideo && playerMode !== 'closed') {
        closePlayer();
      } else if (liveResults !== null || isSearching) {
        cancelSearch();
        setLiveResults(null);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [isSearchOpen, selectedChannel, currentVideo, playerMode, liveResults, isSearching, cancelSearch, closePlayer]);

  // ── Category Feed Loader ──
  const loadCategoryFeed = useCallback(async (cat: CategoryFilter, isShuffle: boolean = false) => {
    if (cat === 'favorites' || cat === 'history' || cat === 'following') return;
    setIsLoadingFeed(true);
    setCategoryVideos([]);
    setFeedPage(0);
    setHasMore(true);
    try {
      const vids = await fetchDynamicCategoryVideos(cat, isShuffle);
      setCategoryVideos(vids);
    } catch {
      // ignore
    } finally {
      setIsLoadingFeed(false);
    }
  }, []);

  useEffect(() => {
    loadCategoryFeed(activeCategory);
  }, [activeCategory, loadCategoryFeed]);

  // ── Infinite Scroll: Load More Videos ──
  const handleLoadMore = useCallback(async () => {
    if (
      isLoadingMore ||
      isLoadingFeed ||
      activeCategory === 'favorites' ||
      activeCategory === 'history' ||
      activeCategory === 'following' ||
      liveResults !== null ||
      !hasMore
    ) {
      return;
    }

    setIsLoadingMore(true);
    try {
      const nextPage = feedPage + 1;
      const moreVideos = await fetchCategoryVideosPage(activeCategory, nextPage);
      if (moreVideos && moreVideos.length > 0) {
        setCategoryVideos((prev) => {
          const existingIds = new Set(prev.map((v) => v.id));
          const uniqueNew = moreVideos.filter((v) => !existingIds.has(v.id));
          return [...prev, ...uniqueNew];
        });
        setFeedPage(nextPage);
      } else {
        setHasMore(false);
      }
    } catch {
      // ignore
    } finally {
      setIsLoadingMore(false);
    }
  }, [isLoadingMore, isLoadingFeed, activeCategory, liveResults, hasMore, feedPage]);

  // ── Search Submission Handler ──
  const handleSearchSubmit = useCallback(
    async (rawQuery: string) => {
      const query = rawQuery.trim();
      if (!query) return;

      searchSeqRef.current += 1;
      const seq = searchSeqRef.current;
      setIsSearching(false);
      setIsResolving(false);

      const videoId = extractYouTubeId(query);
      if (videoId) {
        setIsResolving(true);
        try {
          const meta = await fetchYouTubeMetadata(videoId);
          if (searchSeqRef.current !== seq) return;
          const newVideo: YouTubeVideo = {
            id: videoId,
            title: meta?.title || `YouTube Video (${videoId})`,
            channel: meta?.channel || 'YouTube',
            thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            duration: 'YouTube',
            category: 'trending',
          };
          handlePlayVideo(newVideo);
          setIsSearchOpen(false);
        } catch {
          // ignore
        } finally {
          if (searchSeqRef.current === seq) setIsResolving(false);
        }
        return;
      }

      // Settle the header, tabs and keyboard once on submit; progress shows inline in the feed
      setIsSearchOpen(false);
      setIsSearching(true);
      setSelectedChannel(null);
      closePlayer();
      scrollToTop();
      try {
        const results = await searchYouTubeVideos(query);
        if (searchSeqRef.current !== seq) return;
        setLiveResults(results);
        scrollToTop();
      } catch {
        // ignore
      } finally {
        if (searchSeqRef.current === seq) setIsSearching(false);
      }
    },
    [handlePlayVideo, scrollToTop, closePlayer]
  );

  // ── Displayed Videos ──
  const isLocalCategory =
    activeCategory === 'favorites' ||
    activeCategory === 'history' ||
    activeCategory === 'following';

  const displayedVideos = useMemo(() => {
    if (liveResults !== null) return liveResults;
    if (activeCategory === 'history') return history;
    if (activeCategory === 'favorites') return favorites;
    if (activeCategory === 'following') return [];
    return categoryVideos;
  }, [liveResults, activeCategory, favorites, history, categoryVideos]);

  // ── Up Next Recommendations (Watch Mode) ──
  // Real YouTube related videos when available; the loaded category feed otherwise.
  const upNextVideos = useMemo(() => {
    if (!currentVideo) return [];
    const pool = relatedVideos.length > 0 ? relatedVideos : categoryVideos;
    return pool.filter((v) => v.id !== currentVideo.id && v.id).slice(0, 12);
  }, [currentVideo, relatedVideos, categoryVideos]);

  return (
    <div
      ref={scrollContainerRef}
      onScroll={() => {
        if (!scrollContainerRef.current || isLoadingMore || isLoadingFeed || isLocalCategory || liveResults !== null || !hasMore) {
          return;
        }
        const { scrollTop, scrollHeight, clientHeight } = scrollContainerRef.current;
        if (scrollHeight - scrollTop - clientHeight < 400) {
          handleLoadMore();
        }
      }}
      className="flex-1 flex flex-col h-full bg-tg-bg overflow-y-auto scrollbar-hide pb-28 xl:pb-8 select-none"
    >
      {/* ── Top Unified Sticky Header ── */}
      <div className="safe-top border-b border-tg-border/20 sticky top-0 bg-tg-bg/95 backdrop-blur-md z-30">
        <YouTubeHeader
          isSearchOpen={isSearchOpen}
          setIsSearchOpen={setIsSearchOpen}
          selectedChannel={selectedChannel}
          onBack={handleBack}
          onSearchSubmit={handleSearchSubmit}
          onShuffle={() => loadCategoryFeed(activeCategory, true)}
          onLogoClick={() => {
            cancelSearch();
            closePlayer();
            setSelectedChannel(null);
            setLiveResults(null);
            setActiveCategory('all');
            scrollToTop();
          }}
          isSearchingOrResolving={isSearching || isResolving}
        />

        {/* ── Category Filter Tabs (Visible only in Home Browse Mode) ── */}
        {!isWatchView && !selectedChannel && !isSearchOpen && (
          <CategoryTabs
            activeCategory={activeCategory}
            onSelectCategory={(cat) => {
              cancelSearch();
              setActiveCategory(cat);
              setLiveResults(null);
              setFeedPage(0);
              setHasMore(true);
            }}
            savedCount={favorites.length}
            historyCount={history.length}
            followingCount={channels.length}
          />
        )}
      </div>

      {/* ── Main View Router ── */}
      {selectedChannel ? (
        <YouTubeChannelView
          channel={selectedChannel}
          videos={channelVideos}
          isLoading={isLoadingChannel}
          onPlayVideo={handlePlayVideo}
          isSubscribed={isChannelSubscribed({
            id: selectedChannel.id,
            name: selectedChannel.name,
          })}
          onToggleSubscribe={() =>
            toggleChannelSubscription({
              id: selectedChannel.id,
              name: selectedChannel.name,
              avatar: selectedChannel.avatar,
              subscribers: selectedChannel.subscribers,
            })
          }
        />
      ) : isWatchView && currentVideo ? (
        <YouTubePlayerView
          currentVideo={currentVideo}
          upNextVideos={upNextVideos}
          isFavorite={isFavorite(currentVideo.id)}
          onToggleFavorite={() => toggleFavorite(currentVideo)}
          isLiked={isLiked(currentVideo.id)}
          onToggleLike={() => toggleLike(currentVideo.id)}
          isSubscribed={isChannelSubscribed({
            id: currentVideo.channelId,
            name: currentVideo.channel,
          })}
          onToggleSubscribe={() =>
            toggleChannelSubscription({
              id: currentVideo.channelId,
              name: currentVideo.channel,
              avatar: currentVideo.channelAvatar,
            })
          }
          onClosePlayer={() => {
            closePlayer();
            scrollToTop();
          }}
          onMinimizePlayer={() => {
            setPlayerMode('bar');
            scrollToTop();
          }}
          onPlayNextVideo={handlePlayVideo}
          onOpenChannel={openChannel}
          dialogs={dialogs}
          playerContainerRef={playerContainerRef}
        />
      ) : activeCategory === 'following' && liveResults === null ? (
        <div className="px-3.5 py-4 xl:px-6 w-full">
          {channels.length === 0 ? (
            <div className="py-16 text-center text-tg-text-hint space-y-2">
              <p className="text-sm font-semibold text-tg-text">No subscriptions yet</p>
              <p className="text-xs max-w-xs mx-auto">
                Open any video's channel and tap Subscribe to follow it here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {channels.map((channel: YouTubeChannel) => (
                <div
                  key={channel.id || channel.name}
                  className="rounded-2xl border border-tg-border/25 bg-tg-surface/60 p-3.5 flex items-center gap-3"
                >
                  <div
                    onClick={() => openChannel(channel)}
                    className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer group"
                  >
                    {channel.avatar ? (
                      <img
                        src={channel.avatar}
                        alt={channel.name}
                        className="w-10 h-10 min-w-[40px] rounded-full object-cover ring-1 ring-tg-border/30 bg-tg-surface"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    ) : (
                      <div className="w-10 h-10 min-w-[40px] rounded-full bg-gradient-to-tr from-rose-500 to-amber-500 text-white font-bold text-sm flex items-center justify-center">
                        {channel.name.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-tg-text truncate group-hover:text-tg-blue transition-colors">
                        {channel.name}
                      </p>
                      <p className="text-[11px] text-tg-text-hint truncate">
                        {channel.subscribers || 'Subscribed'}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => toggleChannelSubscription(channel)}
                    className="px-3 py-1.5 rounded-full bg-tg-surface border border-tg-border/40 text-[11px] font-semibold text-tg-text-hint hover:text-rose-400 hover:border-rose-400/40 active:scale-95 transition-all shrink-0"
                  >
                    Unfollow
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <YouTubeFeedView
          displayedVideos={displayedVideos}
          isLoadingFeed={isLoadingFeed}
          isLoadingMore={isLoadingMore}
          isSearching={isSearching}
          liveResults={liveResults}
          onResetSearch={() => {
            cancelSearch();
            setLiveResults(null);
            setFeedPage(0);
            setHasMore(true);
          }}
          activeCategory={activeCategory}
          currentVideoId={currentVideo?.id}
          isFavorite={isFavorite}
          onToggleFavorite={toggleFavorite}
          onPlayVideo={handlePlayVideo}
          onOpenChannel={openChannel}
          onLoadMore={handleLoadMore}
          hasMore={isLocalCategory ? false : hasMore}
        />
      )}
    </div>
  );
}
