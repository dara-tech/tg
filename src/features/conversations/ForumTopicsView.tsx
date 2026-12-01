'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, Hash, Lock, Pin, Plus } from 'lucide-react';
import { ChannelsService } from '@/services/channels.service';
import { call as mtprotoCall } from '@/core/telegram/mtproto.client';
import { toast } from '@/components/ui/Toast';
import { Avatar } from '@/components/ui/Avatar';
import { useDialogsStore } from '@/store/dialogs.store';
import type { ForumTopicItem } from './ForumTopicsSheet';

interface RichTopicItem extends ForumTopicItem {
  lastMessage?: string;
  lastDate?: number;
}

const topicsCache = new Map<string, RichTopicItem[]>();

interface ForumTopicsViewProps {
  groupTitle: string;
  channelId: string | number;
  accessHash: string | bigint;
  onBack: () => void;
  onSelectTopic: (topic: ForumTopicItem) => void;
}

function topicColorHex(color?: number): string {
  if (!color) return '#0A84FF';
  return `#${(color & 0xffffff).toString(16).padStart(6, '0')}`;
}

function formatTopicTime(ts?: number): string {
  if (!ts) return '';
  const d = new Date(ts * 1000);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  }
  return `${d.getDate()}/${d.getMonth() + 1}`;
}

