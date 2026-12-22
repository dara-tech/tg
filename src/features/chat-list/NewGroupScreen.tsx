'use client';

import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Camera,
  Check,
  ChevronLeft,
  Copy,
  Loader2,
  Minus,
  Search,
  Users,
  X,
} from 'lucide-react';
import { toast } from '@/components/ui/Toast';
import { getAvatarColor, getInitials, useDialogsStore } from '@/store/dialogs.store';
import {
  BASIC_GROUP_MAX_INVITEES,
  createRealGroup,
  createRealMegagroup,
  describeInviteError,
  fetchRealContacts,
  isMTProtoConfigured,
  type RealContactItem,
} from '@/services/telegram.real';

type FilterKey = 'all' | 'online' | 'selected';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return ((parts[0][0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

function avaBg(hex?: string): string {
  const c = hex || '#3390EC';
  return `linear-gradient(135deg, ${c}, color-mix(in srgb, ${c} 62%, #000))`;
}

function matchesQuery(c: RealContactItem, q: string): boolean {
  if (!q) return true;
  const qd = q.replace(/\s+/g, '');
  const digitsOnly = /^[+]?[0-9\s-]+$/.test(q);
  if (c.name.toLowerCase().includes(q)) return true;
  if (c.username && c.username.toLowerCase().includes(q)) return true;
  if (!c.phone) return false;
  if (digitsOnly) return c.phone.replace(/\s+/g, '').toLowerCase().includes(qd);
  return c.phone.toLowerCase().includes(q);
}

function hl(text: string, q: string): ReactNode {
  if (!text) return '';
  if (!q) return text;
  const i = text.toLowerCase().indexOf(q);
  if (i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <mark className="px-px rounded text-[#4DB4F5] bg-tg-blue/20">
        {text.slice(i, i + q.length)}
      </mark>
      {text.slice(i + q.length)}
    </>
  );
}

function contactSubLine(c: RealContactItem, q: string): ReactNode {
  const parts = (c.online ? ['online', c.username] : [c.username, c.phone]).filter(Boolean);
  if (!parts.length) return '';
  return parts.map((p, i) => (
    <Fragment key={i}>
      {i > 0 ? ' · ' : ''}
      {hl(p, q)}
    </Fragment>
  ));
}

export default function NewGroupScreen() {
  const navigate = useNavigate();
  const location = useLocation();

  const [contacts, setContacts] = useState<RealContactItem[]>([]);
  const [contactsLoading, setContactsLoading] = useState(true);
  const [contactsError, setContactsError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [name, setName] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterKey>('all');
  const [order, setOrder] = useState<number[]>([]);
  const [creating, setCreating] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [inviteResult, setInviteResult] = useState<{
    path: string;
    added: number;
    failed: number;
    reason: string;
    link?: string;
  } | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const avatarPreviewRef = useRef<string | null>(null);

  useEffect(() => {
    avatarPreviewRef.current = avatarPreview;
  }, [avatarPreview]);

  useEffect(
    () => () => {
      if (avatarPreviewRef.current) URL.revokeObjectURL(avatarPreviewRef.current);
    },
    []
  );

  useEffect(() => {
    if (!isMTProtoConfigured()) {
      setContactsLoading(false);
      return;
    }
    let alive = true;
    setContactsLoading(true);
    setContactsError(false);
    fetchRealContacts()
      .then((list) => {
        if (alive) setContacts(list);
      })
      .catch(() => {
        if (alive) setContactsError(true);
      })
      .finally(() => {
        if (alive) setContactsLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [reloadKey]);

  const goBack = () => {
    if (creating) return;
    if (location.key !== 'default') navigate(-1);
    else navigate('/dialogs');
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || creating) return;
      if (location.key !== 'default') navigate(-1);
      else navigate('/dialogs');
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [creating, location.key, navigate]);

  const sortedContacts = useMemo(
    () => [...contacts].sort((a, b) => a.name.localeCompare(b.name)),
    [contacts]
  );
  const contactById = useMemo(() => {
    const map = new Map<number, RealContactItem>();
    for (const c of sortedContacts) map.set(c.id, c);
    return map;
  }, [sortedContacts]);
  const selectedSet = useMemo(() => new Set(order), [order]);
  const onlineCount = useMemo(() => sortedContacts.filter((c) => c.online).length, [sortedContacts]);

  const q = query.trim().toLowerCase();
  const visible = useMemo(
    () =>
      sortedContacts.filter((c) => {
        if (filter === 'online' && !c.online) return false;
        if (filter === 'selected' && !selectedSet.has(c.id)) return false;
        return matchesQuery(c, q);
      }),
    [sortedContacts, filter, selectedSet, q]
  );

  const sections = useMemo(() => {
    const groups = new Map<string, RealContactItem[]>();
    for (const c of visible) {
      const letter = (c.name || '?').charAt(0).toUpperCase();
      const bucket = groups.get(letter);
      if (bucket) bucket.push(c);
      else groups.set(letter, [c]);
    }
    return Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [visible]);

  const allSel = visible.length > 0 && visible.every((c) => selectedSet.has(c.id));
  const someSel = !allSel && visible.some((c) => selectedSet.has(c.id));
  const contextFiltered = q.length > 0 || filter !== 'all';
  const nameWarn = order.length > 0 && !name.trim();
  const canCreate = name.trim().length > 0 && order.length > 0 && !creating;

  let bulkLabel = 'No contacts to select';
  if (visible.length > 0) {
    if (contextFiltered) bulkLabel = `${allSel ? 'Unselect all results' : 'Select all results'} (${visible.length})`;
    else bulkLabel = allSel ? 'Unselect all' : `Select all (${visible.length})`;
  }

  const addSel = (id: number) => {
    setOrder((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };
  const removeSel = (id: number) => {
    const next = order.filter((x) => x !== id);
    setOrder(next);
    if (filter === 'selected' && next.length === 0) setFilter('all');
  };
  const toggleSelect = (id: number) => {
    if (selectedSet.has(id)) removeSel(id);
    else addSel(id);
  };
  const handleToggleAll = () => {
    if (!visible.length) return;
    if (allSel) {
      const drop = new Set(visible.map((c) => c.id));
      const next = order.filter((id) => !drop.has(id));
      setOrder(next);
      if (filter === 'selected' && next.length === 0) setFilter('all');
    } else {
      const toAdd = visible.filter((c) => !selectedSet.has(c.id)).map((c) => c.id);
      setOrder([...order, ...toAdd]);
    }
  };
  const handleClearAll = () => {
    setOrder([]);
    if (filter === 'selected') setFilter('all');
  };
  const handleClearSearch = () => {
    setQuery('');
    searchInputRef.current?.focus();
  };

  const handleAvatarSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
    e.target.value = '';
  };

  const upsertGroupDialog = (
    fullId: string,
    numId: number,
    groupTitle: string,
    accessHash: string,
    isMegagroup: boolean
  ) => {
    useDialogsStore.getState().upsertDialog({
      id: fullId,
      title: groupTitle,
      avatarColor: getAvatarColor(numId),
      avatarLetters: getInitials(groupTitle) || 'G',
      lastMessage: 'Group created',
      lastMessageDate: Math.floor(Date.now() / 1000),
      unreadCount: 0,
      isPinned: false,
      isMuted: false,
      isOnline: false,
      peerType: 'chat',
      peerId: numId,
      accessHash: accessHash || '0',
      isCreator: true,
      isBroadcast: false,
      isMegagroup,
    });
  };

  const handleCreate = async () => {
    const title = name.trim();
    if (!title || order.length === 0 || creating) return;
    setCreating(true);
    setProgress(null);
    setInviteResult(null);
    setLinkCopied(false);
    try {
      let fullId: string | undefined;
      if (order.length > BASIC_GROUP_MAX_INVITEES) {
        const res = await createRealMegagroup(title, order, (done, total) => setProgress({ done, total }));
        if (res.id) {
          fullId = `c_${res.id}`;
          upsertGroupDialog(fullId, Number(res.id) || 0, res.title || title, res.accessHash, true);
        }
        if (res.failedCount > 0) {
          // Stay on this screen with a full, readable summary (the toast truncates long text).
          setInviteResult({
            path: fullId ? `/chat/${fullId}` : '/dialogs',
            added: res.addedCount,
            failed: res.failedCount,
            reason: res.inviteError ? describeInviteError(res.inviteError) : 'Could not add some members',
            link: res.inviteLink,
          });
          return;
        }
        toast('Group created successfully', 'success');
      } else {
        const res = await createRealGroup(title, order);
        toast('Group created successfully', 'success');
        if (res?.id) {
          fullId = `g_${res.id}`;
          upsertGroupDialog(fullId, Number(res.id) || 0, res.title || title, res.accessHash, false);
        }
      }
      navigate(fullId ? `/chat/${fullId}` : '/dialogs');
    } catch (e: any) {
      toast(e?.error_message || e?.message || 'Could not create group', 'error');
    } finally {
      setCreating(false);
      setProgress(null);
    }
  };

  let emptyState: ReactNode = null;
  if (visible.length === 0) {
    let title = 'No contacts yet';
    let text = 'Contacts from your Telegram address book will appear here.';
    let action: { label: string; onClick: () => void } | null = null;
    if (q) {
      title = `No contacts match “${query.trim()}”`;
      text = 'Try a different name, @username or phone number.';
      action = { label: 'Clear search', onClick: handleClearSearch };
    } else if (filter === 'selected') {
      title = 'No selected contacts';
      text = 'Switch back to All to browse your contacts.';
      action = { label: 'Show all contacts', onClick: () => setFilter('all') };
    } else if (filter === 'online') {
      title = 'No one is online right now';
      text = 'Switch back to All to browse your contacts.';
      action = { label: 'Show all contacts', onClick: () => setFilter('all') };
    } else if (contactsError) {
      title = "Couldn't load contacts";
      text = 'Check your connection and try again.';
      action = { label: 'Try again', onClick: () => setReloadKey((k) => k + 1) };
    }
    emptyState = (
      <div className="flex shrink-0 flex-col items-center gap-2 px-[22px] pb-[30px] pt-11 text-center">
        <span className="mb-0.5 grid h-[54px] w-[54px] place-items-center rounded-full border border-tg-border/45 bg-tg-surface text-tg-text-hint">
          <Users className="h-[22px] w-[22px]" />
        </span>
        <b className="text-[13.5px] font-semibold leading-snug text-tg-text">{title}</b>
        <p className="m-0 max-w-[250px] text-[11.5px] leading-relaxed text-tg-text-secondary">{text}</p>
        {action && (
          <button
            type="button"
            onClick={action.onClick}
            className="mt-1 rounded-xl bg-tg-blue/10 px-3.5 py-2 text-[11.5px] font-semibold text-[#4DB4F5]"
          >
            {action.label}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-tg-bg text-tg-text">
      {/* Header — centered title only */}
      <div className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2.5 border-b border-tg-border/15 bg-tg-bg/95 px-4 pb-2.5 pt-3 backdrop-blur-xl safe-top">
        <button
          type="button"
          onClick={goBack}
          aria-label="Back"
          className="grid h-9 w-9 place-items-center justify-self-start rounded-full border border-tg-border/40 bg-tg-surface transition-transform active:scale-95"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <h1 className="min-w-0 truncate text-center text-[17px] font-bold leading-tight tracking-tight">
          New Group
        </h1>
        <button
          type="button"
          onClick={handleCreate}
          disabled={!canCreate}
          className={`inline-flex h-8 items-center gap-1.5 justify-self-end rounded-full px-3.5 text-[12.5px] font-bold transition-all active:scale-95 ${
            canCreate
              ? 'bg-tg-blue text-white'
              : 'bg-tg-border/40 text-tg-text/40'
          }`}
        >
          {creating && <Loader2 className="h-3 w-3 animate-spin" />}
          {creating ? (progress ? 'Adding' : 'Creating') : 'Create'}
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto scrollbar-hide px-4 pb-9 pt-3">
        {progress && (
          <div className="flex shrink-0 items-center gap-2.5 rounded-[16px] border border-tg-blue/30 bg-tg-blue/10 px-3.5 py-2.5">
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#4DB4F5]" />
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-semibold tabular-nums text-tg-text">
                Adding members… {progress.done} of {progress.total}
              </p>
              <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-tg-border/40">
                <div
                  className="h-full rounded-full bg-tg-blue transition-[width] duration-300"
                  style={{
                    width: `${Math.min(100, Math.round((progress.done / Math.max(1, progress.total)) * 100))}%`,
                  }}
                />
              </div>
            </div>
          </div>
        )}
        {inviteResult && (
          <div className="flex shrink-0 flex-col gap-2.5 rounded-[18px] border border-amber-500/35 bg-tg-surface p-3.5">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-amber-500/15 text-amber-500">
                <AlertCircle className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-bold text-tg-text">Group created</p>
                <p className="mt-0.5 text-[12px] leading-snug text-tg-text-secondary">
                  {inviteResult.added > 0
                    ? `${inviteResult.added} of ${inviteResult.added + inviteResult.failed} members were added.`
                    : 'No members were added yet.'}{' '}
                  {inviteResult.reason}.
                </p>
              </div>
            </div>

            {inviteResult.link && (
              <>
                <div className="flex items-center gap-2 rounded-[12px] border border-tg-border/45 bg-tg-bg px-3 py-2">
                  <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-tg-text">
                    {inviteResult.link}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(inviteResult.link || '');
                        setLinkCopied(true);
                        toast('Invite link copied', 'success');
                        setTimeout(() => setLinkCopied(false), 1800);
                      } catch {
                        toast('Could not copy link', 'error');
                      }
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-tg-blue/15 px-2.5 py-1 text-[11px] font-bold text-[#4DB4F5] transition-transform active:scale-95"
                  >
                    {linkCopied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {linkCopied ? 'Copied' : 'Copy link'}
                  </button>
                </div>
                <p className="text-[11px] leading-snug text-tg-text-hint">
                  Share this link with the remaining members so they can join now.
                </p>
              </>
            )}

            <button
              type="button"
              onClick={() => navigate(inviteResult.path)}
              className="h-9 w-full rounded-full bg-tg-blue text-[12.5px] font-bold text-white transition-transform active:scale-[0.98]"
            >
              Open group
            </button>
          </div>
        )}

        {/* Identity card */}
        <div
          className={`flex shrink-0 items-center gap-3 rounded-[22px] border bg-tg-surface p-3 transition-colors ${
            nameWarn ? 'border-amber-500/40' : 'border-tg-border/45'
          }`}
        >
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
            aria-label="Set group photo"
            className="grid h-[54px] w-[54px] shrink-0 place-items-center overflow-hidden rounded-full border-[1.5px] border-dashed border-tg-border/75 bg-black text-tg-blue transition-transform active:scale-95"
          >
            {avatarPreview ? (
              <img src={avatarPreview} alt="" className="h-full w-full object-cover" />
            ) : (
              <Camera className="h-5 w-5" />
            )}
          </button>
          <div className="min-w-0 flex-1">
            <div className="mb-0.5 flex items-center justify-between">
              <span className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-tg-text-hint">
                Group name
              </span>
              <span className="text-[9.5px] font-medium tabular-nums text-tg-text-hint">
                {name.length}/128
              </span>
            </div>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, 128))}
              maxLength={128}
              placeholder="e.g. Weekend Squad"
              autoComplete="off"
              className="w-full bg-transparent p-0 text-[16px] font-semibold leading-snug text-tg-text outline-none placeholder:font-medium placeholder:text-tg-text-hint"
            />
            {nameWarn && (
              <p className="mt-0.5 flex items-center gap-1 text-[10.5px] font-semibold text-amber-500">
                <AlertCircle className="h-3 w-3 shrink-0" />
                Add a group name to create the group
              </p>
            )}
          </div>
        </div>

        {/* Search */}
        <div className="flex h-[38px] shrink-0 items-center gap-2 rounded-[14px] border border-tg-border/45 bg-tg-surface px-3 transition-colors focus-within:border-tg-blue/60">
          <Search className="h-[15px] w-[15px] shrink-0 text-tg-text-secondary" />
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, @username or phone"
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent text-[13px] leading-tight text-tg-text outline-none placeholder:text-tg-text-hint"
          />
          {query && (
            <button
              type="button"
              onClick={handleClearSearch}
              aria-label="Clear search"
              className="grid h-[19px] w-[19px] shrink-0 place-items-center rounded-full bg-tg-text/10 text-tg-text-secondary"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        {/* Filter chips */}
        <div className="flex shrink-0 items-center gap-1.5">
          {(
            [
              { key: 'all', label: 'All', count: sortedContacts.length },
              { key: 'online', label: 'Online', count: onlineCount },
              ...(order.length > 0
                ? [{ key: 'selected' as FilterKey, label: 'Selected', count: order.length }]
                : []),
            ] as { key: FilterKey; label: string; count: number }[]
          ).map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => setFilter(chip.key)}
              className={`inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-[11px] text-[11.5px] font-semibold transition-colors ${
                filter === chip.key
                  ? 'border-tg-blue bg-tg-blue text-white'
                  : 'border-tg-border/45 bg-tg-surface text-tg-text-secondary'
              }`}
            >
              {chip.label}
              <span
                className={`text-[10.5px] font-semibold tabular-nums ${
                  filter === chip.key ? 'opacity-85' : 'opacity-70'
                }`}
              >
                {chip.count}
              </span>
            </button>
          ))}
        </div>

        {/* Bulk select bar */}
        <div className="flex shrink-0 items-center justify-between gap-2.5 px-0.5 pt-0.5">
          <button
            type="button"
            onClick={handleToggleAll}
            disabled={visible.length === 0}
            className="inline-flex min-w-0 items-center gap-2 text-left"
          >
            <span
              className={`grid h-[19px] w-[19px] shrink-0 place-items-center rounded-[6px] border-[1.6px] text-white transition-colors ${
                allSel || someSel
                  ? 'border-tg-blue bg-tg-blue'
                  : 'border-tg-text-secondary/75'
              }`}
            >
              {allSel ? (
                <Check className="h-3 w-3 stroke-[3]" />
              ) : someSel ? (
                <Minus className="h-3 w-3 stroke-[3]" />
              ) : null}
            </span>
            <span
              className={`truncate text-xs ${
                visible.length === 0
                  ? 'font-medium text-tg-text-hint'
                  : 'font-semibold text-tg-text'
              }`}
            >
              {bulkLabel}
            </span>
          </button>
          {order.length > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="shrink-0 px-0.5 py-1 text-xs font-semibold text-[#4DB4F5]"
            >
              Clear
            </button>
          )}
        </div>

        {/* Selected member chips */}
        {order.length > 0 && (
          <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-hide">
            {order.map((id) => {
              const c = contactById.get(id);
              if (!c) return null;
              return (
                <span
                  key={id}
                  className="inline-flex shrink-0 items-center gap-[5px] rounded-full border border-tg-blue/30 bg-tg-blue/10 py-[3px] pl-[3px] pr-1"
                >
                  <span
                    className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full text-[8.5px] font-bold text-white"
                    style={{ background: c.color || '#3390EC' }}
                  >
                    {c.letters || initials(c.name)}
                  </span>
                  <span className="max-w-[82px] truncate text-[11px] font-semibold text-tg-text">
                    {c.name.split(' ')[0]}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeSel(c.id)}
                    aria-label={`Remove ${c.name}`}
                    className="grid h-[17px] w-[17px] shrink-0 place-items-center rounded-full bg-tg-blue/20 text-[#4DB4F5]"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              );
            })}
            {order.length > 1 && (
              <button
                type="button"
                onClick={handleClearAll}
                className="shrink-0 whitespace-nowrap px-1.5 py-1 text-[11px] font-semibold text-[#4DB4F5]"
              >
                Clear all
              </button>
            )}
          </div>
        )}

        {order.length > BASIC_GROUP_MAX_INVITEES && (
          <div className="flex shrink-0 items-start gap-2 rounded-[14px] border border-tg-blue/25 bg-tg-blue/10 px-3 py-2 text-[11px] font-medium leading-snug text-tg-text-secondary">
            <Users className="mt-px h-3.5 w-3.5 shrink-0 text-[#4DB4F5]" />
            <span>
              Over {BASIC_GROUP_MAX_INVITEES} members — this will be created as a supergroup so everyone fits.
              Telegram allows adding about 200 members per day from one account; the rest can join via the
              invite link.
            </span>
          </div>
        )}

        {/* Contact list */}
        {contactsLoading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-xs text-tg-text-secondary">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading contacts...
          </div>
        ) : visible.length === 0 ? (
          emptyState
        ) : (
          sections.map(([letter, items]) => (
            <Fragment key={letter}>
              <div className="flex shrink-0 items-center gap-2 px-1 pb-0.5 pt-1.5">
                <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-tg-text-hint">
                  {letter}
                </span>
                <span className="h-px flex-1 bg-tg-border/30" />
                <span className="text-[9.5px] font-semibold tabular-nums text-tg-text-hint">
                  {items.length}
                </span>
              </div>
              {items.map((c) => {
                const sel = selectedSet.has(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggleSelect(c.id)}
                    className={`flex w-full shrink-0 items-center gap-[11px] rounded-[15px] px-2 py-[7px] text-left transition-colors active:bg-tg-text/5 ${
                      sel ? 'bg-tg-blue/10' : ''
                    }`}
                  >
                    <span className="relative block h-10 w-10 shrink-0">
                      <span
                        className="grid h-10 w-10 place-items-center rounded-full text-[13px] font-bold tracking-tight text-white"
                        style={{ background: avaBg(c.color) }}
                      >
                        {c.letters || initials(c.name)}
                      </span>
                      {c.online && (
                        <span
                          className={`absolute -bottom-px -right-px block h-3 w-3 rounded-full border-[2.2px] bg-[#40C057] ${
                            sel ? 'border-[#0b1310]' : 'border-black'
                          }`}
                        />
                      )}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-px">
                      <span className="truncate text-[13.5px] font-semibold leading-[1.3] text-tg-text">
                        {hl(c.name, q)}
                      </span>
                      <span
                        className={`truncate text-[11px] font-medium leading-[1.35] ${
                          c.online ? 'text-[#4DB4F5]' : 'text-tg-text-secondary'
                        }`}
                      >
                        {contactSubLine(c, q)}
                      </span>
                    </span>
                    <span
                      className={`grid h-[21px] w-[21px] shrink-0 place-items-center rounded-full border-[1.6px] text-white transition-colors ${
                        sel ? 'border-tg-blue bg-tg-blue' : 'border-tg-text-secondary/75'
                      }`}
                    >
                      {sel && <Check className="h-3 w-3 stroke-[3]" />}
                    </span>
                  </button>
                );
              })}
            </Fragment>
          ))
        )}
      </div>
    </div>
  );
}
