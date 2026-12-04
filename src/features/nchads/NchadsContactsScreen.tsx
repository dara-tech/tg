'use client';

import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import * as XLSX from 'xlsx';
import { ChevronLeft, Search, Phone, Copy, Mail, Upload, X, Users, MessageCircle, RefreshCw } from 'lucide-react';
import { toast } from '@/components/ui/Toast';
import { useDialogsStore } from '@/store/dialogs.store';
import { call as mtprotoCall } from '@/core/telegram/mtproto.client';
import initialContacts from './nchadsContacts.json';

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
}

const STORAGE_KEY = 'tg_nchads_contacts_v1';

const cleanText = (s: unknown) =>
  String(s || '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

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
  const [filter, setFilter] = useState<'all' | 'data-entry' | 'pdmo' | 'dmo'>('all');
  const [selectedProvince, setSelectedProvince] = useState<string>('all');
  const [selectedSite, setSelectedSite] = useState<string>('all');
  const [syncingTg, setSyncingTg] = useState(false);

  const provinces = useMemo(() => {
    const set = new Set<string>();
    contacts.forEach((c) => {
      if (c.province) set.add(c.province);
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
      if (filter === 'data-entry' && !pos.includes('data entry') && !pos.includes('dec')) return false;
      if (filter === 'pdmo' && !pos.includes('pdmo')) return false;
      if (filter === 'dmo' && !pos.includes('dmo') && !pos.includes('data management')) return false;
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
      const isBasicChat = target?.peerType === 'chat';

      let users: any[] = [];
      if (!isBasicChat) {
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
          };
        }
        return c;
      });

      setContacts(updated);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      toast(`Mapped ${matchedCount} contacts to Telegram`, 'success');
    } catch {
      toast('Failed to sync from Telegram group', 'error');
    } finally {
      setSyncingTg(false);
    }
  };

  return (
    <div className="h-full w-full bg-tg-bg text-tg-text flex flex-col overflow-hidden">
      <div className="px-4 pt-3 pb-2.5 safe-top border-b border-tg-border/20 bg-tg-bg/95 backdrop-blur-xl shrink-0 z-20 space-y-2.5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => router.back()}
            className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center active:scale-95 transition-transform"
            aria-label="Back"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-tg-blue" />
            <span className="text-[17px] font-bold tracking-tight">NCHADS Contacts ({filtered.length})</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleSyncTelegram()}
              disabled={syncingTg}
              className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center active:scale-95 transition-transform disabled:opacity-50"
              title="Sync Telegram"
              aria-label="Sync Telegram"
            >
              <RefreshCw className={`w-4 h-4 text-tg-blue ${syncingTg ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center active:scale-95 transition-transform"
              title="Import Excel"
              aria-label="Import Excel"
            >
              <Upload className="w-4 h-4 text-tg-blue" />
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

        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { id: 'all', label: 'All' },
            { id: 'data-entry', label: 'Data Entry' },
            { id: 'pdmo', label: 'PDMO' },
            { id: 'dmo', label: 'DMO' },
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
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2 pb-10">
        {filtered.length === 0 ? (
          <p className="text-xs text-tg-text-hint text-center py-12">No matching contacts</p>
        ) : (
          filtered.map((c) => (
            <div
              key={`${c.id}-${c.name}`}
              className="rounded-2xl bg-tg-surface border border-tg-border/15 p-3.5 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{c.name || 'Unnamed'}</p>
                  {c.position && (
                    <p className="text-[11px] text-tg-blue font-medium mt-0.5">
                      {c.position}
                      {c.siteCode ? ` • ${c.siteCode}` : ''}
                    </p>
                  )}
                  {c.province && (
                    <p className="text-[10px] text-tg-text-secondary mt-0.5">{c.province}</p>
                  )}
                </div>
                <span className="text-[10px] text-tg-text-hint px-2 py-0.5 rounded-full bg-tg-bg shrink-0">
                  #{c.no}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {c.phone && (
                  <div className="flex items-center gap-1 bg-tg-bg border border-tg-border/15 rounded-xl px-2.5 py-1">
                    <a
                      href={`tel:${c.phone.replace(/\s+/g, '')}`}
                      className="text-xs font-medium text-tg-text flex items-center gap-1"
                    >
                      <Phone className="w-3 h-3 text-emerald-500" />
                      {c.phone}
                    </a>
                    <button
                      type="button"
                      onClick={() => copyPhone(c.phone)}
                      className="p-0.5 text-tg-text-hint hover:text-tg-text"
                      aria-label="Copy phone"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                  </div>
                )}

                {c.otherPhone && (
                  <div className="flex items-center gap-1 bg-tg-bg border border-tg-border/15 rounded-xl px-2.5 py-1">
                    <a
                      href={`tel:${c.otherPhone.replace(/\s+/g, '')}`}
                      className="text-xs font-medium text-tg-text flex items-center gap-1"
                    >
                      <Phone className="w-3 h-3 text-emerald-500" />
                      {c.otherPhone}
                    </a>
                    <button
                      type="button"
                      onClick={() => copyPhone(c.otherPhone)}
                      className="p-0.5 text-tg-text-hint hover:text-tg-text"
                      aria-label="Copy other phone"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                  </div>
                )}

                {c.email && (
                  <a
                    href={`mailto:${c.email}`}
                    className="text-[11px] text-tg-text-secondary bg-tg-bg border border-tg-border/15 rounded-xl px-2.5 py-1 flex items-center gap-1"
                  >
                    <Mail className="w-3 h-3 text-tg-blue" />
                    {c.email}
                  </a>
                )}

                {c.telegramUserId && (
                  <button
                    type="button"
                    onClick={() => router.push(`/dialogs/u_${c.telegramUserId}`)}
                    className="text-[11px] font-medium text-white bg-tg-blue rounded-xl px-2.5 py-1 flex items-center gap-1 active:scale-95 transition-transform"
                  >
                    <MessageCircle className="w-3 h-3" />
                    Telegram
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
