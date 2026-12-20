'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bot,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Layers,
  Loader2,
  Pause,
  Play,
  Plus,
  Trash2,
  X,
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
  type AutoChatTemplate,
} from '@/store/autoChat.store';
import { generateAutoChatMessage, generateAutoChatTemplate } from '@/services/autoChatAi.service';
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

const QUICK_TIMES = [
  { label: 'In 1 hour', value: 60 },
  { label: 'Tonight 20:00', value: 'tonight' },
  { label: 'Tomorrow 09:00', value: 'tomorrowMorning' },
] as const;

function quickTimeDate(offsetMinutes: number | 'tonight' | 'tomorrowMorning'): Date {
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
  return d;
}

interface BatchRow {
  id: string;
  message: string;
  at: number;
  repeat: AutoChatRepeat;
  appliedId: string | null;
}

function rowUid() {
  return `acr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function freshBatchRow(at: number, message = '', appliedId: string | null = null): BatchRow {
  return { id: rowUid(), message, at, repeat: 'once', appliedId };
}

function formatDay(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  if (d.toDateString() === now.toDateString()) return 'Today';
  if (d.toDateString() === tomorrow.toDateString()) return 'Tomorrow';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatClock(ts: number): string {
  return new Date(ts).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function formatClock12(ts: number): string {
  return new Date(ts).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function formatWhen(ts: number): string {
  return `${formatDay(ts)} ${formatClock12(ts)}`;
}

function countdown(ts: number): string {
  const diff = ts - Date.now();
  if (diff <= 0) return 'now';
  const mins = Math.round(diff / 60_000);
  if (mins < 60) return `in ${mins}m`;
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hours < 24) return rem > 0 ? `in ${hours}h ${rem}m` : `in ${hours}h`;
  const days = Math.floor(hours / 24);
  const rh = hours % 24;
  return rh > 0 ? `in ${days}d ${rh}h` : `in ${days}d`;
}

const ROW_STATUS: Record<AutoChatStatus, { label: string; chip: string; dot: string }> = {
  active: { label: 'Armed', chip: 'bg-tg-blue/10 text-tg-blue', dot: 'bg-tg-blue' },
  saved: {
    label: 'Draft',
    chip: 'bg-tg-bg/60 text-tg-text-secondary border border-tg-border/20',
    dot: 'bg-tg-text-hint/70',
  },
  stopped: { label: 'Paused', chip: 'bg-amber-500/10 text-amber-600', dot: 'bg-amber-500' },
  sent: { label: 'Sent', chip: 'bg-emerald-500/10 text-emerald-600', dot: 'bg-emerald-500' },
};

const REPEAT_LABEL: Record<AutoChatRepeat, string> = {
  once: 'Once',
  daily: 'Daily',
  '2h': 'Every 2h',
  '3h': 'Every 3h',
  '4h': 'Every 4h',
  '6h': 'Every 6h',
};

function targetName(target?: AutoChatTarget | null): string {
  if (!target) return 'No chat';
  return target.isSavedMessages ? 'Saved Messages' : target.title;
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

function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative w-[42px] h-[25px] rounded-full transition-colors shrink-0 ${
        checked ? 'bg-tg-blue' : 'bg-tg-border/50'
      }`}
    >
      <span
        className="absolute top-[3px] left-[3px] w-[19px] h-[19px] rounded-full bg-white  transition-transform"
        style={{ transform: checked ? 'translateX(17px)' : 'translateX(0)' }}
      />
    </button>
  );
}

function TemplateSheetShell({
  onClose,
  children,
}: {
  onClose: () => void;
  children: ReactNode;
}) {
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
      <div className="relative w-full sm:max-w-md bg-tg-bg-secondary border-t sm:border border-tg-border/40 rounded-t-[28px] sm:rounded-3xl z-10 overflow-hidden flex flex-col max-h-full sm:max-h-[88vh] animate-slide-up sm:animate-fade-in safe-bottom sm:pb-0">
        <div className="sm:hidden flex items-center justify-center pt-2.5 pb-1 shrink-0">
          <div className="w-10 h-1 rounded-full bg-tg-text-hint/30" />
        </div>
        {children}
      </div>
    </div>
  );
}

