'use client';

import { useEffect, useState } from 'react';
import { ChevronLeft, Hash, Lock, Pin, Plus } from 'lucide-react';
import { ChannelsService } from '@/services/channels.service';
import { call as mtprotoCall } from '@/core/telegram/mtproto.client';
import { toast } from '@/components/ui/Toast';
import type { ForumTopicItem } from './ForumTopicsSheet';

interface ForumTopicsViewProps {
  groupTitle: string;
  channelId: string | number;
  accessHash: string | bigint;
  onBack: () => void;
  onSelectTopic: (topic: ForumTopicItem) => void;
}

export function ForumTopicsView({
  groupTitle,
  channelId,
  accessHash,
  onBack,
  onSelectTopic,
}: ForumTopicsViewProps) {
  const [topics, setTopics] = useState<ForumTopicItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [creating, setCreating] = useState(false);

  const loadTopics = async () => {
    setLoading(true);
    try {
      const svc = new ChannelsService({ call: mtprotoCall } as any);
      const res: any = await svc.getForumTopics(channelId, accessHash, { limit: 50 });
      const list: ForumTopicItem[] = (res?.topics ?? [])
        .filter((t: any) => t && t._ === 'forumTopic')
        .map((t: any) => ({
          id: Number(t.id),
          title: String(t.title || 'General'),
          unreadCount: Number(t.unread_count || 0),
          pinned: Boolean(t.pinned),
          closed: Boolean(t.closed),
          iconColor: typeof t.icon_color === 'number' ? t.icon_color : undefined,
        }));
      setTopics(list);
    } catch {
      setTopics([]);
    } finally {
      setLoading(false);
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
      {/* Header */}
      <header className="sticky top-0 z-20 shrink-0 bg-tg-bg/95 backdrop-blur-2xl border-b border-tg-border/15 safe-top">
        <div className="flex items-center justify-between px-3 h-12">
          <button
            type="button"
            onClick={onBack}
            className="w-8 h-8 rounded-full bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-text flex items-center justify-center active:scale-95 transition-all shadow-xs cursor-pointer"
            aria-label="Back to Chats"
          >
            <ChevronLeft className="w-4 h-4 stroke-[2.5] -ml-0.5" />
          </button>

          <div className="flex-1 min-w-0 px-3 text-center">
            <p className="text-[15px] font-bold text-tg-text truncate">{groupTitle}</p>
            <p className="text-[11px] text-tg-text-hint">
              {loading ? 'Loading topics...' : `${topics.length} topics`}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowCreate((v) => !v)}
            className="w-8 h-8 rounded-xl bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-blue flex items-center justify-center active:scale-95 transition-all shadow-xs cursor-pointer"
            aria-label="New Topic"
            title="New Topic"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Create Topic Inline Bar */}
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

      {/* Topics List */}
      <main className="flex-1 min-h-0 overflow-y-auto divide-y divide-tg-border/15">
        {loading ? (
          <p className="text-xs text-tg-text-hint text-center py-12">Loading topics...</p>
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
              className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-tg-surface/60 active:bg-tg-surface transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-tg-surface border border-tg-border/25 flex items-center justify-center shrink-0">
                  <Hash className="w-5 h-5 text-tg-blue" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[15px] font-semibold text-tg-text truncate">
                      {topic.title}
                    </span>
                    {topic.pinned && <Pin className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                    {topic.closed && <Lock className="w-3.5 h-3.5 text-tg-text-hint shrink-0" />}
                  </div>
                </div>
              </div>

              {topic.unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-xl bg-tg-blue text-white text-xs font-bold shrink-0">
                  {topic.unreadCount}
                </span>
              )}
            </button>
          ))
        )}
      </main>
    </div>
  );
}
