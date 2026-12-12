'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Bot,
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  FileSpreadsheet,
  Flame,
  Heart,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Target,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { toast } from '@/components/ui/Toast';
import {
  usePlannerStore,
  type PlannerCardTone,
  type PlannerGoal,
  type PlannerMember,
  type PlannerTask,
} from '@/store/planner.store';
import {
  breakdownGoalWithAI,
  breakdownTaskWithAI,
  regenerateGoalTitle,
  type BreakdownGranularity,
  type BreakdownItem,
  type BreakdownResult,
} from '@/services/plannerAi.service';
import { buildSchedule, sessionEndTime } from '@/services/plannerSchedule.service';
import {
  removePlannerEventsForTasks,
  setPlannerTaskEventsCompleted,
  syncPlannerGoalToCalendar,
} from '@/services/plannerCalendar.service';
import { copyPlannerTsv, exportPlannerXlsx } from '@/services/plannerExport.service';
import { fetchRealContacts, fetchRealProfile, getSelfProfileSync, isMTProtoConfigured, type RealContactItem } from '@/services/telegram.real';
import { Avatar } from '@/components/ui/Avatar';
import { useDialogsStore } from '@/store/dialogs.store';
import { useAuthStore } from '@/store/auth.store';

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function toDateKey(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function daysUntil(dateKey: string): number {
  const target = new Date(`${dateKey}T00:00:00`).getTime();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target - today.getTime()) / 86_400_000);
}

function formatDeadline(dateKey: string): string {
  return new Date(`${dateKey}T00:00:00`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

function formatSessionDate(dateKey: string): string {
  return new Date(`${dateKey}T00:00:00`).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

function ProgressRing({ pct, size = 44 }: { pct: number; size?: number }) {
  const r = 16;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 40 40" className="w-full h-full -rotate-90">
        <circle cx="20" cy="20" r={r} fill="none" strokeWidth="3.5" className="stroke-tg-border/25" />
        <circle
          cx="20"
          cy="20"
          r={r}
          fill="none"
          strokeWidth="3.5"
          strokeLinecap="round"
          className="stroke-tg-blue"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(100, Math.max(0, pct)) / 100)}
        />
      </svg>
      <span
        className="absolute inset-0 flex items-center justify-center font-bold text-tg-text tabular-nums"
        style={{ fontSize: size <= 44 ? 10 : 12 }}
      >
        {pct}%
      </span>
    </div>
  );
}

const EST_OPTIONS = [15, 30, 45, 60, 90, 120];
const QUICK_DAYS = [3, 7, 14, 30];

const CARD_TONES: Array<{ id: PlannerCardTone; label: string; classes: string; dot: string }> = [
  { id: 'default', label: 'Surface', classes: 'bg-tg-surface border-tg-border/15', dot: 'bg-tg-surface border border-tg-border/60' },
  { id: 'blue', label: 'Ocean', classes: 'bg-tg-blue/[0.08] border-tg-blue/25', dot: 'bg-tg-blue' },
  { id: 'rose', label: 'Rose', classes: 'bg-rose-500/[0.08] border-rose-500/25', dot: 'bg-rose-500' },
  { id: 'mint', label: 'Mint', classes: 'bg-emerald-500/[0.08] border-emerald-500/25', dot: 'bg-emerald-500' },
  { id: 'amber', label: 'Amber', classes: 'bg-amber-500/[0.09] border-amber-500/25', dot: 'bg-amber-500' },
  { id: 'graphite', label: 'Graphite', classes: 'bg-tg-bg-secondary border-tg-border/25', dot: 'bg-tg-bg-secondary border border-tg-border/60' },
];

function goalCardToneClasses(tone?: PlannerCardTone): string {
  return (CARD_TONES.find((t) => t.id === tone) ?? CARD_TONES[0]).classes;
}

function goalToneDot(tone?: PlannerCardTone): string {
  return (CARD_TONES.find((t) => t.id === tone) ?? CARD_TONES[0]).dot;
}

function deadlineChip(left: number): { label: string; className: string } {
  if (left < 0) return { label: 'overdue', className: 'bg-rose-500/15 text-rose-500' };
  if (left === 0) return { label: 'today', className: 'bg-tg-blue/15 text-tg-blue' };
  if (left <= 2) return { label: `${left}d left`, className: 'bg-rose-500/15 text-rose-500' };
  if (left <= 7) return { label: `${left}d left`, className: 'bg-amber-500/15 text-amber-400' };
  return { label: `${left}d left`, className: 'bg-tg-blue/15 text-tg-blue' };
}

function sessionDateLabel(dateKey: string): string {
  const today = toDateKey(new Date());
  if (dateKey === today) return 'Today';
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (dateKey === toDateKey(tomorrow)) return 'Tomorrow';
  return formatSessionDate(dateKey);
}

function goalStartKey(goal: PlannerGoal): string {
  return goal.startDate || toDateKey(new Date(goal.createdAt));
}

