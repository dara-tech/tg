'use client';

import { useEffect, useState } from 'react';
import { Hash, Lock, Pin, Plus, X } from 'lucide-react';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { ChannelsService } from '@/services/channels.service';
import { getMTProtoClient } from '@/core/telegram/mtproto.client';
import { toast } from '@/components/ui/Toast';

export interface ForumTopicItem {
  id: number;
  title: string;
  unreadCount: number;
  pinned?: boolean;
  closed?: boolean;
  iconColor?: number;
}

interface ForumTopicsSheetProps {
  open: boolean;
  onClose: () => void;
  channelId: string | number;
  accessHash: string | bigint;
  activeTopicId: number | null;
  onSelectTopic: (topic: ForumTopicItem | null) => void;
}

export function ForumTopicsSheet({
  open,
  onClose,
  channelId,
  accessHash,
  activeTopicId,
  onSelectTopic,
}: ForumTopicsSheetProps) {
  const [topics, setTopics] = useState<ForumTopicItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [creating, setCreating] = useState(false);

  const loadTopics = async () => {
    setLoading(true);
    try {
      const client = getMTProtoClient();
      const svc = new ChannelsService(client);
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
    if (open) {
      loadTopics();
    }
  }, [open, channelId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title || creating) return;
    setCreating(true);
    try {
      const client = getMTProtoClient();
      const svc = new ChannelsService(client);
      await svc.createForumTopic(channelId, accessHash, title);
      setNewTitle('');
      toast('Topic created', 'success');
      await loadTopics();
    } catch (err: any) {
      toast(err?.message || 'Could not create topic', 'error');
    } finally {
      setCreating(false);
    }
  };

  return (
    <BottomSheet open={open} onClose={onClose} title="Group Topics">
      <div className="space-y-3 pb-4">
        <form onSubmit={handleCreate} className="flex items-center gap-2">
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="New topic title..."
            className="flex-1 bg-tg-surface border border-tg-border/30 rounded-xl px-3 py-2 text-sm text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-tg-blue"
          />
          <button
            type="submit"
            disabled={!newTitle.trim() || creating}
            className="px-3.5 py-2 rounded-xl bg-tg-blue text-white text-xs font-semibold flex items-center gap-1 disabled:opacity-50 active:scale-95 transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Create</span>
          </button>
        </form>

        <button
          type="button"
          onClick={() => {
            onSelectTopic(null);
            onClose();
          }}
          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl border text-left transition-all ${
            activeTopicId === null
              ? 'bg-tg-blue/15 border-tg-blue/40 text-tg-blue'
              : 'bg-tg-surface border-tg-border/25 text-tg-text hover:bg-tg-bg-secondary'
          }`}
        >
          <span className="text-sm font-semibold">All Messages</span>
        </button>

        {loading ? (
          <p className="text-xs text-tg-text-hint text-center py-6">Loading topics...</p>
        ) : topics.length === 0 ? (
          <p className="text-xs text-tg-text-hint text-center py-6">
            No forum topics found in this group.
          </p>
        ) : (
          <div className="space-y-1.5 max-h-[50vh] overflow-y-auto">
            {topics.map((topic) => (
              <button
                key={topic.id}
                type="button"
                onClick={() => {
                  onSelectTopic(topic);
                  onClose();
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-left transition-all ${
                  activeTopicId === topic.id
                    ? 'bg-tg-blue/15 border-tg-blue/40 text-tg-blue'
                    : 'bg-tg-surface border-tg-border/25 text-tg-text hover:bg-tg-bg-secondary'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-tg-bg-secondary border border-tg-border/25 flex items-center justify-center shrink-0">
                    <Hash className="w-4 h-4 text-tg-blue" />
                  </div>
                  <span className="text-sm font-semibold truncate">{topic.title}</span>
                  {topic.pinned && <Pin className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                  {topic.closed && <Lock className="w-3.5 h-3.5 text-tg-text-hint shrink-0" />}
                </div>
                {topic.unreadCount > 0 && (
                  <span className="px-2 py-0.5 rounded-xl bg-tg-blue text-white text-[11px] font-bold shrink-0">
                    {topic.unreadCount}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