function ScheduleSheet({
  open,
  editing,
  composerMode,
  onComposerModeChange,
  batchRows,
  batchFocusTick,
  onBatchAddRow,
  onBatchDeleteRow,
  onBatchMessageChange,
  onBatchOpenTime,
  onBatchRowTemplate,
  onBatchRowDetach,
  onBatchRowAiTemplate,
  target,
  topic,
  tone,
  message,
  date,
  time,
  repeat,
  aiBusy,
  aiError,
  onClose,
  onPickTarget,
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
  onDelete,
  templates,
  appliedTemplateId,
  onUseTemplate,
  onDetachTemplate,
  onNewAiTemplate,
  onOpenSaveTemplate,
  onManageTemplates,
}: {
  open: boolean;
  editing: boolean;
  composerMode: 'single' | 'batch';
  onComposerModeChange: (m: 'single' | 'batch') => void;
  batchRows: BatchRow[];
  batchFocusTick: number;
  onBatchAddRow: () => void;
  onBatchDeleteRow: (id: string) => void;
  onBatchMessageChange: (id: string, v: string) => void;
  onBatchOpenTime: (id: string) => void;
  onBatchRowTemplate: (id: string, tpl: AutoChatTemplate) => void;
  onBatchRowDetach: (id: string) => void;
  onBatchRowAiTemplate: (id: string) => void;
  target: AutoChatTarget | null;
  topic: string;
  tone: string;
  message: string;
  date: string;
  time: string;
  repeat: AutoChatRepeat;
  aiBusy: boolean;
  aiError: string | null;
  onClose: () => void;
  onPickTarget: () => void;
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
  onDelete?: () => void;
  templates: AutoChatTemplate[];
  appliedTemplateId: string | null;
  onUseTemplate: (tpl: AutoChatTemplate) => void;
  onDetachTemplate: () => void;
  onNewAiTemplate: () => void;
  onOpenSaveTemplate: () => void;
  onManageTemplates: () => void;
}) {
  const bodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open || composerMode !== 'batch' || !batchFocusTick) return;
    const el = bodyRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    const last = batchRows[batchRows.length - 1];
    if (last) {
      el.querySelector<HTMLTextAreaElement>(`textarea[data-batch-row="${last.id}"]`)?.focus();
    }
  }, [batchFocusTick]);

  if (!open) return null;
  const repeatHint = AUTO_CHAT_REPEATS.find((r) => r.id === repeat)?.hint ?? '';
  const isBatch = composerMode === 'batch';
  const batchFilled = batchRows.filter((r) => r.message.trim()).length;
  const ready = Boolean(target) && (isBatch ? batchFilled > 0 : Boolean(message.trim()));
  const appliedTemplate = appliedTemplateId
    ? templates.find((t) => t.id === appliedTemplateId) ?? null
    : null;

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
      <div className="relative w-full sm:max-w-md bg-tg-bg-secondary border-t sm:border border-tg-border/40 rounded-t-[28px] sm:rounded-3xl  z-10 overflow-hidden flex flex-col max-h-full sm:max-h-[88vh] animate-slide-up sm:animate-fade-in safe-bottom sm:pb-0">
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
            {editing ? 'Edit message' : isBatch ? 'New batch' : 'New message'}
          </h2>
          <button
            type="button"
            onClick={onSave}
            disabled={!ready}
            className="text-tg-blue font-semibold text-sm disabled:opacity-40 active:opacity-70 transition-opacity"
          >
            Save
          </button>
        </div>

        <div ref={bodyRef} className="flex-1 overflow-y-auto scrollbar-hide p-4 space-y-3">
          <button
            type="button"
            onClick={onPickTarget}
            aria-label="Pick a chat"
            className="w-full bg-tg-surface rounded-2xl border border-tg-border/40 px-4 py-3 flex items-center gap-3 active:bg-tg-bg-secondary/80 transition-colors  text-left"
          >
            {target ? (
              <TargetAvatar target={target} size="md" />
            ) : (
              <div className="w-11 h-11 rounded-full bg-tg-blue/10 text-tg-blue flex items-center justify-center shrink-0">
                <Bot className="w-5 h-5" />
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-tg-text">Send to</p>
              <p
                className={`text-xs text-tg-text-secondary ${
                  isBatch ? 'leading-snug' : 'truncate'
                }`}
              >
                {target
                  ? isBatch
                    ? `${targetName(target)} · every message in this batch`
                    : targetName(target)
                  : 'Pick one chat from your Telegram'}
              </p>
            </div>
            <ChevronRight className="w-4 h-4 text-tg-text-hint shrink-0" />
          </button>

          {!editing && (
            <div className="grid grid-cols-2 gap-0.5 p-1 rounded-2xl bg-tg-surface border border-tg-border/15 shrink-0">
              <button
                type="button"
                onClick={() => onComposerModeChange('single')}
                className={`h-[30px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  !isBatch ? 'bg-tg-bg text-tg-text ring-1 ring-inset ring-tg-border/40' : 'text-tg-text-secondary'
                }`}
              >
                One message
              </button>
              <button
                type="button"
                onClick={() => onComposerModeChange('batch')}
                className={`h-[30px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  isBatch ? 'bg-tg-bg text-tg-text ring-1 ring-inset ring-tg-border/40' : 'text-tg-text-secondary'
                }`}
              >
                <Layers className={`w-3.5 h-3.5 ${isBatch ? 'text-tg-blue' : ''}`} />
                Batch
              </button>
            </div>
          )}

          {isBatch ? (
            <>
              <div className="flex items-center justify-between px-0.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-tg-text-secondary">
                  Messages
                </p>
                <span className="text-[10px] text-tg-text-hint">each with its own send time</span>
              </div>
              {batchRows.map((row, idx) => {
                const applied = row.appliedId
                  ? templates.find((t) => t.id === row.appliedId) ?? null
                  : null;
                const total = batchRows.length;
                return (
                  <div
                    key={row.id}
                    className="bg-tg-surface rounded-2xl border border-tg-border/40 p-3 flex flex-col gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-[22px] h-[22px] rounded-full bg-tg-blue/10 text-tg-blue text-[11px] font-bold grid place-items-center shrink-0 tabular-nums">
                        {idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => onBatchOpenTime(row.id)}
                        aria-label={`Send time for message ${idx + 1}`}
                        className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-tg-bg border border-tg-border/40 text-tg-text text-[11.5px] font-semibold tabular-nums whitespace-nowrap active:scale-[0.97] transition-transform min-w-0"
                      >
                        <Clock className="w-3.5 h-3.5 text-tg-text-secondary shrink-0" />
                        <span className="truncate">{formatWhen(row.at)}</span>
                        {row.repeat !== 'once' && (
                          <em className="not-italic text-tg-blue text-[10px] font-bold shrink-0">
                            · {REPEAT_LABEL[row.repeat]}
                          </em>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onBatchDeleteRow(row.id)}
                        disabled={total <= 1}
                        aria-label={`Remove message ${idx + 1}`}
                        className="ml-auto w-[30px] h-[30px] rounded-[9px] bg-rose-500/10 text-rose-500 flex items-center justify-center shrink-0 active:scale-95 transition-transform disabled:opacity-30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <textarea
                      value={row.message}
                      onChange={(e) => onBatchMessageChange(row.id, e.target.value)}
                      data-batch-row={row.id}
                      placeholder={`Write message ${idx + 1}…`}
                      rows={2}
                      className="w-full resize-none bg-transparent text-[13.5px] leading-relaxed text-tg-text placeholder:text-tg-text-secondary outline-none scroll-mt-24"
                    />
                    {applied && (
                      <div className="flex items-center gap-1.5 bg-tg-blue/10 rounded-[10px] px-2.5 py-1.5 text-tg-blue">
                        <Layers className="w-3 h-3 shrink-0" />
                        <span className="text-[10.5px] font-semibold truncate">
                          Template · {applied.name}
                        </span>
                        <span className="text-[10px] text-tg-text-secondary shrink-0">
                          {applied.tone}
                        </span>
                        <button
                          type="button"
                          onClick={() => onBatchRowDetach(row.id)}
                          className="ml-auto pl-2 text-[10.5px] font-semibold text-tg-text-secondary shrink-0 active:opacity-70 transition-opacity"
                        >
                          Detach
                        </button>
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <p className="text-[9.5px] font-bold uppercase tracking-[0.13em] text-tg-text-secondary">
                        Templates
                      </p>
                      <p className="text-[10px] text-tg-text-hint tabular-nums">
                        {row.message.length}/1500
                      </p>
                    </div>
                    <div className="flex gap-1.5 overflow-x-auto scrollbar-hide -mx-0.5 px-0.5 pb-px">
                      <button
                        type="button"
                        onClick={() => onBatchRowAiTemplate(row.id)}
                        className="shrink-0 flex items-center gap-1 h-[26px] px-2.5 rounded-full border border-dashed border-tg-blue/60 bg-tg-blue/10 text-tg-blue text-[10.5px] font-semibold active:scale-95 transition-transform"
                      >
                        <Bot className="w-3 h-3" />
                        New with AI
                      </button>
                      {templates.map((tpl) => {
                        const active = row.appliedId === tpl.id;
                        return (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => onBatchRowTemplate(row.id, tpl)}
                            className={`shrink-0 flex items-center gap-1 h-[26px] px-2.5 rounded-full text-[10.5px] font-semibold border transition-colors active:scale-95 ${
                              active
                                ? 'bg-tg-blue text-white border-tg-blue'
                                : 'bg-tg-bg-secondary text-tg-text-secondary border-tg-border/50'
                            }`}
                          >
                            <Layers className="w-3 h-3" />
                            {tpl.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
              <button
                type="button"
                onClick={onBatchAddRow}
                className="w-full h-11 rounded-2xl border border-dashed border-tg-blue/60 bg-tg-blue/10 text-tg-blue flex items-center justify-center gap-1.5 text-[12.5px] font-semibold active:scale-[0.99] transition-transform shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Add another message
              </button>
            </>
          ) : (
            <>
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
                    className={`px-2 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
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
            <div className="h-px bg-tg-border/30 !mt-3" />
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-tg-text-secondary">
                Templates
              </p>
              <button
                type="button"
                onClick={onManageTemplates}
                className="text-[11px] font-semibold text-tg-blue active:opacity-70 transition-opacity"
              >
                Manage
              </button>
            </div>
            <div className="flex gap-1.5 overflow-x-auto scrollbar-hide -mx-0.5 px-0.5 pb-px">
              <button
                type="button"
                onClick={onNewAiTemplate}
                className="shrink-0 flex items-center gap-1 h-7 px-2.5 rounded-full border border-dashed border-tg-blue/60 bg-tg-blue/10 text-tg-blue text-[11px] font-semibold active:scale-95 transition-transform"
              >
                <Bot className="w-3 h-3" />
                New with AI
              </button>
              {templates.map((tpl) => {
                const active = appliedTemplateId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => onUseTemplate(tpl)}
                    className={`shrink-0 flex items-center gap-1 h-7 px-2.5 rounded-full text-[11px] font-semibold border transition-colors active:scale-95 ${
                      active
                        ? 'bg-tg-blue text-white border-tg-blue'
                        : 'bg-tg-bg-secondary text-tg-text-secondary border-tg-border/50'
                    }`}
                  >
                    <Layers className="w-3 h-3" />
                    {tpl.name}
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
                    className={`px-2 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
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
            {appliedTemplate && (
              <div className="flex items-center gap-1.5 bg-tg-blue/10 rounded-[10px] px-2.5 py-1.5 text-tg-blue">
                <Layers className="w-3 h-3 shrink-0" />
                <span className="text-[10.5px] font-semibold truncate">
                  Template · {appliedTemplate.name}
                </span>
                <span className="text-[10px] text-tg-text-secondary shrink-0">
                  {appliedTemplate.tone}
                </span>
                <button
                  type="button"
                  onClick={onDetachTemplate}
                  className="ml-auto pl-2 text-[10.5px] font-semibold text-tg-text-secondary shrink-0 active:opacity-70 transition-opacity"
                >
                  Detach
                </button>
              </div>
            )}
            <textarea
              value={message}
              onChange={(e) => onMessageChange(e.target.value)}
              placeholder="Write the message yourself, or let AI draft it from your description above"
              rows={4}
              className="w-full resize-none bg-transparent text-sm text-tg-text placeholder:text-tg-text-secondary outline-none scroll-mt-24"
            />
            <div className="flex items-center justify-between min-h-[18px]">
              {message.trim() ? (
                <button
                  type="button"
                  onClick={onOpenSaveTemplate}
                  className="flex items-center gap-1 text-[11px] font-semibold text-tg-blue active:opacity-70 transition-opacity"
                >
                  <Layers className="w-3.5 h-3.5" />
                  Save as template
                </button>
              ) : (
                <span />
              )}
              <p className="text-right text-[10px] text-tg-text-hint tabular-nums">
                {message.length}/1500
              </p>
            </div>
          </div>
            </>
          )}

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

          {editing && onDelete && (
            <button
              type="button"
              onClick={onDelete}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-rose-500/10 text-rose-500 text-[12px] font-semibold active:scale-[0.99] transition-transform"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete message
            </button>
          )}

          <button
            type="button"
            onClick={onExecute}
            disabled={!ready}
            aria-label={isBatch ? 'Save and arm batch' : 'Save and arm message'}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-tg-blue text-white text-sm font-semibold active:scale-[0.99] transition-transform disabled:opacity-40"
          >
            <Play className="w-4 h-4" />
            {isBatch
              ? `Save & arm ${batchFilled} message${batchFilled === 1 ? '' : 's'}`
              : 'Save & arm'}
          </button>
          <p className="px-1 pb-1 text-[10.5px] text-tg-text-hint leading-relaxed">
            {isBatch
              ? 'Each message is saved separately with its own time and text — empty rows are skipped. Tap a time to change just that message. Repeating messages keep sending until you pause them.'
              : 'The message is sent from your account to this chat once the time arrives while the app is open. Repeating messages keep sending until you pause them.'}
          </p>
        </div>
      </div>
    </div>
  );
}

function BatchTimeSheet({
  index,
  row,
  onClose,
  onQuick,
  onDateChange,
  onTimeChange,
  onRepeatChange,
}: {
  index: number;
  row: BatchRow;
  onClose: () => void;
  onQuick: (v: number | 'tonight' | 'tomorrowMorning') => void;
  onDateChange: (v: string) => void;
  onTimeChange: (v: string) => void;
  onRepeatChange: (v: AutoChatRepeat) => void;
}) {
  const d = new Date(row.at);
  const repeatHint = AUTO_CHAT_REPEATS.find((r) => r.id === row.repeat)?.hint ?? '';
  return (
    <TemplateSheetShell onClose={onClose}>
      <div className="flex items-start justify-between gap-3 px-4 py-3 border-b border-tg-border/30 shrink-0">
        <div className="min-w-0">
          <h2 className="flex items-center gap-1.5 text-tg-text font-semibold text-base">
            <Clock className="w-4 h-4 text-tg-blue" />
            Message {index} · Send time
          </h2>
          <p className="mt-0.5 text-[11px] text-tg-text-secondary">
            Only this message moves — the other messages keep their times
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="w-8 h-8 rounded-full bg-tg-border/30 flex items-center justify-center text-tg-text-secondary active:scale-95 transition-transform shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto scrollbar-hide p-4 space-y-3">
        <div className="bg-tg-surface rounded-2xl border border-tg-border/40 overflow-hidden divide-y divide-tg-border/30">
          <div className="px-4 py-2.5 flex items-center gap-3">
            <CalendarDays className="w-4 h-4 text-tg-text-secondary shrink-0" />
            <input
              type="date"
              value={toDateKey(d)}
              onChange={(e) => onDateChange(e.target.value)}
              aria-label="Send date"
              className="flex-1 bg-transparent text-sm text-tg-text outline-none"
            />
            <Clock className="w-4 h-4 text-tg-text-secondary shrink-0" />
            <input
              type="time"
              value={toTimeKey(d)}
              onChange={(e) => onTimeChange(e.target.value)}
              aria-label="Send time"
              className="bg-transparent text-sm text-tg-text outline-none tabular-nums"
            />
          </div>
          <div className="px-3 py-2 flex gap-1.5">
            {QUICK_TIMES.map((q) => (
              <button
                key={q.label}
                type="button"
                onClick={() => onQuick(q.value)}
                className="px-2 py-1 rounded-full text-[11px] font-semibold border bg-tg-bg-secondary text-tg-text-secondary border-tg-border/30"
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
              const active = r.id === row.repeat;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onRepeatChange(r.id)}
                  className={`px-2 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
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
          {repeatHint && (
            <p className="text-[10.5px] text-tg-text-hint leading-relaxed">{repeatHint}</p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-tg-blue text-white text-sm font-semibold active:scale-[0.99] transition-transform"
        >
          <Check className="w-4 h-4" />
          Done
        </button>
      </div>
    </TemplateSheetShell>
  );
}

function ScheduleRow({
  schedule,
  onEdit,
  onArm,
  onPause,
}: {
  schedule: AutoChatSchedule;
  onEdit: () => void;
  onArm: () => void;
  onPause: () => void;
}) {
  const meta = ROW_STATUS[schedule.status];
  const ts =
    schedule.status === 'sent'
      ? schedule.sentAt ?? schedule.lastSentAt ?? schedule.scheduledAt
      : schedule.scheduledAt;

  return (
    <div className="flex items-start gap-3 px-4 py-3">
      <span className={`mt-[7px] w-1.5 h-1.5 rounded-full shrink-0 ${meta.dot}`} />
      <button
        type="button"
        onClick={onEdit}
        className="flex-1 min-w-0 text-left active:opacity-70 transition-opacity"
      >
        <p className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[11.5px] font-semibold tabular-nums">
            {formatDay(ts)} · {formatClock12(ts)}
          </span>
          {schedule.repeat !== 'once' && (
            <span className="px-1.5 py-px rounded-full bg-tg-bg/70 border border-tg-border/20 text-[9.5px] font-semibold text-tg-text-secondary">
              {REPEAT_LABEL[schedule.repeat]}
            </span>
          )}
          {schedule.status !== 'active' && (
            <span className={`px-1.5 py-px rounded-full text-[9.5px] font-semibold ${meta.chip}`}>
              {meta.label}
            </span>
          )}
        </p>
        <p className="mt-1 text-[12px] leading-relaxed text-tg-text-secondary line-clamp-2 break-words">
          {schedule.message}
        </p>
        {schedule.lastError && (
          <p className="mt-1 text-[10.5px] leading-relaxed text-rose-500 line-clamp-2 break-words">
            {schedule.lastError}
          </p>
        )}
      </button>
      {schedule.status === 'active' ? (
        <button
          type="button"
          onClick={onPause}
          aria-label="Pause message"
          className="mt-0.5 w-8 h-8 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center active:scale-95 transition-transform shrink-0"
        >
          <Pause className="w-3.5 h-3.5 fill-current" />
        </button>
      ) : schedule.status === 'sent' ? (
        <span className="w-8 shrink-0" />
      ) : (
        <button
          type="button"
          onClick={onArm}
          aria-label="Arm message"
          className="mt-0.5 w-8 h-8 rounded-lg bg-tg-blue/10 text-tg-blue flex items-center justify-center active:scale-95 transition-transform shrink-0"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
        </button>
      )}
    </div>
  );
}

type ListFilter = 'all' | 'armed' | 'drafts' | 'sent';

const FILTERS: Array<{ id: ListFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'armed', label: 'Armed' },
  { id: 'drafts', label: 'Drafts' },
  { id: 'sent', label: 'Sent' },
];

interface RecipientGroup {
  target: AutoChatTarget;
  schedules: AutoChatSchedule[];
}

export default function AutoChatScreen() {
  const navigate = useNavigate();

  const schedules = useAutoChatStore((s) => s.schedules);
  const addSchedule = useAutoChatStore((s) => s.addSchedule);
  const updateSchedule = useAutoChatStore((s) => s.updateSchedule);
  const removeSchedule = useAutoChatStore((s) => s.removeSchedule);
  const templates = useAutoChatStore((s) => s.templates);
  const addTemplate = useAutoChatStore((s) => s.addTemplate);
  const removeTemplate = useAutoChatStore((s) => s.removeTemplate);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [composerMode, setComposerMode] = useState<'single' | 'batch'>('single');
  const [batchRows, setBatchRows] = useState<BatchRow[]>([]);
  const [batchTimeRowId, setBatchTimeRowId] = useState<string | null>(null);
  const [batchFocusTick, setBatchFocusTick] = useState(0);
  const [rowAiId, setRowAiId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [target, setTarget] = useState<AutoChatTarget | null>(null);
  const [topic, setTopic] = useState('');
  const [tone, setTone] = useState('Friendly');
  const [message, setMessage] = useState('');
  const initial = defaultSendTime();
  const [date, setDate] = useState(toDateKey(initial));
  const [time, setTime] = useState(toTimeKey(initial));
  const [repeat, setRepeat] = useState<AutoChatRepeat>('once');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [appliedTemplateId, setAppliedTemplateId] = useState<string | null>(null);
  const [templateSheet, setTemplateSheet] = useState<null | 'ai' | 'save' | 'manage'>(null);
  const [tplInstruction, setTplInstruction] = useState('');
  const [tplTone, setTplTone] = useState('Friendly');
  const [tplName, setTplName] = useState('');
  const [tplMessage, setTplMessage] = useState('');
  const [tplDrafting, setTplDrafting] = useState(false);
  const [tplHasDraft, setTplHasDraft] = useState(false);
  const [tplError, setTplError] = useState<string | null>(null);
  const tplReqRef = useRef(0);
  const [filter, setFilter] = useState<ListFilter>('all');
  const [, setTick] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const groups = useMemo<RecipientGroup[]>(() => {
    const map = new Map<string, RecipientGroup>();
    schedules.forEach((s) => {
      const t = s.targets?.[0];
      if (!t) return;
      const existing = map.get(t.id);
      if (existing) existing.schedules.push(s);
      else map.set(t.id, { target: t, schedules: [s] });
    });
    return [...map.values()]
      .map((g) => ({
        ...g,
        schedules: [...g.schedules].sort((a, b) => {
          const at = a.status === 'sent' ? a.sentAt ?? a.lastSentAt ?? a.scheduledAt : a.scheduledAt;
          const bt = b.status === 'sent' ? b.sentAt ?? b.lastSentAt ?? b.scheduledAt : b.scheduledAt;
          if (a.status === 'sent' && b.status !== 'sent') return 1;
          if (b.status === 'sent' && a.status !== 'sent') return -1;
          return a.status === 'sent' && b.status === 'sent' ? bt - at : at - bt;
        }),
      }))
      .sort((a, b) => {
        const aNext = a.schedules.find((s) => s.status !== 'sent');
        const bNext = b.schedules.find((s) => s.status !== 'sent');
        if (aNext && bNext) return aNext.scheduledAt - bNext.scheduledAt;
        if (aNext) return -1;
        if (bNext) return 1;
        const aLast = a.schedules[0];
        const bLast = b.schedules[0];
        return (
          (bLast.sentAt ?? bLast.lastSentAt ?? bLast.scheduledAt) -
          (aLast.sentAt ?? aLast.lastSentAt ?? aLast.scheduledAt)
        );
      });
  }, [schedules]);

  const visibleGroups = useMemo(
    () =>
      groups
        .map((g) => ({
          ...g,
          rows: g.schedules.filter((s) => {
            if (filter === 'all') return s.status !== 'sent';
            if (filter === 'armed') return s.status === 'active';
            if (filter === 'drafts') return s.status === 'saved';
            return s.status === 'sent';
          }),
        }))
        .filter((g) => g.rows.length > 0),
    [groups, filter]
  );

  const activeSchedules = useMemo(
    () => schedules.filter((s) => s.status === 'active'),
    [schedules]
  );
  const nextActive = useMemo(
    () =>
      activeSchedules.length > 0
        ? activeSchedules.reduce((min, s) => (s.scheduledAt < min.scheduledAt ? s : min))
        : null,
    [activeSchedules]
  );
  const draftTotal = useMemo(
    () => schedules.filter((s) => s.status === 'saved').length,
    [schedules]
  );
  const sentThisWeek = useMemo(() => {
    const weekAgo = Date.now() - 7 * 86_400_000;
    return schedules.filter((s) => {
      const ts = s.sentAt ?? s.lastSentAt;
      return typeof ts === 'number' && ts >= weekAgo;
    }).length;
  }, [schedules]);
  const latestSent = useMemo(() => {
    const sent = schedules
      .filter((s) => s.status === 'sent')
      .sort(
        (a, b) =>
          (b.sentAt ?? b.lastSentAt ?? b.scheduledAt) -
          (a.sentAt ?? a.lastSentAt ?? a.scheduledAt)
      );
    return sent[0] ?? null;
  }, [schedules]);

  const resetDraft = (preset: AutoChatTarget | null = null) => {
    const d = defaultSendTime();
    setEditingId(null);
    setTarget(preset);
    setTopic('');
    setTone('Friendly');
    setMessage('');
    setRepeat('once');
    setDate(toDateKey(d));
    setTime(toTimeKey(d));
    setAiError(null);
    setAppliedTemplateId(null);
    setTemplateSheet(null);
    setBatchRows(composerMode === 'batch' ? [freshBatchRow(d.getTime())] : []);
    setBatchTimeRowId(null);
    setRowAiId(null);
    setBatchFocusTick(0);
  };

  const openNew = () => {
    resetDraft();
    setSheetOpen(true);
  };

  const openAddFor = (preset: AutoChatTarget) => {
    resetDraft(preset);
    setSheetOpen(true);
  };

  const openEdit = (schedule: AutoChatSchedule) => {
    const d = new Date(schedule.scheduledAt);
    setComposerMode('single');
    setBatchRows([]);
    setBatchTimeRowId(null);
    setRowAiId(null);
    setEditingId(schedule.id);
    setTarget(schedule.targets?.[0] ?? null);
    setTopic(schedule.topic);
    setTone(schedule.tone);
    setMessage(schedule.message);
    setRepeat(schedule.repeat ?? 'once');
    setDate(toDateKey(d));
    setTime(toTimeKey(d));
    setAiError(null);
    setAppliedTemplateId(null);
    setTemplateSheet(null);
    setSheetOpen(true);
  };

  const scheduledAtMs = (): number => {
    const ts = new Date(`${date}T${time}:00`).getTime();
    return Number.isNaN(ts) ? NaN : ts;
  };

  const applyQuickTime = (offsetMinutes: number | 'tonight' | 'tomorrowMorning') => {
    const d = quickTimeDate(offsetMinutes);
    setDate(toDateKey(d));
    setTime(toTimeKey(d));
  };

  const handleComposerModeChange = (mode: 'single' | 'batch') => {
    if (mode === composerMode) return;
    if (mode === 'batch') {
      if (batchRows.length === 0) {
        const ts = scheduledAtMs();
        setBatchRows([
          freshBatchRow(
            Number.isNaN(ts) ? defaultSendTime().getTime() : ts,
            message,
            appliedTemplateId
          ),
        ]);
        setMessage('');
        setAppliedTemplateId(null);
      }
    }
    setBatchTimeRowId(null);
    setComposerMode(mode);
  };

  const updateBatchRow = (id: string, patch: Partial<BatchRow>) => {
    setBatchRows((rows) => rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const handleBatchAddRow = () => {
    setBatchRows((rows) => {
      const last = rows[rows.length - 1];
      const at = last ? last.at + 3_600_000 : defaultSendTime().getTime();
      return [...rows, freshBatchRow(at)];
    });
    setBatchFocusTick((n) => n + 1);
  };

  const handleBatchDeleteRow = (id: string) => {
    setBatchRows((rows) => (rows.length <= 1 ? rows : rows.filter((r) => r.id !== id)));
  };

  const handleBatchMessageChange = (id: string, v: string) => {
    setBatchRows((rows) =>
      rows.map((r) => {
        if (r.id !== id) return r;
        let appliedId = r.appliedId;
        if (appliedId) {
          const tpl = templates.find((t) => t.id === appliedId);
          if (!tpl || tpl.message !== v) appliedId = null;
        }
        return { ...r, message: v, appliedId };
      })
    );
  };

  const handleBatchRowTemplate = (rowId: string, tpl: AutoChatTemplate) => {
    const row = batchRows.find((r) => r.id === rowId);
    if (!row) return;
    if (row.appliedId === tpl.id) {
      updateBatchRow(rowId, { appliedId: null });
      toast('Template detached', 'info');
      return;
    }
    updateBatchRow(rowId, { message: tpl.message, appliedId: tpl.id });
    toast('Template applied', 'success');
  };

  const handleBatchRowDetach = (rowId: string) => {
    updateBatchRow(rowId, { appliedId: null });
    toast('Template detached', 'info');
  };

  const handleBatchQuickTime = (v: number | 'tonight' | 'tomorrowMorning') => {
    if (!batchTimeRowId) return;
    updateBatchRow(batchTimeRowId, { at: quickTimeDate(v).getTime() });
  };

  const handleBatchDateChange = (v: string) => {
    if (!batchTimeRowId || !v) return;
    const row = batchRows.find((r) => r.id === batchTimeRowId);
    if (!row) return;
    const ts = new Date(`${v}T${toTimeKey(new Date(row.at))}:00`).getTime();
    if (!Number.isNaN(ts)) updateBatchRow(batchTimeRowId, { at: ts });
  };

  const handleBatchTimeChange = (v: string) => {
    if (!batchTimeRowId || !v) return;
    const row = batchRows.find((r) => r.id === batchTimeRowId);
    if (!row) return;
    const ts = new Date(`${toDateKey(new Date(row.at))}T${v}:00`).getTime();
    if (!Number.isNaN(ts)) updateBatchRow(batchTimeRowId, { at: ts });
  };

  const handleBatchRepeatChange = (v: AutoChatRepeat) => {
    if (!batchTimeRowId) return;
    updateBatchRow(batchTimeRowId, { repeat: v });
  };

  const handleSaveBatch = (execute: boolean): boolean => {
    if (!target) {
      toast('Pick a chat first', 'error');
      return false;
    }
    const valid = batchRows.filter((r) => r.message.trim());
    if (valid.length === 0) {
      toast('Write at least one message first', 'error');
      return false;
    }
    if (valid.some((r) => Number.isNaN(r.at))) {
      toast('Pick a valid date and time', 'error');
      return false;
    }
    const status: AutoChatStatus = execute ? 'active' : 'saved';
    let minTs = Infinity;
    valid.forEach((r) => {
      const tpl = r.appliedId ? templates.find((t) => t.id === r.appliedId) : null;
      addSchedule({
        targets: [target],
        topic: '',
        tone: tpl?.tone ?? 'Friendly',
        message: r.message.trim(),
        scheduledAt: r.at,
        repeat: r.repeat,
        status,
      });
      if (r.at < minTs) minTs = r.at;
    });
    setSheetOpen(false);
    setBatchTimeRowId(null);
    if (execute) {
      setBatchRows([]);
      toast(
        `${valid.length} message${valid.length === 1 ? '' : 's'} armed · ${
          minTs <= Date.now() ? 'sending now…' : `next send ${formatWhen(minTs)}`
        }`,
        'success'
      );
      void runDueAutoChats();
    } else {
      toast(`${valid.length} draft${valid.length === 1 ? '' : 's'} saved`, 'success');
    }
    return true;
  };

  const handleGenerate = async () => {
    if (!target) {
      toast('Pick a chat first', 'error');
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
      const text = await generateAutoChatMessage({
        targetName: target.isSavedMessages ? 'myself (Saved Messages)' : target.title,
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

  const applyTemplate = (tpl: AutoChatTemplate) => {
    setMessage(tpl.message);
    setTone(tpl.tone);
    setAppliedTemplateId(tpl.id);
  };

  const handleUseTemplate = (tpl: AutoChatTemplate) => {
    if (appliedTemplateId === tpl.id) {
      setAppliedTemplateId(null);
      toast('Template detached', 'info');
      return;
    }
    applyTemplate(tpl);
    toast('Template applied', 'success');
  };

  const handleMessageChange = (v: string) => {
    setMessage(v);
    if (appliedTemplateId) {
      const tpl = templates.find((t) => t.id === appliedTemplateId);
      if (!tpl || tpl.message !== v) setAppliedTemplateId(null);
    }
  };

  const openAiTemplate = () => {
    tplReqRef.current += 1;
    setRowAiId(null);
    setTplInstruction(topic);
    setTplTone(tone);
    setTplName('');
    setTplMessage('');
    setTplHasDraft(false);
    setTplDrafting(false);
    setTplError(null);
    setTemplateSheet('ai');
  };

  const openRowAiTemplate = (rowId: string) => {
    tplReqRef.current += 1;
    setRowAiId(rowId);
    setTplInstruction('');
    setTplTone('Warm');
    setTplName('');
    setTplMessage('');
    setTplHasDraft(false);
    setTplDrafting(false);
    setTplError(null);
    setTemplateSheet('ai');
  };

  const closeTemplateSheet = () => {
    tplReqRef.current += 1;
    setTplDrafting(false);
    setRowAiId(null);
    setTemplateSheet(null);
  };

  const handleGenerateTemplate = async () => {
    if (tplDrafting) return;
    if (!tplInstruction.trim()) {
      toast('Describe the template first', 'error');
      return;
    }
    const req = ++tplReqRef.current;
    setTplDrafting(true);
    setTplError(null);
    try {
      const draft = await generateAutoChatTemplate({
        instruction: tplInstruction.trim(),
        tone: tplTone,
      });
      if (tplReqRef.current !== req) return;
      setTplName(draft.name);
      setTplMessage(draft.message);
      setTplHasDraft(true);
    } catch (err) {
      if (tplReqRef.current !== req) return;
      setTplError(err instanceof Error ? err.message : String(err));
    } finally {
      if (tplReqRef.current === req) setTplDrafting(false);
    }
  };

  const handleSaveAiTemplate = () => {
    const text = tplMessage.trim();
    if (!text) {
      toast('Write the template message first', 'error');
      return;
    }
    const tpl = addTemplate({ name: tplName, tone: tplTone, message: text });
    if (rowAiId) {
      updateBatchRow(rowAiId, { message: tpl.message, appliedId: tpl.id });
      setRowAiId(null);
      closeTemplateSheet();
      toast('Template saved & applied', 'success');
      return;
    }
    applyTemplate(tpl);
    closeTemplateSheet();
    toast('Template saved & applied', 'success');
  };

  const openSaveTemplate = () => {
    if (!message.trim()) return;
    setTplName('');
    setTplTone(tone);
    setTplMessage(message);
    setTplError(null);
    setTemplateSheet('save');
  };

  const handleSaveManualTemplate = () => {
    const text = tplMessage.trim();
    if (!text) {
      toast('Write the template message first', 'error');
      return;
    }
    const tpl = addTemplate({ name: tplName, tone: tplTone, message: text });
    applyTemplate(tpl);
    closeTemplateSheet();
    toast('Template saved & applied', 'success');
  };

  const handleApplyFromManager = (tpl: AutoChatTemplate) => {
    applyTemplate(tpl);
    setTemplateSheet(null);
    toast('Template applied', 'success');
  };

  const handleDeleteTemplate = (id: string) => {
    removeTemplate(id);
    if (appliedTemplateId === id) setAppliedTemplateId(null);
    setBatchRows((rows) =>
      rows.map((r) => (r.appliedId === id ? { ...r, appliedId: null } : r))
    );
    toast('Template deleted');
  };

  const persistDraft = (execute: boolean): boolean => {
    if (!target) {
      toast('Pick a chat first', 'error');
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
        targets: [target],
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
        targets: [target],
        topic: topic.trim(),
        tone,
        message: text,
        scheduledAt: ts,
        repeat,
        status,
      });
    }

    setSheetOpen(false);
    toast(execute ? 'Message armed' : 'Message saved', 'success');
    if (execute) {
      toast(ts <= Date.now() ? 'Sending now…' : `Will send ${formatWhen(ts)}`, 'info');
      void runDueAutoChats();
    }
    return true;
  };

  const armSchedule = (schedule: AutoChatSchedule) => {
    updateSchedule(schedule.id, { status: 'active', lastError: undefined });
    toast(
      schedule.scheduledAt <= Date.now()
        ? 'Sending now…'
        : `Will send ${formatWhen(schedule.scheduledAt)}`,
      'info'
    );
    void runDueAutoChats();
  };

  const pauseSchedule = (schedule: AutoChatSchedule) => {
    updateSchedule(schedule.id, { status: 'stopped' });
    toast('Message paused', 'info');
  };

  const setGroupActive = (group: RecipientGroup, on: boolean) => {
    group.schedules.forEach((s) => {
      if (s.status === 'sent') return;
      if (on) {
        if (s.status !== 'active') {
          updateSchedule(s.id, { status: 'active', lastError: undefined });
        }
      } else if (s.status === 'active') {
        updateSchedule(s.id, { status: 'stopped' });
      }
    });
    toast(on ? 'Messages armed' : 'Messages paused', on ? 'success' : 'info');
    if (on) void runDueAutoChats();
  };

  const handleDeleteEditing = () => {
    if (!editingId) return;
    const schedule = schedules.find((s) => s.id === editingId);
    if (!schedule) return;
    if (!window.confirm(`Delete this message to ${targetName(schedule.targets?.[0])}?`)) return;
    removeSchedule(editingId);
    setSheetOpen(false);
    toast('Message deleted');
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

  const emptyFilterLabel =
    filter === 'armed'
      ? 'Nothing armed'
      : filter === 'drafts'
      ? 'No drafts'
      : 'No sent messages';

  const batchTimeIndex = batchRows.findIndex((r) => r.id === batchTimeRowId);
  const batchTimeRow = batchTimeIndex >= 0 ? batchRows[batchTimeIndex] : null;
  const rowAiIndex = rowAiId ? batchRows.findIndex((r) => r.id === rowAiId) : -1;
  const rowAiNumber = rowAiIndex >= 0 ? rowAiIndex + 1 : 0;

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
            className="w-9 h-9 rounded-full bg-tg-blue text-white flex items-center justify-center active:scale-95 transition-transform "
            aria-label="New message"
          >
            <Plus className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-hide">
        <div className="max-w-lg mx-auto w-full p-4 space-y-3 pb-24 md:pb-8">
          <section className="rounded-[26px] bg-tg-surface border border-tg-border/15 p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-tg-blue">
                Next send
              </span>
              {nextActive && (
                <span className="px-2 py-0.5 rounded-full bg-tg-blue/10 text-tg-blue text-[10.5px] font-semibold tabular-nums">
                  {countdown(nextActive.scheduledAt)}
                </span>
              )}
            </div>
            {nextActive ? (
              <div className="mt-2.5">
                <div className="flex items-baseline gap-2">
                  <p className="text-[32px] leading-none font-semibold tabular-nums tracking-tight">
                    {formatClock(nextActive.scheduledAt)}
                  </p>
                  <p className="text-[12.5px] text-tg-text-secondary">
                    {formatDay(nextActive.scheduledAt)}
                  </p>
                </div>
                <div className="mt-2 flex items-center gap-2 min-w-0">
                  <TargetAvatar target={nextActive.targets[0]} size="sm" />
                  <p className="text-[12px] font-medium truncate">
                    {targetName(nextActive.targets[0])}
                    <span className="text-tg-text-hint font-normal">
                      {' '}
                      · {REPEAT_LABEL[nextActive.repeat]}
                    </span>
                  </p>
                </div>
              </div>
            ) : (
              <div className="mt-3">
                <p className="text-[13px] font-semibold">No messages armed</p>
                <p className="mt-0.5 text-[11px] text-tg-text-secondary">
                  Tap + to schedule a message for someone.
                </p>
              </div>
            )}
          </section>

          {schedules.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-2xl bg-tg-surface border border-tg-border/15 px-3 py-2.5">
                <p className="flex items-center gap-1.5 text-[17px] font-semibold leading-none tabular-nums">
                  <span className="w-1.5 h-1.5 rounded-full bg-tg-blue" />
                  {activeSchedules.length}
                </p>
                <p className="mt-1.5 text-[10px] text-tg-text-secondary leading-none">armed</p>
              </div>
              <div className="rounded-2xl bg-tg-surface border border-tg-border/15 px-3 py-2.5">
                <p className="flex items-center gap-1.5 text-[17px] font-semibold leading-none tabular-nums">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  {sentThisWeek}
                </p>
                <p className="mt-1.5 text-[10px] text-tg-text-secondary leading-none">
                  sent this week
                </p>
              </div>
              <div className="rounded-2xl bg-tg-surface border border-tg-border/15 px-3 py-2.5">
                <p className="flex items-center gap-1.5 text-[17px] font-semibold leading-none tabular-nums">
                  <span className="w-1.5 h-1.5 rounded-full bg-tg-text-hint" />
                  {draftTotal}
                </p>
                <p className="mt-1.5 text-[10px] text-tg-text-secondary leading-none">drafts</p>
              </div>
            </div>
          )}

          {schedules.length > 0 && (
            <div className="grid grid-cols-4 gap-0.5 p-1 rounded-2xl bg-tg-surface border border-tg-border/15">
              {FILTERS.map((f) => {
                const active = f.id === filter;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilter(f.id)}
                    className={`py-1.5 rounded-xl text-[11.5px] font-semibold transition-colors ${
                      active
                        ? 'bg-tg-bg-secondary text-tg-text '
                        : 'text-tg-text-secondary active:bg-tg-bg-secondary/60'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          )}

          {schedules.length === 0 ? (
            <div className="rounded-[26px] bg-tg-surface border border-dashed border-tg-border/30 p-8 text-center space-y-3">
              <Bot className="w-8 h-8 text-tg-text-hint mx-auto" />
              <p className="text-sm font-semibold">No auto chats yet</p>
              <p className="text-xs text-tg-text-secondary max-w-xs mx-auto">
                One card per chat — add as many messages as you like, let AI draft each one, then
                arm it on a schedule.
              </p>
              <button
                type="button"
                onClick={openNew}
                className="px-4 py-2 rounded-xl bg-tg-blue text-white text-xs font-semibold active:scale-95 transition-transform"
              >
                Create your first message
              </button>
            </div>
          ) : (
            <>
              {visibleGroups.length > 0 && (
                <p className="px-1 pt-1 text-[10px] font-bold uppercase tracking-[0.14em] text-tg-text-hint">
                  {filter === 'sent' ? 'Sent messages' : 'Scheduled'}
                </p>
              )}

              {visibleGroups.map((group) => {
                const showToggle = group.schedules.some((s) => s.status !== 'sent');
                const hasActive = group.schedules.some((s) => s.status === 'active');
                return (
                  <article
                    key={group.target.id}
                    className="rounded-[26px] bg-tg-surface border border-tg-border/15 overflow-hidden"
                  >
                    <div className="flex items-center gap-3 px-4 pt-4 pb-3">
                      <TargetAvatar target={group.target} size="md" />
                      <div className="flex-1 min-w-0">
                        <p className="text-[14.5px] font-semibold truncate">
                          {targetName(group.target)}
                        </p>
                        <p className="mt-0.5 text-[10.5px] text-tg-text-secondary">
                          {group.rows.length} message{group.rows.length === 1 ? '' : 's'}
                        </p>
                      </div>
                      {showToggle && (
                        <Toggle
                          checked={hasActive}
                          onChange={(v) => setGroupActive(group, v)}
                          label={`Arm messages to ${targetName(group.target)}`}
                        />
                      )}
                    </div>
                    <div className="border-t border-tg-border/15 divide-y divide-tg-border/15">
                      {group.rows.map((schedule) => (
                        <ScheduleRow
                          key={schedule.id}
                          schedule={schedule}
                          onEdit={() => openEdit(schedule)}
                          onArm={() => armSchedule(schedule)}
                          onPause={() => pauseSchedule(schedule)}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => openAddFor(group.target)}
                      className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 border-t border-tg-border/15 text-[11.5px] font-semibold text-tg-blue active:bg-tg-bg-secondary/60 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add message
                    </button>
                  </article>
                );
              })}

              {visibleGroups.length === 0 && (
                <div className="rounded-[26px] bg-tg-surface border border-dashed border-tg-border/30 p-6 text-center space-y-2">
                  <p className="text-[13px] font-semibold">{emptyFilterLabel}</p>
                  <button
                    type="button"
                    onClick={() => setFilter('all')}
                    className="text-[11.5px] font-semibold text-tg-blue"
                  >
                    Show all messages
                  </button>
                </div>
              )}

              {filter === 'all' && latestSent && (
                <div>
                  <p className="px-1 pt-2 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-tg-text-hint">
                    Recent
                  </p>
                  <button
                    type="button"
                    onClick={() => setFilter('sent')}
                    className="w-full flex items-center gap-3 px-1 py-3 border-t border-tg-border/15 text-left active:opacity-70 transition-opacity"
                  >
                    <span className="w-6 h-6 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-[12px] font-medium truncate">
                        Sent {formatWhen(latestSent.sentAt ?? latestSent.lastSentAt ?? latestSent.scheduledAt)} ·{' '}
                        {targetName(latestSent.targets?.[0])}
                      </p>
                      <p className="text-[10.5px] text-tg-text-hint">View sent messages</p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-tg-text-hint shrink-0" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <ScheduleSheet
        open={sheetOpen}
        editing={Boolean(editingId)}
        composerMode={composerMode}
        onComposerModeChange={handleComposerModeChange}
        batchRows={batchRows}
        batchFocusTick={batchFocusTick}
        onBatchAddRow={handleBatchAddRow}
        onBatchDeleteRow={handleBatchDeleteRow}
        onBatchMessageChange={handleBatchMessageChange}
        onBatchOpenTime={setBatchTimeRowId}
        onBatchRowTemplate={handleBatchRowTemplate}
        onBatchRowDetach={handleBatchRowDetach}
        onBatchRowAiTemplate={openRowAiTemplate}
        target={target}
        topic={topic}
        tone={tone}
        message={message}
        date={date}
        time={time}
        repeat={repeat}
        aiBusy={aiBusy}
        aiError={aiError}
        onClose={() => {
          setSheetOpen(false);
          setTemplateSheet(null);
          setBatchTimeRowId(null);
          setRowAiId(null);
        }}
        onPickTarget={() => setPickerOpen(true)}
        onTopicChange={setTopic}
        onToneChange={setTone}
        onMessageChange={handleMessageChange}
        onDateChange={setDate}
        onTimeChange={setTime}
        onRepeatChange={setRepeat}
        onQuickTime={applyQuickTime}
        onGenerate={() => void handleGenerate()}
        onErrorCopy={() => void copyAiError()}
        onSave={() => {
          if (composerMode === 'batch') handleSaveBatch(false);
          else persistDraft(false);
        }}
        onExecute={() => {
          if (composerMode === 'batch') handleSaveBatch(true);
          else persistDraft(true);
        }}
        onDelete={editingId ? handleDeleteEditing : undefined}
        templates={templates}
        appliedTemplateId={appliedTemplateId}
        onUseTemplate={handleUseTemplate}
        onDetachTemplate={() => {
          setAppliedTemplateId(null);
          toast('Template detached', 'info');
        }}
        onNewAiTemplate={openAiTemplate}
        onOpenSaveTemplate={openSaveTemplate}
        onManageTemplates={() => setTemplateSheet('manage')}
      />

      {sheetOpen && composerMode === 'batch' && batchTimeRow && (
        <BatchTimeSheet
          index={batchTimeIndex + 1}
          row={batchTimeRow}
          onClose={() => setBatchTimeRowId(null)}
          onQuick={handleBatchQuickTime}
          onDateChange={handleBatchDateChange}
          onTimeChange={handleBatchTimeChange}
          onRepeatChange={handleBatchRepeatChange}
        />
      )}

      <TargetPicker
        open={pickerOpen}
        selectedTarget={target}
        onClose={() => setPickerOpen(false)}
        onApply={(picked) => {
          setTarget(picked);
          setPickerOpen(false);
        }}
      />

      {sheetOpen && templateSheet === 'ai' && (
        <TemplateSheetShell onClose={closeTemplateSheet}>
          <div className="flex items-start justify-between gap-3 px-4 py-3 border-b border-tg-border/30 shrink-0">
            <div className="min-w-0">
              <h2 className="flex items-center gap-1.5 text-tg-text font-semibold text-base">
                <Bot className="w-4 h-4 text-tg-blue" />
                AI template{rowAiNumber ? ` · message ${rowAiNumber}` : ''}
              </h2>
              <p className="mt-0.5 text-[11px] text-tg-text-secondary">
                {rowAiNumber
                  ? 'Saving applies it to that message only'
                  : 'AI writes it once — every send reuses the same wording'}
              </p>
            </div>
            <button
              type="button"
              onClick={closeTemplateSheet}
              aria-label="Close"
              className="w-8 h-8 rounded-full bg-tg-border/30 flex items-center justify-center text-tg-text-secondary active:scale-95 transition-transform shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto scrollbar-hide p-4 space-y-3">
            <div className="bg-tg-surface rounded-2xl border border-tg-border/40 px-4 py-3 space-y-2">
              <p className="text-[11px] font-medium text-tg-text-secondary">Describe the template</p>
              <textarea
                value={tplInstruction}
                onChange={(e) => setTplInstruction(e.target.value)}
                placeholder="e.g. daily good morning wish with a blessing for my mom"
                rows={2}
                disabled={tplDrafting}
                className="w-full resize-none bg-transparent text-sm text-tg-text placeholder:text-tg-text-secondary outline-none disabled:opacity-50"
              />
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {AUTO_CHAT_TONES.map((t) => {
                  const active = t === tplTone;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTplTone(t)}
                      disabled={tplDrafting}
                      className={`px-2 py-1 rounded-full text-[11px] font-semibold border transition-colors disabled:opacity-50 ${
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

            {!tplHasDraft && !tplDrafting && (
              <button
                type="button"
                onClick={() => void handleGenerateTemplate()}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-tg-blue/10 text-tg-blue text-[13px] font-semibold active:scale-[0.99] transition-transform"
              >
                <Bot className="w-4 h-4" />
                Write with AI
              </button>
            )}

            {tplDrafting && (
              <div className="space-y-2.5">
                <p className="flex items-center justify-center gap-2 text-xs font-semibold text-tg-blue py-1">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Writing your template…
                </p>
                <div className="bg-tg-surface rounded-2xl border border-tg-border/40 p-3.5 space-y-2 animate-pulse">
                  <div className="h-2.5 rounded-full bg-tg-bg" />
                  <div className="h-2.5 rounded-full bg-tg-bg" />
                  <div className="h-2.5 rounded-full bg-tg-bg w-1/2" />
                </div>
              </div>
            )}

            {tplHasDraft && !tplDrafting && (
              <>
                <div className="bg-tg-surface rounded-2xl border border-tg-border/40 px-4 py-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <input
                      value={tplName}
                      onChange={(e) => setTplName(e.target.value)}
                      placeholder="Template name"
                      aria-label="Template name"
                      className="flex-1 min-w-0 bg-transparent text-[15px] font-semibold text-tg-text placeholder:text-tg-text-hint outline-none"
                    />
                    <span className="px-2 py-0.5 rounded-full bg-tg-blue/10 text-tg-blue text-[9.5px] font-bold shrink-0">
                      {tplTone}
                    </span>
                  </div>
                  <textarea
                    value={tplMessage}
                    onChange={(e) => setTplMessage(e.target.value)}
                    aria-label="Template message"
                    rows={4}
                    className="w-full resize-none bg-transparent text-[13.5px] leading-relaxed text-tg-text outline-none"
                  />
                  <p className="text-[10.5px] text-tg-text-hint leading-relaxed">
                    AI wrote this once. Every schedule using it sends this exact text — no AI call
                    at send time.
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleGenerateTemplate()}
                    className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-2xl bg-tg-surface border border-tg-border/40 text-[12px] font-semibold text-tg-text-secondary active:scale-95 transition-transform shrink-0"
                  >
                    <Bot className="w-3.5 h-3.5" />
                    Rewrite
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveAiTemplate}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-tg-blue text-white text-sm font-semibold active:scale-[0.99] transition-transform"
                  >
                    <Check className="w-4 h-4" />
                    Save template
                  </button>
                </div>
              </>
            )}

            {tplError && (
              <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-rose-500">AI template failed</p>
                  <button
                    type="button"
                    onClick={() => setTplError(null)}
                    className="text-[11px] font-semibold text-rose-500"
                  >
                    Dismiss
                  </button>
                </div>
                <pre className="text-[11px] leading-relaxed text-rose-500/90 whitespace-pre-wrap break-words font-mono">
                  {tplError}
                </pre>
              </div>
            )}

            {!tplHasDraft && !tplDrafting && !tplError && (
              <p className="text-center text-[10.5px] text-tg-text-hint">
                Saved locally · reuse it in any auto chat
              </p>
            )}
          </div>
        </TemplateSheetShell>
      )}

      {sheetOpen && templateSheet === 'save' && (
        <TemplateSheetShell onClose={closeTemplateSheet}>
          <div className="flex items-start justify-between gap-3 px-4 py-3 border-b border-tg-border/30 shrink-0">
            <div className="min-w-0">
              <h2 className="flex items-center gap-1.5 text-tg-text font-semibold text-base">
                <Layers className="w-4 h-4 text-tg-blue" />
                Save as template
              </h2>
              <p className="mt-0.5 text-[11px] text-tg-text-secondary">
                Name it and reuse it in any message
              </p>
            </div>
            <button
              type="button"
              onClick={closeTemplateSheet}
              aria-label="Close"
              className="w-8 h-8 rounded-full bg-tg-border/30 flex items-center justify-center text-tg-text-secondary active:scale-95 transition-transform shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto scrollbar-hide p-4 space-y-3">
            <div className="bg-tg-surface rounded-2xl border border-tg-border/40 px-4 py-3 space-y-2">
              <input
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
                placeholder="Template name, e.g. Thank you note"
                aria-label="Template name"
                className="w-full bg-transparent text-[15px] font-semibold text-tg-text placeholder:text-tg-text-hint outline-none"
              />
              <div className="flex flex-wrap gap-1.5">
                {AUTO_CHAT_TONES.map((t) => {
                  const active = t === tplTone;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTplTone(t)}
                      className={`px-2 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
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
              <textarea
                value={tplMessage}
                onChange={(e) => setTplMessage(e.target.value)}
                aria-label="Template message"
                rows={4}
                className="w-full resize-none bg-transparent text-[13.5px] leading-relaxed text-tg-text outline-none"
              />
              <p className="text-[10.5px] text-tg-text-hint leading-relaxed">
                Saved on this device and shown in the Templates row of every message.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSaveManualTemplate}
              disabled={!tplMessage.trim()}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-tg-blue text-white text-sm font-semibold active:scale-[0.99] transition-transform disabled:opacity-40"
            >
              <Check className="w-4 h-4" />
              Save template
            </button>
          </div>
        </TemplateSheetShell>
      )}

      {sheetOpen && templateSheet === 'manage' && (
        <TemplateSheetShell onClose={closeTemplateSheet}>
          <div className="flex items-start justify-between gap-3 px-4 py-3 border-b border-tg-border/30 shrink-0">
            <div className="min-w-0">
              <h2 className="text-tg-text font-semibold text-base">Templates</h2>
              <p className="mt-0.5 text-[11px] text-tg-text-secondary">
                {templates.length} saved · tap one to use in this message
              </p>
            </div>
            <button
              type="button"
              onClick={closeTemplateSheet}
              aria-label="Close"
              className="w-8 h-8 rounded-full bg-tg-border/30 flex items-center justify-center text-tg-text-secondary active:scale-95 transition-transform shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto scrollbar-hide p-4 space-y-3">
            {templates.length === 0 ? (
              <div className="rounded-[26px] bg-tg-surface border border-dashed border-tg-border/30 p-6 text-center space-y-2.5">
                <Layers className="w-7 h-7 text-tg-text-hint mx-auto" />
                <p className="text-[13px] font-semibold">No templates yet</p>
                <p className="text-[11px] text-tg-text-secondary leading-relaxed max-w-[240px] mx-auto">
                  Describe the message once and let AI write a reusable template for it.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {templates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="flex items-start gap-1 bg-tg-surface rounded-2xl border border-tg-border/40 p-2.5 pl-3"
                  >
                    <button
                      type="button"
                      onClick={() => handleApplyFromManager(tpl)}
                      className="flex-1 min-w-0 flex items-start gap-2.5 text-left active:opacity-70 transition-opacity"
                    >
                      <span className="w-8 h-8 rounded-[10px] bg-tg-blue/10 text-tg-blue flex items-center justify-center shrink-0">
                        <Layers className="w-4 h-4" />
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="flex items-center gap-1.5 min-w-0">
                          <b className="text-[13px] font-semibold truncate">{tpl.name}</b>
                          <i className="not-italic px-1.5 py-px rounded-full bg-tg-blue/10 text-tg-blue text-[9.5px] font-bold shrink-0">
                            {tpl.tone}
                          </i>
                        </span>
                        <span className="mt-0.5 block text-[11.5px] leading-relaxed text-tg-text-secondary line-clamp-2 break-words">
                          {tpl.message}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTemplate(tpl.id)}
                      aria-label={`Delete template ${tpl.name}`}
                      className="w-8 h-8 rounded-lg bg-rose-500/10 text-rose-500 flex items-center justify-center active:scale-95 transition-transform shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={openAiTemplate}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-tg-blue/10 text-tg-blue text-[12.5px] font-semibold active:scale-[0.99] transition-transform"
            >
              <Bot className="w-4 h-4" />
              New template with AI
            </button>
          </div>
        </TemplateSheetShell>
      )}
    </div>
  );
}
