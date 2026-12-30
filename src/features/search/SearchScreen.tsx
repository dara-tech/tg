'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Avatar }   from '@/components/ui/Avatar';
import { useDialogsStore } from '@/store/dialogs.store';
import { isMTProtoConfigured, searchGlobal, type RealDialogItem } from '@/services/telegram.real';

export default function SearchScreen() {
  const router  = useRouter();
  const [q, setQ] = useState('');
  const { dialogs } = useDialogsStore();
  const [remote, setRemote] = useState<{ q: string; items: RealDialogItem[] } | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  const trimmed = q.trim();

  useEffect(() => {
    if (!trimmed || !isMTProtoConfigured()) {
      setRemote(null);
      setIsSearching(false);
      return;
    }
    let cancelled = false;
    setIsSearching(true);
    const timer = setTimeout(() => {
      searchGlobal(trimmed)
        .then((items) => {
          if (!cancelled) setRemote({ q: trimmed.toLowerCase(), items });
        })
        .catch(() => {
          if (!cancelled) setRemote(null);
        })
        .finally(() => {
          if (!cancelled) setIsSearching(false);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [trimmed]);

  const localResults = trimmed
    ? dialogs.filter(d => d.title.toLowerCase().includes(trimmed.toLowerCase()))
    : [];

  const remoteItems = remote && trimmed && remote.q === trimmed.toLowerCase() ? remote.items : [];
  const seen = new Set(localResults.map((d) => d.id));
  const results = [...localResults, ...remoteItems.filter((r) => !seen.has(r.id))];
  const waiting = isSearching && results.length === 0;

  return (
    <div className="flex flex-col h-full bg-tg-bg">
      <div className="flex items-center gap-2 px-3 pt-3 pb-3 safe-top bg-tg-bg border-b border-tg-border/20 [data-theme='manga']_&:border-b-0 [data-theme='zen']_&:border-b-0">
        <div className="relative flex-1">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-tg-text-hint" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z"/>
          </svg>
          <input
            autoFocus
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Search"
            className="w-full bg-tg-surface rounded-xl pl-9 pr-9 py-2.5 text-sm text-tg-text placeholder:text-tg-text-hint focus:outline-none"
          />
          {isSearching && (
            <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-tg-blue animate-spin pointer-events-none" />
          )}
        </div>
        <button onClick={() => router.back()} className="text-tg-blue text-sm font-medium shrink-0">Cancel</button>
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-hide">
        {!trimmed && (
          <p className="text-tg-text-hint text-sm text-center mt-16">
            Search for chats, contacts, and messages
          </p>
        )}
        {trimmed && results.length === 0 && waiting && (
          <p className="text-tg-text-hint text-sm text-center mt-16 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-tg-blue" />
            <span>Searching…</span>
          </p>
        )}
        {trimmed && results.length === 0 && !waiting && (
          <p className="text-tg-text-hint text-sm text-center mt-16">No results for &ldquo;{q}&rdquo;</p>
        )}
        {results.map(d => (
          <button key={d.id} onClick={() => router.push(`/chat/${d.id}`)}
            className="w-full flex items-center gap-3 px-4 py-3 active:bg-tg-surface">
            <Avatar letters={d.avatarLetters} color={d.avatarColor} />
            <div className="text-left flex-1">
              <p className="text-tg-text font-medium text-sm">{d.title}</p>
              <p className="text-tg-text-hint text-xs capitalize">{d.peerType}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
