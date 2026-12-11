'use client';

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bot,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Loader2,
  Pencil,
  Play,
  Plus,
  Square,
  Timer,
  Trash2,
} from 'lucide-react';
import { toast } from '@/components/ui/Toast';
import { Avatar } from '@/components/ui/Avatar';
import {
  AUTO_CHAT_REPEATS,
  AUTO_CHAT_TONES,
  useAutoChatStore,
  type AutoChatRepeat,
  type AutoChatSchedule,
  type AutoChatStatus,
  type AutoChatTarget,
} from '@/store/autoChat.store';
import { generateAutoChatMessage } from '@/services/autoChatAi.service';
import { runDueAutoChats } from '@/services/autoChatRunner.service';
import { TargetPicker } from './TargetPicker';

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function toDateKey(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function toTimeKey(d: Date) {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function defaultSendTime(): Date {
  const d = new Date(Date.now() + 30 * 60_000);
  d.setSeconds(0, 0);
  d.setMinutes(Math.ceil(d.getMinutes() / 5) * 5);
  return d;
}

function formatWhen(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  if (d.toDateString() === now.toDateString()) return `Today ${time}`;
  if (d.toDateString() === tomorrow.toDateString()) return `Tomorrow ${time}`;
  return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} ${time}`;
}

const STATUS_META: Record<AutoChatStatus, { label: string; chip: string }> = {
  saved: { label: 'Draft', chip: 'bg-tg-bg-secondary text-tg-text-secondary' },
  active: { label: 'Active', chip: 'bg-tg-blue/10 text-tg-blue' },
  sent: { label: 'Sent', chip: 'bg-emerald-500/10 text-emerald-600' },
  stopped: { label: 'Stopped', chip: 'bg-rose-500/10 text-rose-500' },
};

const STATUS_RANK: Record<AutoChatStatus, number> = { active: 0, saved: 1, stopped: 2, sent: 3 };

const REPEAT_LABEL: Record<AutoChatRepeat, string> = {
  once: 'Once',
  daily: 'Daily',
  '2h': 'Every 2h',
  '3h': 'Every 3h',
  '4h': 'Every 4h',
  '6h': 'Every 6h',
};

function targetsLabel(targets: AutoChatTarget[]): string {
  if (targets.length === 0) return 'Pick chats from your Telegram';
  if (targets.length === 1) {
    return targets[0].isSavedMessages ? 'Saved Messages' : targets[0].title;
  }
  if (targets.length === 2) return targets.map((t) => t.title).join(' & ');
  return `${targets
    .slice(0, 2)
    .map((t) => t.title)
    .join(', ')} +${targets.length - 2}`;
}

function TargetAvatar({ target, size = 'sm' }: { target: AutoChatTarget; size?: 'sm' | 'md' }) {
  return (
    <Avatar
      size={size}
      peerType={target.peerType}
      peerId={target.peerId}
      accessHash={target.accessHash}
      hasPhoto={target.hasPhoto}
      photoId={target.photoId}
      dcId={target.dcId}
      chatId={target.id}
      letters={target.avatarLetters || target.title.charAt(0).toUpperCase()}
      color={target.avatarColor}
      isSavedMessages={target.isSavedMessages}
    />
  );
}

function TargetsStack({ targets, size = 'md' }: { targets: AutoChatTarget[]; size?: 'sm' | 'md' }) {
  const shown = targets.slice(0, 3);
  const extra = targets.length - shown.length;
  return (
    <div className="flex items-center -space-x-2 shrink-0">
      {shown.map((t, i) => (
        <div
          key={t.id}
          className="relative rounded-full ring-2 ring-tg-surface"
          style={{ zIndex: shown.length - i }}
        >
          <TargetAvatar target={t} size={size} />
        </div>
      ))}
      {extra > 0 && (
        <div
          className={`relative flex items-center justify-center rounded-full bg-tg-bg-secondary border border-tg-border/30 ring-2 ring-tg-surface text-[10px] font-bold text-tg-text-secondary ${
            size === 'md' ? 'w-11 h-11' : 'w-9 h-9'
          }`}
        >
          +{extra}
        </div>
      )}
    </div>
  );
}

function ScheduleSheet({
  open,
  editing,
  targets,
  topic,
  tone,
  message,
  date,
  time,
  repeat,
  aiBusy,
  aiError,
  onClose,
  onPickTargets,
  onTopicChange,
  onToneChange,
  onMessageChange,
  onDateChange,
  onTimeChange,
  onRepeatChange,
  onQuickTime,
  onGenerate,
  onErrorCopy,
  onSave,
  onExecute,
}: {
  open: boolean;
  editing: boolean;
  targets: AutoChatTarget[];
  topic: string;
  tone: string;
  message: string;
  date: string;
  time: string;
  repeat: AutoChatRepeat;
  aiBusy: boolean;
  aiError: string | null;
  onClose: () => void;
  onPickTargets: () => void;
  onTopicChange: (v: string) => void;
  onToneChange: (v: string) => void;
  onMessageChange: (v: string) => void;
  onDateChange: (v: string) => void;
  onTimeChange: (v: string) => void;
  onRepeatChange: (v: AutoChatRepeat) => void;
  onQuickTime: (offsetMinutes: number | 'tonight' | 'tomorrowMorning') => void;
  onGenerate: () => void;
  onErrorCopy: () => void;
  onSave: () => void;
  onExecute: () => void;
}) {
  if (!open) return null;
  const repeatHint = AUTO_CHAT_REPEATS.find((r) => r.id === repeat)?.hint ?? '';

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
      <div className="relative w-full sm:max-w-md bg-tg-bg-secondary border-t sm:border border-tg-border/40 rounded-t-[28px] sm:rounded-3xl shadow-2xl z-10 overflow-hidden flex flex-col max-h-full sm:max-h-[88vh] animate-slide-up sm:animate-fade-in safe-bottom sm:pb-0">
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
          <h2 className="text-tg-text font-semibold text-base">
            {editing ? 'Edit schedule' : 'New auto chat'}
          </h2>
          <button
            type="button"
            onClick={onSave}
            disabled={targets.length === 0 || !message.trim()}
            className="text-tg-blue font-semibold text-sm disabled:opacity-40 active:opacity-70 transition-opacity"
          >
            Save
          </button>
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-hide p-4 space-y-3">
          <button
            type="button"
            onClick={onPickTargets}
            aria-label="Pick targets"
            className="w-full bg-tg-surface rounded-2xl border border-tg-border/40 px-4 py-3 flex items-center gap-3 active:bg-tg-bg-secondary/80 transition-colors shadow-sm text-left"
          >
            {targets.length > 0 ? (
              <TargetsStack targets={targets} size="md" />
            ) : (
              <div className="w-11 h-11 rounded-full bg-tg-blue/10 text-tg-blue flex items-center justify-center shrink-0">
                <Bot className="w-5 h-5" />
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-tg-text">
                Send to
                {targets.length > 1 ? (
                  <span className="ml-1 text-[11px] font-semibold text-tg-blue">
                    {targets.length} chats
                  </span>
                ) : null}
              </p>
              <p className="text-xs text-tg-text-secondary truncate">{targetsLabel(targets)}</p>
            </div>
            <ChevronRight className="w-4 h-4 text-tg-text-hint shrink-0" />
          </button>

          <div className="bg-tg-surface rounded-2xl border border-tg-border/40 px-4 py-3 space-y-2">
            <p className="text-[11px] font-medium text-tg-text-secondary">What should it say?</p>
            <textarea
              value={topic}
              onChange={(e) => onTopicChange(e.target.value)}
              placeholder="Describe the message, e.g. wish her good luck for the internship interview and ask how it went"
              rows={2}
              className="w-full resize-none bg-transparent text-sm text-tg-text placeholder:text-tg-text-secondary outline-none scroll-mt-24"
            />
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {AUTO_CHAT_TONES.map((t) => {
                const active = t === tone;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onToneChange(t)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                      active
                        ? 'bg-tg-blue text-white border-tg-blue'
                        : 'bg-tg-bg-secondary text-tg-text-secondary border-tg-border/30'
                    }`}
                  >
                    {t}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-tg-surface rounded-2xl border border-tg-border/40 overflow-hidden divide-y divide-tg-border/30">
            <div className="px-4 py-2.5 flex items-center gap-3">
              <CalendarDays className="w-4 h-4 text-tg-text-secondary shrink-0" />
              <input
                type="date"
                value={date}
                onChange={(e) => onDateChange(e.target.value)}
                className="flex-1 bg-transparent text-sm text-tg-text outline-none"
              />
              <Clock className="w-4 h-4 text-tg-text-secondary shrink-0" />
              <input
                type="time"
                value={time}
                onChange={(e) => onTimeChange(e.target.value)}
                className="bg-transparent text-sm text-tg-text outline-none tabular-nums"
              />
            </div>
            <div className="px-3 py-2 flex gap-1.5">
              {(
                [
                  { label: 'In 1 hour', value: 60 },
                  { label: 'Tonight 20:00', value: 'tonight' },
                  { label: 'Tomorrow 09:00', value: 'tomorrowMorning' },
                ] as const
              ).map((q) => (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => onQuickTime(q.value)}
                  className="px-2.5 py-1 rounded-full text-[11px] font-semibold border bg-tg-bg-secondary text-tg-text-secondary border-tg-border/30"
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-tg-surface rounded-2xl border border-tg-border/40 px-4 py-3 space-y-2">
            <p className="text-[11px] font-medium text-tg-text-secondary">Repeat</p>
            <div className="flex flex-wrap gap-1.5">
              {AUTO_CHAT_REPEATS.map((r) => {
                const active = r.id === repeat;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onRepeatChange(r.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                      active
                        ? 'bg-tg-blue text-white border-tg-blue'
                        : 'bg-tg-bg-secondary text-tg-text-secondary border-tg-border/30'
                    }`}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>
            {repeatHint && <p className="text-[10.5px] text-tg-text-hint leading-relaxed">{repeatHint}</p>}
          </div>

          <div className="bg-tg-surface rounded-2xl border border-tg-border/40 px-4 py-3 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-medium text-tg-text-secondary">Message</p>
              <button
                type="button"
                onClick={onGenerate}
                disabled={aiBusy}
                aria-label="Write with AI"
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-tg-blue/10 text-tg-blue text-[11px] font-semibold active:scale-95 transition-transform disabled:opacity-50"
              >
                {aiBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Bot className="w-3.5 h-3.5" />
                )}
                {aiBusy ? 'Writing…' : message.trim() ? 'Regenerate' : 'Write with AI'}
              </button>
            </div>
            <textarea
              value={message}
              onChange={(e) => onMessageChange(e.target.value)}
              placeholder="Write the message yourself, or let AI draft it from your description above"
              rows={4}
              className="w-full resize-none bg-transparent text-sm text-tg-text placeholder:text-tg-text-secondary outline-none scroll-mt-24"
            />
            <p className="text-right text-[10px] text-tg-text-hint tabular-nums">
              {message.length}/1500
            </p>
          </div>

          {aiError && (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-rose-500">AI draft failed</p>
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
                {aiError}
              </pre>
            </div>
          )}

          <button
            type="button"
            onClick={onExecute}
            disabled={targets.length === 0 || !message.trim()}
            aria-label="Save and execute schedule"
            className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-tg-blue text-white text-sm font-semibold active:scale-[0.99] transition-transform disabled:opacity-40"
          >
            <Play className="w-4 h-4" />
            Save &amp; execute
          </button>
          <p className="px-1 pb-1 text-[10.5px] text-tg-text-hint leading-relaxed">
            The message is sent from your account to every selected chat once the time arrives while
            the app is open. Repeating schedules keep sending until you tap Stop.
          </p>
        </div>
      </div>
    </div>
  );
}

export default function AutoChatScreen() {
  const navigate = useNavigate();

  const schedules = useAutoChatStore((s) => s.schedules);
  const addSchedule = useAutoChatStore((s) => s.addSchedule);
  const updateSchedule = useAutoChatStore((s) => s.updateSchedule);
  const removeSchedule = useAutoChatStore((s) => s.removeSchedule);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [targets, setTargets] = useState<AutoChatTarget[]>([]);
  const [topic, setTopic] = useState('');
  const [tone, setTone] = useState('Friendly');
  const [message, setMessage] = useState('');
  const initial = defaultSendTime();
  const [date, setDate] = useState(toDateKey(initial));
  const [time, setTime] = useState(toTimeKey(initial));
  const [repeat, setRepeat] = useState<AutoChatRepeat>('once');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const ordered = useMemo(
    () =>
      [...schedules].sort(
        (a, b) =>
          STATUS_RANK[a.status] - STATUS_RANK[b.status] ||
          (a.status === 'sent'
            ? (b.sentAt ?? b.scheduledAt) - (a.sentAt ?? a.scheduledAt)
            : a.scheduledAt - b.scheduledAt)
      ),
    [schedules]
  );

  const activeSchedules = useMemo(() => schedules.filter((s) => s.status === 'active'), [schedules]);
  const nextActive = useMemo(
    () =>
      activeSchedules.length > 0
        ? activeSchedules.reduce((min, s) => (s.scheduledAt < min.scheduledAt ? s : min))
        : null,
    [activeSchedules]
  );

  const resetDraft = () => {
    const d = defaultSendTime();
    setEditingId(null);
    setTargets([]);
    setTopic('');
    setTone('Friendly');
    setMessage('');
    setRepeat('once');
    setDate(toDateKey(d));
    setTime(toTimeKey(d));
    setAiError(null);
  };

  const openNew = () => {
    resetDraft();
    setSheetOpen(true);
  };

  const openEdit = (schedule: AutoChatSchedule) => {
    const d = new Date(schedule.scheduledAt);
    setEditingId(schedule.id);
    setTargets(schedule.targets ?? []);
    setTopic(schedule.topic);
    setTone(schedule.tone);
    setMessage(schedule.message);
    setRepeat(schedule.repeat ?? 'once');
    setDate(toDateKey(d));
    setTime(toTimeKey(d));
    setAiError(null);
    setSheetOpen(true);
  };

  const scheduledAtMs = (): number => {
    const ts = new Date(`${date}T${time}:00`).getTime();
    return Number.isNaN(ts) ? NaN : ts;
  };

  const applyQuickTime = (offsetMinutes: number | 'tonight' | 'tomorrowMorning') => {
    const d = new Date();
    if (typeof offsetMinutes === 'number') {
      d.setMinutes(d.getMinutes() + offsetMinutes, 0, 0);
    } else if (offsetMinutes === 'tonight') {
      d.setHours(20, 0, 0, 0);
      if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1);
    } else {
      d.setDate(d.getDate() + 1);
      d.setHours(9, 0, 0, 0);
    }
    setDate(toDateKey(d));
    setTime(toTimeKey(d));
  };

  const handleGenerate = async () => {
    if (targets.length === 0) {
      toast('Pick at least one chat first', 'error');
      return;
    }
    if (!topic.trim()) {
      toast('Describe what the message should say', 'error');
      return;
    }
    const ts = scheduledAtMs();
    setAiBusy(true);
    setAiError(null);
    try {
      const names = targets
        .slice(0, 3)
        .map((t) => (t.isSavedMessages ? 'myself (Saved Messages)' : t.title))
        .join(', ');
      const text = await generateAutoChatMessage({
        targetName:
          targets.length > 3 ? `${names} and ${targets.length - 3} more chats` : names,
        instruction: topic.trim(),
        tone,
        scheduledAt: Number.isNaN(ts) ? Date.now() : ts,
      });
      setMessage(text);
      toast('Message drafted', 'success');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : String(err));
    } finally {
      setAiBusy(false);
    }
  };

  const persistDraft = (execute: boolean): boolean => {
    if (targets.length === 0) {
      toast('Pick at least one chat first', 'error');
      return false;
    }
    const text = message.trim();
    if (!text) {
      toast('Add a message first — or write one with AI', 'error');
      return false;
    }
    const ts = scheduledAtMs();
    if (Number.isNaN(ts)) {
      toast('Pick a valid date and time', 'error');
      return false;
    }

    const existing = editingId ? schedules.find((s) => s.id === editingId) : null;
    const status: AutoChatStatus = execute
      ? 'active'
      : existing
      ? existing.status === 'sent'
        ? 'saved'
        : existing.status
      : 'saved';

    if (existing) {
      updateSchedule(existing.id, {
        targets,
        topic: topic.trim(),
        tone,
        message: text,
        scheduledAt: ts,
        repeat,
        status,
        lastError: undefined,
        sentAt: execute ? undefined : existing.sentAt,
      });
    } else {
      addSchedule({
        targets,
        topic: topic.trim(),
        tone,
        message: text,
        scheduledAt: ts,
        repeat,
        status,
      });
    }

    setSheetOpen(false);
    toast(execute ? 'Schedule armed' : 'Schedule saved', 'success');
    if (execute) {
      toast(ts <= Date.now() ? 'Sending now…' : `Will send ${formatWhen(ts)}`, 'info');
      void runDueAutoChats();
    }
    return true;
  };

  const handleExecute = (schedule: AutoChatSchedule) => {
    updateSchedule(schedule.id, { status: 'active', lastError: undefined });
    toast(
      schedule.scheduledAt <= Date.now()
        ? 'Sending now…'
        : `Will send ${formatWhen(schedule.scheduledAt)}`,
      'info'
    );
    void runDueAutoChats();
  };

  const handleStop = (schedule: AutoChatSchedule) => {
    updateSchedule(schedule.id, { status: 'stopped' });
    toast('Schedule stopped', 'info');
  };

  const handleDelete = (schedule: AutoChatSchedule) => {
    if (!window.confirm(`Delete the auto chat to ${targetsLabel(schedule.targets)}?`)) return;
    removeSchedule(schedule.id);
    toast('Schedule deleted');
  };

  const copyAiError = async () => {
    if (!aiError) return;
    try {
      await navigator.clipboard.writeText(aiError);
      toast('Copied', 'success');
    } catch {
      toast('Copy failed — select the text manually', 'error');
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-tg-bg text-tg-text overflow-hidden">
      <div className="px-4 pt-3 pb-2.5 safe-top border-b border-tg-border/15 bg-tg-bg/95 backdrop-blur-xl grid grid-cols-3 items-center shrink-0">
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => navigate('/tools')}
            className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center active:scale-95 transition-transform"
            aria-label="Back to Tools"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        </div>
        <h1 className="text-[17px] font-bold text-center truncate">Auto Chat</h1>
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={openNew}
            className="w-9 h-9 rounded-full bg-tg-blue text-white flex items-center justify-center active:scale-95 transition-transform shadow-sm"
            aria-label="New auto chat"
          >
            <Plus className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-hide">
        <div className="max-w-lg mx-auto w-full p-4 space-y-3 pb-24 md:pb-8">
          <div className="rounded-[26px] bg-tg-surface border border-tg-border/15 p-4 flex items-center gap-4">
            <div className="w-11 h-11 rounded-full bg-tg-blue/10 text-tg-blue flex items-center justify-center shrink-0">
              <Timer className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">
                {activeSchedules.length > 0 ? `${activeSchedules.length} armed` : 'Nothing armed'}
              </p>
              <p className="text-[11px] text-tg-text-secondary mt-0.5 truncate">
                {nextActive
                  ? `Next: ${targetsLabel(nextActive.targets)} · ${formatWhen(nextActive.scheduledAt)}`
                  : 'Schedule a message and let AI write it'}
              </p>
            </div>
          </div>

          {ordered.length === 0 ? (
            <div className="rounded-[26px] bg-tg-surface border border-dashed border-tg-border/30 p-8 text-center space-y-3">
              <Bot className="w-8 h-8 text-tg-text-hint mx-auto" />
              <p className="text-sm font-semibold">No auto chats yet</p>
              <p className="text-xs text-tg-text-secondary max-w-xs mx-auto">
                Pick chats, describe what to say, let AI draft it, then schedule the send — once or
                repeating all day.
              </p>
              <button
                type="button"
                onClick={openNew}
                className="px-4 py-2 rounded-xl bg-tg-blue text-white text-xs font-semibold active:scale-95 transition-transform"
              >
                Create your first auto chat
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {ordered.map((schedule) => {
                const meta = STATUS_META[schedule.status];
                const scheduleTargets = schedule.targets ?? [];
                return (
                  <div
                    key={schedule.id}
                    className="rounded-[26px] bg-tg-surface border border-tg-border/15 p-4 space-y-3"
                  >
                    <div className="flex items-start gap-3">
                      <TargetsStack targets={scheduleTargets} size="md" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="text-[14px] font-semibold truncate">
                            {targetsLabel(scheduleTargets)}
                          </p>
                          <span
                            className={`shrink-0 px-1.5 py-0.5 rounded-full text-[9.5px] font-bold uppercase tracking-wide ${meta.chip}`}
                          >
                            {meta.label}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-tg-text-secondary tabular-nums inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatWhen(
                            schedule.status === 'sent' && schedule.sentAt
                              ? schedule.sentAt
                              : schedule.scheduledAt
                          )}
                          {schedule.repeat !== 'once' && (
                            <>
                              <span className="text-tg-text-hint">·</span>
                              <span>{REPEAT_LABEL[schedule.repeat ?? 'once']}</span>
                            </>
                          )}
                        </p>
                      </div>
                    </div>

                    <p className="text-[12.5px] leading-relaxed text-tg-text-secondary whitespace-pre-wrap break-words line-clamp-3">
                      {schedule.message}
                    </p>

                    {schedule.lastError && (
                      <p className="text-[11px] leading-relaxed text-rose-500 break-words">
                        {schedule.lastError}
                      </p>
                    )}

                    <div className="flex items-center gap-2">
                      {schedule.status === 'active' ? (
                        <button
                          type="button"
                          onClick={() => handleStop(schedule)}
                          aria-label="Stop schedule"
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/10 text-amber-600 text-[11px] font-semibold active:scale-95 transition-transform"
                        >
                          <Square className="w-3 h-3 fill-current" />
                          Stop
                        </button>
                      ) : schedule.status === 'sent' ? null : (
                        <button
                          type="button"
                          onClick={() => handleExecute(schedule)}
                          aria-label="Execute schedule"
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-tg-blue text-white text-[11px] font-semibold active:scale-95 transition-transform"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          Execute
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEdit(schedule)}
                        aria-label="Edit schedule"
                        className="w-8 h-8 rounded-lg bg-tg-bg/60 border border-tg-border/20 text-tg-text-secondary flex items-center justify-center active:scale-95 transition-transform"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(schedule)}
                        aria-label="Delete schedule"
                        className="w-8 h-8 rounded-lg bg-rose-500/10 text-rose-500 flex items-center justify-center active:scale-95 transition-transform ml-auto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <ScheduleSheet
        open={sheetOpen}
        editing={Boolean(editingId)}
        targets={targets}
        topic={topic}
        tone={tone}
        message={message}
        date={date}
        time={time}
        repeat={repeat}
        aiBusy={aiBusy}
        aiError={aiError}
        onClose={() => setSheetOpen(false)}
        onPickTargets={() => setPickerOpen(true)}
        onTopicChange={setTopic}
        onToneChange={setTone}
        onMessageChange={setMessage}
        onDateChange={setDate}
        onTimeChange={setTime}
        onRepeatChange={setRepeat}
        onQuickTime={applyQuickTime}
        onGenerate={() => void handleGenerate()}
        onErrorCopy={() => void copyAiError()}
        onSave={() => persistDraft(false)}
        onExecute={() => persistDraft(true)}
      />

      <TargetPicker
        open={pickerOpen}
        selectedTargets={targets}
        onClose={() => setPickerOpen(false)}
        onApply={(list) => {
          setTargets(list);
          setPickerOpen(false);
        }}
      />
    </div>
  );
}
