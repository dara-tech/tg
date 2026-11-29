'use client';
import React, { useState, useMemo } from 'react';
import { X, Search, Send, CheckCircle2, FileText, Image as ImageIcon, Sparkles, RefreshCw } from 'lucide-react';
import { useDialogsStore, type NormalizedDialog } from '@/store/dialogs.store';

interface TelegramShareSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onSendToChat: (dialog: NormalizedDialog, asDocument: boolean, caption: string) => Promise<void>;
  isSending: boolean;
  previewUrl: string | null;
}

export const TelegramShareSheet: React.FC<TelegramShareSheetProps> = ({
  isOpen,
  onClose,
  onSendToChat,
  isSending,
  previewUrl,
}) => {
  const dialogs = useDialogsStore((s) => s.dialogs);
  const [searchQuery, setSearchQuery] = useState('');
  const [asDocument, setAsDocument] = useState(true); // Default to FULL QUALITY (Uncompressed original document)
  const [caption, setCaption] = useState('📸 AI Smart Camera Pro Shot');
  const [selectedDialogId, setSelectedDialogId] = useState<string | null>(null);

  const filteredDialogs = useMemo(() => {
    if (!searchQuery.trim()) return dialogs.slice(0, 20);
    const q = searchQuery.toLowerCase();
    return dialogs
      .filter((d) => d.title.toLowerCase().includes(q) || d.id.toLowerCase().includes(q))
      .slice(0, 20);
  }, [dialogs, searchQuery]);

  if (!isOpen) return null;

  const handleSend = async (targetDialog: NormalizedDialog) => {
    setSelectedDialogId(targetDialog.id);
    await onSendToChat(targetDialog, asDocument, caption);
  };

  return (
    <div className="fixed inset-0 z-[200] bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 select-none animate-fadeIn">
      <div className="bg-[#1c1c1e] text-white rounded-t-3xl sm:rounded-3xl border border-white/15 w-full max-w-md overflow-hidden shadow-2xl flex flex-col max-h-[88vh] safe-bottom">
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-full bg-[#0088cc] flex items-center justify-center shadow-sm">
              <Send className="w-3.5 h-3.5 text-white fill-current -ml-0.5" />
            </div>
            <h3 className="text-sm font-bold tracking-tight">Send to Telegram</h3>
          </div>
          <button
            onClick={onClose}
            disabled={isSending}
            className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center active:scale-95 transition-all disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quality Selector & Caption Box */}
        <div className="p-3.5 bg-black/40 border-b border-white/10 space-y-2.5">
          {/* Full Quality Toggle Pill */}
          <div className="flex items-center justify-between p-2 rounded-2xl bg-white/10 border border-white/15">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-amber-400/20 text-amber-300 flex items-center justify-center border border-amber-300/30">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-white flex items-center gap-1.5">
                  <span>Full Original Quality</span>
                  <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded-md bg-[#ffd60a] text-black">
                    100% RAW
                  </span>
                </p>
                <p className="text-[10px] text-white/60">
                  {asDocument ? 'Uncompressed document without compression' : 'Standard compressed photo'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setAsDocument((p) => !p)}
              className={`w-11 h-6 rounded-full transition-colors relative flex items-center p-0.5 ${
                asDocument ? 'bg-[#ffd60a]' : 'bg-white/20'
              }`}
            >
              <div
                className={`w-5 h-5 rounded-full bg-black shadow-md transition-transform duration-200 ${
                  asDocument ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Caption Input */}
          <input
            type="text"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Add a caption..."
            className="w-full px-3 py-2 rounded-xl bg-white/10 border border-white/15 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-[#ffd60a]"
          />
        </div>

        {/* Search Bar */}
        <div className="px-3.5 pt-2.5 pb-1 relative">
          <Search className="w-3.5 h-3.5 text-white/50 absolute left-6 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search chats, groups or contacts..."
            className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-white/10 border border-white/10 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-[#0088cc]"
          />
        </div>

        {/* Chats List */}
        <div className="p-2 space-y-1 overflow-y-auto flex-1 scrollbar-hide">
          {filteredDialogs.length === 0 ? (
            <div className="py-8 text-center text-xs text-white/50">
              No conversations found.
            </div>
          ) : (
            filteredDialogs.map((dialog) => {
              const isSendingCurrent = isSending && selectedDialogId === dialog.id;
              return (
                <div
                  key={dialog.id}
                  onClick={() => !isSending && handleSend(dialog)}
                  className="p-2.5 rounded-2xl hover:bg-white/10 active:bg-white/15 transition-all flex items-center justify-between gap-3 cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {/* Avatar */}
                    <div
                      className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs shrink-0 shadow-sm"
                      style={{ backgroundColor: dialog.avatarColor || '#0088cc' }}
                    >
                      {dialog.avatarUrl ? (
                        <img
                          src={dialog.avatarUrl}
                          alt={dialog.title}
                          className="w-full h-full rounded-full object-cover"
                        />
                      ) : (
                        dialog.avatarLetters || dialog.title[0] || '?'
                      )}
                    </div>

                    {/* Chat Details */}
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate group-hover:text-[#ffd60a] transition-colors">
                        {dialog.title}
                      </p>
                      <p className="text-[10px] text-white/50 truncate">
                        {dialog.peerType === 'channel'
                          ? 'Channel'
                          : dialog.peerType === 'chat'
                          ? 'Group'
                          : 'Direct Message'}
                      </p>
                    </div>
                  </div>

                  {/* Send Action */}
                  <div className="shrink-0">
                    {isSendingCurrent ? (
                      <RefreshCw className="w-5 h-5 text-[#ffd60a] animate-spin" />
                    ) : (
                      <button
                        type="button"
                        className="py-1 px-3 rounded-full bg-white/10 group-hover:bg-[#0088cc] text-white text-[11px] font-bold flex items-center gap-1 transition-all"
                      >
                        <Send className="w-3 h-3 fill-current" />
                        <span>Send</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
