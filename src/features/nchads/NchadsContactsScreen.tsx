'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import * as XLSX from 'xlsx';
import { ChevronLeft, Search, Phone, Copy, Mail, Upload, X, Users, Send, RefreshCw, Plus, UserPlus, Loader2, Pencil, UserCheck, Share2, Link2, FileDown, FileSpreadsheet } from 'lucide-react';
import { toast } from '@/components/ui/Toast';
import { useDialogsStore } from '@/store/dialogs.store';
import { call as mtprotoCall } from '@/core/telegram/mtproto.client';
import { getPeerAvatarSync, downloadPeerAvatarUrl, fetchRealContacts, type RealContactItem } from '@/services/telegram.real';
import initialContacts from './nchadsContacts.json';
import {
  buildContactsShareUrl,
  contactsAsText,
  copyText,
  exportContactsExcel,
  scopeLabel,
  shareLink,
  shareVCard,
} from './nchadsShare';

export interface NchadsContact {
  id: number;
  no: string;
  province?: string;
  siteCode?: string;
  name: string;
  position: string;
  phone: string;
  otherPhone: string;
  email: string;
  telegramUserId?: number;
  telegramUsername?: string;
  telegramAccessHash?: string;
  telegramPhotoId?: string;
  telegramDcId?: number;
  inactive?: boolean;
}

const STORAGE_KEY = 'tg_nchads_contacts_v1';

const cleanText = (s: unknown) =>
  String(s || '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const AVATAR_COLORS = [
  'bg-blue-500/15 text-blue-500',
  'bg-emerald-500/15 text-emerald-500',
  'bg-amber-500/15 text-amber-500',
  'bg-rose-500/15 text-rose-500',
  'bg-violet-500/15 text-violet-500',
  'bg-cyan-500/15 text-cyan-500',
];