function computeStreak(list: PlannerTask[]): number {
  const days = new Set(
    list.filter((t) => t.completedAt).map((t) => toDateKey(new Date(t.completedAt!)))
  );
  if (days.size === 0) return 0;
  const cursor = new Date();
  if (!days.has(toDateKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(toDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function goalMemberNames(goal: PlannerGoal): string[] {
  if (goal.members && goal.members.length > 0) return goal.members.map((m) => m.name);
  return goal.people ?? [];
}

interface SelfProfileSummary {
  id: number;
  name: string;
  accessHash: string;
  hasPhoto?: boolean;
  photoId?: string;
  dcId?: number;
  letters: string;
  color: string;
}

let selfProfilePromise: Promise<SelfProfileSummary | null> | null = null;

function readCachedSelfProfile(): SelfProfileSummary | null {
  try {
    const raw = localStorage.getItem('tg-my-profile');
    if (!raw) return null;
    const p = JSON.parse(raw) as {
      id?: number;
      accessHash?: string;
      name?: string;
      hasPhoto?: boolean;
      photoId?: string;
      color?: string;
    };
    if (!p?.id || !p?.name) return null;
    const letters = p.name
      .split(/\s+/)
      .map((w) => w.charAt(0))
      .join('')
      .slice(0, 2)
      .toUpperCase();
    return {
      id: Number(p.id),
      name: p.name,
      accessHash: p.accessHash || '0',
      hasPhoto: Boolean(p.hasPhoto && p.photoId),
      photoId: p.photoId || undefined,
      letters: letters || 'ME',
      color: p.color || '#3390EC',
    };
  } catch {
    return null;
  }
}

function loadSelfProfile(): Promise<SelfProfileSummary | null> {
  if (selfProfilePromise) return selfProfilePromise;
  const cached = readCachedSelfProfile();
  if (cached?.hasPhoto || !isMTProtoConfigured()) {
    selfProfilePromise = Promise.resolve(cached);
    return selfProfilePromise;
  }
  selfProfilePromise = fetchRealProfile('me')
    .then((p) => ({
      id: p.id,
      name: p.name,
      accessHash: p.accessHash || '0',
      hasPhoto: p.hasPhoto,
      photoId: p.photoId,
      letters: p.letters || 'ME',
      color: p.color || '#3390EC',
    }))
    .catch(() => cached);
  return selfProfilePromise;
}

function AvatarStack({
  members,
  size = 'xs',
  ringClass = 'ring-tg-surface',
}: {
  members?: PlannerMember[];
  size?: 'xs' | 'sm';
  ringClass?: string;
}) {
  const myUserId = useAuthStore((s) => s.userId);
  const dialogs = useDialogsStore((s) => s.dialogs);
  const [selfProfile, setSelfProfile] = useState<SelfProfileSummary | null>(null);

  useEffect(() => {
    if (!myUserId) return;
    let alive = true;
    loadSelfProfile()
      .then((p) => {
        if (alive && p) setSelfProfile(p);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [myUserId]);

  const self = useMemo(
    () =>
      myUserId
        ? dialogs.find((d) => d.peerType === 'user' && String(d.peerId) === String(myUserId))
        : undefined,
    [dialogs, myUserId]
  );

  const syncedSelf = getSelfProfileSync();
  const selfSource = syncedSelf?.hasPhoto ? syncedSelf : selfProfile ?? syncedSelf;

  const list = members ?? [];
  const shown = list.slice(0, 3);
  const extra = list.length - shown.length;
  const fallbackSize = size === 'sm' ? 'w-9 h-9 text-xs' : 'w-7 h-7 text-[10px]';

  return (
    <div className="flex items-center -space-x-1.5 shrink-0">
      <div className={`rounded-full ring-2 ${ringClass} z-[3]`}>
        {myUserId ? (
          <Avatar
            size={size}
            peerType="user"
            peerId={myUserId}
            accessHash={selfSource?.accessHash || self?.accessHash}
            hasPhoto={selfSource?.hasPhoto || self?.hasPhoto}
            photoId={selfSource?.photoId || self?.photoId}
            dcId={selfSource?.dcId || self?.dcId}
            chatId={`u_${myUserId}`}
            letters={(selfSource?.letters || self?.avatarLetters || 'ME').slice(0, 2)}
            color={selfSource?.color || self?.avatarColor || '#3390EC'}
          />
        ) : (
          <div
            className={`${fallbackSize} rounded-full bg-[#3390EC] text-white font-bold flex items-center justify-center`}
          >
            ME
          </div>
        )}
      </div>
      {shown.map((m, idx) => {
        const dlg = m.userId
          ? dialogs.find((d) => d.peerType === 'user' && String(d.peerId) === String(m.userId))
          : undefined;
        return (
          <div key={`${m.name}-${idx}`} className={`rounded-full ring-2 ${ringClass}`}>
            {m.userId ? (
              <Avatar
                size={size}
                peerType="user"
                peerId={m.userId}
                accessHash={m.accessHash}
                hasPhoto={m.hasPhoto || Boolean(dlg?.hasPhoto)}
                photoId={m.photoId || dlg?.photoId}
                dcId={dlg?.dcId}
                chatId={`u_${m.userId}`}
                letters={m.name.charAt(0).toUpperCase()}
                color="#7C6BF0"
              />
            ) : (
              <div
                className={`${fallbackSize} rounded-full bg-[#7C6BF0] text-white font-bold flex items-center justify-center`}
              >
                {m.name.charAt(0).toUpperCase()}
              </div>
            )}
          </div>
        );
      })}
      {extra > 0 && (
        <div
          className={`${fallbackSize} rounded-full ring-2 ${ringClass} bg-tg-bg-secondary text-tg-text-secondary font-bold flex items-center justify-center`}
        >
          +{extra}
        </div>
      )}
    </div>
  );
}

function PeoplePicker({
  open,
  members,
  onClose,
  onApply,
}: {
  open: boolean;
  members: PlannerMember[];
  onClose: () => void;
  onApply: (members: PlannerMember[]) => void;
}) {
  const [contacts, setContacts] = useState<RealContactItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setSelected(members.map((m) => m.name));
    setQuery('');
    setLoadFailed(false);
    let alive = true;
    let settled = false;
    setLoading(true);
    const timer = setTimeout(() => {
      if (alive && !settled) {
        setLoading(false);
        setLoadFailed(true);
      }
    }, 12000);
    fetchRealContacts()
      .then((list) => {
        settled = true;
        clearTimeout(timer);
        if (!alive) return;
        setContacts(list);
        setLoadFailed(false);
        setLoading(false);
      })
      .catch(() => {
        settled = true;
        clearTimeout(timer);
        if (alive) {
          setLoadFailed(true);
          setLoading(false);
        }
      });
    return () => {
      alive = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const q = query.trim();
  const ql = q.toLowerCase();
  const filtered = contacts.filter(
    (c) =>
      !ql ||
      c.name.toLowerCase().includes(ql) ||
      (c.phone || '').includes(ql) ||
      (c.username || '').toLowerCase().includes(ql)
  );
  const isExact =
    ql.length > 0 &&
    (contacts.some((c) => c.name.toLowerCase() === ql) ||
      selected.some((n) => n.toLowerCase() === ql));

  const toggle = (name: string) =>
    setSelected((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]
    );

  const addCustom = () => {
    if (!q) return;
    if (!selected.some((n) => n.toLowerCase() === ql)) {
      setSelected((prev) => [...prev, q]);
    }
    setQuery('');
  };

  const toMember = (name: string): PlannerMember => {
    const known = members.find((m) => m.name === name);
    if (known) return known;
    const c = contacts.find((x) => x.name === name);
    if (c) {
      return {
        name: c.name,
        userId: c.id,
        accessHash: c.accessHash,
        photoId: c.photoId,
        hasPhoto: c.hasPhoto,
      };
    }
    return { name };
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-end sm:justify-center sm:items-center pt-[max(env(safe-area-inset-top),10px)] sm:pt-4 px-0 sm:px-4"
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
          <h2 className="text-tg-text font-semibold text-base">Plan with</h2>
          <button
            type="button"
            onClick={() => onApply(selected.map(toMember))}
            className="text-tg-blue font-semibold text-sm active:opacity-70 transition-opacity"
          >
            Done
          </button>
        </div>

        <div className="p-3 border-b border-tg-border/20 shrink-0">
          <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-tg-surface text-tg-text border border-tg-border/30">
            <Search className="w-4 h-4 text-tg-text-secondary shrink-0" />
            <input
              type="text"
              placeholder="Search contacts or type a name"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && q && !isExact) {
                  e.preventDefault();
                  addCustom();
                }
              }}
              className="w-full bg-transparent text-sm text-tg-text placeholder:text-tg-text-secondary outline-none"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} className="text-tg-text-secondary">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {selected.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-2">
              {selected.map((name) => (
                <span
                  key={name}
                  className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-full bg-tg-blue/10 text-tg-blue text-[11px] font-semibold"
                >
                  {name}
                  <button
                    type="button"
                    onClick={() => toggle(name)}
                    className="w-4 h-4 rounded-full bg-tg-blue/15 flex items-center justify-center"
                    aria-label={`Remove ${name}`}
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-hide">
          {q && !isExact && (
            <button
              type="button"
              onClick={addCustom}
              className="w-full flex items-center gap-3.5 px-4 py-3 border-b border-tg-border/20 hover:bg-tg-surface active:bg-tg-surface/80 transition-colors text-left"
            >
              <div className="w-9 h-9 rounded-full bg-tg-blue/10 text-tg-blue flex items-center justify-center shrink-0">
                <Plus className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">Add &ldquo;{q}&rdquo;</p>
                <p className="text-xs text-tg-text-secondary">Not on Telegram? Add as a name</p>
              </div>
            </button>
          )}

          <div className="px-4 pt-3 pb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-tg-text-secondary">
              Contacts
            </span>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-8 text-tg-text-secondary gap-2 text-xs">
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading contacts…
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-8 text-tg-text-secondary text-xs px-6">
              {loadFailed
                ? 'Contacts unavailable — type a name above to add someone.'
                : 'No contacts found'}
            </div>
          ) : (
            <div className="divide-y divide-tg-border/15">
              {filtered.map((c) => {
                const isSel = selected.includes(c.name);
                const dlg = useDialogsStore
                  .getState()
                  .dialogs.find(
                    (d) =>
                      d.peerType === 'user' &&
                      String(d.peerId) === String(c.id)
                  );
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggle(c.name)}
                    className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-tg-surface active:bg-tg-surface/80 transition-colors text-left"
                  >
                    <Avatar
                      size="sm"
                      peerType="user"
                      peerId={c.id}
                      accessHash={c.accessHash}
                      hasPhoto={c.hasPhoto || Boolean(dlg?.hasPhoto)}
                      photoId={c.photoId || dlg?.photoId}
                      dcId={dlg?.dcId}
                      chatId={`u_${c.id}`}
                      letters={c.letters || c.name.charAt(0).toUpperCase()}
                      color={c.color}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-tg-text truncate">{c.name}</p>
                      <p className="text-xs text-tg-text-secondary truncate">
                        {c.phone || c.username || 'last seen recently'}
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

function EditGoalSheet({
  open,
  title,
  why,
  deadline,
  tone,
  busy,
  error,
  onTitleChange,
  onWhyChange,
  onDeadlineChange,
  onToneChange,
  onRegenerate,
  onErrorCopy,
  onClose,
  onSave,
}: {
  open: boolean;
  title: string;
  why: string;
  deadline: string;
  tone: PlannerCardTone;
  busy: boolean;
  error: string | null;
  onTitleChange: (v: string) => void;
  onWhyChange: (v: string) => void;
  onDeadlineChange: (v: string) => void;
  onToneChange: (v: PlannerCardTone) => void;
  onRegenerate: () => void;
  onErrorCopy: () => void;
  onClose: () => void;
  onSave: () => void;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-end sm:justify-center sm:items-center pt-[max(env(safe-area-inset-top),10px)] sm:pt-4 px-0 sm:px-4"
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
          <h2 className="text-tg-text font-semibold text-base">Edit goal</h2>
          <button
            type="button"
            onClick={onSave}
            disabled={!title.trim()}
            className="text-tg-blue font-semibold text-sm disabled:opacity-40 active:opacity-70 transition-opacity"
          >
            Save
          </button>
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-hide p-4 space-y-3">
          <div className="bg-tg-surface rounded-2xl border border-tg-border/40 overflow-hidden divide-y divide-tg-border/30">
            <div className="px-3 py-2.5 flex items-center gap-2">
              <input
                type="text"
                value={title}
                onChange={(e) => onTitleChange(e.target.value)}
                placeholder="Goal name"
                className="flex-1 min-w-0 bg-transparent px-1 text-base font-medium text-tg-text placeholder:text-tg-text-secondary outline-none scroll-mt-24"
              />
              <button
                type="button"
                onClick={onRegenerate}
                disabled={busy}
                className="shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-tg-blue/10 text-tg-blue text-[11px] font-semibold active:scale-95 transition-transform disabled:opacity-50"
              >
                {busy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                {busy ? 'Writing…' : 'Regenerate'}
              </button>
            </div>
            <div className="px-4 py-3">
              <textarea
                value={why}
                onChange={(e) => onWhyChange(e.target.value)}
                placeholder="Description — why it matters (optional)"
                rows={3}
                className="w-full resize-none bg-transparent text-sm text-tg-text placeholder:text-tg-text-secondary outline-none scroll-mt-24"
              />
            </div>
            <div className="px-4 py-2.5 flex items-center gap-3">
              <CalendarDays className="w-4 h-4 text-tg-text-secondary shrink-0" />
              <input
                type="date"
                value={deadline}
                min={toDateKey(new Date())}
                onChange={(e) => onDeadlineChange(e.target.value)}
                className="flex-1 bg-transparent text-sm text-tg-text outline-none"
              />
            </div>
            <div className="px-3 py-2 flex gap-1.5">
              {QUICK_DAYS.map((d) => {
                const target = new Date();
                target.setDate(target.getDate() + d);
                const key = toDateKey(target);
                const active = key === deadline;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => onDeadlineChange(key)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                      active
                        ? 'bg-tg-blue text-white border-tg-blue'
                        : 'bg-tg-bg-secondary text-tg-text-secondary border-tg-border/30'
                    }`}
                  >
                    +{d}d
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-tg-surface rounded-2xl border border-tg-border/40 p-3 space-y-2.5">
            <p className="px-1 text-[11px] font-medium text-tg-text-secondary">Card background</p>
            <div className="grid grid-cols-6 gap-2 px-1">
              {CARD_TONES.map((t) => {
                const active = t.id === tone;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onToneChange(t.id)}
                    aria-label={t.label}
                    title={t.label}
                    className={`relative h-9 rounded-xl border flex items-center justify-center transition-transform active:scale-90 ${t.classes} ${
                      active ? 'ring-2 ring-tg-blue ring-offset-2 ring-offset-tg-surface' : ''
                    }`}
                  >
                    {active && (
                      <Check
                        className={`w-3.5 h-3.5 stroke-[3] ${
                          t.id === 'default' || t.id === 'graphite' ? 'text-tg-text' : 'text-white'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {error && (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-rose-500">Title regeneration failed</p>
                <button
                  type="button"
                  onClick={onErrorCopy}
                  className="flex items-center gap-1 text-[11px] font-semibold text-rose-500"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy
                </button>
              </div>
              <pre className="text-[11px] leading-relaxed text-rose-500/90 whitespace-pre-wrap break-words font-mono">
                {error}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const SHEET_WRAP_CLASS =
  'fixed inset-0 z-50 flex flex-col justify-end sm:justify-center sm:items-center pt-[max(env(safe-area-inset-top),10px)] sm:pt-4 px-0 sm:px-4';
const SHEET_PANEL_CLASS =
  'relative w-full sm:max-w-md bg-tg-bg-secondary border-t sm:border border-tg-border/40 rounded-t-[28px] sm:rounded-3xl shadow-2xl z-10 overflow-hidden flex flex-col max-h-full sm:max-h-[85vh] animate-slide-up sm:animate-fade-in safe-bottom sm:pb-0';

function SheetBackdrop({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="absolute inset-0 bg-black/60 backdrop-blur-md animate-fade-in cursor-pointer"
      onClick={onClose}
      aria-hidden="true"
    />
  );
}

function StepCheckbox({ checked }: { checked: boolean }) {
  return (
    <span
      className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
        checked ? 'bg-tg-blue border-tg-blue text-white' : 'border-tg-border/70 bg-transparent'
      }`}
    >
      {checked && <Check className="w-3 h-3 stroke-[3]" />}
    </span>
  );
}

function AiPlanSheet({
  open,
  goal,
  existingCount,
  onClose,
  onApply,
  onCopyError,
}: {
  open: boolean;
  goal: PlannerGoal | null;
  existingCount: number;
  onClose: () => void;
  onApply: (items: BreakdownItem[], context: string) => void;
  onCopyError: (text: string) => void;
}) {
  const [granularity, setGranularity] = useState<BreakdownGranularity>('standard');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BreakdownResult | null>(null);
  const [checked, setChecked] = useState<boolean[]>([]);
  const runRef = useRef(0);

  const generate = async (g: BreakdownGranularity) => {
    if (!goal) return;
    const runId = ++runRef.current;
    setGranularity(g);
    setBusy(true);
    setError(null);
    setResult(null);
    setChecked([]);
    try {
      const res = await breakdownGoalWithAI({
        title: goal.title,
        why: goal.why,
        deadline: goal.deadline,
        people: goalMemberNames(goal),
        granularity: g,
      });
      if (runRef.current !== runId) return;
      setResult(res);
      setChecked(res.tasks.map(() => true));
    } catch (err) {
      if (runRef.current !== runId) return;
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (runRef.current === runId) setBusy(false);
    }
  };

  useEffect(() => {
    if (open && goal) void generate('standard');
    else runRef.current += 1;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, goal?.id]);

  if (!open || !goal) return null;

  const picked = result ? result.tasks.filter((_, i) => checked[i]) : [];
  const totalMinutes = picked.reduce((acc, t) => acc + t.estMinutes, 0);

  return (
    <div className={SHEET_WRAP_CLASS} style={{ paddingBottom: 'var(--keyboard-height, 0px)' }}>
      <SheetBackdrop onClose={onClose} />
      <div className={SHEET_PANEL_CLASS}>
        <div className="sm:hidden flex items-center justify-center pt-2.5 pb-1">
          <div className="w-10 h-1 rounded-full bg-tg-text-hint/30" />
        </div>
        <div className="grid grid-cols-3 items-center px-4 py-3 border-b border-tg-border/30 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="text-tg-blue text-sm font-normal active:opacity-70 transition-opacity text-left"
          >
            Cancel
          </button>
          <h2 className="text-tg-text font-semibold text-base text-center">AI plan</h2>
          <span />
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-hide p-4 space-y-3">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-tg-bg/60 border border-tg-border/20 p-1">
            {(['standard', 'micro'] as const).map((g) => (
              <button
                key={g}
                type="button"
                disabled={busy}
                onClick={() => {
                  if (g !== granularity || !result) void generate(g);
                }}
                className={`py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  granularity === g
                    ? 'bg-tg-surface text-tg-text shadow-sm'
                    : 'text-tg-text-secondary active:opacity-70'
                }`}
              >
                {g === 'standard' ? 'Standard' : 'Micro-steps'}
              </button>
            ))}
          </div>

          {busy && (
            <div className="py-12 flex flex-col items-center gap-2 text-xs text-tg-text-secondary">
              <Loader2 className="w-5 h-5 animate-spin" />
              {granularity === 'micro' ? 'Writing micro-steps…' : 'Writing your plan…'}
            </div>
          )}

          {!busy && error && (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-rose-500">AI plan failed</p>
                <button
                  type="button"
                  onClick={() => onCopyError(error)}
                  className="flex items-center gap-1 text-[11px] font-semibold text-rose-500"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy
                </button>
              </div>
              <pre className="text-[11px] leading-relaxed text-rose-500/90 whitespace-pre-wrap break-words font-mono max-h-40 overflow-y-auto">
                {error}
              </pre>
              <button
                type="button"
                onClick={() => void generate(granularity)}
                className="text-[11px] font-semibold text-tg-blue"
              >
                Try again
              </button>
            </div>
          )}

          {!busy && result && (
            <>
              {result.context && (
                <p className="rounded-2xl bg-tg-surface border border-tg-border/25 p-3 text-[11.5px] leading-relaxed text-tg-text-secondary">
                  {result.context}
                </p>
              )}
              <div className="flex items-center justify-between px-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-tg-text-secondary">
                  Steps
                </span>
                <span className="text-[10.5px] text-tg-text-hint tabular-nums">
                  {picked.length} selected · {formatDuration(totalMinutes)}
                </span>
              </div>
              <div className="rounded-2xl bg-tg-surface border border-tg-border/40 divide-y divide-tg-border/20 overflow-hidden">
                {result.tasks.map((step, i) => (
                  <button
                    key={`${step.title}-${i}`}
                    type="button"
                    onClick={() =>
                      setChecked((prev) => prev.map((v, idx) => (idx === i ? !v : v)))
                    }
                    className="w-full flex items-center gap-3 px-3.5 py-2.5 text-left active:bg-tg-bg-secondary/60 transition-colors"
                  >
                    <StepCheckbox checked={Boolean(checked[i])} />
                    <span
                      className={`flex-1 min-w-0 text-[12.5px] leading-snug break-words ${
                        checked[i] ? '' : 'text-tg-text-hint line-through'
                      }`}
                    >
                      {step.title}
                    </span>
                    <span className="text-[10.5px] text-tg-text-hint tabular-nums shrink-0">
                      {formatDuration(step.estMinutes)}
                    </span>
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between px-1">
                <button
                  type="button"
                  onClick={() => void generate(granularity)}
                  className="flex items-center gap-1 text-[11px] font-semibold text-tg-blue active:opacity-70"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Regenerate
                </button>
                <button
                  type="button"
                  onClick={() => setChecked(result.tasks.map(() => true))}
                  className="text-[11px] font-semibold text-tg-text-secondary active:opacity-70"
                >
                  Select all
                </button>
              </div>
            </>
          )}
        </div>

        <div className="border-t border-tg-border/25 p-3 shrink-0">
          <button
            type="button"
            disabled={busy || picked.length === 0}
            onClick={() => onApply(picked, result?.context ?? '')}
            className="w-full h-11 rounded-2xl bg-tg-blue text-white text-sm font-semibold disabled:opacity-40 active:scale-[0.99] transition-transform"
          >
            {existingCount > 0 ? 'Replace with' : 'Add'} {picked.length} task
            {picked.length === 1 ? '' : 's'}
            {granularity === 'micro' && picked.length > 0
              ? ` · ${formatDuration(totalMinutes)}`
              : ''}
          </button>
        </div>
      </div>
    </div>
  );
}

function TaskSplitSheet({
  open,
  goal,
  task,
  onClose,
  onApply,
  onCopyError,
}: {
  open: boolean;
  goal: PlannerGoal | null;
  task: PlannerTask | null;
  onClose: () => void;
  onApply: (items: BreakdownItem[]) => void;
  onCopyError: (text: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [steps, setSteps] = useState<BreakdownItem[]>([]);
  const [checked, setChecked] = useState<boolean[]>([]);
  const runRef = useRef(0);

  const generate = async () => {
    if (!goal || !task) return;
    const runId = ++runRef.current;
    setBusy(true);
    setError(null);
    setSteps([]);
    setChecked([]);
    try {
      const res = await breakdownTaskWithAI({
        goalTitle: goal.title,
        taskTitle: task.title,
        why: goal.why,
        people: goalMemberNames(goal),
      });
      if (runRef.current !== runId) return;
      setSteps(res);
      setChecked(res.map(() => true));
    } catch (err) {
      if (runRef.current !== runId) return;
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (runRef.current === runId) setBusy(false);
    }
  };

  useEffect(() => {
    if (open && task) void generate();
    else runRef.current += 1;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, task?.id]);

  if (!open || !goal || !task) return null;

  const picked = steps.filter((_, i) => checked[i]);
  const totalMinutes = picked.reduce((acc, t) => acc + t.estMinutes, 0);

  return (
    <div className={SHEET_WRAP_CLASS} style={{ paddingBottom: 'var(--keyboard-height, 0px)' }}>
      <SheetBackdrop onClose={onClose} />
      <div className={SHEET_PANEL_CLASS}>
        <div className="sm:hidden flex items-center justify-center pt-2.5 pb-1">
          <div className="w-10 h-1 rounded-full bg-tg-text-hint/30" />
        </div>
        <div className="grid grid-cols-3 items-center px-4 py-3 border-b border-tg-border/30 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="text-tg-blue text-sm font-normal active:opacity-70 transition-opacity text-left"
          >
            Cancel
          </button>
          <h2 className="text-tg-text font-semibold text-base text-center truncate">Break into steps</h2>
          <span />
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-hide p-4 space-y-3">
          <p className="px-1 text-[11.5px] leading-relaxed text-tg-text-secondary">
            <span className="font-semibold text-tg-text">{task.title}</span> — split into small,
            startable steps.
          </p>

          {busy && (
            <div className="py-10 flex flex-col items-center gap-2 text-xs text-tg-text-secondary">
              <Loader2 className="w-5 h-5 animate-spin" />
              Splitting the task…
            </div>
          )}

          {!busy && error && (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-rose-500">Could not split this task</p>
                <button
                  type="button"
                  onClick={() => onCopyError(error)}
                  className="flex items-center gap-1 text-[11px] font-semibold text-rose-500"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy
                </button>
              </div>
              <pre className="text-[11px] leading-relaxed text-rose-500/90 whitespace-pre-wrap break-words font-mono max-h-40 overflow-y-auto">
                {error}
              </pre>
              <button
                type="button"
                onClick={() => void generate()}
                className="text-[11px] font-semibold text-tg-blue"
              >
                Try again
              </button>
            </div>
          )}

          {!busy && steps.length > 0 && (
            <>
              <div className="flex items-center justify-between px-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-tg-text-secondary">
                  Steps
                </span>
                <span className="text-[10.5px] text-tg-text-hint tabular-nums">
                  {picked.length} selected · {formatDuration(totalMinutes)}
                </span>
              </div>
              <div className="rounded-2xl bg-tg-surface border border-tg-border/40 divide-y divide-tg-border/20 overflow-hidden">
                {steps.map((step, i) => (
                  <button
                    key={`${step.title}-${i}`}
                    type="button"
                    onClick={() =>
                      setChecked((prev) => prev.map((v, idx) => (idx === i ? !v : v)))
                    }
                    className="w-full flex items-center gap-3 px-3.5 py-2.5 text-left active:bg-tg-bg-secondary/60 transition-colors"
                  >
                    <StepCheckbox checked={Boolean(checked[i])} />
                    <span
                      className={`flex-1 min-w-0 text-[12.5px] leading-snug break-words ${
                        checked[i] ? '' : 'text-tg-text-hint line-through'
                      }`}
                    >
                      {step.title}
                    </span>
                    <span className="text-[10.5px] text-tg-text-hint tabular-nums shrink-0">
                      {formatDuration(step.estMinutes)}
                    </span>
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between px-1">
                <button
                  type="button"
                  onClick={() => void generate()}
                  className="flex items-center gap-1 text-[11px] font-semibold text-tg-blue active:opacity-70"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Regenerate
                </button>
                <button
                  type="button"
                  onClick={() => setChecked(steps.map(() => true))}
                  className="text-[11px] font-semibold text-tg-text-secondary active:opacity-70"
                >
                  Select all
                </button>
              </div>
            </>
          )}
        </div>

        <div className="border-t border-tg-border/25 p-3 shrink-0">
          <button
            type="button"
            disabled={busy || picked.length === 0}
            onClick={() => onApply(picked)}
            className="w-full h-11 rounded-2xl bg-tg-blue text-white text-sm font-semibold disabled:opacity-40 active:scale-[0.99] transition-transform"
          >
            Add {picked.length} step{picked.length === 1 ? '' : 's'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function PlannerScreen() {
  const navigate = useNavigate();

  const goals = usePlannerStore((s) => s.goals);
  const tasks = usePlannerStore((s) => s.tasks);
  const sessions = usePlannerStore((s) => s.sessions);
  const settings = usePlannerStore((s) => s.settings);
  const addGoal = usePlannerStore((s) => s.addGoal);
  const updateGoal = usePlannerStore((s) => s.updateGoal);
  const removeGoal = usePlannerStore((s) => s.removeGoal);
  const addTask = usePlannerStore((s) => s.addTask);
  const toggleTask = usePlannerStore((s) => s.toggleTask);
  const removeTask = usePlannerStore((s) => s.removeTask);
  const replaceTasksForGoal = usePlannerStore((s) => s.replaceTasksForGoal);
  const setGoalSessions = usePlannerStore((s) => s.setGoalSessions);
  const clearGoalSessions = usePlannerStore((s) => s.clearGoalSessions);
  const updateSettings = usePlannerStore((s) => s.updateSettings);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [goalTitle, setGoalTitle] = useState('');
  const [goalWhy, setGoalWhy] = useState('');
  const [goalDeadline, setGoalDeadline] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return toDateKey(d);
  });
  const [members, setMembers] = useState<PlannerMember[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);

  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editWhy, setEditWhy] = useState('');
  const [editDeadline, setEditDeadline] = useState('');
  const [editTone, setEditTone] = useState<PlannerCardTone>('default');
  const [titleBusy, setTitleBusy] = useState(false);
  const [titleError, setTitleError] = useState<string | null>(null);

  const [taskDraft, setTaskDraft] = useState('');
  const [taskEst, setTaskEst] = useState(30);
  const [aiPlanOpen, setAiPlanOpen] = useState(false);
  const [splitTaskId, setSplitTaskId] = useState<string | null>(null);

  const [detailMenuOpen, setDetailMenuOpen] = useState(false);
  const [taskComposerOpen, setTaskComposerOpen] = useState(false);
  const [upcomingOpen, setUpcomingOpen] = useState(false);
  const [doneOpen, setDoneOpen] = useState(false);

  const selectedGoal = useMemo(
    () => goals.find((g) => g.id === selectedId) ?? null,
    [goals, selectedId]
  );

  useEffect(() => {
    setDetailMenuOpen(false);
    setTaskComposerOpen(false);
    setUpcomingOpen(false);
    setDoneOpen(false);
    setAiPlanOpen(false);
    setSplitTaskId(null);
  }, [selectedId]);
  const selectedTasks = useMemo(
    () =>
      selectedGoal
        ? tasks.filter((t) => t.goalId === selectedGoal.id).sort((a, b) => a.order - b.order)
        : [],
    [tasks, selectedGoal]
  );
  const selectedSessions = useMemo(
    () =>
      selectedGoal
        ? sessions
            .filter((s) => s.goalId === selectedGoal.id)
            .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
        : [],
    [sessions, selectedGoal]
  );

  const childrenByParent = useMemo(() => {
    const map = new Map<string, PlannerTask[]>();
    selectedTasks.forEach((t) => {
      if (!t.parentId) return;
      const arr = map.get(t.parentId) ?? [];
      arr.push(t);
      map.set(t.parentId, arr);
    });
    return map;
  }, [selectedTasks]);
  const splitTask = useMemo(
    () => selectedTasks.find((t) => t.id === splitTaskId) ?? null,
    [selectedTasks, splitTaskId]
  );

  const stats = useMemo(() => {
    const done = selectedTasks.filter((t) => t.done).length;
    const totalMinutes = selectedTasks.reduce((acc, t) => acc + t.estMinutes, 0);
    const scheduledMinutes = selectedSessions.reduce((acc, s) => acc + s.minutes, 0);
    return {
      done,
      total: selectedTasks.length,
      totalMinutes,
      scheduledMinutes,
      pct: selectedTasks.length ? Math.round((done / selectedTasks.length) * 100) : 0,
    };
  }, [selectedTasks, selectedSessions]);

  const detailMeta = useMemo(() => {
    if (!selectedGoal) return null;
    return {
      left: daysUntil(selectedGoal.deadline),
      streak: computeStreak(selectedTasks),
    };
  }, [selectedGoal, selectedTasks]);

  const taskGroups = useMemo(() => {
    const todayKey = toDateKey(new Date());
    const today: PlannerTask[] = [];
    const upcoming: PlannerTask[] = [];
    const done: PlannerTask[] = [];
    selectedTasks.forEach((task) => {
      if (task.parentId) return;
      if (task.done) {
        done.push(task);
        return;
      }
      const hasSchedule = selectedSessions.some((s) => s.taskId === task.id);
      const scheduledToday = selectedSessions.some(
        (s) => s.taskId === task.id && s.date === todayKey
      );
      if (!hasSchedule || scheduledToday) today.push(task);
      else upcoming.push(task);
    });
    return { today, upcoming, done };
  }, [selectedTasks, selectedSessions]);

  const overview = useMemo(() => {
    const todayKey = toDateKey(new Date());
    const done = tasks.filter((t) => t.done).length;
    const doneToday = tasks.filter(
      (t) => t.completedAt && toDateKey(new Date(t.completedAt)) === todayKey
    ).length;
    const overdue = goals.filter(
      (g) => daysUntil(g.deadline) < 0 && tasks.some((t) => t.goalId === g.id && !t.done)
    ).length;
    return { done, total: tasks.length, doneToday, streak: computeStreak(tasks), overdue };
  }, [tasks, goals]);

  const nextUp = useMemo(() => {
    const now = Date.now();
    const upcoming = sessions
      .map((s) => ({ session: s, ts: new Date(`${s.date}T${s.time}:00`).getTime() }))
      .filter((x) => Number.isFinite(x.ts) && x.ts >= now)
      .sort((a, b) => a.ts - b.ts)[0];
    if (upcoming) {
      const goal = goals.find((g) => g.id === upcoming.session.goalId);
      const task = tasks.find((t) => t.id === upcoming.session.taskId);
      if (goal && task) {
        return {
          title: task.title,
          when: `${sessionDateLabel(upcoming.session.date)} · ${upcoming.session.time}`,
          goalId: goal.id,
        };
      }
    }
    const open = tasks
      .filter((t) => !t.done)
      .map((t) => ({ task: t, goal: goals.find((g) => g.id === t.goalId) }))
      .filter((x) => x.goal)
      .sort((a, b) => a.goal!.deadline.localeCompare(b.goal!.deadline));
    const first = open[0];
    if (!first) return null;
    return {
      title: first.task.title,
      when: `${first.goal!.title} · due ${formatDeadline(first.goal!.deadline)}`,
      goalId: first.goal!.id,
    };
  }, [sessions, tasks, goals]);

  const resetCreateForm = () => {
    setGoalTitle('');
    setGoalWhy('');
    setMembers([]);
    setPickerOpen(false);
    const d = new Date();
    d.setDate(d.getDate() + 7);
    setGoalDeadline(toDateKey(d));
  };

  const handleCreateGoal = () => {
    if (!goalTitle.trim()) {
      toast('Enter a goal title first', 'error');
      return;
    }
    if (!goalDeadline) {
      toast('Pick a deadline for this goal', 'error');
      return;
    }
    const goal = addGoal({
      title: goalTitle,
      why: goalWhy,
      deadline: goalDeadline,
      members,
      people: members.map((m) => m.name),
    });
    resetCreateForm();
    setCreating(false);
    setSelectedId(goal.id);
    toast('Goal created', 'success');
  };

  const openEdit = (goal: PlannerGoal) => {
    setEditTitle(goal.title);
    setEditWhy(goal.why ?? '');
    setEditDeadline(goal.deadline);
    setEditTone(goal.cardTone ?? 'default');
    setTitleError(null);
    setEditing(true);
  };

  const handleSaveEdit = (goal: PlannerGoal) => {
    if (!editTitle.trim()) {
      toast('Title cannot be empty', 'error');
      return;
    }
    updateGoal(goal.id, {
      title: editTitle.trim(),
      why: editWhy.trim() || undefined,
      deadline: editDeadline || goal.deadline,
      cardTone: editTone,
    });
    setEditing(false);
    toast('Goal updated', 'success');
  };

  const handleRegenerateTitle = async (goal: PlannerGoal) => {
    setTitleBusy(true);
    setTitleError(null);
    try {
      const title = await regenerateGoalTitle({
        title: editTitle.trim() || goal.title,
        why: editWhy.trim() || goal.why,
        context: goal.context,
        deadline: editDeadline || goal.deadline,
        people: goalMemberNames(goal),
      });
      setEditTitle(title);
      toast('New title suggested', 'success');
    } catch (err) {
      setTitleError(err instanceof Error ? err.message : String(err));
    } finally {
      setTitleBusy(false);
    }
  };

  const applyQuickDeadline = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    setGoalDeadline(toDateKey(d));
  };

  const handleApplyAiPlan = (items: BreakdownItem[], context: string) => {
    if (!selectedGoal) return;
    const existing = tasks.filter((t) => t.goalId === selectedGoal.id);
    removePlannerEventsForTasks(existing.map((t) => t.id));
    replaceTasksForGoal(selectedGoal.id, items);
    if (context) updateGoal(selectedGoal.id, { context });
    setAiPlanOpen(false);
    toast(`${items.length} tasks${context ? ' + context' : ''} generated`, 'success');
  };

  const handleApplySplit = (task: PlannerTask, items: BreakdownItem[]) => {
    items.forEach((it) => addTask(task.goalId, it.title, it.estMinutes, task.id));
    setSplitTaskId(null);
    toast(`${items.length} step${items.length === 1 ? '' : 's'} added`, 'success');
  };

  const handleAddTask = (goal: PlannerGoal) => {
    if (!taskDraft.trim()) return;
    addTask(goal.id, taskDraft, taskEst);
    setTaskDraft('');
  };

  const handleToggleTask = (task: PlannerTask) => {
    toggleTask(task.id);
    setPlannerTaskEventsCompleted(task.id, !task.done);
  };

  const handleRemoveTask = (task: PlannerTask) => {
    removePlannerEventsForTasks([task.id]);
    removeTask(task.id);
  };

  const handleSchedule = (goal: PlannerGoal) => {
    const goalTasks = tasks.filter((t) => t.goalId === goal.id);
    if (goalTasks.length === 0) {
      toast('Add or generate tasks first', 'error');
      return;
    }
    const { sessions: planned, overflowMinutes } = buildSchedule(goalTasks, goal.deadline, settings);
    setGoalSessions(goal.id, planned);
    syncPlannerGoalToCalendar(goal, goalTasks, planned);
    if (overflowMinutes > 0) {
      toast(
        `${planned.length} sessions added to Calendar · ${formatDuration(overflowMinutes)} falls after the deadline`,
        'info'
      );
    } else {
      toast(`${planned.length} sessions added to Calendar`, 'success');
    }
  };

  const handleClearSchedule = (goal: PlannerGoal) => {
    clearGoalSessions(goal.id);
    removePlannerEventsForTasks(tasks.filter((t) => t.goalId === goal.id).map((t) => t.id));
    toast('Schedule cleared');
  };

  const handleDeleteGoal = (goal: PlannerGoal) => {
    if (!window.confirm(`Delete "${goal.title}" with all its tasks?`)) return;
    removePlannerEventsForTasks(tasks.filter((t) => t.goalId === goal.id).map((t) => t.id));
    removeGoal(goal.id);
    setSelectedId(null);
    toast('Goal deleted');
  };

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast('Copied', 'success');
    } catch {
      toast('Copy failed — select the text manually', 'error');
    }
  };

  const handleExportSheets = async (goal: PlannerGoal) => {
    const goalTasks = tasks.filter((t) => t.goalId === goal.id);
    if (goalTasks.length === 0) {
      toast('Add or generate tasks first', 'error');
      return;
    }
    const goalSessions = sessions.filter((s) => s.goalId === goal.id);
    const result = await exportPlannerXlsx(goal, goalTasks, goalSessions);
    if (result === 'shared') toast('Plan shared', 'success');
    else if (result === 'downloaded') toast('Saved — open the file in Google Sheets', 'success');
    else if (result === 'failed') toast('Export failed — try copying the table instead', 'error');
  };

  const handleCopySheets = async (goal: PlannerGoal) => {
    const goalTasks = tasks.filter((t) => t.goalId === goal.id);
    if (goalTasks.length === 0) {
      toast('Add or generate tasks first', 'error');
      return;
    }
    const ok = await copyPlannerTsv(goalTasks, sessions.filter((s) => s.goalId === goal.id));
    toast(
      ok ? 'Table copied — paste into a Google Sheet' : 'Copy failed — try the file export',
      ok ? 'success' : 'error'
    );
  };

  const partnerLine = (goal: PlannerGoal) => {
    const names = goalMemberNames(goal);
    return names.length > 0 ? `with ${names.join(', ')}` : 'Just you';
  };

  const renderTaskRow = (task: PlannerTask, isChild = false) => {
    const taskSessions = selectedSessions.filter((s) => s.taskId === task.id);
    const next = taskSessions[0];
    const children = isChild ? [] : childrenByParent.get(task.id) ?? [];
    const openChildren = children.filter((c) => !c.done).length;
    return (
      <div key={task.id}>
        <div
          className={`relative flex items-center gap-3 ${
            isChild ? 'pl-10 pr-4 py-2.5' : 'px-4 py-3'
          }`}
        >
          {isChild && (
            <span
              className="absolute left-[20px] top-0 bottom-0 w-px bg-tg-border/30"
              aria-hidden="true"
            />
          )}
          <button
            type="button"
            onClick={() => handleToggleTask(task)}
            aria-label={task.done ? 'Mark task not done' : 'Mark task done'}
            className={`w-[22px] h-[22px] rounded-full border flex items-center justify-center shrink-0 transition-colors ${
              task.done ? 'bg-tg-blue border-tg-blue text-white' : 'border-tg-border/50 text-transparent'
            }`}
          >
            <Check className="w-3 h-3" />
          </button>
          <div className="min-w-0 flex-1">
            <p
              className={`font-medium leading-snug break-words ${
                isChild ? 'text-[12.5px]' : 'text-[13px]'
              } ${task.done ? 'line-through text-tg-text-hint' : ''}`}
            >
              {task.title}
            </p>
            <p className="mt-0.5 text-[10.5px] text-tg-text-hint flex items-center gap-2 flex-wrap">
              <span>{formatDuration(task.estMinutes)}</span>
              {next && (
                <span className="flex items-center gap-0.5 text-tg-blue">
                  <Clock className="w-3 h-3" />
                  {formatSessionDate(next.date)} {next.time}
                  {taskSessions.length > 1 ? ` +${taskSessions.length - 1}` : ''}
                </span>
              )}
            </p>
            {!isChild && children.length > 0 && (
              <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-tg-blue">
                <Bot className="w-3 h-3" />
                {openChildren > 0
                  ? `${openChildren} of ${children.length} steps open`
                  : `${children.length} steps done`}
              </span>
            )}
            {!isChild && !task.done && children.length === 0 && (
              <button
                type="button"
                onClick={() => setSplitTaskId(task.id)}
                className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-tg-blue active:opacity-70"
              >
                <Bot className="w-3 h-3" />
                Break into steps
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => handleRemoveTask(task)}
            className="w-7 h-7 rounded-lg text-tg-text-hint hover:text-rose-500 flex items-center justify-center shrink-0"
            aria-label={isChild ? 'Remove step' : 'Remove task'}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
        {children.map((child) => renderTaskRow(child, true))}
      </div>
    );
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-tg-bg text-tg-text overflow-hidden">
      <div className="shrink-0 border-b border-tg-border/15 bg-tg-bg/95 backdrop-blur-xl">
        {creating ? (
          <div className="px-4 pt-3 pb-2.5 safe-top grid grid-cols-3 items-center">
            <div className="flex items-center">
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="text-tg-blue text-sm font-normal active:opacity-70 transition-opacity"
              >
                Cancel
              </button>
            </div>
            <h1 className="text-[17px] font-bold text-center truncate">New goal</h1>
            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={handleCreateGoal}
                disabled={!goalTitle.trim()}
                className="text-tg-blue font-semibold text-sm disabled:opacity-40 active:opacity-70 transition-opacity"
              >
                Create
              </button>
            </div>
          </div>
        ) : selectedGoal ? (
          <div className="px-4 pt-3 pb-2.5 safe-top grid grid-cols-3 items-center">
            <div className="flex items-center">
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center active:scale-95 transition-transform"
                aria-label="Back to goals"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            </div>
            <span className="text-[10.5px] font-bold uppercase tracking-[0.18em] text-tg-text-secondary text-center">
              Goal
            </span>
            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={() => setDetailMenuOpen(true)}
                className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center active:scale-95 transition-transform"
                aria-label="Goal options"
              >
                <MoreHorizontal className="w-5 h-5" />
              </button>
            </div>
          </div>
        ) : (
          <div className="px-4 pt-3 pb-3 safe-top flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => navigate('/tools')}
                className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center active:scale-95 transition-transform shrink-0"
                aria-label="Back to Tools"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <h1 className="text-[30px] font-bold tracking-tight leading-none truncate">Planner</h1>
            </div>
            <button
              type="button"
              onClick={() => {
                resetCreateForm();
                setCreating(true);
              }}
              className="w-10 h-10 rounded-full bg-tg-blue text-white flex items-center justify-center active:scale-95 transition-transform shadow-sm shrink-0"
              aria-label="New goal"
            >
              <Plus className="w-5 h-5" />
            </button>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-hide">
        {creating ? (
          <div className="max-w-md mx-auto w-full px-4 py-4 space-y-3">
            <div className="bg-tg-surface rounded-2xl border border-tg-border/40 overflow-hidden divide-y divide-tg-border/30 shadow-sm">
              <div className="px-4 py-3">
                <input
                  type="text"
                  value={goalTitle}
                  onChange={(e) => setGoalTitle(e.target.value)}
                  placeholder="Goal name"
                  className="w-full bg-transparent text-base font-medium text-tg-text placeholder:text-tg-text-secondary outline-none scroll-mt-24"
                />
              </div>
              <div className="px-4 py-3">
                <textarea
                  value={goalWhy}
                  onChange={(e) => setGoalWhy(e.target.value)}
                  placeholder="Why it matters (optional — the AI uses it)"
                  rows={2}
                  className="w-full resize-none bg-transparent text-sm text-tg-text placeholder:text-tg-text-secondary outline-none scroll-mt-24"
                />
              </div>
              <div className="px-4 py-2.5 flex items-center gap-3">
                <CalendarDays className="w-4 h-4 text-tg-text-secondary shrink-0" />
                <input
                  type="date"
                  value={goalDeadline}
                  min={toDateKey(new Date())}
                  onChange={(e) => setGoalDeadline(e.target.value)}
                  className="flex-1 bg-transparent text-sm text-tg-text outline-none"
                />
              </div>
              <div className="px-3 py-2 flex gap-1.5">
                {QUICK_DAYS.map((d) => {
                  const target = new Date();
                  target.setDate(target.getDate() + d);
                  const key = toDateKey(target);
                  const active = key === goalDeadline;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => applyQuickDeadline(d)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                        active
                          ? 'bg-tg-blue text-white border-tg-blue'
                          : 'bg-tg-bg-secondary text-tg-text-secondary border-tg-border/30'
                      }`}
                    >
                      +{d}d
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="w-full bg-tg-surface rounded-2xl border border-tg-border/40 px-4 py-3 flex items-center gap-3 active:bg-tg-bg-secondary/80 transition-colors shadow-sm text-left"
            >
              <div className="w-8 h-8 rounded-full bg-tg-blue/10 text-tg-blue flex items-center justify-center shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-tg-text">Plan with</p>
                <p className="text-xs text-tg-text-secondary truncate">
                  {members.length > 0
                    ? members.map((m) => m.name).join(', ')
                    : 'Select Telegram contacts or type a name'}
                </p>
              </div>
              <ChevronRight className="w-4 h-4 text-tg-text-hint shrink-0" />
            </button>

            <p className="px-1 text-[11px] text-tg-text-hint leading-relaxed">
              After creating, tap <span className="font-semibold text-tg-text-secondary">AI plan</span> — it
              writes a strategy context aligned with this goal and the people involved, then splits it
              into tasks.
            </p>
          </div>
        ) : !selectedGoal ? (
          <div className="max-w-lg mx-auto p-4 space-y-3">
            <div className="rounded-[26px] bg-tg-surface border border-tg-border/15 p-4">
              <div className="flex items-center gap-4">
                <ProgressRing
                  pct={overview.total ? Math.round((overview.done / overview.total) * 100) : 0}
                  size={58}
                />
                <button
                  type="button"
                  onClick={() => nextUp && setSelectedId(nextUp.goalId)}
                  disabled={!nextUp}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-tg-blue">
                      Next up
                    </span>
                    {nextUp && <ChevronRight className="w-4 h-4 text-tg-text-hint shrink-0" />}
                  </div>
                  <p className="mt-1 text-[15px] font-semibold truncate">
                    {nextUp ? nextUp.title : 'Nothing scheduled'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-tg-text-secondary truncate">
                    {nextUp
                      ? nextUp.when
                      : goals.length === 0
                      ? 'Create a goal to get started'
                      : 'Add tasks or auto-schedule a goal'}
                  </p>
                </button>
              </div>
              <div className="mt-3.5 grid grid-cols-3 gap-2">
                <div className="flex items-center justify-center gap-1.5 rounded-2xl bg-tg-bg/60 border border-tg-border/20 px-2 py-2 min-w-0">
                  <span className="w-4 h-4 rounded-full bg-tg-bg-secondary border border-tg-border/40 flex items-center justify-center shrink-0">
                    <Check className="w-2.5 h-2.5 text-tg-text-secondary" />
                  </span>
                  <span className="text-[10.5px] font-medium text-tg-text-secondary truncate">
                    {overview.doneToday} done today
                  </span>
                </div>
                <div className="flex items-center justify-center gap-1.5 rounded-2xl bg-tg-bg/60 border border-tg-border/20 px-2 py-2 min-w-0">
                  <Flame className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                  <span className="text-[10.5px] font-medium text-tg-text-secondary truncate">
                    {overview.streak}-day streak
                  </span>
                </div>
                <div className="flex items-center justify-center gap-1.5 rounded-2xl bg-tg-bg/60 border border-tg-border/20 px-2 py-2 min-w-0">
                  <AlertCircle
                    className={`w-3.5 h-3.5 shrink-0 ${
                      overview.overdue > 0 ? 'text-rose-500' : 'text-tg-text-hint'
                    }`}
                  />
                  <span
                    className={`text-[10.5px] font-medium truncate ${
                      overview.overdue > 0 ? 'text-rose-500' : 'text-tg-text-secondary'
                    }`}
                  >
                    {overview.overdue} overdue
                  </span>
                </div>
              </div>
            </div>

            {goals.length === 0 ? (
              <div className="rounded-[26px] bg-tg-surface border border-dashed border-tg-border/30 p-8 text-center space-y-3">
                <Target className="w-8 h-8 text-tg-text-hint mx-auto" />
                <p className="text-sm font-semibold">No goals yet</p>
                <p className="text-xs text-tg-text-secondary max-w-xs mx-auto">
                  Create a goal with a deadline — AI plans the context and tasks, and the planner
                  fills your calendar.
                </p>
                <button
                  type="button"
                  onClick={() => setCreating(true)}
                  className="px-4 py-2 rounded-xl bg-tg-blue text-white text-xs font-semibold active:scale-95 transition-transform"
                >
                  Create your first goal
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {goals.map((goal) => {
                  const goalTasks = tasks.filter((t) => t.goalId === goal.id);
                  const done = goalTasks.filter((t) => t.done).length;
                  const pct = goalTasks.length ? Math.round((done / goalTasks.length) * 100) : 0;
                  const streak = computeStreak(goalTasks);
                  const left = daysUntil(goal.deadline);
                  const chip = deadlineChip(left);
                  const todayKey = toDateKey(new Date());
                  const overdueTasks = sessions.filter((s) => {
                    if (s.goalId !== goal.id || s.date >= todayKey) return false;
                    const task = goalTasks.find((t) => t.id === s.taskId);
                    return Boolean(task && !task.done);
                  }).length;
                  return (
                    <button
                      key={goal.id}
                      type="button"
                      onClick={() => setSelectedId(goal.id)}
                      className={`w-full text-left rounded-[26px] border p-4 hover:border-tg-border/40 transition-colors active:scale-[0.995] ${goalCardToneClasses(
                        goal.cardTone
                      )}`}
                    >
                      <div className="flex items-start gap-3">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 mt-[7px] ${goalToneDot(
                            goal.cardTone
                          )}`}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-[15px] font-semibold leading-snug truncate">
                            {goal.title}
                          </p>
                          {goal.why && (
                            <p className="mt-1 text-[11.5px] leading-relaxed text-tg-text-secondary line-clamp-1">
                              {goal.why}
                            </p>
                          )}
                        </div>
                        <div className="pt-0.5 shrink-0" title={partnerLine(goal)}>
                          <AvatarStack members={goal.members} />
                        </div>
                      </div>
                      <div className="mt-3 flex items-center gap-1.5 text-[11px] text-tg-text-secondary tabular-nums min-w-0">
                        <span className="truncate">
                          {formatDeadline(goalStartKey(goal))} – {formatDeadline(goal.deadline)}
                        </span>
                        {streak > 0 && (
                          <span className="inline-flex items-center gap-0.5 shrink-0">
                            <span className="text-tg-text-hint">·</span>
                            <Flame className="w-3 h-3 text-orange-500" />
                            {streak}d
                          </span>
                        )}
                        <span
                          className={`ml-auto shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${chip.className}`}
                        >
                          {chip.label}
                        </span>
                      </div>
                      {overdueTasks > 0 && (
                        <p className="mt-1.5 flex items-center gap-1 text-[10.5px] font-medium text-rose-500">
                          <AlertCircle className="w-3 h-3" />
                          {overdueTasks} overdue task{overdueTasks === 1 ? '' : 's'}
                        </p>
                      )}
                      <div className="mt-2.5 flex items-center gap-2.5">
                        <div className="flex-1 h-[3px] rounded-full bg-tg-border/25 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-tg-blue"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-[10.5px] text-tg-text-hint tabular-nums shrink-0">
                          {done}/{goalTasks.length}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="max-w-lg mx-auto p-4 space-y-3.5 pb-24 md:pb-8">
            <div
              className={`rounded-[26px] border p-4 space-y-3 ${goalCardToneClasses(
                selectedGoal.cardTone
              )}`}
            >
              <div className="flex items-start gap-3">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 mt-[7px] ${goalToneDot(
                    selectedGoal.cardTone
                  )}`}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xl font-bold leading-snug">{selectedGoal.title}</p>
                  {selectedGoal.why && (
                    <p className="mt-1 text-[11.5px] text-tg-text-secondary leading-relaxed line-clamp-2">
                      {selectedGoal.why}
                    </p>
                  )}
                </div>
                <ProgressRing pct={stats.pct} size={56} />
              </div>
              {goalMemberNames(selectedGoal).length > 0 ? (
                <div className="flex items-center gap-3">
                  <div className="relative shrink-0">
                    <AvatarStack members={selectedGoal.members} size="sm" />
                    <span className="absolute -bottom-1 left-1/2 z-[4] flex h-4 w-4 -translate-x-1/2 items-center justify-center rounded-full bg-rose-500 ring-2 ring-tg-surface">
                      <Heart className="h-2 w-2 fill-white text-white" />
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold leading-snug truncate">
                      You &amp; {goalMemberNames(selectedGoal).join(' & ')}
                    </p>
                    <p className="mt-0.5 text-[10.5px] text-rose-400/90">
                      Planning this together
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-tg-text-secondary">{partnerLine(selectedGoal)}</p>
              )}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-tg-text-secondary tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="w-3.5 h-3.5" />
                  {formatDeadline(goalStartKey(selectedGoal))} –{' '}
                  {formatDeadline(selectedGoal.deadline)}
                </span>
                {detailMeta && detailMeta.streak > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5 text-orange-500" />
                    {detailMeta.streak}-day streak
                  </span>
                )}
                <span
                  className={`inline-flex items-center gap-1 ${
                    detailMeta && (detailMeta.left < 0 || detailMeta.left <= 2)
                      ? 'font-medium text-rose-500'
                      : 'text-tg-blue'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  {detailMeta?.left === 0
                    ? 'today'
                    : detailMeta && detailMeta.left < 0
                    ? 'overdue'
                    : `${detailMeta?.left ?? 0}d left`}
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="flex-1 h-[3px] rounded-full bg-tg-border/25 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-tg-blue"
                    style={{ width: `${stats.pct}%` }}
                  />
                </div>
                <span className="text-[10.5px] text-tg-text-hint tabular-nums shrink-0">
                  {stats.done}/{stats.total} tasks
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setAiPlanOpen(true)}
                className="w-full h-11 rounded-2xl bg-tg-blue text-white text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.99] transition-transform"
              >
                <Bot className="w-4 h-4" />
                AI plan
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSchedule(selectedGoal)}
                  className="flex-1 h-11 rounded-2xl bg-tg-surface border border-tg-border/25 text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.99] transition-transform"
                >
                  <CalendarPlus className="w-4 h-4 text-tg-text-secondary" />
                  Auto-schedule
                </button>
                <button
                  type="button"
                  onClick={() => setDetailMenuOpen(true)}
                  className="w-11 h-11 rounded-2xl bg-tg-surface border border-tg-border/25 text-tg-text-secondary flex items-center justify-center active:scale-95 transition-transform"
                  aria-label="More goal actions"
                >
                  <MoreHorizontal className="w-5 h-5" />
                </button>
              </div>
            </div>

            {selectedGoal.context && (
              <div className="rounded-[26px] bg-tg-surface border border-tg-border/15 p-4 space-y-2">
                <div className="flex items-center gap-1.5">
                  <Bot className="w-3.5 h-3.5 text-tg-blue" />
                  <span className="text-[10px] font-bold uppercase tracking-wider text-tg-blue">
                    AI context
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-tg-text-secondary whitespace-pre-wrap">
                  {selectedGoal.context}
                </p>
              </div>
            )}

            <div className="rounded-[26px] bg-tg-surface border border-tg-border/15 overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3">
                <div className="flex items-baseline gap-2">
                  <h2 className="text-sm font-bold">Today</h2>
                  <span className="text-[11px] text-tg-text-hint tabular-nums">
                    {taskGroups.today.length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setTaskComposerOpen((v) => !v)}
                  className="text-[12px] font-semibold text-tg-blue active:opacity-70 transition-opacity"
                >
                  Add
                </button>
              </div>

              {taskGroups.today.length === 0 && !taskComposerOpen ? (
                <p className="px-4 pb-4 text-xs text-tg-text-secondary">
                  {selectedTasks.length === 0
                    ? 'No tasks yet. Run AI plan for a context-aligned breakdown, or tap Add.'
                    : 'Nothing due today — check Upcoming.'}
                </p>
              ) : (
                taskGroups.today.length > 0 && (
                  <div className="border-t border-tg-border/15 divide-y divide-tg-border/15">
                    {taskGroups.today.map((task) => renderTaskRow(task))}
                  </div>
                )
              )}

              {taskComposerOpen && (
                <div className="flex items-center gap-2 px-4 py-3 border-t border-tg-border/15">
                  <input
                    type="text"
                    value={taskDraft}
                    onChange={(e) => setTaskDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleAddTask(selectedGoal);
                    }}
                    placeholder="Add a task…"
                    className="flex-1 min-w-0 bg-tg-bg/60 border border-tg-border/30 rounded-xl px-3 py-2 text-xs text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-tg-blue"
                  />
                  <select
                    value={taskEst}
                    onChange={(e) => setTaskEst(Number(e.target.value))}
                    className="bg-tg-bg/60 border border-tg-border/30 rounded-xl px-2 py-2 text-xs text-tg-text focus:outline-none focus:border-tg-blue"
                    aria-label="Estimated minutes"
                  >
                    {EST_OPTIONS.map((m) => (
                      <option key={m} value={m}>
                        {formatDuration(m)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => handleAddTask(selectedGoal)}
                    className="px-3 py-2 rounded-xl bg-tg-blue text-white text-xs font-semibold active:scale-95 transition-transform"
                  >
                    Add
                  </button>
                </div>
              )}
            </div>

            {taskGroups.upcoming.length > 0 && (
              <div className="rounded-[26px] bg-tg-surface border border-tg-border/15 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setUpcomingOpen((v) => !v)}
                  className="w-full flex items-center justify-between px-4 py-3.5 active:bg-tg-bg-secondary/60 transition-colors"
                >
                  <div className="flex items-baseline gap-2">
                    <h2 className="text-sm font-bold">Upcoming</h2>
                    <span className="text-[11px] text-tg-text-hint tabular-nums">
                      {taskGroups.upcoming.length}
                    </span>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-tg-text-hint transition-transform ${
                      upcomingOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {upcomingOpen && (
                  <div className="border-t border-tg-border/15 divide-y divide-tg-border/15">
                    {taskGroups.upcoming.map((task) => renderTaskRow(task))}
                  </div>
                )}
              </div>
            )}

            {taskGroups.done.length > 0 && (
              <div className="rounded-[26px] bg-tg-surface border border-tg-border/15 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setDoneOpen((v) => !v)}
                  className="w-full flex items-center justify-between px-4 py-3.5 active:bg-tg-bg-secondary/60 transition-colors"
                >
                  <div className="flex items-baseline gap-2">
                    <h2 className="text-sm font-bold">Done</h2>
                    <span className="text-[11px] text-tg-text-hint tabular-nums">
                      {taskGroups.done.length}
                    </span>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-tg-text-hint transition-transform ${
                      doneOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {doneOpen && (
                  <div className="border-t border-tg-border/15 divide-y divide-tg-border/15">
                    {taskGroups.done.map((task) => renderTaskRow(task))}
                  </div>
                )}
              </div>
            )}

            <div className="rounded-[26px] bg-tg-surface border border-tg-border/15 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-tg-text-secondary">
                  Schedule window
                </h2>
                <button
                  type="button"
                  onClick={() => handleSchedule(selectedGoal)}
                  className="text-[11px] font-semibold text-tg-blue"
                >
                  Re-plan
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-tg-text-hint">Start</span>
                  <select
                    value={settings.workStartHour}
                    onChange={(e) => updateSettings({ workStartHour: Number(e.target.value) })}
                    className="w-full bg-tg-bg/60 border border-tg-border/30 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:border-tg-blue"
                  >
                    {[6, 7, 8, 9, 10, 11, 12].map((h) => (
                      <option key={h} value={h}>
                        {pad(h)}:00
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-tg-text-hint">End</span>
                  <select
                    value={settings.workEndHour}
                    onChange={(e) => updateSettings({ workEndHour: Number(e.target.value) })}
                    className="w-full bg-tg-bg/60 border border-tg-border/30 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:border-tg-blue"
                  >
                    {[14, 15, 16, 17, 18, 19, 20, 21, 22, 23].map((h) => (
                      <option key={h} value={h}>
                        {pad(h)}:00
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-tg-text-hint">Per day</span>
                  <select
                    value={settings.dailyCapMinutes}
                    onChange={(e) => updateSettings({ dailyCapMinutes: Number(e.target.value) })}
                    className="w-full bg-tg-bg/60 border border-tg-border/30 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:border-tg-blue"
                  >
                    {[60, 120, 180, 240, 300].map((m) => (
                      <option key={m} value={m}>
                        {formatDuration(m)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            {selectedSessions.length > 0 && (
              <div className="rounded-[26px] bg-tg-surface border border-tg-border/15 overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3">
                  <div>
                    <h2 className="text-[10px] font-bold uppercase tracking-[0.14em] text-tg-text-secondary">
                      Scheduled sessions
                    </h2>
                    <p className="mt-0.5 text-[10.5px] text-tg-text-hint tabular-nums">
                      {formatDuration(stats.scheduledMinutes)} planned
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/calendar')}
                    className="text-[11px] font-semibold text-tg-blue flex items-center gap-0.5"
                  >
                    Open Calendar
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="border-t border-tg-border/15 divide-y divide-tg-border/15">
                  {selectedSessions.slice(0, 10).map((session) => {
                    const task = selectedTasks.find((t) => t.id === session.taskId);
                    return (
                      <button
                        key={session.id}
                        type="button"
                        onClick={() => navigate('/calendar')}
                        className="w-full flex items-center gap-3 px-4 py-3 text-left active:bg-tg-bg-secondary/60 transition-colors"
                      >
                        <CalendarDays className="w-4 h-4 text-tg-text-hint shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="text-[12.5px] font-medium truncate">{task?.title ?? 'Task'}</p>
                          <p className="text-[10.5px] text-tg-text-secondary tabular-nums">
                            {formatSessionDate(session.date)} · {session.time}–{sessionEndTime(session)}
                          </p>
                        </div>
                        <span className="text-[10.5px] text-tg-text-hint shrink-0">
                          {formatDuration(session.minutes)}
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 text-tg-text-hint shrink-0" />
                      </button>
                    );
                  })}
                </div>
                {selectedSessions.length > 10 && (
                  <p className="px-4 py-2.5 text-[10px] text-tg-text-hint border-t border-tg-border/15">
                    +{selectedSessions.length - 10} more in Calendar
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <PeoplePicker
        open={pickerOpen}
        members={members}
        onClose={() => setPickerOpen(false)}
        onApply={(list) => {
          setMembers(list);
          setPickerOpen(false);
        }}
      />

      {selectedGoal && detailMenuOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end sm:justify-center sm:items-center pt-[max(env(safe-area-inset-top),10px)] sm:pt-4 px-0 sm:px-4">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-md animate-fade-in cursor-pointer"
            onClick={() => setDetailMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-full sm:max-w-sm bg-tg-bg-secondary border-t sm:border border-tg-border/40 rounded-t-[28px] sm:rounded-3xl shadow-2xl z-10 overflow-hidden animate-slide-up sm:animate-fade-in safe-bottom sm:pb-2">
            <div className="sm:hidden flex items-center justify-center pt-2.5 pb-1">
              <div className="w-10 h-1 rounded-full bg-tg-text-hint/30" />
            </div>
            <p className="px-4 pt-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-tg-text-secondary">
              Goal options
            </p>
            <button
              type="button"
              onClick={() => {
                setDetailMenuOpen(false);
                openEdit(selectedGoal);
              }}
              className="w-full flex items-center gap-3 px-4 py-3.5 text-sm font-medium active:bg-tg-surface transition-colors"
            >
              <Pencil className="w-4 h-4 text-tg-text-secondary" />
              Edit goal
            </button>
            <button
              type="button"
              onClick={() => {
                setDetailMenuOpen(false);
                void handleExportSheets(selectedGoal);
              }}
              className="w-full flex items-center gap-3 px-4 py-3.5 text-sm font-medium active:bg-tg-surface transition-colors border-t border-tg-border/20"
            >
              <FileSpreadsheet className="w-4 h-4 text-tg-text-secondary" />
              Export to Google Sheets
            </button>
            <button
              type="button"
              onClick={() => {
                setDetailMenuOpen(false);
                void handleCopySheets(selectedGoal);
              }}
              className="w-full flex items-center gap-3 px-4 py-3.5 text-sm font-medium active:bg-tg-surface transition-colors border-t border-tg-border/20"
            >
              <Copy className="w-4 h-4 text-tg-text-secondary" />
              Copy table for Sheets
            </button>
            {selectedSessions.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setDetailMenuOpen(false);
                  handleClearSchedule(selectedGoal);
                }}
                className="w-full flex items-center gap-3 px-4 py-3.5 text-sm font-medium active:bg-tg-surface transition-colors border-t border-tg-border/20"
              >
                <CalendarDays className="w-4 h-4 text-tg-text-secondary" />
                Clear schedule
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setDetailMenuOpen(false);
                handleDeleteGoal(selectedGoal);
              }}
              className="w-full flex items-center gap-3 px-4 py-3.5 text-sm font-medium text-rose-500 active:bg-rose-500/5 transition-colors border-t border-tg-border/20"
            >
              <Trash2 className="w-4 h-4" />
              Delete goal
            </button>
            <button
              type="button"
              onClick={() => setDetailMenuOpen(false)}
              className="w-full py-3.5 text-sm font-semibold text-tg-blue border-t border-tg-border/20 active:bg-tg-surface transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {selectedGoal && (
        <EditGoalSheet
          open={editing}
          title={editTitle}
          why={editWhy}
          deadline={editDeadline}
          tone={editTone}
          busy={titleBusy}
          error={titleError}
          onTitleChange={setEditTitle}
          onWhyChange={setEditWhy}
          onDeadlineChange={setEditDeadline}
          onToneChange={setEditTone}
          onRegenerate={() => void handleRegenerateTitle(selectedGoal)}
          onErrorCopy={() => {
            if (titleError) void copyText(titleError);
          }}
          onClose={() => setEditing(false)}
          onSave={() => handleSaveEdit(selectedGoal)}
        />
      )}

      <AiPlanSheet
        open={aiPlanOpen}
        goal={selectedGoal}
        existingCount={selectedTasks.length}
        onClose={() => setAiPlanOpen(false)}
        onApply={handleApplyAiPlan}
        onCopyError={(text) => void copyText(text)}
      />

      <TaskSplitSheet
        open={Boolean(splitTask)}
        goal={selectedGoal}
        task={splitTask}
        onClose={() => setSplitTaskId(null)}
        onApply={(items) => {
          if (splitTask) handleApplySplit(splitTask, items);
        }}
        onCopyError={(text) => void copyText(text)}
      />
    </div>
  );
}
