'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { useDialogsStore } from '@/store/dialogs.store';
import type { AutoChatTarget } from '@/store/autoChat.store';

export function TargetPicker({
  open,
  selectedTargets,
  onClose,
  onApply,
}: {
  open: boolean;
  selectedTargets: AutoChatTarget[];
  onClose: () => void;
  onApply: (targets: AutoChatTarget[]) => void;
}) {
  const dialogs = useDialogsStore((s) => s.dialogs);
  const contacts = useDialogsStore((s) => s.contacts);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<AutoChatTarget[]>([]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelected(selectedTargets);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const items = useMemo<AutoChatTarget[]>(() => {
    const fromDialogs: AutoChatTarget[] = dialogs.map((d) => ({
      id: d.id,
      title: d.title,
      peerType: d.peerType,
      peerId: d.peerId,
      accessHash: d.accessHash,
      hasPhoto: d.hasPhoto,
      photoId: d.photoId,
      dcId: d.dcId,
      avatarLetters: d.avatarLetters,
      avatarColor: d.avatarColor,
      isSavedMessages: d.isSavedMessages,
    }));
    const seen = new Set(fromDialogs.map((d) => String(d.peerId)));
    const fromContacts: AutoChatTarget[] = contacts
      .filter((c) => !seen.has(String(c.id)))
      .map((c) => ({
        id: `u_${c.id}`,
        title: c.name,
        peerType: 'user',
        peerId: c.id,
        accessHash: c.accessHash,
        hasPhoto: c.hasPhoto,
        photoId: c.photoId,
        avatarLetters: c.letters,
        avatarColor: c.color,
      }));
    return [...fromDialogs, ...fromContacts];
  }, [dialogs, contacts]);

  if (!open) return null;

  const ql = query.trim().toLowerCase();
  const filtered = items.filter((t) => !ql || t.title.toLowerCase().includes(ql));

  const toggle = (target: AutoChatTarget) =>
    setSelected((prev) =>
      prev.some((t) => t.id === target.id)
        ? prev.filter((t) => t.id !== target.id)
        : [...prev, target]
    );

  return (
    <div
      className="fixed inset-0 z-[60] flex flex-col justify-end sm:justify-center sm:items-center pt-[max(env(safe-area-inset-top),10px)] sm:pt-4 px-0 sm:px-4"
      style={{ paddingBottom: 'var(--keyboard-height, 0px)' }}
    >
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-md animate-fade-in cursor-pointer"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative w-full sm:max-w-md bg-tg-bg-secondary border-t sm:border border-tg-border/40 rounded-t-[28px] sm:rounded-3xl shadow-2xl z-10 overflow-hidden flex flex-col max-h-full sm:max-h-[85vh] animate-slide-up sm:animate-fade-in safe-bottom sm:pb-0">
        <div className="sm:hidden flex items-center justify-center pt-2.5 pb-1">
          <div className="w-10 h-1 rounded-full bg-tg-text-hint/30" />
        </div>

        <div className="flex items-center justify-between px-4 py-3 border-b border-tg-border/30 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="text-tg-blue text-sm font-normal active:opacity-70 transition-opacity"
          >
            Cancel
          </button>
          <h2 className="text-tg-text font-semibold text-base">Send to chats</h2>
          <button
            type="button"
            onClick={() => onApply(selected)}
            disabled={selected.length === 0}
            className="text-tg-blue font-semibold text-sm disabled:opacity-40 active:opacity-70 transition-opacity"
          >
            Done{selected.length > 0 ? ` (${selected.length})` : ''}
          </button>
        </div>

        <div className="p-3 border-b border-tg-border/20 shrink-0 space-y-2">
          <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-tg-surface text-tg-text border border-tg-border/30">
            <Search className="w-4 h-4 text-tg-text-secondary shrink-0" />
            <input
              type="text"
              placeholder="Search your Telegram chats"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full bg-transparent text-sm text-tg-text placeholder:text-tg-text-secondary outline-none"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} className="text-tg-text-secondary">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {selected.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {selected.map((t) => (
                <span
                  key={t.id}
                  className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-full bg-tg-blue/10 text-tg-blue text-[11px] font-semibold max-w-[60%]"
                >
                  <span className="truncate">{t.title}</span>
                  <button
                    type="button"
                    onClick={() => toggle(t)}
                    className="w-4 h-4 rounded-full bg-tg-blue/15 flex items-center justify-center shrink-0"
                    aria-label={`Remove ${t.title}`}
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-hide">
          <div className="px-4 pt-3 pb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-tg-text-secondary">
              Chats
            </span>
          </div>

          {filtered.length === 0 ? (
            <div className="text-center py-8 text-tg-text-secondary text-xs px-6">
              {items.length === 0
                ? 'No chats loaded yet — open the chat list once, then come back.'
                : 'No chats match that search'}
            </div>
          ) : (
            <div className="divide-y divide-tg-border/15">
              {filtered.map((t) => {
                const isSel = selected.some((x) => x.id === t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => toggle(t)}
                    className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-tg-surface active:bg-tg-surface/80 transition-colors text-left"
                  >
                    <Avatar
                      size="sm"
                      peerType={t.peerType}
                      peerId={t.peerId}
                      accessHash={t.accessHash}
                      hasPhoto={t.hasPhoto}
                      photoId={t.photoId}
                      dcId={t.dcId}
                      chatId={t.id}
                      letters={t.avatarLetters || t.title.charAt(0).toUpperCase()}
                      color={t.avatarColor}
                      isSavedMessages={t.isSavedMessages}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-tg-text truncate">{t.title}</p>
                      <p className="text-xs text-tg-text-secondary truncate">
                        {t.isSavedMessages
                          ? 'Saved Messages · send to yourself'
                          : t.peerType === 'user'
                          ? 'Direct chat'
                          : t.peerType === 'channel'
                          ? 'Channel'
                          : 'Group chat'}
                      </p>
                    </div>
                    <div
                      className={`w-5 h-5 rounded-full border flex items-center justify-center transition-colors ${
                        isSel
                          ? 'bg-tg-blue border-tg-blue text-white'
                          : 'border-tg-border/70 bg-transparent'
                      }`}
                    >
                      {isSel && <Check className="w-3 h-3 stroke-[3]" />}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