function getInitials(name: string): string {
  const clean = name.replace(/\b(dr|mr|ms|mrs|miss)\b\.?/gi, '').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getAvatarColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

export default function NchadsContactsScreen() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);

  const [contacts, setContacts] = useState<NchadsContact[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as NchadsContact[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return initialContacts as NchadsContact[];
  });

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'data-entry' | 'pdmo' | 'no-telegram' | 'inactive'>('all');
  const [selectedProvince, setSelectedProvince] = useState<string>('all');
  const [selectedSite, setSelectedSite] = useState<string>('all');
  const [syncingTg, setSyncingTg] = useState(false);
  const [avatars, setAvatars] = useState<Record<number, string>>({});
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPosition, setNewPosition] = useState('');
  const [newProvince, setNewProvince] = useState('NCHADS HQ');
  const [newSiteCode, setNewSiteCode] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [linkingContact, setLinkingContact] = useState<NchadsContact | null>(null);
  const [linkTgInput, setLinkTgInput] = useState('');
  const [tgContacts, setTgContacts] = useState<RealContactItem[]>([]);
  const [loadingTgContacts, setLoadingTgContacts] = useState(false);
  const [vvHeight, setVvHeight] = useState<number | null>(null);
  const [editingContact, setEditingContact] = useState<NchadsContact | null>(null);
  const [renamingAll, setRenamingAll] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sharedQuery = params.get('q');
    const sharedFilter = params.get('filter');
    const sharedProvince = params.get('province');
    const sharedSite = params.get('site');
    if (sharedQuery) setQuery(sharedQuery);
    if (
      sharedFilter &&
      ['all', 'data-entry', 'pdmo', 'no-telegram', 'inactive'].includes(sharedFilter)
    ) {
      setFilter(sharedFilter as typeof filter);
    }
    if (sharedProvince && contacts.some((c) => c.province === sharedProvince)) {
      setSelectedProvince(sharedProvince);
    }
    if (sharedSite) setSelectedSite(sharedSite);
    // Run once on mount so shared links open pre-filtered.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if ((!linkingContact && !addOpen && !editingContact) || typeof window === 'undefined' || !window.visualViewport) {
      setVvHeight(null);
      return;
    }
    const vv = window.visualViewport;
    const sync = () => setVvHeight(vv.height);
    sync();
    vv.addEventListener('resize', sync);
    return () => vv.removeEventListener('resize', sync);
  }, [linkingContact, addOpen, editingContact]);

  useEffect(() => {
    contacts.forEach((c) => {
      if (!c.telegramUserId || avatars[c.telegramUserId]) return;
      const cached = getPeerAvatarSync('user', c.telegramUserId, c.telegramPhotoId || '0');
      if (cached) {
        setAvatars((prev) => ({ ...prev, [c.telegramUserId!]: cached }));
        return;
      }
      if (c.telegramPhotoId) {
        void downloadPeerAvatarUrl(
          'user',
          c.telegramUserId,
          c.telegramAccessHash || '0',
          c.telegramPhotoId,
          false,
          undefined,
          c.telegramDcId
        ).then((url) => {
          if (url) setAvatars((prev) => ({ ...prev, [c.telegramUserId!]: url }));
        });
      }
    });
  }, [contacts]);

  const provinces = useMemo(() => {
    const set = new Set<string>();
    contacts.forEach((c) => {
      if (c.province) set.add(c.province);
    });
    return Array.from(set);
  }, [contacts]);

  const positions = useMemo(() => {
    const set = new Set<string>(['PDMO', 'Data Entry', 'Data Management Officer']);
    contacts.forEach((c) => {
      if (c.position) set.add(c.position);
    });
    return Array.from(set);
  }, [contacts]);

  const sites = useMemo(() => {
    const map = new Map<string, string>();
    contacts.forEach((c) => {
      if (selectedProvince !== 'all' && c.province !== selectedProvince) return;
      if (c.siteCode) {
        map.set(c.siteCode, `${c.siteCode}${c.position ? ` • ${c.position}` : ''}`);
      }
    });
    return Array.from(map.entries()).map(([code, label]) => ({ code, label }));
  }, [contacts, selectedProvince]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return contacts.filter((c) => {
      if (selectedProvince !== 'all' && c.province !== selectedProvince) return false;
      if (selectedSite !== 'all' && c.siteCode !== selectedSite) return false;
      const pos = c.position.toLowerCase();
      if (filter === 'inactive') {
        if (!c.inactive) return false;
      } else if (filter === 'no-telegram') {
        if (c.telegramUserId || c.telegramUsername) return false;
      } else {
        if (filter === 'data-entry' && !pos.includes('data entry') && !pos.includes('dec')) return false;
        if (filter === 'pdmo' && !pos.includes('pdmo')) return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        pos.includes(q) ||
        (c.province || '').toLowerCase().includes(q) ||
        (c.siteCode || '').toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.otherPhone.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
      );
    });
  }, [contacts, query, filter, selectedProvince, selectedSite]);

  const handleImportExcel = async (file: File) => {
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(new Uint8Array(buf), { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
      const parsed: NchadsContact[] = [];
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const name = [cleanText(r[2]), cleanText(r[3])].filter(Boolean).join(' ');
        const position = cleanText(r[4]);
        const phone = cleanText(r[6]);
        const otherPhone = cleanText(r[7]);
        const email = cleanText(r[8]);
        if (!name && !phone) continue;
        if (name.toLowerCase() === 'name' || position.toLowerCase() === 'position') continue;
        parsed.push({
          id: i,
          no: cleanText(r[1]) || String(parsed.length + 1),
          name,
          position,
          phone,
          otherPhone,
          email,
        });
      }
      if (parsed.length === 0) {
        toast('No contacts found in Excel file', 'error');
        return;
      }
      setContacts(parsed);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
      toast(`Imported ${parsed.length} contacts`, 'success');
    } catch {
      toast('Failed to parse Excel file', 'error');
    }
  };

  const copyPhone = (phone: string) => {
    navigator.clipboard?.writeText(phone.replace(/\s+/g, '')).then(
      () => toast(`Copied ${phone}`, 'success'),
      () => toast('Failed to copy', 'error')
    );
  };

  const currentScope = () =>
    scopeLabel({ province: selectedProvince, site: selectedSite });

  const handleShareLink = async () => {
    if (filtered.length === 0) {
      toast('No contacts to share', 'error');
      return;
    }
    const url = buildContactsShareUrl({
      query,
      filter,
      province: selectedProvince,
      site: selectedSite,
    });
    const label = currentScope();
    const result = await shareLink(
      url,
      `NCHADS contacts${label ? ` — ${label}` : ''} (${filtered.length})`
    );
    if (result === 'cancelled') return;
    setShareOpen(false);
    if (result === 'telegram' || result === 'shared') toast('Share opened', 'success');
    else toast('Opening Telegram…', 'info');
  };

  const handleCopyList = async () => {
    if (filtered.length === 0) {
      toast('No contacts to share', 'error');
      return;
    }
    const ok = await copyText(contactsAsText(filtered, currentScope()));
    if (!ok) {
      toast('Failed to copy', 'error');
      return;
    }
    setShareOpen(false);
    toast(`Copied ${filtered.length} contacts`, 'success');
  };

  const handleExportVCard = async () => {
    if (filtered.length === 0) {
      toast('No contacts to share', 'error');
      return;
    }
    const fileName = `nchads-contacts-${new Date().toISOString().slice(0, 10)}.vcf`;
    const result = await shareVCard(filtered, fileName);
    if (result === 'cancelled') return;
    setShareOpen(false);
    if (result === 'shared') toast(`Shared ${filtered.length} contacts`, 'success');
    else if (result === 'downloaded') toast(`Saved ${fileName}`, 'success');
    else toast('Could not export contacts', 'error');
  };

  const handleExportExcel = async () => {
    if (filtered.length === 0) {
      toast('No contacts to share', 'error');
      return;
    }
    const fileName = `nchads-contacts-${new Date().toISOString().slice(0, 10)}.xlsx`;
    const result = await exportContactsExcel(filtered, fileName, currentScope());
    if (result === 'cancelled') return;
    setShareOpen(false);
    if (result === 'shared') toast(`Shared ${filtered.length} contacts`, 'success');
    else if (result === 'downloaded') toast(`Saved ${fileName}`, 'success');
    else toast('Could not export contacts', 'error');
  };

  const renameInTelegram = async (c: NchadsContact): Promise<boolean> => {
    if (!c.telegramUserId) return false;
    try {
      await mtprotoCall('contacts.addContact', {
        id: {
          _: 'inputUser',
          user_id: c.telegramUserId,
          access_hash: c.telegramAccessHash || '0',
        },
        first_name: c.name || 'NCHADS Staff',
        last_name: [c.siteCode, c.position].filter(Boolean).join(' · ').slice(0, 64),
        phone: (c.phone || '').replace(/\s+/g, ''),
      });
      return true;
    } catch {
      return false;
    }
  };

  const handleRenameAllInTelegram = async () => {
    if (renamingAll) return;
    const mapped = contacts.filter((c) => c.telegramUserId && !c.inactive);
    if (mapped.length === 0) {
      toast('No mapped Telegram contacts yet. Tap Sync first.', 'error');
      return;
    }
    setRenamingAll(true);
    let ok = 0;
    for (const c of mapped) {
      if (await renameInTelegram(c)) ok += 1;
      await new Promise((r) => setTimeout(r, 350));
    }
    setRenamingAll(false);
    toast(`Renamed ${ok}/${mapped.length} contacts in Telegram`, 'success');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingContact) return;
    const updated = contacts.map((c) => (c.id === editingContact.id ? editingContact : c));
    setContacts(updated);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    setEditingContact(null);
    toast('Contact updated', 'success');
  };

  const handleAddContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() && !newPhone.trim()) {
      toast('Enter a name or phone number', 'error');
      return;
    }
    const item: NchadsContact = {
      id: Date.now(),
      no: String(contacts.length + 1),
      name: newName.trim(),
      position: newPosition.trim(),
      province: newProvince.trim() || 'NCHADS HQ',
      siteCode: newSiteCode.trim(),
      phone: newPhone.trim(),
      otherPhone: '',
      email: newEmail.trim(),
    };
    const next = [item, ...contacts];
    setContacts(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setNewName('');
    setNewPosition('');
    setNewSiteCode('');
    setNewPhone('');
    setNewEmail('');
    setAddOpen(false);
    toast('Contact added', 'success');
  };

  const openLinkModal = (c: NchadsContact) => {
    setLinkingContact(c);
    setLinkTgInput('');
    if (tgContacts.length === 0 && !loadingTgContacts) {
      setLoadingTgContacts(true);
      void fetchRealContacts()
        .then((list) => {
          const items = list || [];
          setTgContacts(items);
          items.forEach((u) => {
            const uid = Number(u.id);
            if (u.photoId && !avatars[uid]) {
              void downloadPeerAvatarUrl(
                'user',
                uid,
                u.accessHash || '0',
                u.photoId,
                false,
                undefined,
                u.dcId
              ).then((url) => {
                if (url) setAvatars((prev) => ({ ...prev, [uid]: url }));
              });
            }
          });
        })
        .catch(() => {})
        .finally(() => setLoadingTgContacts(false));
    }
  };

  const linkSelectedTgContact = (u: RealContactItem) => {
    if (!linkingContact) return;
    const uid = Number(u.id);
    const updated = contacts.map((c) => {
      if (c.id !== linkingContact.id) return c;
      return {
        ...c,
        telegramUserId: uid,
        telegramUsername: u.username || c.telegramUsername,
        telegramAccessHash: u.accessHash || '0',
        telegramPhotoId: u.photoId || c.telegramPhotoId,
        telegramDcId: u.dcId || c.telegramDcId,
      };
    });
    setContacts(updated);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    if (u.photoId && !avatars[uid]) {
      void downloadPeerAvatarUrl(
        'user',
        uid,
        u.accessHash || '0',
        u.photoId,
        false,
        undefined,
        u.dcId
      ).then((url) => {
        if (url) setAvatars((prev) => ({ ...prev, [uid]: url }));
      });
    }
    setLinkingContact(null);
    setLinkTgInput('');
    toast(`Linked ${u.name}`, 'success');
  };

  const handleSaveTelegramLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkingContact) return;
    const raw = linkTgInput.trim();
    if (!raw) {
      toast('Enter a Telegram @username or user ID', 'error');
      return;
    }
    const isNumeric = /^\d+$/.test(raw);
    const updated = contacts.map((c) => {
      if (c.id !== linkingContact.id) return c;
      return {
        ...c,
        telegramUserId: isNumeric ? Number(raw) : c.telegramUserId,
        telegramUsername: isNumeric ? c.telegramUsername : raw.replace(/^@/, ''),
      };
    });
    setContacts(updated);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    setLinkingContact(null);
    setLinkTgInput('');
    toast('Telegram linked', 'success');
  };

  const handleSyncTelegram = async () => {
    if (syncingTg) return;
    setSyncingTg(true);
    try {
      const dialogs = useDialogsStore.getState().dialogs || [];
      const target = dialogs.find(
        (d) =>
          Number(d.peerId) === 574507554 ||
          String(d.id).includes('574507554') ||
          d.title.toLowerCase().includes('nchads-si')
      );
      const peerId = target ? target.peerId : 574507554;
      const accessHash = target?.accessHash || '0';
      const isChannel = target?.peerType === 'channel';

      let users: any[] = [];
      if (isChannel) {
        const res: any = await mtprotoCall('channels.getParticipants', {
          channel: { _: 'inputChannel', channel_id: peerId, access_hash: accessHash },
          filter: { _: 'channelParticipantsRecent' },
          offset: 0,
          limit: 200,
          hash: 0,
        });
        users = res?.users || [];
      } else {
        const res: any = await mtprotoCall('messages.getFullChat', { chat_id: peerId });
        users = res?.users || [];
      }

      const normPhone = (p: string) => p.replace(/\D/g, '').replace(/^855/, '0');
      const normName = (n: string) =>
        n
          .toLowerCase()
          .replace(/\b(dr|mr|ms|mrs|miss)\b\.?/g, '')
          .replace(/[^a-z0-9\u1780-\u17ff\s]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();

      let matchedCount = 0;
      const updated = contacts.map((c) => {
        const p1 = normPhone(c.phone);
        const p2 = normPhone(c.otherPhone);
        const cName = normName(c.name);

        const match = users.find((u) => {
          const uPhone = u.phone ? normPhone(String(u.phone)) : '';
          if (uPhone && (uPhone === p1 || uPhone === p2)) return true;
          const uName = normName(`${u.first_name || ''} ${u.last_name || ''}`);
          if (cName && uName && (uName === cName || uName.includes(cName) || cName.includes(uName))) return true;
          return false;
        });

        if (match) {
          matchedCount += 1;
          return {
            ...c,
            telegramUserId: Number(match.id),
            telegramUsername: match.username || undefined,
            telegramAccessHash: match.access_hash ? String(match.access_hash) : '0',
            telegramPhotoId: match.photo?.photo_id ? String(match.photo.photo_id) : undefined,
            telegramDcId: match.photo?.dc_id ? Number(match.photo.dc_id) : undefined,
          };
        }
        return c;
      });

      setContacts(updated);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      toast(`Mapped ${matchedCount} contacts to Telegram`, 'success');

      // Download profile photos for mapped Telegram users in background
      updated.forEach((c) => {
        if (c.telegramUserId && c.telegramPhotoId) {
          void downloadPeerAvatarUrl(
            'user',
            c.telegramUserId,
            c.telegramAccessHash || '0',
            c.telegramPhotoId,
            false,
            undefined,
            c.telegramDcId
          ).then((url) => {
            if (url) setAvatars((prev) => ({ ...prev, [c.telegramUserId!]: url }));
          });
        }
      });
    } catch {
      toast('Failed to sync from Telegram group', 'error');
    } finally {
      setSyncingTg(false);
    }
  };

  return (
    <div className="h-full w-full bg-tg-bg text-tg-text flex flex-col overflow-hidden">
      <div className="px-4 pt-3 pb-2.5 safe-top border-b border-tg-border/20 bg-tg-bg/95 backdrop-blur-xl shrink-0 z-20 space-y-2.5">
        <div className="relative flex items-center justify-between">
          <button
            type="button"
            onClick={() => router.back()}
            className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center active:scale-95 transition-transform"
            aria-label="Back"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="absolute left-1/2 -translate-x-1/2 flex items-center gap-1.5 pointer-events-none">
            <Users className="w-4 h-4 text-tg-blue shrink-0" />
            <span className="text-[15px] font-bold tracking-tight whitespace-nowrap">NCHADS ({filtered.length})</span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => void handleRenameAllInTelegram()}
              disabled={renamingAll}
              className="w-8 h-8 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center active:scale-95 transition-transform disabled:opacity-50"
              title="Rename All in Telegram"
              aria-label="Rename All in Telegram"
            >
              <UserCheck className={`w-3.5 h-3.5 text-emerald-500 ${renamingAll ? 'animate-pulse' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => void handleSyncTelegram()}
              disabled={syncingTg}
              className="w-8 h-8 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center active:scale-95 transition-transform disabled:opacity-50"
              title="Sync Telegram"
              aria-label="Sync Telegram"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-tg-blue ${syncingTg ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="w-8 h-8 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center active:scale-95 transition-transform"
              title="Import Excel"
              aria-label="Import Excel"
            >
              <Upload className="w-3.5 h-3.5 text-tg-blue" />
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleImportExcel(f);
              e.target.value = '';
            }}
          />
        </div>

        <div className="flex items-center gap-2 bg-tg-surface border border-tg-border/20 rounded-xl px-3 py-1.5">
          <Search className="w-4 h-4 text-tg-text-hint shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, position, phone..."
            className="flex-1 bg-transparent text-xs text-tg-text placeholder:text-tg-text-hint focus:outline-none"
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} className="text-tg-text-hint">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <select
            value={selectedProvince}
            onChange={(e) => {
              setSelectedProvince(e.target.value);
              setSelectedSite('all');
            }}
            className="bg-tg-surface border border-tg-border/20 rounded-xl px-2.5 py-1.5 text-[11px] text-tg-text focus:outline-none truncate"
          >
            <option value="all">All Provinces ({provinces.length})</option>
            {provinces.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <select
            value={selectedSite}
            onChange={(e) => setSelectedSite(e.target.value)}
            className="bg-tg-surface border border-tg-border/20 rounded-xl px-2.5 py-1.5 text-[11px] text-tg-text focus:outline-none truncate"
          >
            <option value="all">All Sites ({sites.length})</option>
            {sites.map((s) => (
              <option key={s.code} value={s.code}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto no-scrollbar">
            {[
              { id: 'all', label: 'All' },
              { id: 'data-entry', label: 'Data Entry' },
              { id: 'pdmo', label: 'PDMO' },
              { id: 'no-telegram', label: 'No Telegram' },
              { id: 'inactive', label: 'Inactive' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id as any)}
                className={`text-[11px] font-medium px-3 py-1 rounded-full border shrink-0 transition-colors ${
                  filter === tab.id
                    ? 'bg-tg-blue text-white border-tg-blue'
                    : 'bg-tg-surface text-tg-text-secondary border-tg-border/20'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="w-7 h-7 shrink-0 rounded-full bg-tg-blue/10 border border-tg-blue/25 text-tg-blue flex items-center justify-center active:scale-95 transition-transform"
            title="Share contacts"
            aria-label="Share contacts"
          >
            <Share2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2 pb-10">
        {filtered.length === 0 ? (
          <p className="text-xs text-tg-text-hint text-center py-12">No matching contacts</p>
        ) : (
          filtered.map((c) => {
            const avatarUrl = c.telegramUserId
              ? avatars[c.telegramUserId] || getPeerAvatarSync('user', c.telegramUserId, c.telegramPhotoId || '0')
              : null;
            return (
            <div
              key={`${c.id}-${c.name}`}
              className={`rounded-2xl bg-tg-surface border border-tg-border/15 px-3.5 py-3 flex items-start gap-3 ${
                c.inactive ? 'opacity-60' : ''
              }`}
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={c.name}
                  className="w-11 h-11 rounded-full object-cover shrink-0 border border-tg-border/15 mt-0.5"
                />
              ) : (
                <div
                  className={`w-11 h-11 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${getAvatarColor(
                    c.name || ''
                  )}`}
                >
                  {getInitials(c.name || '')}
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[14px] font-semibold leading-snug">{c.name || 'Unnamed'}</p>
                  <div className="flex items-center gap-1 shrink-0">
                    {c.siteCode && (
                      <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-tg-bg text-tg-text-secondary">
                        {c.siteCode}
                      </span>
                    )}
                    {c.inactive && (
                      <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-red-500/12 text-red-500">
                        Inactive
                      </span>
                    )}
                  </div>
                </div>
                <p className="text-[11px] text-tg-text-secondary mt-0.5">
                  {[c.position, c.province].filter(Boolean).join(' · ')}
                </p>

                <div className="flex items-center justify-between gap-2 mt-2">
                  <div className="min-w-0">
                    {c.phone && (
                      <button
                        type="button"
                        onClick={() => copyPhone(c.phone)}
                        className="text-xs text-tg-blue font-medium flex items-center gap-1 active:opacity-70"
                        title="Tap to copy"
                      >
                        <span>{c.phone}{c.otherPhone ? ` / ${c.otherPhone}` : ''}</span>
                        <Copy className="w-3 h-3 opacity-60 shrink-0" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditingContact({ ...c })}
                      className="w-7 h-7 rounded-full bg-tg-bg text-tg-text-secondary flex items-center justify-center active:scale-95 transition-transform"
                      title="Edit Contact"
                      aria-label="Edit Contact"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {c.phone && (
                      <a
                        href={`tel:${c.phone.replace(/\s+/g, '')}`}
                        className="w-7 h-7 rounded-full bg-emerald-500/12 text-emerald-500 flex items-center justify-center active:scale-95 transition-transform"
                        title={`Call ${c.phone}`}
                        aria-label="Call"
                      >
                        <Phone className="w-3.5 h-3.5" />
                      </a>
                    )}
                    {c.email && (
                      <a
                        href={`mailto:${c.email}`}
                        className="w-7 h-7 rounded-full bg-tg-bg text-tg-text-secondary flex items-center justify-center active:scale-95 transition-transform"
                        title={c.email}
                        aria-label="Email"
                      >
                        <Mail className="w-3.5 h-3.5" />
                      </a>
                    )}
                    {c.telegramUserId || c.telegramUsername ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (c.telegramUserId) router.push(`/chat/u_${c.telegramUserId}`);
                          else if (c.telegramUsername) window.open(`https://t.me/${c.telegramUsername}`, '_blank');
                        }}
                        className="w-7 h-7 rounded-full bg-tg-blue text-white flex items-center justify-center active:scale-95 transition-transform"
                        title="Message on Telegram"
                        aria-label="Message on Telegram"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openLinkModal(c)}
                        className="w-7 h-7 rounded-full bg-tg-bg text-tg-blue border border-tg-blue/25 flex items-center justify-center active:scale-95 transition-transform"
                        title="Add Telegram"
                        aria-label="Add Telegram"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
            );
          })
        )}
      </div>

      <button
        type="button"
        onClick={() => setAddOpen(true)}
        className="fixed right-4 bottom-6 z-40 w-12 h-12 rounded-full bg-tg-blue text-white shadow-lg flex items-center justify-center active:scale-95 transition-transform"
        title="Add Contact"
        aria-label="Add Contact"
      >
        <Plus className="w-5 h-5" />
      </button>

      {linkingContact && (
        <div
          className="fixed inset-x-0 top-0 z-50 bg-tg-bg text-tg-text flex flex-col"
          style={vvHeight ? { height: `${vvHeight}px` } : { bottom: 0 }}
        >
          <div className="px-4 pt-3 pb-2.5 safe-top border-b border-tg-border/20 flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLinkingContact(null)}
              className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center shrink-0"
              aria-label="Back"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <h3 className="text-sm font-bold truncate">Link · {linkingContact.name}</h3>
            <div className="w-9 shrink-0" />
          </div>

          <form onSubmit={handleSaveTelegramLink} className="px-4 py-2.5 border-b border-tg-border/15 flex items-center gap-2 shrink-0">
            <input
              type="text"
              value={linkTgInput}
              onChange={(e) => setLinkTgInput(e.target.value)}
              placeholder="Search contacts or enter @username / ID..."
              className="flex-1 bg-tg-surface border border-tg-border/20 rounded-xl px-3 py-2 text-xs focus:outline-none"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-xl bg-tg-blue text-white text-xs font-semibold shrink-0"
            >
              Save
            </button>
          </form>

          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-1.5">
            {loadingTgContacts ? (
              <div className="flex flex-col items-center justify-center gap-2 py-12 text-xs text-tg-text-hint">
                <Loader2 className="w-5 h-5 animate-spin text-tg-blue" />
                <span>Loading Telegram contacts...</span>
              </div>
            ) : (
              tgContacts
                .filter((u) => {
                  const q = linkTgInput.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    u.name.toLowerCase().includes(q) ||
                    (u.username || '').toLowerCase().includes(q) ||
                    (u.phone || '').toLowerCase().includes(q)
                  );
                })
                .slice(0, 80)
                .map((u) => {
                  const uid = Number(u.id);
                  const uAvatar = avatars[uid] || getPeerAvatarSync('user', uid, u.photoId || '0');
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => linkSelectedTgContact(u)}
                      className="w-full text-left flex items-center gap-2.5 px-3 py-2.5 rounded-2xl bg-tg-surface border border-tg-border/15 hover:border-tg-blue/40 transition-colors"
                    >
                      {uAvatar ? (
                        <img src={uAvatar} alt={u.name} className="w-10 h-10 rounded-full object-cover shrink-0" />
                      ) : (
                        <div
                          className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${getAvatarColor(
                            u.name || ''
                          )}`}
                        >
                          {getInitials(u.name || '')}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold truncate">{u.name}</p>
                        <p className="text-[10px] text-tg-text-secondary truncate">
                          {[u.username ? `@${u.username}` : '', u.phone].filter(Boolean).join(' · ') || `ID: ${u.id}`}
                        </p>
                      </div>
                      <span className="text-[11px] font-medium text-tg-blue shrink-0">Link</span>
                    </button>
                  );
                })
            )}
          </div>
        </div>
      )}

      {editingContact && (
        <div
          className="fixed inset-x-0 top-0 z-50 bg-tg-bg text-tg-text flex flex-col"
          style={vvHeight ? { height: `${vvHeight}px` } : { bottom: 0 }}
        >
          <div className="px-4 pt-3 pb-2.5 safe-top border-b border-tg-border/20 flex items-center justify-between shrink-0">
            <button
              type="button"
              onClick={() => setEditingContact(null)}
              className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center"
              aria-label="Back"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <h3 className="text-sm font-bold">Edit Contact</h3>
            <div className="w-9" />
          </div>
          <form
            onSubmit={handleSaveEdit}
            className="flex-1 overflow-y-auto p-4 space-y-3"
          >
            <input
              type="text"
              value={editingContact.name}
              onChange={(e) => setEditingContact({ ...editingContact, name: e.target.value })}
              placeholder="Full Name"
              className="w-full bg-tg-surface border border-tg-border/20 rounded-xl px-3 py-2 text-xs focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={editingContact.position}
                onChange={(e) => setEditingContact({ ...editingContact, position: e.target.value })}
                placeholder="Position"
                className="w-full bg-tg-surface border border-tg-border/20 rounded-xl px-3 py-2 text-xs focus:outline-none"
              />
              <input
                type="text"
                value={editingContact.siteCode || ''}
                onChange={(e) => setEditingContact({ ...editingContact, siteCode: e.target.value })}
                placeholder="Site Code"
                className="w-full bg-tg-surface border border-tg-border/20 rounded-xl px-3 py-2 text-xs focus:outline-none"
              />
            </div>
            <input
              type="text"
              value={editingContact.province || ''}
              onChange={(e) => setEditingContact({ ...editingContact, province: e.target.value })}
              placeholder="Province"
              className="w-full bg-tg-surface border border-tg-border/20 rounded-xl px-3 py-2 text-xs focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="tel"
                value={editingContact.phone}
                onChange={(e) => setEditingContact({ ...editingContact, phone: e.target.value })}
                placeholder="Phone Number"
                className="w-full bg-tg-surface border border-tg-border/20 rounded-xl px-3 py-2 text-xs focus:outline-none"
              />
              <input
                type="email"
                value={editingContact.email}
                onChange={(e) => setEditingContact({ ...editingContact, email: e.target.value })}
                placeholder="Email"
                className="w-full bg-tg-surface border border-tg-border/20 rounded-xl px-3 py-2 text-xs focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setEditingContact({ ...editingContact, inactive: !editingContact.inactive })}
                className={`py-2 rounded-xl text-xs font-semibold border transition-colors ${
                  editingContact.inactive
                    ? 'bg-red-500/12 border-red-500/30 text-red-500'
                    : 'bg-emerald-500/12 border-emerald-500/30 text-emerald-600'
                }`}
              >
                {editingContact.inactive ? 'Inactive' : 'Active'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = editingContact;
                  setEditingContact(null);
                  openLinkModal(target);
                }}
                className="py-2 rounded-xl text-xs font-semibold border border-tg-blue/30 bg-tg-blue/10 text-tg-blue flex items-center justify-center gap-1"
              >
                <UserPlus className="w-3.5 h-3.5" />
                {editingContact.telegramUserId || editingContact.telegramUsername ? 'Change Telegram' : 'Link Telegram'}
              </button>
            </div>
            {editingContact.telegramUserId && (
              <button
                type="button"
                onClick={async () => {
                  const ok = await renameInTelegram(editingContact);
                  toast(ok ? 'Renamed in Telegram!' : 'Failed to rename in Telegram', ok ? 'success' : 'error');
                }}
                className="w-full py-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
              >
                <UserCheck className="w-3.5 h-3.5" />
                Rename in Telegram
              </button>
            )}
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-tg-blue text-white text-xs font-semibold active:scale-95 transition-transform"
            >
              Save Changes
            </button>
          </form>
        </div>
      )}

      {addOpen && (
        <div
          className="fixed inset-x-0 top-0 z-50 bg-tg-bg text-tg-text flex flex-col"
          style={vvHeight ? { height: `${vvHeight}px` } : { bottom: 0 }}
        >
          <div className="px-4 pt-3 pb-2.5 safe-top border-b border-tg-border/20 flex items-center justify-between shrink-0">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center"
              aria-label="Back"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <h3 className="text-sm font-bold">Add Contact</h3>
            <div className="w-9" />
          </div>
          <form
            onSubmit={handleAddContact}
            className="flex-1 overflow-y-auto p-4 space-y-3"
          >
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Full Name (e.g. Mr. Sok Dara)"
              className="w-full bg-tg-surface border border-tg-border/20 rounded-xl px-3 py-2 text-xs focus:outline-none"
            />
            <select
              value={newProvince}
              onChange={(e) => {
                setNewProvince(e.target.value);
                setNewSiteCode('');
              }}
              className="w-full bg-tg-surface border border-tg-border/20 rounded-xl px-3 py-2 text-xs focus:outline-none"
            >
              {provinces.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={newPosition}
                onChange={(e) => setNewPosition(e.target.value)}
                className="w-full bg-tg-surface border border-tg-border/20 rounded-xl px-3 py-2 text-xs focus:outline-none truncate"
              >
                <option value="">Select Position</option>
                {positions.map((pos) => (
                  <option key={pos} value={pos}>
                    {pos}
                  </option>
                ))}
              </select>
              <select
                value={newSiteCode}
                onChange={(e) => setNewSiteCode(e.target.value)}
                className="w-full bg-tg-surface border border-tg-border/20 rounded-xl px-3 py-2 text-xs focus:outline-none truncate"
              >
                <option value="">Select Site Code</option>
                {contacts
                  .filter((c) => c.province === newProvince && c.siteCode)
                  .map((c) => c.siteCode!)
                  .filter((code, i, arr) => arr.indexOf(code) === i)
                  .map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="tel"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="Phone Number"
                className="w-full bg-tg-surface border border-tg-border/20 rounded-xl px-3 py-2 text-xs focus:outline-none"
              />
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="Email (optional)"
                className="w-full bg-tg-surface border border-tg-border/20 rounded-xl px-3 py-2 text-xs focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-tg-blue text-white text-xs font-semibold active:scale-95 transition-transform"
            >
              Save Contact
            </button>
          </form>
        </div>
      )}
      {shareOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center"
          onClick={() => setShareOpen(false)}
        >
          <div
            className="w-full rounded-t-3xl border-t border-tg-border/15 bg-tg-surface pb-[env(safe-area-inset-bottom)] sm:max-w-md sm:rounded-2xl sm:border"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between px-4 pb-1 pt-3.5">
              <div className="min-w-0">
                <span className="text-sm font-bold">Share contacts</span>
                <p className="mt-0.5 text-[11px] text-tg-text-hint">
                  {filtered.length} of {contacts.length}
                  {currentScope() ? ` · ${currentScope()}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShareOpen(false)}
                className="rounded-full p-1.5 text-tg-text-secondary hover:bg-tg-bg"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-0.5 px-2 pb-1">
              {[
                {
                  icon: <Link2 className="h-4 w-4" />,
                  label: 'Share link in Telegram',
                  desc: 'Opens pre-filtered and stays up to date',
                  onClick: handleShareLink,
                },
                {
                  icon: <Copy className="h-4 w-4" />,
                  label: 'Copy as text',
                  desc: 'Paste into any chat',
                  onClick: handleCopyList,
                },
                {
                  icon: <FileSpreadsheet className="h-4 w-4" />,
                  label: 'Export Excel (.xlsx)',
                  desc: 'Styled directory with province summary',
                  onClick: handleExportExcel,
                },
                {
                  icon: <FileDown className="h-4 w-4" />,
                  label: 'Export vCard (.vcf)',
                  desc: 'Import into phone Contacts',
                  onClick: handleExportVCard,
                },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => void opt.onClick()}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-tg-bg active:scale-[0.99]"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-tg-bg text-tg-blue">
                    {opt.icon}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-medium text-tg-text">
                      {opt.label}
                    </span>
                    <span className="block text-[10px] text-tg-text-hint">
                      {opt.desc}
                    </span>
                  </span>
                </button>
              ))}
            </div>
            <p className="px-4 pb-3 pt-1 text-[10px] leading-relaxed text-tg-text-hint">
              Only people you choose will see these phone numbers. Shared links open the live
              list; files are snapshots, so export again after updates.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
