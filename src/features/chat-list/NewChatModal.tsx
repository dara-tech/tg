'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  Users,
  Megaphone,
  Lock,
  Camera,
  ChevronLeft,
  Search,
  Check,
  Loader2,
  X,
} from 'lucide-react';
import { toast } from '@/components/ui/Toast';
import {
  createRealChannel,
  createRealGroup,
  fetchRealContacts,
  isMTProtoConfigured,
  type RealContactItem,
} from '@/services/telegram.real';

interface NewChatModalProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (chatId: string) => void;
}

type ModalView = 'menu' | 'channel' | 'group';

export function NewChatModal({ open, onClose, onCreated }: NewChatModalProps) {
  const router = useRouter();
  const [view, setView] = useState<ModalView>('menu');

  // Channel & Group Form State
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);

  // Contacts
  const [contacts, setContacts] = useState<RealContactItem[]>([]);
  const [contactsLoading, setContactsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedContactIds, setSelectedContactIds] = useState<string[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  // Reset state on open/close
  useEffect(() => {
    if (open) {
      setView('menu');
      setTitle('');
      setDescription('');
      setAvatarPreview(null);
      setAvatarFile(null);
      setSelectedContactIds([]);
      setSearchQuery('');

      if (isMTProtoConfigured()) {
        setContactsLoading(true);
        fetchRealContacts()
          .then((c) => setContacts(c))
          .catch(() => {})
          .finally(() => setContactsLoading(false));
      }
    }
  }, [open]);

  // Focus title input when entering create screen
  useEffect(() => {
    if (view === 'channel' || view === 'group') {
      const timer = setTimeout(() => {
        titleInputRef.current?.focus();
      }, 250);
      return () => clearTimeout(timer);
    }
  }, [view]);

  // Escape key handler
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) {
        if (view !== 'menu') setView('menu');
        else onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, view, onClose]);

  if (!open) return null;

  const handleAvatarSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setAvatarFile(file);
      const url = URL.createObjectURL(file);
      setAvatarPreview(url);
    }
  };

  const handleCreateChannel = async () => {
    if (!title.trim()) {
      toast('Please enter a channel name', 'error');
      return;
    }
    setLoading(true);
    try {
      const res = await createRealChannel(title.trim(), description.trim());
      toast('Channel created successfully', 'success');
      onClose();
      if (res?.id) {
        const fullId = `c_${res.id}`;
        onCreated?.(fullId);
        router.push(`/chat/${fullId}`);
      }
    } catch (e: any) {
      toast(e?.error_message || e?.message || 'Could not create channel', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateGroup = async () => {
    if (!title.trim()) {
      toast('Please enter a group name', 'error');
      return;
    }
    setLoading(true);
    try {
      const res = await createRealGroup(title.trim(), selectedContactIds);
      toast('Group created successfully', 'success');
      onClose();
      if (res?.id) {
        const fullId = `g_${res.id}`;
        onCreated?.(fullId);
        router.push(`/chat/${fullId}`);
      }
    } catch (e: any) {
      toast(e?.error_message || e?.message || 'Could not create group', 'error');
    } finally {
      setLoading(false);
    }
  };

  const filteredContacts = contacts.filter((c) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const name = `${c.firstName} ${c.lastName || ''}`.toLowerCase();
    const phone = c.phone || '';
    return name.includes(q) || phone.includes(q);
  });

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-end sm:justify-center sm:items-center sm:p-4 transition-[padding-bottom] duration-250 ease-out"
      style={{ paddingBottom: 'var(--keyboard-height, 0px)' }}
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-md animate-fade-in transition-opacity cursor-pointer"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Card */}
      <div className="relative w-full sm:max-w-md bg-tg-bg-secondary border-t sm:border border-tg-border/40 rounded-t-[28px] sm:rounded-3xl shadow-2xl z-10 overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[85vh] animate-slide-up sm:animate-fade-in safe-bottom sm:pb-0">
        {/* iOS Drag Handle */}
        <div className="sm:hidden flex items-center justify-center pt-2.5 pb-1">
          <div className="w-10 h-1 rounded-full bg-tg-text-hint/30" />
        </div>

        {/* ── View 1: Main "New Message" Menu ── */}
        {view === 'menu' && (
          <div className="flex flex-col h-full max-h-[85vh] overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-tg-border/30 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="text-tg-blue text-sm font-normal active:opacity-70 transition-opacity"
              >
                Cancel
              </button>
              <h2 className="text-tg-text font-semibold text-base">New Message</h2>
              <div className="w-12" /> {/* balance spacing */}
            </div>

            {/* Search Bar */}
            <div className="p-3 border-b border-tg-border/20 shrink-0">
              <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-tg-surface text-tg-text border border-tg-border/30">
                <Search className="w-4 h-4 text-tg-text-secondary shrink-0" />
                <input
                  type="text"
                  placeholder="Search contacts"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-transparent text-sm text-tg-text placeholder-tg-text-secondary outline-none"
                />
                {searchQuery && (
                  <button onClick={() => setSearchQuery('')} className="text-tg-text-secondary">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Scrollable Content */}
            <div className="flex-1 overflow-y-auto scrollbar-hide">
              {/* Telegram Action List */}
              <div className="py-2 border-b border-tg-border/30">
                <button
                  type="button"
                  onClick={() => setView('group')}
                  className="w-full flex items-center gap-3.5 px-4 py-3 hover:bg-tg-surface active:bg-tg-surface/80 transition-colors"
                >
                  <div className="w-10 h-10 rounded-full bg-[#3390EC] flex items-center justify-center text-white shrink-0 shadow-sm">
                    <Users className="w-5 h-5" />
                  </div>
                  <div className="flex-1 text-left">
                    <p className="text-sm font-medium text-tg-text">New Group</p>
                    <p className="text-xs text-tg-text-secondary">Up to 200,000 members</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    toast('Secret chats will use end-to-end encryption in a future update', 'info');
                  }}
                  className="w-full flex items-center gap-3.5 px-4 py-3 hover:bg-tg-surface active:bg-tg-surface/80 transition-colors"
                >
                  <div className="w-10 h-10 rounded-full bg-[#28B779] flex items-center justify-center text-white shrink-0 shadow-sm">
                    <Lock className="w-5 h-5" />
                  </div>
                  <div className="flex-1 text-left">
                    <p className="text-sm font-medium text-tg-text">New Secret Chat</p>
                    <p className="text-xs text-tg-text-secondary">End-to-end encrypted</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setView('channel')}
                  className="w-full flex items-center gap-3.5 px-4 py-3 hover:bg-tg-surface active:bg-tg-surface/80 transition-colors"
                >
                  <div className="w-10 h-10 rounded-full bg-[#F28E2B] flex items-center justify-center text-white shrink-0 shadow-sm">
                    <Megaphone className="w-5 h-5" />
                  </div>
                  <div className="flex-1 text-left">
                    <p className="text-sm font-medium text-tg-text">New Channel</p>
                    <p className="text-xs text-tg-text-secondary">Unlimited broadcast audience</p>
                  </div>
                </button>
              </div>

              {/* Contacts Section */}
              <div className="px-4 pt-3 pb-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-tg-text-secondary">
                  Contacts
                </span>
              </div>

              {contactsLoading ? (
                <div className="flex items-center justify-center py-8 text-tg-text-secondary gap-2 text-xs">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Loading contacts...
                </div>
              ) : filteredContacts.length === 0 ? (
                <div className="text-center py-8 text-tg-text-secondary text-xs">
                  No contacts found
                </div>
              ) : (
                <div className="divide-y divide-tg-border/15">
                  {filteredContacts.map((contact) => {
                    const fullName = `${contact.firstName} ${contact.lastName || ''}`.trim() || 'Telegram User';
                    const initial = fullName.charAt(0).toUpperCase();
                    return (
                      <button
                        key={contact.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          router.push(`/chat/u_${contact.id}`);
                        }}
                        className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-tg-surface active:bg-tg-surface/80 transition-colors text-left"
                      >
                        <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-tg-blue to-cyan-400 flex items-center justify-center text-white font-semibold text-sm shrink-0 shadow-sm">
                          {initial}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-tg-text truncate">{fullName}</p>
                          <p className="text-xs text-tg-text-secondary truncate">
                            {contact.phone || 'last seen recently'}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── View 2: "New Channel" Screen (Authentic Telegram Style) ── */}
        {view === 'channel' && (
          <div className="flex flex-col h-full max-h-[85vh] overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-tg-border/30 shrink-0">
              <button
                type="button"
                onClick={() => setView('menu')}
                className="flex items-center gap-1 text-tg-blue text-sm font-normal active:opacity-70 transition-opacity -ml-1"
              >
                <ChevronLeft className="w-4 h-4" />
                Back
              </button>
              <h2 className="text-tg-text font-semibold text-base">New Channel</h2>
              <button
                type="button"
                onClick={handleCreateChannel}
                disabled={!title.trim() || loading}
                className="text-tg-blue font-semibold text-sm disabled:opacity-40 active:opacity-70 transition-all flex items-center gap-1"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Create'}
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {/* Photo Picker */}
              <div className="flex flex-col items-center justify-center pt-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarSelect}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="relative w-24 h-24 rounded-full bg-tg-surface border-2 border-dashed border-tg-border/60 hover:border-tg-blue flex flex-col items-center justify-center text-tg-text-secondary active:scale-95 transition-all overflow-hidden group shadow-inner"
                >
                  {avatarPreview ? (
                    <img src={avatarPreview} alt="Preview" className="w-full h-full object-cover" />
                  ) : (
                    <>
                      <div className="w-10 h-10 rounded-full bg-tg-blue/15 text-tg-blue flex items-center justify-center mb-1 group-hover:scale-110 transition-transform">
                        <Camera className="w-5 h-5" />
                      </div>
                      <span className="text-[10px] font-medium text-tg-text-secondary">Set Photo</span>
                    </>
                  )}
                </button>
              </div>

              {/* Input Group Card (iOS Telegram Style) */}
              <div className="bg-tg-surface rounded-2xl border border-tg-border/40 overflow-hidden divide-y divide-tg-border/30 shadow-sm">
                <div className="px-4 py-3">
                  <input
                    ref={titleInputRef}
                    type="text"
                    placeholder="Channel Name"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full bg-transparent text-tg-text placeholder-tg-text-secondary text-base font-medium outline-none"
                    maxLength={128}
                  />
                </div>
                <div className="px-4 py-3">
                  <textarea
                    placeholder="Description (optional)"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={3}
                    className="w-full bg-transparent text-tg-text placeholder-tg-text-secondary text-sm outline-none resize-none"
                    maxLength={255}
                  />
                </div>
              </div>

              {/* Explanatory Caption */}
              <div className="px-2 space-y-2 text-xs text-tg-text-secondary leading-relaxed">
                <p>
                  You can provide an optional description for your channel.
                </p>
                <p>
                  📢 <strong>Channels</strong> are a one-to-many tool for broadcasting your messages to unlimited audiences.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ── View 3: "New Group" Screen (Telegram Style) ── */}
        {view === 'group' && (
          <div className="flex flex-col h-full max-h-[85vh] overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-tg-border/30 shrink-0">
              <button
                type="button"
                onClick={() => setView('menu')}
                className="flex items-center gap-1 text-tg-blue text-sm font-normal active:opacity-70 transition-opacity -ml-1"
              >
                <ChevronLeft className="w-4 h-4" />
                Back
              </button>
              <h2 className="text-tg-text font-semibold text-base">New Group</h2>
              <button
                type="button"
                onClick={handleCreateGroup}
                disabled={!title.trim() || loading}
                className="text-tg-blue font-semibold text-sm disabled:opacity-40 active:opacity-70 transition-all flex items-center gap-1"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Create'}
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* Photo & Name Input Card */}
              <div className="flex items-center gap-3.5 bg-tg-surface p-3.5 rounded-2xl border border-tg-border/40 shadow-sm">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarSelect}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-14 h-14 rounded-full bg-tg-bg-secondary border border-tg-border/60 hover:border-tg-blue flex flex-col items-center justify-center text-tg-text-secondary active:scale-95 transition-all overflow-hidden shrink-0"
                >
                  {avatarPreview ? (
                    <img src={avatarPreview} alt="Preview" className="w-full h-full object-cover" />
                  ) : (
                    <Camera className="w-5 h-5 text-tg-blue" />
                  )}
                </button>
                <div className="flex-1">
                  <input
                    ref={titleInputRef}
                    type="text"
                    placeholder="Group Name"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full bg-transparent text-tg-text placeholder-tg-text-secondary text-base font-medium outline-none"
                    maxLength={128}
                  />
                  <p className="text-[11px] text-tg-text-secondary mt-0.5">
                    {selectedContactIds.length} members selected
                  </p>
                </div>
              </div>

              {/* Members Selection List */}
              <div className="pt-2">
                <div className="px-1 pb-2 flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-tg-text-secondary">
                    Add Members ({selectedContactIds.length})
                  </span>
                </div>

                {contactsLoading ? (
                  <div className="flex items-center justify-center py-6 text-tg-text-secondary gap-2 text-xs">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Loading contacts...
                  </div>
                ) : filteredContacts.length === 0 ? (
                  <div className="text-center py-6 text-tg-text-secondary text-xs">
                    No contacts available
                  </div>
                ) : (
                  <div className="divide-y divide-tg-border/15 bg-tg-surface rounded-2xl border border-tg-border/40 overflow-hidden shadow-sm">
                    {filteredContacts.map((contact) => {
                      const isSelected = selectedContactIds.includes(contact.id);
                      const fullName = `${contact.firstName} ${contact.lastName || ''}`.trim() || 'Telegram User';
                      const initial = fullName.charAt(0).toUpperCase();

                      return (
                        <button
                          key={contact.id}
                          type="button"
                          onClick={() => {
                            if (isSelected) {
                              setSelectedContactIds((prev) => prev.filter((id) => id !== contact.id));
                            } else {
                              setSelectedContactIds((prev) => [...prev, contact.id]);
                            }
                          }}
                          className="w-full flex items-center gap-3 px-3.5 py-2.5 hover:bg-tg-bg-secondary active:bg-tg-bg-secondary/80 transition-colors text-left"
                        >
                          <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-tg-blue to-cyan-400 flex items-center justify-center text-white font-semibold text-xs shrink-0 shadow-sm">
                            {initial}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-tg-text truncate">{fullName}</p>
                            <p className="text-xs text-tg-text-secondary truncate">
                              {contact.phone || 'last seen recently'}
                            </p>
                          </div>
                          <div
                            className={`w-5 h-5 rounded-full border flex items-center justify-center transition-colors ${
                              isSelected
                                ? 'bg-tg-blue border-tg-blue text-white'
                                : 'border-tg-border/70 bg-transparent'
                            }`}
                          >
                            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
