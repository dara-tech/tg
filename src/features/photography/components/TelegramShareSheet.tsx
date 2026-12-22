'use client';
import React, { useState, useMemo } from 'react';
import { X, Search, Send, FileImage, FileVideo, RefreshCw } from 'lucide-react';
import { useDialogsStore, type NormalizedDialog } from '@/store/dialogs.store';
import { Avatar } from '@/components/ui/Avatar';

interface TelegramShareSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onSendToChat: (dialog: NormalizedDialog, asDocument: boolean, caption: string) => Promise<void>;
  isSending: boolean;
  previewUrl: string | null;
  mode?: 'photo' | 'video';
}

export const TelegramShareSheet: React.FC<TelegramShareSheetProps> = ({
  isOpen,
  onClose,
  onSendToChat,
  isSending,
  previewUrl,
  mode = 'photo',
}) => {
  const dialogs = useDialogsStore((s) => s.dialogs);
  const [searchQuery, setSearchQuery] = useState('');
  const [asDocument, setAsDocument] = useState(true); // Default to FULL QUALITY (100% RAW)
  const [caption, setCaption] = useState('');
  const [selectedDialogId, setSelectedDialogId] = useState<string | null>(null);

  const filteredDialogs = useMemo(() => {
    if (!searchQuery.trim()) return dialogs.slice(0, 25);
    const q = searchQuery.toLowerCase();
    return dialogs
      .filter((d) => d.title.toLowerCase().includes(q) || d.id.toLowerCase().includes(q))
      .slice(0, 25);
  }, [dialogs, searchQuery]);

  if (!isOpen) return null;

  const handleSend = async (targetDialog: NormalizedDialog) => {
    setSelectedDialogId(targetDialog.id);
    await onSendToChat(targetDialog, asDocument, caption);
  };

  return (
    <div className="fixed inset-0 z-[200] bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 select-none animate-fadeIn">
      <div className="bg-[#1c1c1e] text-white rounded-t-3xl sm:rounded-3xl border border-white/15 w-full max-w-md overflow-hidden  flex flex-col max-h-[88vh] safe-bottom">
        {/* Header (No Emojis) */}
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[#0088cc] flex items-center justify-center ">
              <Send className="w-4 h-4 text-white fill-current -ml-0.5" />
            </div>
            <h3 className="text-sm font-bold tracking-tight">Send to Telegram</h3>
          </div>
          <button
            onClick={onClose}
            disabled={isSending}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center active:scale-95 transition-all disabled:opacity-40 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quality Selector, Caption & Search Section (Consistent Sizes, No Emojis) */}
        <div className="p-3.5 bg-black/30 border-b border-white/10 space-y-2.5">
          {/* Full Quality Toggle Pill */}
          <div className="flex items-center justify-between p-2.5 rounded-2xl bg-white/10 border border-white/10">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-amber-400/20 text-amber-300 flex items-center justify-center border border-amber-300/30">
                {mode === 'video' ? <FileVideo className="w-4 h-4" /> : <FileImage className="w-4 h-4" />}
              </div>
              {mode === 'video' ? (
                <div>
                  <p className="text-xs font-bold text-white flex items-center gap-1.5">
                    <span>Original video quality</span>
                  </p>
                  <p className="text-[10px] text-white/60">
                    Uploaded without re-compression and plays inline
                  </p>
                </div>
              ) : (
                <div>
                  <p className="text-xs font-bold text-white flex items-center gap-1.5">
                    <span>Full Original Quality</span>
                    <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-[#ffd60a] text-black">
                      100% RAW
                    </span>
                  </p>
                  <p className="text-[10px] text-white/60">
                    {asDocument ? 'Uncompressed document without compression' : 'Standard compressed photo'}
                  </p>
                </div>
              )}
            </div>

            {mode === 'photo' && (
              <button
                type="button"
                onClick={() => setAsDocument((p) => !p)}
                className={`w-11 h-6 rounded-full transition-colors relative flex items-center p-0.5 cursor-pointer ${
                  asDocument ? 'bg-[#ffd60a]' : 'bg-white/20'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-black  transition-transform duration-200 ${
                    asDocument ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            )}
          </div>

          {/* Caption Input (Consistent height h-10, no emojis) */}
          <input
            type="text"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Add caption..."
            className="w-full h-10 px-3.5 rounded-xl bg-white/10 border border-white/10 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-[#0088cc] focus:ring-1 focus:ring-[#0088cc]/30 transition-all"
          />

          {/* Search Bar (Identical height h-10, consistent size) */}
          <div className="relative w-full">
            <Search className="w-4 h-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chats, groups or contacts..."
              className="w-full h-10 pl-10 pr-3.5 rounded-xl bg-white/10 border border-white/10 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-[#0088cc] focus:ring-1 focus:ring-[#0088cc]/30 transition-all"
            />
          </div>
        </div>

        {/* Chats List with Real Profile Photos & Uniform Consistent Buttons */}
        <div className="p-2.5 space-y-1 overflow-y-auto flex-1 scrollbar-hide">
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
                  className="p-2.5 rounded-2xl hover:bg-white/5 active:bg-white/10 transition-colors flex items-center justify-between gap-3 cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {/* Real Profile Image / Avatar with Saved Messages & Channel Support */}
                    <Avatar
                      chatId={dialog.id}
                      src={dialog.avatarUrl}
                      letters={dialog.avatarLetters}
                      color={dialog.avatarColor}
                      online={dialog.isOnline}
                      isSavedMessages={dialog.id === 'saved' || dialog.isSavedMessages}
                      size="sm"
                      peerType={dialog.peerType}
                      peerId={dialog.peerId}
                      accessHash={dialog.accessHash}
                      hasPhoto={dialog.hasPhoto}
                      photoId={dialog.photoId}
                      dcId={dialog.dcId}
                      className="shrink-0"
                    />

                    {/* Chat Details */}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate group-hover:text-[#ffd60a] transition-colors">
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

                  {/* Consistent Uniform Send Button (No Emojis) */}
                  <div className="shrink-0">
                    <button
                      type="button"
                      disabled={isSending}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!isSending) handleSend(dialog);
                      }}
                      className="h-8 min-w-[72px] px-3.5 rounded-full bg-[#0088cc] hover:bg-[#0088cc]/90 active:scale-95 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-all  disabled:opacity-50 cursor-pointer"
                    >
                      {isSendingCurrent ? (
                        <RefreshCw className="w-3.5 h-3.5 text-white animate-spin" />
                      ) : (
                        <>
                          <Send className="w-3 h-3 fill-current -ml-0.5" />
                          <span>Send</span>
                        </>
                      )}
                    </button>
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
