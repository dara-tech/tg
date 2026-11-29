import React, { useState, useRef, useEffect, useCallback, memo } from 'react';
import {
  Search,
  ArrowLeft,
  X,
  Shuffle,
  Loader2,
  Clock,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  fetchDailymotionSuggestions,
  extractDailymotionId,
} from '@/services/dailymotion.service';

interface DailymotionHeaderProps {
  isSearchOpen: boolean;
  setIsSearchOpen: (open: boolean) => void;
  selectedChannel: { name: string } | null;
  onBack: () => void;
  onSearchSubmit: (query: string) => void;
  onShuffle: () => void;
  onLogoClick: () => void;
  isSearching?: boolean;
}

const RECENT_SEARCHES_KEY = 'dailymotion_recent_searches';

export const DailymotionHeader = memo(function DailymotionHeader({
  isSearchOpen,
  setIsSearchOpen,
  selectedChannel,
  onBack,
  onSearchSubmit,
  onShuffle,
  onLogoClick,
  isSearching = false,
}: DailymotionHeaderProps) {
  const [inputValue, setInputValue] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [selectedIndex, setSelectedIndex] = useState<number>(-1);

  const searchBoxRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Load recent searches from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem(RECENT_SEARCHES_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          setRecentSearches(parsed.slice(0, 6));
        }
      }
    } catch {}
  }, []);

  const saveRecentSearch = useCallback((term: string) => {
    const clean = term.trim();
    if (!clean || clean.length < 2) return;
    setRecentSearches((prev) => {
      const updated = [clean, ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
      try {
        localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(updated));
      } catch {}
      return updated;
    });
  }, []);

  const clearRecentSearches = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setRecentSearches([]);
    try {
      localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch {}
  }, []);

  // Focus input when search opens
  useEffect(() => {
    if (isSearchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 80);
      setShowDropdown(true);
      setSelectedIndex(-1);
    } else {
      setShowDropdown(false);
      setSelectedIndex(-1);
    }
  }, [isSearchOpen]);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Fetch search suggestions debounced
  useEffect(() => {
    const q = inputValue.trim();
    if (q.length < 2 || extractDailymotionId(q)) {
      setSuggestions([]);
      return;
    }

    const timer = setTimeout(async () => {
      const list = await fetchDailymotionSuggestions(q);
      setSuggestions(list);
      setSelectedIndex(-1);
      if (list.length > 0) {
        setShowDropdown(true);
      }
    }, 180);

    return () => clearTimeout(timer);
  }, [inputValue]);

  const handleSubmit = useCallback(
    (text?: string) => {
      const query = (text ?? inputValue).trim();
      if (!query) return;
      saveRecentSearch(query);
      setShowDropdown(false);
      onSearchSubmit(query);
    },
    [inputValue, onSearchSubmit, saveRecentSearch]
  );

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setInputValue(text);
        handleSubmit(text);
      }
    } catch {}
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const activeList = inputValue.trim().length >= 2 ? suggestions : recentSearches;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (activeList.length > 0) {
        setSelectedIndex((prev) => (prev < activeList.length - 1 ? prev + 1 : 0));
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (activeList.length > 0) {
        setSelectedIndex((prev) => (prev > 0 ? prev - 1 : activeList.length - 1));
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (selectedIndex >= 0 && activeList[selectedIndex]) {
        const chosen = activeList[selectedIndex];
        setInputValue(chosen);
        handleSubmit(chosen);
      } else {
        handleSubmit(inputValue);
      }
    } else if (e.key === 'Escape') {
      setShowDropdown(false);
    }
  };

  // Helper to highlight matching text
  const renderHighlighted = (text: string, query: string) => {
    if (!query) return text;
    const index = text.toLowerCase().indexOf(query.toLowerCase());
    if (index === -1) return text;
    const before = text.substring(0, index);
    const match = text.substring(index, index + query.length);
    const after = text.substring(index + query.length);
    return (
      <>
        {before}
        <span className="font-bold text-[#0066dc]">{match}</span>
        {after}
      </>
    );
  };

  // ── Mode 1: Search Input Active ──
  if (isSearchOpen) {
    const isShowingSuggestions = inputValue.trim().length >= 2 && suggestions.length > 0;
    const isShowingRecent = inputValue.trim().length < 2 && recentSearches.length > 0;

    return (
      <div className="px-3.5 py-2.5 flex items-center gap-2 relative" ref={searchBoxRef}>
        <button
          onClick={() => {
            setIsSearchOpen(false);
            setShowDropdown(false);
          }}
          className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/30 flex items-center justify-center text-tg-text-secondary hover:text-tg-text active:scale-95 transition-transform shrink-0"
          aria-label="Back"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="flex-1 relative flex items-center">
          <input
            ref={searchInputRef}
            type="text"
            value={inputValue}
            onFocus={() => setShowDropdown(true)}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search Dailymotion (movies, drama, creators)…"
            className="w-full bg-tg-surface text-tg-text placeholder-tg-text-hint text-xs rounded-full pl-4 pr-16 py-2 border border-tg-border/40 focus:outline-none focus:border-[#0066dc] transition-colors"
            autoFocus
          />

          <div className="absolute right-2 flex items-center gap-1">
            {isSearching ? (
              <Loader2 className="w-4 h-4 text-[#0066dc] animate-spin mr-1" />
            ) : inputValue ? (
              <button
                onClick={() => {
                  setInputValue('');
                  setSuggestions([]);
                  setShowDropdown(true);
                  searchInputRef.current?.focus();
                }}
                className="p-1 text-tg-text-hint hover:text-tg-text"
              >
                <X className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={handlePasteClipboard}
                className="px-2 py-0.5 rounded-full text-[11px] font-medium text-tg-text-secondary hover:text-tg-text hover:bg-tg-bg-secondary transition-colors"
              >
                Paste
              </button>
            )}
          </div>
        </div>

        {/* ── Dropdown: Real-Time Suggestions OR Recent Searches ── */}
        {showDropdown && (isShowingSuggestions || isShowingRecent) && (
          <div className="absolute top-[48px] left-3.5 right-3.5 z-40 bg-tg-surface border border-tg-border/40 rounded-2xl shadow-2xl overflow-hidden py-1.5 backdrop-blur-md">
            {/* Header for Recent Searches */}
            {isShowingRecent && (
              <div className="px-3.5 py-1.5 flex items-center justify-between text-[11px] text-tg-text-hint border-b border-tg-border/15">
                <span className="font-semibold flex items-center gap-1">
                  <Clock className="w-3 h-3 text-tg-text-hint" />
                  Recent Searches
                </span>
                <button
                  onClick={clearRecentSearches}
                  className="text-[10px] text-tg-text-hint hover:text-rose-500 transition-colors flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear
                </button>
              </div>
            )}

            {/* List Items */}
            {isShowingSuggestions
              ? suggestions.map((s, idx) => {
                  const isSelected = selectedIndex === idx;
                  return (
                    <div
                      key={idx}
                      onClick={() => {
                        setInputValue(s);
                        handleSubmit(s);
                      }}
                      className={`px-3.5 py-2 flex items-center gap-2.5 cursor-pointer text-xs transition-colors ${
                        isSelected
                          ? 'bg-[#0066dc]/15 text-[#0066dc]'
                          : 'text-tg-text hover:bg-tg-bg-secondary'
                      }`}
                    >
                      <Search className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-[#0066dc]' : 'text-tg-text-hint'}`} />
                      <span className="truncate flex-1">
                        {renderHighlighted(s, inputValue.trim())}
                      </span>
                      <span className="text-[10px] text-tg-text-hint opacity-60">↵</span>
                    </div>
                  );
                })
              : recentSearches.map((term, idx) => {
                  const isSelected = selectedIndex === idx;
                  return (
                    <div
                      key={idx}
                      onClick={() => {
                        setInputValue(term);
                        handleSubmit(term);
                      }}
                      className={`px-3.5 py-2 flex items-center gap-2.5 cursor-pointer text-xs transition-colors ${
                        isSelected
                          ? 'bg-[#0066dc]/15 text-[#0066dc]'
                          : 'text-tg-text hover:bg-tg-bg-secondary'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5 text-tg-text-hint shrink-0" />
                      <span className="truncate flex-1">{term}</span>
                      <span className="text-[10px] text-tg-text-hint opacity-60">↵</span>
                    </div>
                  );
                })}
          </div>
        )}
      </div>
    );
  }

  // ── Mode 2: Channel View ──
  if (selectedChannel) {
    return (
      <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={onBack}
            className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/30 flex items-center justify-center text-tg-text-secondary hover:text-tg-text active:scale-95 transition-transform shrink-0"
            aria-label="Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h2 className="text-[16px] font-bold text-tg-text truncate leading-none">
            {selectedChannel.name}
          </h2>
        </div>

        <button
          onClick={() => setIsSearchOpen(true)}
          className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/30 flex items-center justify-center text-tg-text-secondary hover:text-tg-text active:scale-95 transition-transform"
          aria-label="Search"
        >
          <Search className="w-4 h-4" />
        </button>
      </div>
    );
  }

  // ── Mode 3: Official Dailymotion Home Feed Navbar ──
  return (
    <div className="px-3.5 pt-2 pb-2 flex items-center justify-between gap-3">
      {/* Official Dailymotion Logo */}
      <button
        onClick={onLogoClick}
        className="flex items-center gap-2 group active:scale-95 transition-transform focus:outline-none"
      >
        <div className="w-7 h-7 rounded-lg overflow-hidden flex items-center justify-center bg-white shadow-xs p-0.5">
          <img
            src="/icons/dailymotion.svg"
            alt="Dailymotion"
            className="w-full h-full object-contain"
          />
        </div>
        <span className="text-[17px] font-black tracking-tighter text-tg-text">
          dailymotion
        </span>
      </button>

      {/* Right Controls: Search & Shuffle */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={() => setIsSearchOpen(true)}
          className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/30 flex items-center justify-center text-tg-text-secondary hover:text-tg-text active:scale-95 transition-transform shadow-xs"
          aria-label="Search"
        >
          <Search className="w-4 h-4" />
        </button>

        <button
          onClick={onShuffle}
          className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/30 flex items-center justify-center text-tg-text-secondary hover:text-tg-text active:scale-95 transition-transform shadow-xs"
          aria-label="Shuffle popular"
          title="Shuffle videos"
        >
          <Shuffle className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
});