export function ForumTopicsView({
  groupTitle,
  channelId,
  accessHash,
  onBack,
  onSelectTopic,
}: ForumTopicsViewProps) {
  const router = useRouter();
  const dialogs = useDialogsStore((s) => s.dialogs);
  const cacheKey = String(channelId);
  const [topics, setTopics] = useState<RichTopicItem[]>(() => topicsCache.get(cacheKey) ?? []);
  const [loading, setLoading] = useState(!topicsCache.has(cacheKey));
  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [creating, setCreating] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const loadTopics = async () => {
    if (!topicsCache.has(cacheKey)) setLoading(true);
    try {
      const svc = new ChannelsService({ call: mtprotoCall } as any);
      const res: any = await svc.getForumTopics(channelId, accessHash, { limit: 50 });
      const msgMap = new Map<number, any>();
      for (const m of res?.messages ?? []) {
        if (m && m.id) msgMap.set(Number(m.id), m);
      }
      const list: RichTopicItem[] = (res?.topics ?? [])
        .filter((t: any) => t && t._ === 'forumTopic')
        .map((t: any) => {
          const topMsg = msgMap.get(Number(t.top_message));
          const text = topMsg?.message || (topMsg?.media ? 'Media' : '');
          return {
            id: Number(t.id),
            title: String(t.title || 'General'),
            unreadCount: Number(t.unread_count || 0),
            pinned: Boolean(t.pinned),
            closed: Boolean(t.closed),
            iconColor: typeof t.icon_color === 'number' ? t.icon_color : undefined,
            lastMessage: text,
            lastDate: topMsg?.date ? Number(topMsg.date) : undefined,
          };
        });
      topicsCache.set(cacheKey, list);
      setTopics(list);
      setHasMore(list.length >= 50);
    } catch {
      if (!topicsCache.has(cacheKey)) setTopics([]);
    } finally {
      setLoading(false);
    }
  };

  const loadMoreTopics = async () => {
    if (loadingMore || !hasMore || topics.length === 0) return;
    const last = topics[topics.length - 1];
    setLoadingMore(true);
    try {
      const svc = new ChannelsService({ call: mtprotoCall } as any);
      const res: any = await svc.getForumTopics(channelId, accessHash, {
        offsetDate: last.lastDate ?? 0,
        offsetTopic: last.id,
        limit: 50,
      });
      const msgMap = new Map<number, any>();
      for (const m of res?.messages ?? []) {
        if (m && m.id) msgMap.set(Number(m.id), m);
      }
      const next: RichTopicItem[] = (res?.topics ?? [])
        .filter((t: any) => t && t._ === 'forumTopic')
        .map((t: any) => {
          const topMsg = msgMap.get(Number(t.top_message));
          const text = topMsg?.message || (topMsg?.media ? 'Media' : '');
          return {
            id: Number(t.id),
            title: String(t.title || 'General'),
            unreadCount: Number(t.unread_count || 0),
            pinned: Boolean(t.pinned),
            closed: Boolean(t.closed),
            iconColor: typeof t.icon_color === 'number' ? t.icon_color : undefined,
            lastMessage: text,
            lastDate: topMsg?.date ? Number(topMsg.date) : undefined,
          };
        });
      setTopics((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        const merged = [...prev, ...next.filter((n) => !seen.has(n.id))];
        topicsCache.set(cacheKey, merged);
        return merged;
      });
      setHasMore(next.length >= 50);
    } catch {
      setHasMore(false);
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    loadTopics();
  }, [channelId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title || creating) return;
    setCreating(true);
    try {
      const svc = new ChannelsService({ call: mtprotoCall } as any);
      await svc.createForumTopic(channelId, accessHash, title);
      setNewTitle('');
      setShowCreate(false);
      toast('Topic created', 'success');
      await loadTopics();
    } catch (err: any) {
      toast(err?.message || 'Could not create topic', 'error');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col h-full bg-tg-bg text-tg-text overflow-hidden select-none">
      {/* Full-Width Group Header (matches Pic 2) */}
      <header className="shrink-0 z-20 bg-tg-bg/95 backdrop-blur-2xl border-b border-tg-border/15 safe-top transition-all">
        <div className={`flex items-center justify-between px-3 transition-all ${collapsed ? 'h-10' : 'h-12'}`}>
          <button
            type="button"
            onClick={onBack}
            className="w-8 h-8 rounded-full bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-text flex items-center justify-center active:scale-95 transition-all shadow-xs cursor-pointer"
            aria-label="Back to Chats"
          >
            <ChevronLeft className="w-4 h-4 stroke-[2.5] -ml-0.5" />
          </button>

          <div className="flex-1 min-w-0 px-3 text-center">
            <p className="text-[15px] font-bold text-tg-text truncate leading-tight">{groupTitle}</p>
            {!collapsed && (
              <p className="text-[11px] text-tg-text-hint leading-tight">
                {loading ? 'Loading...' : `${topics.length} topics`}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="w-8 h-8 rounded-full bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-blue flex items-center justify-center active:scale-95 transition-all shadow-xs cursor-pointer"
            aria-label="New Topic"
            title="New Topic"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </header>

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="px-3.5 py-2.5 border-b border-tg-border/15 bg-tg-surface/50 flex items-center gap-2"
        >
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="New topic title..."
            autoFocus
            className="flex-1 bg-tg-bg border border-tg-border/30 rounded-xl px-3 py-1.5 text-sm text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-tg-blue"
          />
          <button
            type="submit"
            disabled={!newTitle.trim() || creating}
            className="px-3.5 py-1.5 rounded-xl bg-tg-blue text-white text-xs font-semibold disabled:opacity-50"
          >
            Create
          </button>
        </form>
      )}

      {/* Split Body: Left Avatar Rail + Right Topics List */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <aside className="w-[64px] shrink-0 border-r border-tg-border/20 bg-tg-bg-secondary/30 flex flex-col items-center py-2.5 gap-3 overflow-y-auto no-scrollbar">
          {dialogs.slice(0, 25).map((d) => {
            const isCurrent = String(d.peerId) === String(channelId);
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => router.push(`/chat/${d.id}`)}
                className={`relative shrink-0 transition-transform active:scale-95 ${
                  d.isForum ? 'rounded-xl' : 'rounded-full'
                } ${isCurrent ? 'ring-2 ring-tg-blue ring-offset-2 ring-offset-tg-bg' : 'opacity-80 hover:opacity-100'}`}
                title={d.title}
              >
                <Avatar
                  chatId={d.id}
                  src={d.avatarUrl}
                  letters={d.avatarLetters}
                  color={d.avatarColor}
                  size="md"
                  roundedClass={d.isForum ? 'rounded-xl' : 'rounded-full'}
                  peerType={d.peerType}
                  peerId={d.peerId}
                  accessHash={d.accessHash}
                  hasPhoto={d.hasPhoto}
                  photoId={d.photoId}
                  dcId={d.dcId}
                />
                {d.unreadCount > 0 && (
                  <span className="absolute -bottom-1 -right-1 px-1.5 min-w-[18px] h-[18px] rounded-full bg-tg-blue text-white text-[10px] font-bold flex items-center justify-center border-2 border-tg-bg">
                    {d.unreadCount > 99 ? '99+' : d.unreadCount}
                  </span>
                )}
              </button>
            );
          })}
        </aside>

        <main
          onScroll={(e) => {
            const el = e.currentTarget;
            setCollapsed(el.scrollTop > 24);
            if (el.scrollHeight - el.scrollTop - el.clientHeight < 120) {
              loadMoreTopics();
            }
          }}
          className="flex-1 min-w-0 overflow-y-auto divide-y divide-tg-border/15"
        >
          {loading ? (
            <div className="p-3 space-y-3">
              {Array.from({ length: 7 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 animate-pulse">
                  <div className="w-6 h-6 rounded-lg bg-tg-surface shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-2/3 rounded bg-tg-surface" />
                    <div className="h-2.5 w-1/2 rounded bg-tg-surface/70" />
                  </div>
                </div>
              ))}
            </div>
          ) : topics.length === 0 ? (
            <p className="text-xs text-tg-text-hint text-center py-12">
              No topics found in this group.
            </p>
          ) : (
            topics.map((topic) => (
              <button
                key={topic.id}
                type="button"
                onClick={() => onSelectTopic(topic)}
                className="w-full flex items-start justify-between gap-2.5 px-3.5 py-2.5 text-left hover:bg-tg-surface/60 active:bg-tg-surface transition-colors"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    {topic.id === 1 ? (
                      <Hash className="w-4 h-4 text-tg-text-secondary shrink-0" />
                    ) : (
                      <span
                        className="w-4 h-4 rounded-md flex items-center justify-center shrink-0 text-white font-bold text-[10px]"
                        style={{ backgroundColor: topicColorHex(topic.iconColor) }}
                      >
                        {topic.title.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <span className="text-[15px] font-semibold text-tg-text truncate">
                      {topic.title}
                    </span>
                    {topic.pinned && <Pin className="w-3 h-3 text-amber-500 shrink-0" />}
                    {topic.closed && <Lock className="w-3 h-3 text-tg-text-hint shrink-0" />}
                  </div>
                  {topic.lastMessage && (
                    <p className="text-[13px] text-tg-text-secondary truncate mt-0.5">
                      {topic.lastMessage}
                    </p>
                  )}
                </div>

                <div className="flex flex-col items-end gap-1 shrink-0">
                  {topic.lastDate && (
                    <span className="text-[11px] text-tg-text-hint">
                      {formatTopicTime(topic.lastDate)}
                    </span>
                  )}
                  {topic.unreadCount > 0 && (
                    <span className="px-1.5 min-w-[20px] h-5 rounded-full bg-tg-blue text-white text-[11px] font-bold flex items-center justify-center">
                      {topic.unreadCount}
                    </span>
                  )}
                </div>
              </button>
            ))
          )}
        </main>
      </div>
    </div>
  );
}
