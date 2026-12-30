'use client';
import { TelegramTicks } from '@/components/ui/TelegramTicks';
import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  Bell,
  Camera,
  Check,
  ChevronRight,
  Database,
  Globe,
  HelpCircle,
  Image as ImageIcon,
  Palette,
  Pencil,
  Phone,
  QrCode,
  Shield,
  Trash2,
  Type,
  Upload,
  Eye,
  EyeOff,
  Key,
  ExternalLink,
  AlertCircle,
  Bot,
  Volume2,
  Flame,
  Heart,
  ShieldAlert,
  RotateCcw,
  Download,
  Search,
  X,
  PhoneCall,
  LayoutGrid,
  User,
  Shuffle,
} from 'lucide-react';
import { randomThemePreview } from '@/app/randomTheme';
import { speakText } from '@/services/tts.service';
import {
  ensureRetentionPhotosLoaded,
  getNextMilestone,
  getRelapseRestorePoint,
  getRetentionDays,
  getRetentionHours,
  useRetentionStore,
  type ReleaseEvent,
} from '@/store/retention.store';
import { StreakRoadmap } from '@/features/habits/StreakRoadmap';
import { toDateKey } from '@/store/habitSaving.store';
import { TOOLS_APPS } from '@/features/tools/ToolsScreen';
import { useAppManagerStore } from '@/store/appManager.store';
import { backupToCloudStorage, restoreFromBackupFile } from '@/services/backup.service';
import { generateDynamicVoiceAlert } from '@/services/voiceAlert.service';
import { AI_PERSONAS, getPersonaConfig } from '@/services/aiCall/personas';
import type { AIPersona } from '@/services/aiCall/types';
import { usePersonaStore } from '@/store/persona.store';
import { CustomPersonaManager } from '@/components/ai/CustomPersonaManager';
import { Avatar }      from '@/components/ui/Avatar';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button }      from '@/components/ui/Button';
import { Bubble, BubbleContent } from '@/components/ui/bubble';
import { ChatWallpaperLayer } from '@/components/ui/ChatWallpaperLayer';
import { Input }       from '@/components/ui/Input';
import { toast }       from '@/components/ui/Toast';
import { useAuthStore } from '@/store/auth.store';
import { ALL_KHMER_GOOGLE_FONTS_URL, ACCENT_COLORS, BG_THEMES, BUBBLE_COLOR_PRESETS, BUBBLE_STYLES, CHAT_WALLPAPERS, KHMER_FONTS, NAV_STYLES, useUIStore, type AccentId, type BgThemeId, type BubbleStyleId, type ChatWallpaperId, type KhmerFontId, type NavStyleId, type VoiceAlertPersona, type VoiceModelId } from '@/store/ui.store';
import { fetchRealProfile, isMTProtoConfigured, updateRealProfile } from '@/services/telegram.real';
import { useIsWide } from '@/hooks/useIsWide';
import { call, resetMTProtoSession } from '@/core/telegram/mtproto.client';
import { useDialogsStore } from '@/store/dialogs.store';
import { logOut } from '@/services/auth.real';

type PanelId = 'notifications' | 'apps' | 'privacy' | 'storage' | 'appearance' | 'wallpaper' | 'khmerFont' | 'language' | 'github' | 'aiCall' | 'cloudflare' | 'help' | 'api-hub' | 'streak' | null;

const LANGUAGES = ['English', 'ភាសាខ្មែរ', '日本語', '한국어', '中文'];

const STREAK_TRIGGERS = ['Urge', 'Stress', 'Late night', 'Alone'];

const STREAK_PLAN_OPTIONS = [
  'Pause 2 minutes and breathe',
  'Leave the room and walk',
  'Open Urge SOS before deciding',
  'Message a friend',
];

const INTIMACY_THUMB_MAX = 192;

async function fileToThumbDataUrl(file: File): Promise<string | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('image load failed'));
      image.src = url;
    });
    const scale = Math.min(1, INTIMACY_THUMB_MAX / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.72);
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function formatReleaseWhen(at: number): string {
  const d = new Date(at);
  const now = new Date();
  const a = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const days = Math.max(0, Math.round((b - a) / 86400000));
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return `${days} days ago`;
}

const SWIPE_ACTIONS_W = 124;

function SwipeableLogRow({
  swipeable,
  kind,
  open,
  divider,
  onOpenChange,
  onSwipeStart,
  onUpdate,
  onDelete,
  onRestore,
  className,
  children,
}: {
  swipeable: boolean;
  kind: 'intimacy' | 'relapse';
  open: boolean;
  divider: boolean;
  onOpenChange: (open: boolean) => void;
  onSwipeStart: () => void;
  onUpdate?: () => void;
  onDelete?: () => void;
  onRestore?: () => void;
  className: string;
  children: React.ReactNode;
}) {
  const rowRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    base: number;
    moved: boolean;
    horizontal: boolean | null;
    lastT: number;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!swipeable) return;
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      base: open ? -SWIPE_ACTIONS_W : 0,
      moved: false,
      horizontal: null,
      lastT: open ? -SWIPE_ACTIONS_W : 0,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const row = rowRef.current;
    if (!drag || !row) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (drag.horizontal === null) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      drag.horizontal = Math.abs(dx) > Math.abs(dy);
      if (!drag.horizontal) {
        dragRef.current = null;
        return;
      }
      onSwipeStart();
      row.style.transition = 'none';
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {}
    }
    drag.moved = true;
    const offset = Math.max(-SWIPE_ACTIONS_W, Math.min(0, drag.base + dx));
    drag.lastT = offset;
    row.style.transform = `translateX(${offset}px)`;
  };

  const finishDrag = () => {
    const drag = dragRef.current;
    const row = rowRef.current;
    dragRef.current = null;
    if (!drag || !row) return;
    row.style.transition = '';
    row.style.transform = '';
    if (!drag.moved) return;
    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 80);
    onOpenChange(drag.lastT <= -SWIPE_ACTIONS_W / 2);
  };

  const handleRowClick = () => {
    if (!swipeable) return;
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (open) onOpenChange(false);
  };

  return (
    <div
      className={`relative overflow-hidden ${
        divider ? 'border-t border-tg-text-secondary/15' : ''
      }`}
    >
      {swipeable && (
        <div className="absolute inset-y-0 right-0 z-0 flex w-[124px]">
          {kind === 'intimacy' ? (
            <>
              <button
                type="button"
                onClick={onUpdate}
                aria-label="Update intimacy log"
                tabIndex={open ? 0 : -1}
                className="flex w-[62px] flex-col items-center justify-center gap-1 bg-tg-blue/20 text-tg-blue active:brightness-125"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span className="text-[8.5px] font-bold">Update</span>
              </button>
              <button
                type="button"
                onClick={onDelete}
                aria-label="Delete intimacy log"
                tabIndex={open ? 0 : -1}
                className="flex w-[62px] flex-col items-center justify-center gap-1 bg-rose-500/20 text-rose-500 active:brightness-125"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span className="text-[8.5px] font-bold">Delete</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onRestore}
              aria-label="Restore streak from relapse"
              tabIndex={open ? 0 : -1}
              className="flex w-[124px] items-center justify-center gap-1.5 bg-emerald-500/20 text-emerald-400 active:brightness-125"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="text-[10px] font-bold">Restore</span>
            </button>
          )}
        </div>
      )}
      <div
        ref={rowRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onClick={handleRowClick}
        className={`relative z-[1] bg-tg-surface ${className} ${
          swipeable ? 'cursor-pointer touch-pan-y select-none transition-transform duration-200' : ''
        } ${open ? '-translate-x-[124px]' : ''}`}
      >
        {children}
      </div>
    </div>
  );
}

function PressButton({
  onPress,
  className,
  ariaLabel,
  children,
}: {
  onPress: () => void;
  className?: string;
  ariaLabel?: string;
  children: React.ReactNode;
}) {
  const firedAtRef = useRef(0);
  const pressRef = useRef<{ x: number; y: number; t: number; moved: number } | null>(null);
  const listenersRef = useRef<(() => void) | null>(null);
  useEffect(() => () => listenersRef.current?.(), []);

  const fire = () => {
    const now = Date.now();
    if (now - firedAtRef.current < 350) return;
    firedAtRef.current = now;
    // Swallow the trailing synthetic click so it cannot dismiss the fresh toast
    // or land on whatever moved under the finger when the sheet closed.
    const swallowClick = (ce: MouseEvent) => {
      ce.preventDefault();
      ce.stopImmediatePropagation();
    };
    window.addEventListener('click', swallowClick, true);
    window.setTimeout(() => window.removeEventListener('click', swallowClick, true), 450);
    onPress();
  };

  const start = (x: number, y: number) => {
    listenersRef.current?.();
    pressRef.current = { x, y, t: Date.now(), moved: 0 };
    const track = (mx: number, my: number) => {
      const p = pressRef.current;
      if (!p || !Number.isFinite(mx) || !Number.isFinite(my)) return;
      p.moved = Math.max(p.moved, Math.hypot(mx - p.x, my - p.y));
    };
    const finish = (cancelled: boolean) => {
      const p = pressRef.current;
      listenersRef.current?.();
      pressRef.current = null;
      if (!p || p.moved > 14) return;
      if (cancelled && Date.now() - p.t > 700) return;
      fire();
    };
    const onPointerMove = (ev: PointerEvent) => track(ev.clientX, ev.clientY);
    const onPointerUp = () => finish(false);
    // iOS WebKit can emit pointercancel instead of pointerup when the keyboard hides
    // and the sheet shifts mid-press; a stationary short cancel still counts as a tap.
    const onPointerCancel = () => finish(true);
    const onTouchMove = (ev: TouchEvent) => {
      const t = ev.touches[0];
      if (t) track(t.clientX, t.clientY);
    };
    const onTouchEnd = () => finish(false);
    const onTouchCancel = () => finish(true);
    window.addEventListener('pointermove', onPointerMove, true);
    window.addEventListener('pointerup', onPointerUp, true);
    window.addEventListener('pointercancel', onPointerCancel, true);
    window.addEventListener('touchmove', onTouchMove, true);
    window.addEventListener('touchend', onTouchEnd, true);
    window.addEventListener('touchcancel', onTouchCancel, true);
    listenersRef.current = () => {
      window.removeEventListener('pointermove', onPointerMove, true);
      window.removeEventListener('pointerup', onPointerUp, true);
      window.removeEventListener('pointercancel', onPointerCancel, true);
      window.removeEventListener('touchmove', onTouchMove, true);
      window.removeEventListener('touchend', onTouchEnd, true);
      window.removeEventListener('touchcancel', onTouchCancel, true);
      listenersRef.current = null;
    };
  };

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      className={className}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse') e.preventDefault();
        start(e.clientX, e.clientY);
      }}
      onTouchStart={(e) => {
        if (pressRef.current) return;
        const t = e.touches[0];
        if (t) start(t.clientX, t.clientY);
      }}
      onClick={() => {
        if (Date.now() - firedAtRef.current < 600) return;
        firedAtRef.current = Date.now();
        onPress();
      }}
    >
      {children}
    </button>
  );
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!checked)}
      className={`w-11 h-6 rounded-full transition-colors shrink-0 ${checked ? 'bg-tg-blue' : 'bg-tg-border'}`}
    >
      <div className={`w-5 h-5 rounded-full bg-white  transition-transform ${checked ? 'translate-x-5' : 'translate-x-0.5'}`} />
    </button>
  );
}

export default function SettingsScreen() {
  const router = useRouter();
  const { reset, userId } = useAuthStore();
  const ui = useUIStore();
  const isWide = useIsWide();

  const [name, setName] = useState('Account');
  const [themeExpanded, setThemeExpanded] = useState(false);
  const themeCardRef = useRef<HTMLDivElement | null>(null);
  const [settingsQuery, setSettingsQuery] = useState('');
  const [sosOpen, setSosOpen] = useState(false);
  const [streakAction, setStreakAction] = useState<'intimacy' | 'relapse' | 'relapse-choice' | 'relapse-plan' | null>(null);
  const [streakTrigger, setStreakTrigger] = useState<string | null>(null);
  const [intimacyName, setIntimacyName] = useState('Partner');
  const [intimacyPhoto, setIntimacyPhoto] = useState<string | null>(null);
  const [editingReleaseId, setEditingReleaseId] = useState<string | null>(null);
  const [swipedReleaseId, setSwipedReleaseId] = useState<string | null>(null);
  const [intimacyPhotoBusy, setIntimacyPhotoBusy] = useState(false);
  const editPhotoSeqRef = useRef(0);
  const [planChoice, setPlanChoice] = useState<string | null>(null);
  const [shieldDraft, setShieldDraft] = useState(true);
  const [backingUp, setBackingUp] = useState(false);
  const disabledApps = useAppManagerStore((s) => s.disabledApps);
  const customIcons = useAppManagerStore((s) => s.customIcons);
  const toggleApp = useAppManagerStore((s) => s.toggleApp);
  const setAppIcon = useAppManagerStore((s) => s.setAppIcon);
  const resetAppIcon = useAppManagerStore((s) => s.resetAppIcon);
  const [breathActive, setBreathActive] = useState(false);
  const [breathSec, setBreathSec] = useState(60);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const retentionStart = useRetentionStore((s) => s.startDate);
  const retentionCheckIns = useRetentionStore((s) => s.checkIns);
  const retentionRelapses = useRetentionStore((s) => s.relapses);
  const retentionBestStreak = useRetentionStore((s) => s.bestStreakDays);
  const retentionReleaseEvents = useRetentionStore((s) => s.releaseEvents);
  const retentionHardMode = useRetentionStore((s) => s.hardMode);
  const retentionUrgePlan = useRetentionStore((s) => s.urgePlan);
  const retentionShieldUntil = useRetentionStore((s) => s.sosShieldUntil);
  const startRetention = useRetentionStore((s) => s.startStreak);
  const checkInRetention = useRetentionStore((s) => s.checkInToday);
  const resetRetention = useRetentionStore((s) => s.resetStreak);
  const restoreFromRelapse = useRetentionStore((s) => s.restoreFromRelapse);
  const logIntimacyRetention = useRetentionStore((s) => s.logIntimacy);
  const updateReleaseEvent = useRetentionStore((s) => s.updateReleaseEvent);
  const deleteReleaseEvent = useRetentionStore((s) => s.deleteReleaseEvent);
  const setRetentionHardMode = useRetentionStore((s) => s.setHardMode);
  const setRestartPlan = useRetentionStore((s) => s.setRestartPlan);

  useEffect(() => {
    if (!retentionStart) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [retentionStart]);

  const todayKey = toDateKey(new Date());
  const diffSec = retentionStart ? Math.max(0, Math.floor((nowMs - retentionStart) / 1000)) : 0;
  const retentionDays = Math.floor(diffSec / 86400);
  const retentionHours = Math.floor((diffSec % 86400) / 3600);
  const retentionMins = Math.floor((diffSec % 3600) / 60);
  const retentionSecs = diffSec % 60;
  const nextMilestone = getNextMilestone(retentionDays);
  const checkedInToday = retentionCheckIns.includes(todayKey);
  const bestRetentionDays = Math.max(retentionBestStreak, retentionDays);
  const hardModeResetsIntimacy = retentionHardMode && !!retentionStart;
  const editingIntimacy = editingReleaseId !== null;
  const latestRelapse = (retentionReleaseEvents ?? []).find((e) => e.type === 'relapse');
  const restorableRelapseId =
    latestRelapse && getRelapseRestorePoint(latestRelapse) != null ? latestRelapse.id : null;
  const sosShieldActive = !!retentionShieldUntil && retentionShieldUntil > nowMs;
  const sosShieldHours =
    sosShieldActive && retentionShieldUntil
      ? Math.min(72, Math.max(1, Math.ceil((retentionShieldUntil - nowMs) / 3600000)))
      : 0;
  const streakTimerLabel = retentionStart
    ? retentionDays === 0
      ? `Day 1 · ${String(retentionHours).padStart(2, '0')}:${String(retentionMins).padStart(2, '0')}:${String(retentionSecs).padStart(2, '0')}`
      : `${String(retentionDays).padStart(2, '0')}d : ${String(retentionHours).padStart(2, '0')}h : ${String(retentionMins).padStart(2, '0')}m : ${String(retentionSecs).padStart(2, '0')}s`
    : '00d : 00h : 00m : 00s';
  const releaseHistory: ReleaseEvent[] =
    retentionReleaseEvents && retentionReleaseEvents.length > 0
      ? retentionReleaseEvents
      : (retentionRelapses ?? []).map((r, i) => ({
          id: `legacy-${i}`,
          type: 'relapse' as const,
          date: r.date,
          at: new Date(`${r.date}T12:00:00`).getTime(),
          day: 0,
          brokeStreak: true,
          trigger: r.trigger,
        }));
  const lastReleaseLabel = releaseHistory.length > 0 ? formatReleaseWhen(releaseHistory[0].at) : null;

  const openIntimacyConfirm = () => {
    editPhotoSeqRef.current += 1;
    setStreakTrigger(null);
    setEditingReleaseId(null);
    setIntimacyName('Partner');
    setIntimacyPhoto(null);
    setIntimacyPhotoBusy(false);
    setSwipedReleaseId(null);
    setStreakAction('intimacy');
  };
  const openEditIntimacy = (ev: ReleaseEvent) => {
    const seq = ++editPhotoSeqRef.current;
    setStreakTrigger(null);
    setEditingReleaseId(ev.id);
    setIntimacyName(ev.partner?.trim() || 'partner');
    setIntimacyPhoto(ev.photo || null);
    setIntimacyPhotoBusy(false);
    setSwipedReleaseId(null);
    setStreakAction('intimacy');
    if (!ev.photo && ev.hasPhoto) {
      void ensureRetentionPhotosLoaded().then(() => {
        if (editPhotoSeqRef.current !== seq) return;
        const fresh = useRetentionStore.getState().releaseEvents.find((e) => e.id === ev.id);
        if (fresh?.photo) setIntimacyPhoto((cur) => cur ?? fresh.photo ?? null);
      });
    }
  };
  const closeIntimacySheet = () => {
    editPhotoSeqRef.current += 1;
    setStreakAction(null);
    setIntimacyPhoto(null);
    setIntimacyPhotoBusy(false);
    setEditingReleaseId(null);
  };
  const handleDeleteIntimacy = (ev: ReleaseEvent) => {
    deleteReleaseEvent(ev.id);
    if (editingReleaseId === ev.id) setEditingReleaseId(null);
    setSwipedReleaseId(null);
    toast('Intimacy log deleted', 'info');
  };
  const handleRestoreRelapse = (ev: ReleaseEvent) => {
    const prevStart = getRelapseRestorePoint(ev);
    restoreFromRelapse(ev.id);
    setSwipedReleaseId(null);
    setStreakAction(null);
    setStreakTrigger(null);
    const restoredDays =
      prevStart != null ? Math.max(0, Math.floor((Date.now() - prevStart) / 86400000)) : ev.day;
    toast(restoredDays > 0 ? `Streak restored · ${restoredDays}d back` : 'Streak restored', 'success');
  };
  const openRelapseConfirm = () => {
    if (sosShieldActive) {
      setBreathSec(60);
      setBreathActive(false);
      setSosOpen(true);
      return;
    }
    setStreakTrigger(null);
    setSwipedReleaseId(null);
    setStreakAction('relapse');
  };
  const openRelapseFromSos = () => {
    setSosOpen(false);
    setBreathActive(false);
    setStreakTrigger(null);
    setStreakAction('relapse');
  };
  const confirmIntimacyLog = () => {
    if (intimacyPhotoBusy) {
      toast('Photo is still processing — try again in a moment', 'info');
      return;
    }
    const who = intimacyName.trim() || 'partner';
    if (editingReleaseId) {
      try {
        updateReleaseEvent(editingReleaseId, { partner: who, photo: intimacyPhoto || undefined });
      } catch {
        toast('Could not save — device storage is full', 'error');
        return;
      }
      closeIntimacySheet();
      toast(`Intimacy with ${who} updated`, 'success');
      return;
    }
    try {
      logIntimacyRetention({ partner: who, photo: intimacyPhoto || undefined });
    } catch {
      toast('Could not save — device storage is full', 'error');
      return;
    }
    setStreakAction(null);
    setIntimacyPhoto(null);
    toast(
      hardModeResetsIntimacy
        ? `Intimacy with ${who} logged · streak reset (hard mode)`
        : `Intimacy with ${who} logged · streak kept`,
      hardModeResetsIntimacy ? 'info' : 'success'
    );
  };
  const confirmRelapseReset = () => {
    resetRetention(streakTrigger || undefined);
    setStreakTrigger(null);
    setStreakAction('relapse-choice');
  };
  const restartPlain = () => {
    setRestartPlan(null, false);
    setStreakAction(null);
    toast(`Day 1 started · Best ${bestRetentionDays}d kept`, 'success');
  };
  const openRestartPlan = () => {
    setPlanChoice(null);
    setShieldDraft(true);
    setStreakAction('relapse-plan');
  };
  const confirmRestartPlan = () => {
    if (!planChoice) return;
    setRestartPlan(planChoice, shieldDraft);
    setStreakAction(null);
    toast('Plan saved · Day 1 started', 'success');
  };

  useEffect(() => {
    if (!breathActive) return;
    if (breathSec <= 0) {
      setBreathActive(false);
      return;
    }
    const t = setTimeout(() => setBreathSec((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [breathActive, breathSec]);
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [bio, setBio] = useState('');
  const [profileId, setProfileId] = useState<number>(0);
  const [profileAccessHash, setProfileAccessHash] = useState('0');
  const [hasPhoto, setHasPhoto] = useState(false);
  const [photoId, setPhotoId] = useState<string | undefined>(undefined);
  const [avatarColor, setAvatarColor] = useState('#2563EB');
  const [editOpen, setEditOpen] = useState(false);
  const [panel, setPanel] = useState<PanelId>(null);

  // Desktop two-pane: keep a panel selected so the right pane is never empty at xl.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mql = window.matchMedia('(min-width: 1280px)');
    const ensure = () => {
      if (mql.matches) setPanel((cur) => cur ?? 'appearance');
    };
    ensure();
    mql.addEventListener('change', ensure);
    return () => mql.removeEventListener('change', ensure);
  }, []);

  useEffect(() => {
    if (panel !== null) return;
    if (typeof window !== 'undefined' && window.matchMedia('(min-width: 1280px)').matches) {
      setPanel('appearance');
    }
  }, [panel]);
  const [showCustomPersonas, setShowCustomPersonas] = useState(false);
  const { customs: customPersonas } = usePersonaStore();
  const [savingProfile, setSavingProfile] = useState(false);
  const [fontSearch, setFontSearch] = useState('');
  const safeKhmerFont: KhmerFontId = KHMER_FONTS[ui.khmerFont] ? ui.khmerFont : 'hanuman';

  const [githubUsername, setGithubUsername] = useState('dara-tech');
  const [githubToken, setGithubToken] = useState('');
  const [erpApiUrl, setErpApiUrl] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [newKeyLabel, setNewKeyLabel] = useState('');
  const [newKeyValue, setNewKeyValue] = useState('');
  const [testingToken, setTestingToken] = useState(false);
  const [tokenStatus, setTokenStatus] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem('tg_calendar_sync_config_v2');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.githubUsername) {
          setGithubUsername(parsed.githubUsername);
        } else if (parsed.githubRepo) {
          setGithubUsername(parsed.githubRepo.split('/')[0]);
        }
        if (parsed.githubToken) setGithubToken(parsed.githubToken);
        if (parsed.erpApiUrl) setErpApiUrl(parsed.erpApiUrl);
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (panel !== 'khmerFont') return;
    const id = 'tg-all-khmer-fonts';
    if (!document.getElementById(id)) {
      const link = document.createElement('link');
      link.id = id;
      link.rel = 'stylesheet';
      link.href = ALL_KHMER_GOOGLE_FONTS_URL;
      document.head.appendChild(link);
    }
  }, [panel]);

  useEffect(() => {
    try {
      const cached = localStorage.getItem('tg-my-profile');
      if (cached) {
        const p = JSON.parse(cached) as {
          id?: number;
          accessHash?: string;
          name?: string;
          username?: string;
          phone?: string;
          bio?: string;
          hasPhoto?: boolean;
          photoId?: string;
          color?: string;
        };
        if (p.id) setProfileId(p.id);
        if (p.accessHash) setProfileAccessHash(p.accessHash);
        if (p.name) setName(p.name);
        if (p.username !== undefined) setUsername(p.username);
        if (p.phone !== undefined) setPhone(p.phone);
        if (p.bio !== undefined) setBio(p.bio);
        if (p.hasPhoto !== undefined) setHasPhoto(p.hasPhoto);
        if (p.photoId) setPhotoId(p.photoId);
        if (p.color) setAvatarColor(p.color);
      }
    } catch {}

    if (!isMTProtoConfigured()) return;
    let cancelled = false;
    const load = () =>
      fetchRealProfile('me').then((p) => {
        if (cancelled) return;
        setProfileId(p.id);
        setProfileAccessHash(p.accessHash);
        setName(p.name);
        setUsername(p.username);
        setPhone(p.phone);
        setBio(p.bio);
        setHasPhoto(p.hasPhoto);
        setPhotoId(p.photoId);
        setAvatarColor(p.color);
        try {
          localStorage.setItem('tg-my-profile', JSON.stringify({
            id: p.id,
            accessHash: p.accessHash,
            name: p.name,
            username: p.username,
            phone: p.phone,
            bio: p.bio,
            hasPhoto: p.hasPhoto,
            photoId: p.photoId,
            color: p.color,
          }));
        } catch {}
      });

    load().catch(() => {
      setTimeout(() => { if (!cancelled) load().catch(() => {}); }, 1500);
    });
    return () => { cancelled = true; };
  }, []);

  const handleSaveProfile = async () => {
    if (!name.trim()) {
      toast('Display name cannot be empty', 'error');
      return;
    }
    setSavingProfile(true);
    if (isMTProtoConfigured()) {
      try {
        const [first, ...rest] = name.trim().split(' ');
        await updateRealProfile(first || '', rest.join(' '), bio);
        try {
          localStorage.setItem('tg-my-profile', JSON.stringify({ name: name.trim(), username, phone, bio }));
        } catch {}
        toast('Profile updated', 'success');
        setEditOpen(false);
      } catch (e: unknown) {
        const err = e as { error_message?: string; message?: string };
        toast(err?.error_message || err?.message || 'Failed to update profile', 'error');
      } finally {
        setSavingProfile(false);
      }
    } else {
      toast('Profile updated locally', 'success');
      setSavingProfile(false);
      setEditOpen(false);
    }
  };

  const handlePrivacyChange = async (val: 'everybody' | 'contacts' | 'nobody') => {
    ui.setLastSeenPrivacy(val);
    if (!isMTProtoConfigured()) return;
    const rule =
      val === 'everybody'
        ? { _: 'inputPrivacyValueAllowAll' }
        : val === 'contacts'
        ? { _: 'inputPrivacyValueAllowContacts' }
        : { _: 'inputPrivacyValueDisallowAll' };
    try {
      await call('account.setPrivacy', {
        key: { _: 'inputPrivacyKeyStatusTimestamp' },
        rules: [rule],
      });
      toast('Privacy updated', 'success');
    } catch {
      toast('Saved locally', 'info');
    }
  };

  const handleClearCache = async () => {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    toast('Cache cleared', 'success');
    setPanel(null);
  };

  const handleLogout = async () => {
    if (isMTProtoConfigured()) {
      await logOut().catch(() => {});
    }
    resetMTProtoSession();
    useDialogsStore.getState().clearAll();
    reset();
    router.replace('/auth');
  };

  const handleTestGithub = async () => {
    setTestingToken(true);
    setTokenStatus(null);
    try {
      const userToTest = githubUsername.trim().replace(/^@/, '') || 'dara-tech';
      const headers: Record<string, string> = { Accept: 'application/vnd.github.v3+json' };
      if (githubToken.trim()) {
        const t = githubToken.trim();
        headers.Authorization = t.startsWith('github_pat_') || t.startsWith('ghp_') ? `Bearer ${t}` : `token ${t}`;
      }
      const res = await fetch(`https://api.github.com/users/${encodeURIComponent(userToTest)}`, { headers });
      if (res.ok) {
        const data = await res.json();
        const displayName = data.name ? ` (${data.name})` : '';
        setTokenStatus({
          ok: true,
          message: `Connected to @${data.login}${displayName} with ${data.public_repos ?? 0} repositories!`,
        });
      } else {
        const err = await res.json().catch(() => ({}));
        setTokenStatus({ ok: false, message: `GitHub error: ${err.message || res.statusText}` });
      }
    } catch (e: any) {
      setTokenStatus({ ok: false, message: `Connection failed: ${e.message || 'Network error'}` });
    } finally {
      setTestingToken(false);
    }
  };

  const handleSaveGithubSettings = () => {
    try {
      const raw = localStorage.getItem('tg_calendar_sync_config_v2');
      const existing = raw ? JSON.parse(raw) : {};
      const userClean = githubUsername.trim().replace(/^@/, '') || 'dara-tech';
      const updated = {
        ...existing,
        githubUsername: userClean,
        githubRepo: `${userClean}/tg`,
        githubToken: githubToken.trim(),
        erpApiUrl: erpApiUrl.trim(),
      };
      localStorage.setItem('tg_calendar_sync_config_v2', JSON.stringify(updated));
      toast('GitHub & ERP configuration saved', 'success');
      setPanel(null);
    } catch {
      toast('Failed to save settings', 'error');
    }
  };

  const safeTheme = BG_THEMES[ui.theme] ? ui.theme : 'black';
  const safeAccent = ACCENT_COLORS[ui.accent] ? ui.accent : 'purple';
  const safeNavStyle = NAV_STYLES[ui.navStyle] ? ui.navStyle : 'minimal';
  const safeBubbleStyle = BUBBLE_STYLES[ui.bubbleStyle] ? ui.bubbleStyle : 'modern';

  const enabledAppCount = TOOLS_APPS.length - disabledApps.length;
  const activeKeyCount = ui.geminiKeys.filter((k) => k.enabled).length;

  const openAppearance = () => {
    setSettingsQuery('');
    setThemeExpanded(true);
  };

  useEffect(() => {
    if (!themeExpanded) return;
    const t = setTimeout(() => {
      themeCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
    return () => clearTimeout(t);
  }, [themeExpanded]);

  const quickSettings = [
    { id: 'notifications', label: 'Notifications', desc: ui.notifySound ? 'Sounds on' : 'Muted', Icon: Bell, bg: 'bg-amber-500', active: false, onClick: () => setPanel('notifications') },
    { id: 'privacy', label: 'Privacy & Security', desc: ui.lastSeenPrivacy, Icon: Shield, bg: 'bg-emerald-500', active: false, onClick: () => setPanel('privacy') },
    { id: 'storage', label: 'Data & Storage', desc: ui.autoDownloadPhotos ? 'Auto-download' : 'Manual', Icon: Database, bg: 'bg-cyan-500', active: false, onClick: () => setPanel('storage') },
    { id: 'appearance', label: 'Appearance', desc: safeTheme === 'emerald' || safeTheme === 'random' ? BG_THEMES[safeTheme].name : ACCENT_COLORS[safeAccent].name, Icon: Palette, bg: 'bg-blue-500', active: themeExpanded, onClick: openAppearance },
    { id: 'aiCall', label: 'AI Voice Calling', desc: AI_PERSONAS[ui.aiPersona as AIPersona]?.name || 'Telegram AI', Icon: PhoneCall, bg: 'bg-violet-500', active: false, onClick: () => setPanel('aiCall') },
    { id: 'api-hub', label: 'API Hub', desc: ui.geminiKeys.length > 0 ? `${activeKeyCount}/${ui.geminiKeys.length} active` : 'Not configured', Icon: Key, bg: 'bg-indigo-600', active: false, onClick: () => setPanel('api-hub') },
  ];

  const moreSettings = [
    { id: 'language', label: 'Language', desc: ui.language, Icon: Globe, bg: 'bg-indigo-500', active: false, onClick: () => setPanel('language') },
    { id: 'khmerFont', label: 'Khmer Font', desc: KHMER_FONTS[safeKhmerFont].name, Icon: Type, bg: 'bg-violet-500', active: false, onClick: () => setPanel('khmerFont') },
    { id: 'apps', label: 'App Management', desc: `${enabledAppCount}/${TOOLS_APPS.length} active`, Icon: LayoutGrid, bg: 'bg-blue-500', active: false, onClick: () => setPanel('apps') },
    { id: 'help', label: 'Help & FAQ', desc: '', Icon: HelpCircle, bg: 'bg-slate-500', active: false, onClick: () => setPanel('help') },
    { id: 'account', label: 'Account details', desc: username ? `@${username.replace(/^@/, '')}` : (phone || 'Open profile'), Icon: User, bg: 'bg-sky-500', active: false, onClick: () => router.push('/profile/me') },
    { id: 'wallpaper', label: 'Chat Wallpaper', desc: ui.chatWallpaper === 'custom' ? 'Custom Image' : (CHAT_WALLPAPERS[ui.chatWallpaper]?.name ?? 'Theme Default'), Icon: ImageIcon, bg: 'bg-pink-500', active: false, onClick: () => setPanel('wallpaper') },
    { id: 'github', label: 'GitHub & ERP', desc: githubToken ? 'Connected' : (githubUsername ? `@${githubUsername.replace(/^@/, '')}` : 'Configure'), Icon: Key, bg: 'bg-purple-600', active: false, onClick: () => setPanel('github') },
    { id: 'cloudflare', label: 'Cloudflare AI', desc: ui.cfAccountId ? 'Configured' : 'Not configured', Icon: Bot, bg: 'bg-sky-600', active: false, onClick: () => setPanel('cloudflare') },
  ];

  const allSettings = [...quickSettings, ...moreSettings];
  const searchQuery = settingsQuery.trim().toLowerCase();
  const searchResults = searchQuery
    ? allSettings.filter((item) => `${item.label} ${item.desc}`.toLowerCase().includes(searchQuery))
    : [];

  const appearanceCard = (
        <div
          ref={themeCardRef}
          className={`${(themeExpanded || isWide) && (!searchQuery || isWide) ? '' : 'hidden'} bg-tg-bg-secondary border border-tg-border/20  rounded-2xl p-4 space-y-4`}
        >
          <button
            type="button"
            onClick={() => setThemeExpanded((v) => !v)}
            className="w-full flex items-center justify-between text-left focus:outline-none xl:hidden"
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-tg-blue/20 text-tg-blue flex items-center justify-center">
                <Palette className="w-4 h-4" />
              </div>
              <div>
                <p className="text-tg-text text-sm font-semibold">Theme &amp; Appearance</p>
                <p className="text-tg-blue text-xs">
                  {safeTheme === 'random' ? 'Auto colors' : ACCENT_COLORS[safeAccent].name} · {BG_THEMES[safeTheme].name}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400 text-[11px] font-semibold">
                Active
              </span>
              <ChevronRight
                className={`w-4 h-4 text-tg-text-hint transition-transform duration-200 ${
                  (themeExpanded || isWide) ? 'rotate-90' : ''
                }`}
              />
            </div>
          </button>

          {(themeExpanded || isWide) && (
            <>
          <div className="hidden xl:block">
            <p className="text-tg-text text-sm font-semibold">Accent Color</p>
            <p className="text-tg-text-hint text-xs">
              {safeTheme === 'random'
                ? 'Auto — the Random theme generates its own accent'
                : `${ACCENT_COLORS[safeAccent].name} · ${BG_THEMES[safeTheme].name}`}
            </p>
          </div>

          <div className="grid grid-cols-6 gap-2">
            {(Object.keys(ACCENT_COLORS) as AccentId[]).map((id) => {
              const active = safeAccent === id;
              return (
                <button
                  key={id}
                  onClick={() => {
                    ui.setAccent(id);
                    // Harmonize bubble color with newly selected accent to prevent desync
                    ui.setBubbleColor(null);
                  }}
                  className="flex flex-col items-center gap-1 focus:outline-none"
                >
                  <div
                    className={`w-10 h-10 rounded-full p-[2px] flex items-center justify-center transition-all ${
                      active ? 'border-2 border-tg-blue scale-105 ' : 'border border-transparent'
                    }`}
                  >
                    <div
                      className="w-full h-full rounded-full overflow-hidden flex items-center justify-center relative "
                      style={{ backgroundColor: ACCENT_COLORS[id].primary }}
                    >
                      {active && (
                        <div className="w-4 h-4 rounded-full bg-white/30 backdrop-blur-sm text-white flex items-center justify-center ">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </div>
                      )}
                    </div>
                  </div>
                  <span className={`text-[10px] ${active ? 'text-tg-blue font-semibold' : 'text-tg-text-hint'}`}>
                    {ACCENT_COLORS[id].short}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="pt-3 border-t border-tg-border/20 space-y-2.5">
            <div>
              <p className="text-tg-text text-sm font-semibold">Background Theme</p>
              <p className="text-tg-text-hint text-xs">{BG_THEMES[safeTheme].name} · {BG_THEMES[safeTheme].subtitle}</p>
            </div>
            <div className="grid grid-cols-4 gap-2.5">
              {(Object.keys(BG_THEMES) as BgThemeId[]).map((id) => {
                const active = safeTheme === id;
                const t = BG_THEMES[id];
                const preview = id === 'random' ? randomThemePreview(ui.randomSeed) : t.preview;
                return (
                  <button
                    key={id}
                    onClick={() => {
                      if (id === 'random' && active) ui.shuffleRandomTheme();
                      else ui.setTheme(id);
                    }}
                    className="flex flex-col items-center gap-1.5 focus:outline-none"
                  >
                    <div
                      style={{ borderRadius: '9999px' }}
                      className={`w-10 h-10 rounded-full p-[2px] flex items-center justify-center transition-all ${
                        active
                          ? 'border-2 border-tg-blue scale-105 '
                          : 'border border-tg-border/30 hover:border-tg-border/60'
                      }`}
                    >
                      <div
                        className="w-full h-full rounded-full flex items-center justify-center relative"
                        style={{ background: preview, borderRadius: '9999px' }}
                      >
                        {active && (
                          <div className="w-4 h-4 rounded-full bg-tg-blue text-white flex items-center justify-center ">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </div>
                        )}
                      </div>
                    </div>
                    <span className={`text-[10px] ${active ? 'text-tg-blue font-semibold' : 'text-tg-text-hint'}`}>
                      {t.short}
                    </span>
                  </button>
                );
              })}
            </div>
            {safeTheme === 'random' && (
              <button
                type="button"
                onClick={() => ui.shuffleRandomTheme()}
                className="w-full h-9 rounded-full bg-tg-blue/15 border border-tg-blue/25 text-tg-blue text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform"
              >
                <Shuffle className="w-3.5 h-3.5" />
                Shuffle colors
              </button>
            )}
          </div>

          <div className="pt-3 border-t border-tg-border/20 space-y-2.5">
            <div>
              <p className="text-tg-text text-sm font-semibold">Navigation Bar Style</p>
              <p className="text-tg-text-hint text-xs">
                {NAV_STYLES[safeNavStyle].name} · {NAV_STYLES[safeNavStyle].desc}
              </p>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {(Object.keys(NAV_STYLES) as NavStyleId[]).map((id) => {
                const active = safeNavStyle === id;
                const s = NAV_STYLES[id];
                return (
                  <button
                    key={id}
                    onClick={() => ui.setNavStyle(id)}
                    className="flex flex-col items-center gap-1.5 focus:outline-none"
                  >
                    <div
                      className={`w-full h-10 rounded-xl bg-tg-bg-tertiary flex items-end justify-center p-1.5 transition-all ${
                        active
                          ? 'border-2 border-tg-blue '
                          : 'border border-tg-border/30 hover:border-tg-border/60'
                      }`}
                    >
                      {id === 'pill' && (
                        <div className="w-full h-3.5 rounded-full bg-tg-bg-secondary border border-tg-border/30 flex items-center justify-around px-1">
                          <span className="w-2.5 h-1.5 rounded-full bg-tg-blue" />
                          <span className="w-1.5 h-1 rounded-full bg-tg-text-hint/50" />
                          <span className="w-1.5 h-1 rounded-full bg-tg-text-hint/50" />
                        </div>
                      )}
                      {id === 'classic' && (
                        <div className="w-full h-3 border-t border-tg-border/30 bg-tg-bg-secondary flex items-center justify-around px-1">
                          <span className="w-2 h-1.5 rounded-sm bg-tg-blue" />
                          <span className="w-1.5 h-1 rounded-sm bg-tg-text-hint/50" />
                          <span className="w-1.5 h-1 rounded-sm bg-tg-text-hint/50" />
                        </div>
                      )}
                      {id === 'card' && (
                        <div className="w-full h-3.5 rounded-md bg-tg-bg-secondary border border-tg-border/30 flex items-center justify-around px-0.5">
                          <span className="w-3 h-2 rounded-sm bg-tg-blue" />
                          <span className="w-1.5 h-1 rounded-sm bg-tg-text-hint/50" />
                          <span className="w-1.5 h-1 rounded-sm bg-tg-text-hint/50" />
                        </div>
                      )}
                      {id === 'dock' && (
                        <div className="w-full h-3.5 rounded-full bg-tg-bg-secondary border border-tg-border/30 flex items-center justify-around px-0.5">
                          <span className="w-3 h-2 rounded-full bg-tg-blue" />
                          <span className="w-1 h-1 rounded-full bg-tg-text-hint/50" />
                          <span className="w-1 h-1 rounded-full bg-tg-text-hint/50" />
                        </div>
                      )}
                      {id === 'minimal' && (
                        <div className="w-full h-3.5 rounded-t-none rounded-b-md border border-tg-border/30 bg-tg-bg-secondary flex items-center justify-around px-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#ff3b30]" />
                          <span className="w-1 h-1 rounded-full bg-tg-text-hint/40" />
                          <span className="w-1 h-1 rounded-full bg-tg-text-hint/40" />
                        </div>
                      )}
                    </div>
                    <span className={`text-[10px] ${active ? 'text-tg-blue font-semibold' : 'text-tg-text-hint'}`}>
                      {s.short}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* CHAT BUBBLE CUSTOMIZATION */}
          <div className="pt-3 border-t border-tg-border/20 space-y-3">
            <div>
              <p className="text-tg-text text-sm font-semibold">Chat Bubble Style</p>
              <p className="text-tg-text-hint text-xs">
                {BUBBLE_STYLES[safeBubbleStyle].name} · {BUBBLE_STYLES[safeBubbleStyle].desc}
              </p>
            </div>

            {/* Interactive Live Chat Bubble Simulator */}
            <div className="p-3 rounded-2xl bg-tg-bg-tertiary/80 border border-tg-border/30 space-y-2">
              <Bubble align="start" variant="secondary" hasTail={true}>
                <BubbleContent className="px-3 py-1.5 text-xs">
                  <p>How does this custom bubble look?</p>
                  <span className="text-[9px] text-tg-text-hint block text-right mt-0.5">10:42</span>
                </BubbleContent>
              </Bubble>

              <Bubble align="end" variant="default" hasTail={true}>
                <BubbleContent className="px-3 py-1.5 text-xs">
                  <p>Super clean and sleek! ✨</p>
                  <span className="text-[9px] text-white/70 block text-right mt-0.5">10:43 ✓✓</span>
                </BubbleContent>
              </Bubble>
            </div>

            {/* Bubble Shape Selector */}
            <div className="grid grid-cols-5 gap-1.5">
              {(Object.keys(BUBBLE_STYLES) as BubbleStyleId[]).map((id) => {
                const active = safeBubbleStyle === id;
                const b = BUBBLE_STYLES[id];
                return (
                  <button
                    key={id}
                    onClick={() => ui.setBubbleStyle(id)}
                    className="flex flex-col items-center gap-1.5 focus:outline-none"
                  >
                    <div
                      className={`w-full h-11 rounded-xl bg-tg-bg-tertiary flex items-center justify-center p-1 transition-all ${
                        active
                          ? 'border-2 border-tg-blue  bg-tg-blue/5'
                          : 'border border-tg-border/30 hover:border-tg-border/60'
                      }`}
                    >
                      <div
                        className={`w-7 h-5 ${b.previewRadius} ${
                          active ? 'bg-tg-blue' : 'bg-tg-text-secondary/40'
                        }`}
                      />
                    </div>
                    <span className={`text-[10px] ${active ? 'text-tg-blue font-semibold' : 'text-tg-text-hint'}`}>
                      {b.short}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t border-tg-border/20">
              <div className="flex items-center justify-between mb-1.5">
                <p className="text-tg-text text-sm font-semibold">Text Size</p>
                <span className="text-tg-blue text-xs font-bold">{ui.fontSize}px</span>
              </div>
              <input
                type="range"
                min={12}
                max={18}
                value={ui.fontSize}
                onChange={(e) => ui.setFontSize(Number(e.target.value))}
                aria-label="Text size"
                className="w-full accent-tg-blue"
              />
            </div>

          </div>
            </>
          )}
        </div>
  );

  return (
    <div className="flex flex-col h-full bg-tg-bg-tertiary xl:flex-row xl:bg-tg-bg">
      <div className="contents xl:flex xl:h-full xl:w-[320px] xl:shrink-0 xl:flex-col xl:overflow-hidden xl:border-r xl:border-tg-border/25 xl:bg-tg-bg-secondary/40">
      {/* Header matching Screenshot 8 */}
      <div className="flex items-center justify-between px-4 pt-3 pb-3 safe-top bg-tg-bg-tertiary xl:hidden">
        <h1 className="text-tg-text text-[30px] font-bold tracking-tight">Profile</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={() => router.push('/qr-scan')}
            className="w-9 h-9 rounded-full bg-tg-bg-secondary border border-tg-border/40 flex items-center justify-center text-tg-text-secondary active:scale-95"
            aria-label="Scan QR"
          >
            <QrCode className="w-4 h-4" />
          </button>
          <button
            onClick={() => setEditOpen(true)}
            className="w-9 h-9 rounded-full bg-tg-bg-secondary border border-tg-border/40 flex items-center justify-center text-tg-text-secondary active:scale-95"
            aria-label="Edit profile"
          >
            <Pencil className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Desktop settings list */}
      <div className="hidden xl:flex xl:h-full xl:min-h-0 xl:flex-col">
        <div className="shrink-0 px-4 pb-3 pt-5">
          <h1 className="text-[22px] font-extrabold tracking-[-0.02em] text-tg-text">Settings</h1>
          <p className="mt-0.5 text-[12px] font-medium text-tg-text-secondary">Profile, appearance &amp; preferences</p>
        </div>
        <div className="shrink-0 px-3 pb-3">
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="flex w-full items-center gap-3 rounded-[14px] border border-tg-border/30 bg-tg-surface px-3 py-2.5 text-left transition-colors hover:border-tg-border/60"
          >
            <Avatar
              letters={name.slice(0, 2).toUpperCase()}
              color={avatarColor}
              size="md"
              peerType="user"
              peerId={profileId || userId || undefined}
              accessHash={profileAccessHash}
              hasPhoto={hasPhoto}
              photoId={photoId}
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-bold text-tg-text">{name}</span>
              <span className="mt-0.5 block truncate text-[11.5px] text-tg-text-secondary">
                {[username ? `@${username.replace(/^@/, '')}` : '', phone].filter(Boolean).join(' · ') || 'Edit profile'}
              </span>
            </span>
            <Pencil className="h-3.5 w-3.5 shrink-0 text-tg-text-hint" />
          </button>
        </div>
        <div className="shrink-0 px-3 pb-3">
          <div className="flex items-center gap-2 rounded-[12px] border border-tg-border/30 bg-tg-bg-secondary px-3 py-2 transition-colors focus-within:border-tg-blue/50">
            <Search className="h-3.5 w-3.5 shrink-0 text-tg-text-hint" />
            <input
              value={settingsQuery}
              onChange={(e) => setSettingsQuery(e.target.value)}
              placeholder="Search settings"
              className="min-w-0 flex-1 bg-transparent text-[12.5px] text-tg-text placeholder:text-tg-text-hint/70 focus:outline-none"
            />
            {settingsQuery && (
              <button
                type="button"
                onClick={() => setSettingsQuery('')}
                aria-label="Clear search"
                className="text-tg-text-hint transition-colors hover:text-tg-text"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto scrollbar-hide px-2.5 pb-2">
          <div className="space-y-0.5">
            {(searchQuery ? searchResults : allSettings).map((item) => {
              const isAppearance = item.id === 'appearance';
              const active = isAppearance ? panel === 'appearance' : panel === item.id;
              const onClick = isAppearance ? () => setPanel('appearance') : item.onClick;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={onClick}
                  className={`flex w-full items-center gap-2.5 rounded-[12px] px-2.5 py-2 text-left transition-colors ${
                    active ? 'bg-tg-surface text-tg-text' : 'text-tg-text-secondary hover:bg-tg-surface/60'
                  }`}
                >
                  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-[10px] ${item.bg}`}>
                    <item.Icon className="h-4 w-4 text-white" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-[13px] font-semibold ${active ? 'text-tg-text' : ''}`}>
                      {item.label}
                    </span>
                    {item.desc && (
                      <span className="mt-px block truncate text-[11px] text-tg-text-hint">{item.desc}</span>
                    )}
                  </span>
                  {active && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-tg-blue" />}
                </button>
              );
            })}
            {searchQuery && searchResults.length === 0 && (
              <p className="px-3 py-6 text-center text-[12.5px] text-tg-text-hint">No settings found</p>
            )}
          </div>
        </div>
        <div className="shrink-0 px-3 pb-3 pt-1">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full rounded-[12px] py-2.5 text-center text-[12.5px] font-semibold text-red-500/90 transition-colors hover:bg-red-500/10"
          >
            Log out
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-hide px-4 space-y-4 pb-4 xl:hidden">
        {/* Profile Hero Card */}
        <div className="bg-tg-bg-secondary border border-tg-border/35  rounded-2xl p-4">
          <button
            onClick={() => setEditOpen(true)}
            className="w-full flex items-center gap-3.5 text-left active:opacity-80 transition-opacity"
          >
            <Avatar
              letters={name.slice(0, 2).toUpperCase()}
              color={avatarColor}
              size="lg"
              peerType="user"
              peerId={profileId || userId || undefined}
              accessHash={profileAccessHash}
              hasPhoto={hasPhoto}
              photoId={photoId}
            />
            <div className="flex-1 min-w-0">
              <p className="text-tg-text text-base font-bold truncate">{name}</p>
              <p className="text-tg-text-secondary text-xs truncate">
                {[username ? `@${username.replace(/^@/, '')}` : '', phone].filter(Boolean).join(' · ') || 'Tap to edit profile'}
              </p>
              {bio && <p className="text-tg-text-hint text-xs truncate mt-0.5">{bio}</p>}
            </div>
            <span className="text-tg-blue text-xs font-semibold shrink-0">Edit</span>
          </button>

          <div className="mt-3.5 pt-3 border-t border-tg-border/25 grid grid-cols-3">
            <button type="button" onClick={() => setPanel('streak')} className="flex flex-col items-center gap-0.5 active:opacity-70 transition-opacity">
              <span className="text-[17px] font-bold text-tg-text tabular-nums leading-tight">{retentionDays}d</span>
              <span className="text-[11px] text-tg-text-hint">streak</span>
            </button>
            <button type="button" onClick={() => setPanel('apps')} className="flex flex-col items-center gap-0.5 border-x border-tg-border/25 active:opacity-70 transition-opacity">
              <span className="text-[17px] font-bold text-tg-text tabular-nums leading-tight">{enabledAppCount}</span>
              <span className="text-[11px] text-tg-text-hint">apps</span>
            </button>
            <button type="button" onClick={() => setPanel('api-hub')} className="flex flex-col items-center gap-0.5 active:opacity-70 transition-opacity">
              <span className="text-[17px] font-bold text-tg-text tabular-nums leading-tight">{ui.geminiKeys.length}</span>
              <span className="text-[11px] text-tg-text-hint">keys</span>
            </button>
          </div>
        </div>

        {/* Search settings */}
        <div className="flex items-center gap-2.5 rounded-2xl border border-tg-border/25 bg-tg-bg-secondary px-3.5 py-2.5 focus-within:border-tg-blue/50 transition-colors">
          <Search className="w-4 h-4 text-tg-text-hint shrink-0" />
          <input
            value={settingsQuery}
            onChange={(e) => setSettingsQuery(e.target.value)}
            placeholder="Search settings"
            className="flex-1 min-w-0 bg-transparent text-sm text-tg-text placeholder:text-tg-text-hint/70 focus:outline-none"
          />
          {settingsQuery && (
            <button type="button" onClick={() => setSettingsQuery('')} aria-label="Clear search" className="text-tg-text-hint active:opacity-70">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {!searchQuery && (
          <div className="grid grid-cols-2 gap-2.5">
            {quickSettings.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className={`relative flex flex-col items-start gap-2 rounded-2xl border p-3 text-left transition-colors active:scale-[0.99] ${
                  item.active
                    ? 'border-tg-blue/60 bg-tg-blue/[0.07]'
                    : 'border-tg-border/25 bg-tg-bg-secondary'
                }`}
              >
                <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${item.bg}`}>
                  <item.Icon className="w-4 h-4 text-white" />
                </span>
                <span className="min-w-0 w-full pr-4">
                  <span className={`block text-[13px] font-semibold truncate ${item.active ? 'text-tg-blue' : 'text-tg-text'}`}>
                    {item.label}
                  </span>
                  <span className="block text-[11px] text-tg-text-hint truncate mt-0.5">{item.desc}</span>
                </span>
                <ChevronRight
                  className={`absolute top-3.5 right-2.5 w-3.5 h-3.5 ${
                    item.active ? 'text-tg-blue/70' : 'text-tg-text-hint/50'
                  }`}
                />
              </button>
            ))}
          </div>
        )}

        {appearanceCard}

        {/* MORE / Search results */}
        {searchQuery ? (
          <div>
            <p className="text-tg-text-hint text-[13px] font-normal uppercase px-4 mb-2 tracking-tight">Results</p>
            <div className="bg-tg-bg-secondary border border-tg-border/25  rounded-2xl overflow-hidden">
              {searchResults.length === 0 ? (
                <p className="px-4 py-6 text-center text-sm text-tg-text-hint">No settings found</p>
              ) : (
                searchResults.map((item, idx, arr) => (
                  <div key={item.id}>
                    <button
                      type="button"
                      onClick={item.onClick}
                      className="w-full flex items-center gap-3 px-4 py-3 active:bg-tg-surface text-left transition-colors"
                    >
                      <span className={`w-8 h-8 rounded-full ${item.bg} flex items-center justify-center shrink-0`}>
                        <item.Icon className="w-4 h-4 text-white" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-tg-text text-sm font-medium truncate">{item.label}</span>
                        {item.desc && (
                          <span className="block text-tg-text-hint text-[11px] truncate mt-0.5">{item.desc}</span>
                        )}
                      </span>
                      <ChevronRight className="w-4 h-4 text-tg-text-hint/60 shrink-0" />
                    </button>
                    {idx < arr.length - 1 && <div className="ml-14 border-b border-tg-border/20" />}
                  </div>
                ))
              )}
            </div>
          </div>
        ) : (
          <div>
            <p className="text-tg-text-hint text-[13px] font-normal uppercase px-4 mb-2 tracking-tight">More</p>
            <div className="bg-tg-bg-secondary border border-tg-border/25  rounded-2xl overflow-hidden">
              {moreSettings.map((item, idx, arr) => (
                <div key={item.id}>
                  <button
                    type="button"
                    onClick={item.onClick}
                    className="w-full flex items-center gap-3 px-4 py-3 active:bg-tg-surface text-left transition-colors"
                  >
                    <span className={`w-8 h-8 rounded-full ${item.bg} flex items-center justify-center shrink-0`}>
                      <item.Icon className="w-4 h-4 text-white" />
                    </span>
                    <span className="text-tg-text text-[15px] font-medium flex-1 truncate">{item.label}</span>
                    {item.desc && (
                      <span className="text-tg-text-hint text-xs truncate max-w-[45%] mr-1">{item.desc}</span>
                    )}
                    <ChevronRight className="w-4 h-4 text-tg-text-hint/60 shrink-0" />
                  </button>
                  {idx < arr.length - 1 && <div className="ml-14 border-b border-tg-border/20" />}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Logout */}
        <button
          type="button"
          onClick={handleLogout}
          className="w-full py-3 text-center text-sm font-semibold text-red-500/90 active:opacity-70 transition-opacity"
        >
          Log out
        </button>
      </div>
      </div>

      {/* Edit Profile */}
      <BottomSheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit Profile"
        description="Update your photo, name and bio"
        maxWidth="sm:max-w-md"
      >
        <div className="p-5 space-y-4">
          {/* Avatar / Photo preview */}
          <div className="flex flex-col items-center justify-center gap-2 pt-1 pb-1">
            <div className="relative group">
              <Avatar
                letters={name.trim().slice(0, 2).toUpperCase() || 'ME'}
                size="xl"
                className=" border-2 border-tg-border"
              />
              <label
                className="absolute -bottom-1 -right-1 p-2 rounded-full bg-tg-blue text-white  cursor-pointer hover:bg-tg-blue-dark active:scale-95 transition-all"
                title="Change Photo"
              >
                <Camera className="w-4 h-4" />
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      toast('Profile photo selected', 'info');
                    }
                  }}
                />
              </label>
            </div>
            <span className="text-xs text-tg-text-secondary font-medium">Change Profile Photo</span>
          </div>

          {/* Form fields */}
          <div className="space-y-3">
            <div>
              <Input
                label="Display Name"
                placeholder="Enter your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={64}
              />
              <p className="text-[11px] text-tg-text-hint mt-1 px-1">
                This name will be displayed in your chats and contacts.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-tg-text-secondary text-sm">Bio</label>
                <span className="text-[11px] text-tg-text-hint">{bio.length}/70</span>
              </div>
              <textarea
                value={bio}
                onChange={(e) => setBio(e.target.value.slice(0, 70))}
                rows={3}
                placeholder="A few words about yourself..."
                className="w-full bg-tg-surface border border-tg-border rounded-xl px-4 py-2.5 text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-tg-blue transition-colors text-sm resize-none"
              />
              <p className="text-[11px] text-tg-text-hint mt-1 px-1">
                Any details such as age, occupation or city. Example: 23 y.o. designer from San Francisco.
              </p>
            </div>

            {/* Read-only account info */}
            {(username || phone) && (
              <div className="bg-tg-surface/60 border border-tg-border/60 rounded-xl p-3 space-y-1.5 text-xs">
                {username && (
                  <div className="flex items-center justify-between text-tg-text-secondary">
                    <span>Username</span>
                    <span className="text-tg-text font-medium">{username.startsWith('@') ? username : `@${username}`}</span>
                  </div>
                )}
                {phone && (
                  <div className="flex items-center justify-between text-tg-text-secondary">
                    <span>Phone</span>
                    <span className="text-tg-text font-medium">{phone}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2.5 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setEditOpen(false)}
              className="flex-1"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              onClick={handleSaveProfile}
              loading={savingProfile}
              className="flex-1"
            >
              Save Changes
            </Button>
          </div>
        </div>
      </BottomSheet>

      {/* Live Preview Appearance Sheet (Screenshot 6) */}
      <BottomSheet open={panel === 'appearance'}
        desktopPane onClose={() => setPanel(null)} title="Theme & Appearance" maxWidth="sm:max-w-md">
        <div className="hidden max-w-[820px] p-4 pt-3 xl:block xl:p-6 xl:pt-2">{appearanceCard}</div>
        <div className="p-5 space-y-4 xl:hidden">
          <div className="bg-tg-bg-tertiary border border-tg-border rounded-2xl p-3 space-y-2">
            <div className="flex justify-start">
              <div className="bg-tg-bg-secondary border border-tg-border rounded-2xl rounded-bl-[4px] px-3 py-2 text-xs text-tg-text">
                How do you like this format?
              </div>
            </div>
            <div className="flex justify-end">
              <div
                style={ui.bubbleColor ? { background: ui.bubbleColor } : undefined}
                className={`${ui.bubbleColor ? '' : 'chat-go-gradient'} rounded-2xl rounded-br-[4px] px-3 py-2 text-xs text-white flex items-center gap-1`}
              >
                <span>Noted</span>
                <span className="text-[10px] text-white/75">11:39</span>
                <TelegramTicks variant="double" className="w-3.5 h-2.5 text-sky-300 shrink-0" />
              </div>
            </div>
          </div>

          <div>
            <div className="flex justify-between mb-1">
              <p className="text-tg-text-secondary text-xs font-semibold uppercase tracking-wider">Text Size</p>
              <span className="text-tg-blue text-xs font-bold">{ui.fontSize}px</span>
            </div>
            <input
              type="range"
              min={12}
              max={18}
              value={ui.fontSize}
              onChange={(e) => ui.setFontSize(Number(e.target.value))}
              className="w-full accent-tg-blue"
            />
          </div>

          <Button onClick={() => setPanel(null)}>Done</Button>
        </div>
      </BottomSheet>

      {/* Notifications Panel */}
      <BottomSheet open={panel === 'notifications'}
        desktopPane onClose={() => setPanel(null)} title="Notifications & Sounds" maxWidth="sm:max-w-md">
        <div className="p-5 space-y-3">
          {[
            { key: 'notifySound' as const, label: 'In-App Sounds', val: ui.notifySound },
            { key: 'notifyVibration' as const, label: 'Vibration', val: ui.notifyVibration },
            { key: 'notifyPreview' as const, label: 'Message Preview', val: ui.notifyPreview },
          ].map((row) => (
            <div key={row.key} className="flex items-center justify-between py-2 border-b border-tg-border last:border-0">
              <span className="text-tg-text text-sm">{row.label}</span>
              <Toggle checked={row.val} onChange={(v) => ui.setNotify(row.key, v)} />
            </div>
          ))}

          <div className="flex items-center justify-between py-2.5 border-t border-tg-border/50">
            <div>
              <span className="text-tg-text text-sm font-medium">Voice Notification (TTS)</span>
              <p className="text-[11px] text-tg-text-secondary">Smart & dynamic voice alerts for incoming messages</p>
            </div>
            <Toggle
              checked={ui.voiceNotifications ?? true}
              onChange={(v) => ui.setVoiceNotifications(v)}
            />
          </div>

          {(ui.voiceNotifications ?? true) && (
            <div className="space-y-3.5 pt-2 border-t border-tg-border/30">
              {/* Voice Alert Persona / Style */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-tg-text-secondary flex items-center justify-between">
                  <span>Voice Personality & Style</span>
                  <span className="text-[10px] text-tg-blue font-medium">Smart & Fun</span>
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    {
                      id: 'slang' as VoiceAlertPersona,
                      title: 'Khmer Slang / Fun',
                      desc: 'ចុម! ឆាតមកប្រូ! ឆ្លើយគេលឿនទៅ!',
                    },
                    {
                      id: 'assistant' as VoiceAlertPersona,
                      title: 'Smart Assistant',
                      desc: 'សារថ្មីពី... / សារបន្ទាន់',
                    },
                    {
                      id: 'cute' as VoiceAlertPersona,
                      title: 'Sweet & Cute',
                      desc: 'បងអើយ! ឆាតមករកបងហើយ!',
                    },
                    {
                      id: 'minimal' as VoiceAlertPersona,
                      title: 'Concise / Minimal',
                      desc: 'សារពី... (ខ្លី & រហ័ស)',
                    },
                  ].map((p) => {
                    const active = (ui.voiceAlertPersona || 'slang') === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          ui.setVoiceAlertPersona(p.id);
                          const sample = generateDynamicVoiceAlert({
                            chatTitle: 'ចរិយា',
                            persona: p.id,
                          });
                          speakText(sample);
                        }}
                        className={`p-2.5 rounded-xl border text-left transition-all relative ${
                          active
                            ? 'border-tg-blue bg-tg-blue/10 '
                            : 'border-tg-border/60 hover:border-tg-border bg-tg-bg/50'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 mb-1">
                          <span className={`text-xs font-semibold truncate ${active ? 'text-tg-blue' : 'text-tg-text'}`}>
                            {p.title}
                          </span>
                        </div>
                        <p className="text-[10px] text-tg-text-secondary line-clamp-1">{p.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Speak Message Content Toggle */}
              <div className="flex items-center justify-between py-1 px-1 bg-tg-surface/60 border border-tg-border/30 rounded-xl">
                <div className="pl-2">
                  <span className="text-xs font-medium text-tg-text block">Speak Short Message Content</span>
                  <p className="text-[10.5px] text-tg-text-secondary">Announces what they said (turn off for privacy)</p>
                </div>
                <Toggle
                  checked={ui.voiceReadContent ?? true}
                  onChange={(v) => ui.setVoiceReadContent(v)}
                />
              </div>

              {/* Voice Model / Engine */}
              <div className="space-y-1.5 pt-1">
                <label className="text-xs font-semibold text-tg-text-secondary">Voice Engine / Model</label>
                <div className="space-y-1.5">
                  {[
                    {
                      id: 'edge-piseth' as VoiceModelId,
                      name: 'Microsoft Edge Neural (Piseth)',
                      tag: 'Recommended',
                      desc: 'សម្លេងប្រុសខ្មែរ ធម្មជាតិ ១០០% • ល្បឿនលឿន (~400ms)',
                    },
                    {
                      id: 'gemini-live' as VoiceModelId,
                      name: 'Google Gemini 3.8 Live (Aoede)',
                      tag: 'AI Realtime',
                      desc: 'Gemini Live Bidi Stream • សម្លេង AI Realtime',
                    },
                    {
                      id: 'google-translate' as VoiceModelId,
                      name: 'Google Translate (Khmer)',
                      tag: 'Classic',
                      desc: 'សម្លេងស្រីប្រពៃណី • លឿន • ឥតគិតថ្លៃ',
                    },
                    {
                      id: 'native' as VoiceModelId,
                      name: 'On-Device Native Speech',
                      tag: 'Offline',
                      desc: 'Apple / System Speech Synthesizer • ដំណើរការ Offline',
                    },
                  ].map((vm) => {
                    const isSelected = (ui.voiceModel || 'edge-piseth') === vm.id;
                    return (
                      <button
                        key={vm.id}
                        type="button"
                        onClick={() => ui.setVoiceModel(vm.id)}
                        className={`w-full p-2.5 rounded-xl border text-left transition-all ${
                          isSelected
                            ? 'border-tg-blue bg-tg-blue/10 '
                            : 'border-tg-border/70 hover:border-tg-border bg-tg-bg/50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className={`text-xs font-semibold ${isSelected ? 'text-tg-blue' : 'text-tg-text'}`}>
                            {vm.name}
                          </span>
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                              isSelected
                                ? 'bg-tg-blue text-white'
                                : 'bg-tg-border/60 text-tg-text-secondary'
                            }`}
                          >
                            {vm.tag}
                          </span>
                        </div>
                        <p className="text-[11px] text-tg-text-secondary mt-0.5">{vm.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Dynamic Interactive Test Chips */}
              <div className="pt-1 space-y-1.5">
                <label className="text-[11px] font-semibold text-tg-text-secondary block">
                  Tap to Preview Voice Scenarios:
                </label>
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                  {[
                    { label: 'Chat', fn: () => generateDynamicVoiceAlert({ chatTitle: 'ចរិយា', persona: ui.voiceAlertPersona }) },
                    { label: 'Voice Note', fn: () => generateDynamicVoiceAlert({ chatTitle: 'បូផា', mediaKind: 'voice', persona: ui.voiceAlertPersona }) },
                    { label: 'Money Alert', fn: () => generateDynamicVoiceAlert({ chatTitle: 'ដារ៉ា', messageText: 'បាញ់លុយ 20$ ទៅហើយណាប្រូ!', persona: ui.voiceAlertPersona }) },
                    { label: 'Question', fn: () => generateDynamicVoiceAlert({ chatTitle: 'សុខា', messageText: 'យប់ហ្នឹងទំនេរអត់?', persona: ui.voiceAlertPersona }) },
                    { label: 'Love & Miss', fn: () => generateDynamicVoiceAlert({ chatTitle: 'សំណព្វចិត្ត', messageText: 'នឹកបងណាស់ ❤️', persona: ui.voiceAlertPersona }) },
                  ].map((s) => (
                    <button
                      key={s.label}
                      type="button"
                      onClick={() => {
                        const alertText = s.fn();
                        speakText(alertText);
                      }}
                      className="px-2.5 py-1.5 rounded-full border border-tg-border/70 bg-tg-surface/70 hover:bg-tg-blue/15 hover:border-tg-blue text-tg-text text-[11px] font-medium shrink-0 active:scale-95 transition-all flex items-center gap-1"
                    >
                      <Volume2 className="w-3 h-3 text-tg-blue shrink-0" />
                      <span>{s.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
          <Button onClick={() => setPanel(null)}>Done</Button>
        </div>
      </BottomSheet>

      {/* Privacy Panel */}
      <BottomSheet open={panel === 'privacy'}
        desktopPane onClose={() => setPanel(null)} title="Last Seen & Online" maxWidth="sm:max-w-md">
        <div className="p-5 space-y-2">
          {(['everybody', 'contacts', 'nobody'] as const).map((opt) => (
            <button
              key={opt}
              onClick={() => handlePrivacyChange(opt)}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-xl border ${
                ui.lastSeenPrivacy === opt
                  ? 'border-tg-blue bg-tg-blue/10 text-tg-blue'
                  : 'border-tg-border text-tg-text'
              }`}
            >
              <span className="text-sm font-medium capitalize">{opt === 'everybody' ? 'Everybody' : opt === 'contacts' ? 'My Contacts' : 'Nobody'}</span>
              {ui.lastSeenPrivacy === opt && <span className="text-xs font-bold">Active</span>}
            </button>
          ))}
        </div>
      </BottomSheet>

      {/* Data & Storage Panel */}
      <BottomSheet open={panel === 'storage'}
        desktopPane onClose={() => setPanel(null)} title="Data & Storage" maxWidth="sm:max-w-md">
        <div className="p-5 space-y-3">
          <div className="flex items-center justify-between py-2 border-b border-tg-border">
            <span className="text-tg-text text-sm">Auto-download Photos</span>
            <Toggle checked={ui.autoDownloadPhotos} onChange={(v) => ui.setAutoDownload('autoDownloadPhotos', v)} />
          </div>
          <div className="flex items-center justify-between py-2 border-b border-tg-border">
            <span className="text-tg-text text-sm">Auto-download Videos</span>
            <Toggle checked={ui.autoDownloadVideos} onChange={(v) => ui.setAutoDownload('autoDownloadVideos', v)} />
          </div>

          <div className="pt-2 space-y-2 border-t border-tg-border">
            <p className="text-xs font-semibold text-tg-text-secondary uppercase tracking-wider">
              Backup &amp; Restore
            </p>
            <Button
              disabled={backingUp}
              onClick={async () => {
                setBackingUp(true);
                try {
                  const res = await backupToCloudStorage();
                  if (res.mode === 'cloud') {
                    toast(`Backed up to ${res.driveName} (${res.fileName})`, 'success');
                  } else {
                    toast(`Downloaded backup ${res.fileName}`, 'success');
                  }
                } catch {
                  toast('Backup failed. Please try again.', 'error');
                } finally {
                  setBackingUp(false);
                }
              }}
            >
              <Upload className="w-4 h-4" />
              <span>{backingUp ? 'Backing up...' : 'Backup to Cloud Storage'}</span>
            </Button>

            <label className="w-full py-2.5 px-4 rounded-xl bg-tg-bg-secondary border border-tg-border/40 hover:bg-tg-surface text-tg-text text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-all ">
              <Download className="w-4 h-4 text-tg-blue" />
              <span>Restore from Backup (.json)</span>
              <input
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const count = await restoreFromBackupFile(file);
                    toast(`Restored ${count} data stores. Reloading...`, 'success');
                    setTimeout(() => window.location.reload(), 800);
                  } catch (err: any) {
                    toast(err?.message || 'Invalid backup file', 'error');
                  } finally {
                    e.target.value = '';
                  }
                }}
              />
            </label>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={async () => {
                  const { pushToCloud } = await import('@/services/cloudSync.service');
                  const ok = await pushToCloud(true);
                  toast(ok ? 'Synced to Saved Messages!' : 'Sync failed — check connection', ok ? 'success' : 'info');
                }}
                className="py-2 px-3 rounded-xl bg-tg-blue/10 hover:bg-tg-blue/20 text-tg-blue text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Sync to Cloud</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  const { pullFromCloud } = await import('@/services/cloudSync.service');
                  const res = await pullFromCloud();
                  if (res.restored) {
                    toast('Synced from Saved Messages! Reloading...', 'success');
                    setTimeout(() => window.location.reload(), 800);
                  } else {
                    toast('Already up to date', 'info');
                  }
                }}
                className="py-2 px-3 rounded-xl bg-tg-bg-secondary border border-tg-border/40 hover:bg-tg-surface text-tg-text text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-tg-blue" />
                <span>Pull from Cloud</span>
              </button>
            </div>
          </div>

          <Button variant="danger" onClick={handleClearCache}>
            <Trash2 className="w-4 h-4" />
            <span>Clear Cache</span>
          </Button>
        </div>
      </BottomSheet>

      {/* Chat Wallpaper Panel */}
      <BottomSheet
        open={panel === 'wallpaper'}
        desktopPane
        onClose={() => setPanel(null)}
        title="Chat Wallpaper"
        description="Choose a preset pattern or upload your own photo"
        maxWidth="sm:max-w-md"
      >
        <div className="p-4 space-y-4 max-h-[75vh] overflow-y-auto scrollbar-hide">
          {/* Live Chat Wallpaper Preview */}
          <div className="relative h-36 rounded-2xl overflow-hidden border border-tg-border/35 bg-tg-bg-tertiary p-3 flex flex-col justify-end gap-2">
            <ChatWallpaperLayer
              wallpaper={ui.chatWallpaper}
              customImage={ui.chatWallpaperImage}
              dim={ui.chatWallpaper === 'default' ? 0 : ui.chatWallpaperDim}
              blur={ui.chatWallpaperBlur}
            />
            <div className="relative z-10 flex justify-start">
              <div className="bg-tg-bg-secondary/95 border border-tg-border/35 rounded-2xl rounded-bl-[4px] px-3 py-1.5 text-xs text-tg-text ">
                Look at this wallpaper!
              </div>
            </div>
            <div className="relative z-10 flex justify-end">
              <div
                style={ui.bubbleColor ? { background: ui.bubbleColor } : undefined}
                className={`${ui.bubbleColor ? '' : 'chat-go-gradient'} text-white rounded-2xl rounded-br-[4px] px-3 py-1.5 text-xs  flex items-center gap-1.5`}
              >
                <span>Clean & sharp</span>
                <TelegramTicks variant="double" className="w-3.5 h-3 text-sky-200 shrink-0" />
              </div>
            </div>
          </div>

          {/* Choose Custom Image Button */}
          <label className="w-full py-2.5 px-4 rounded-xl bg-tg-blue/12 text-tg-blue text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99] transition-transform">
            <Upload className="w-4 h-4" />
            <span>Choose Photo from Device</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const img = new Image();
                const objUrl = URL.createObjectURL(file);
                img.onload = () => {
                  const maxSide = 1280;
                  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
                  const canvas = document.createElement('canvas');
                  canvas.width = Math.round(img.width * scale);
                  canvas.height = Math.round(img.height * scale);
                  const ctx = canvas.getContext('2d');
                  if (ctx) {
                    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                    const compressed = canvas.toDataURL('image/jpeg', 0.82);
                    ui.setChatWallpaperImage(compressed);
                    ui.setChatWallpaper('custom');
                    toast('Chat wallpaper updated', 'success');
                  }
                  URL.revokeObjectURL(objUrl);
                };
                img.onerror = () => {
                  URL.revokeObjectURL(objUrl);
                  toast('Could not load image', 'error');
                };
                img.src = objUrl;
              }}
            />
          </label>

          {/* Preset Wallpapers Grid */}
          <div className="grid grid-cols-3 gap-2.5">
            {(Object.keys(CHAT_WALLPAPERS) as Array<Exclude<ChatWallpaperId, 'custom'>>).map((wid) => {
              const w = CHAT_WALLPAPERS[wid];
              const active = ui.chatWallpaper === wid;
              return (
                <button
                  key={wid}
                  onClick={() => ui.setChatWallpaper(wid)}
                  className="flex flex-col items-center gap-1.5"
                >
                  <div
                    className={`w-full h-16 rounded-xl relative overflow-hidden flex items-center justify-center transition-all ${
                      active
                        ? 'border-2 border-tg-blue '
                        : 'border border-tg-border/40 hover:border-tg-border/70'
                    }`}
                    style={{
                      backgroundImage: w.gradient,
                      backgroundSize: wid === 'manga-screentone' ? '14px 14px' : undefined,
                    }}
                  >
                    {!w.gradient && <span className="text-[11px] text-tg-text-hint">Default</span>}
                    {active && (
                      <div className="w-6 h-6 rounded-full bg-tg-blue text-white flex items-center justify-center ">
                        <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                      </div>
                    )}
                  </div>
                  <span className={`text-[11px] truncate w-full text-center ${active ? 'text-tg-blue font-semibold' : 'text-tg-text-hint'}`}>
                    {w.name}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Dim & Blur Controls when wallpaper is active */}
          {ui.chatWallpaper !== 'default' && (
            <div className="bg-tg-surface/70 border border-tg-border/35 rounded-2xl p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-tg-text text-sm font-medium">Blur Background</span>
                <Toggle checked={ui.chatWallpaperBlur} onChange={ui.setChatWallpaperBlur} />
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-tg-text-secondary font-medium">Dimming</span>
                  <span className="text-tg-text-hint tabular-nums">{ui.chatWallpaperDim}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={60}
                  step={5}
                  value={ui.chatWallpaperDim}
                  onChange={(e) => ui.setChatWallpaperDim(Number(e.target.value))}
                  className="w-full accent-tg-blue"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  ui.setChatWallpaper('default');
                  ui.setChatWallpaperImage(null);
                  ui.setChatWallpaperBlur(false);
                  ui.setChatWallpaperDim(20);
                  toast('Reset to default theme background', 'info');
                }}
                className="w-full py-2 rounded-xl text-xs font-semibold text-rose-500 bg-rose-500/10 active:bg-rose-500/20"
              >
                Reset Wallpaper
              </button>
            </div>
          )}
        </div>
      </BottomSheet>

      {/* Khmer Font Panel */}
      <BottomSheet
        open={panel === 'khmerFont'}
        desktopPane
        onClose={() => { setPanel(null); setFontSearch(''); }}
        title="Khmer Font"
        description="English stays modern Google Sans · Khmer uses your selected Google Font"
        maxWidth="sm:max-w-md"
      >
        <div className="p-4 space-y-3">
          <Input
            placeholder="Search 26 Khmer Google Fonts…"
            value={fontSearch}
            onChange={(e) => setFontSearch(e.target.value)}
          />
          <div className="max-h-[55vh] overflow-y-auto scrollbar-hide space-y-2 pr-0.5">
            {(Object.keys(KHMER_FONTS) as KhmerFontId[])
              .filter((fid) => {
                const q = fontSearch.trim().toLowerCase();
                if (!q) return true;
                const f = KHMER_FONTS[fid];
                return f.name.toLowerCase().includes(q) || f.category.toLowerCase().includes(q);
              })
              .map((fid) => {
                const f = KHMER_FONTS[fid];
                const active = safeKhmerFont === fid;
                return (
                  <button
                    key={fid}
                    onClick={() => {
                      ui.setKhmerFont(fid);
                      toast(`Khmer font: ${f.name}`, 'success');
                      setPanel(null);
                      setFontSearch('');
                    }}
                    className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-left transition-colors ${
                      active
                        ? 'border-tg-blue bg-tg-blue/10'
                        : 'border-tg-border bg-tg-bg-secondary active:bg-tg-surface'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className={`text-sm font-semibold ${active ? 'text-tg-blue' : 'text-tg-text'}`}>
                          {f.name}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-tg-surface text-tg-text-hint">
                          {f.category}
                        </span>
                      </div>
                      <p className="text-xs text-tg-text-secondary mt-1 truncate">
                        <span style={{ fontFamily: `"${f.googleFamily}", serif` }}>
                          សួស្តី! ភាសាខ្មែរ
                        </span>
                        <span className="mx-1.5 text-tg-text-hint">·</span>
                        <span className="font-modern">Modern English 123</span>
                      </p>
                    </div>
                    {active && <Check className="w-4 h-4 text-tg-blue shrink-0" />}
                  </button>
                );
              })}
          </div>
        </div>
      </BottomSheet>

      {/* Language Panel */}
      <BottomSheet open={panel === 'language'}
        desktopPane onClose={() => setPanel(null)} title="Language" maxWidth="sm:max-w-md">
        <div className="p-5 space-y-2">
          {LANGUAGES.map((lang) => (
            <button
              key={lang}
              onClick={() => { ui.setLanguage(lang); toast(`Language: ${lang}`, 'success'); setPanel(null); }}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-xl border ${
                ui.language === lang
                  ? 'border-tg-blue bg-tg-blue/10 text-tg-blue'
                  : 'border-tg-border text-tg-text'
              }`}
            >
              <span className="text-sm font-medium">{lang}</span>
              {ui.language === lang && <span className="text-xs font-bold">Active</span>}
            </button>
          ))}
        </div>
      </BottomSheet>

      {/* GitHub & ERP Integration Panel */}
      <BottomSheet
        open={panel === 'github'}
        desktopPane
        onClose={() => setPanel(null)}
        title="GitHub & ERP Authentication"
        maxWidth="sm:max-w-md"
      >
        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          <div className="flex items-start gap-3 p-3.5 rounded-xl bg-purple-500/10 border border-purple-500/20">
            <Key className="w-5 h-5 text-purple-400 shrink-0 mt-0.5" />
            <div className="text-xs text-tg-text-secondary leading-relaxed">
              <span className="font-semibold text-tg-text">Personal Access Token (PAT)</span> enables private repo milestone and issue synchronization with Calendar, plus ERP calendar integration.
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-tg-text uppercase tracking-wider">GitHub Personal Access Token</label>
              <a
                href="https://github.com/settings/tokens/new?scopes=repo&description=Telegram+Web+Calendar+Sync"
                target="_blank"
                rel="noreferrer"
                className="text-[11px] text-tg-blue hover:underline flex items-center gap-1"
              >
                <span>Generate Token</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="relative">
              <input
                type={showToken ? 'text' : 'password'}
                value={githubToken}
                onChange={(e) => {
                  setGithubToken(e.target.value);
                  setTokenStatus(null);
                }}
                placeholder="ghp_xxxx or github_pat_xxxx (Optional)"
                className="w-full bg-tg-bg border border-tg-border rounded-xl px-3.5 py-2.5 text-sm text-tg-text pr-10 focus:outline-none focus:border-tg-blue font-mono"
              />
              <button
                type="button"
                onClick={() => setShowToken(!showToken)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-tg-text-hint hover:text-tg-text"
              >
                {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-[11px] text-tg-text-hint">
              Optional for public repos. Required for private repositories and higher API rate limits.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-tg-text uppercase tracking-wider">GitHub Username</label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-tg-text-hint font-mono font-medium">@</span>
              <input
                type="text"
                value={githubUsername}
                onChange={(e) => {
                  setGithubUsername(e.target.value.replace(/^@/, ''));
                  setTokenStatus(null);
                }}
                placeholder="username (e.g. dara-tech)"
                className="w-full bg-tg-bg border border-tg-border rounded-xl pl-8 pr-3.5 py-2.5 text-sm text-tg-text focus:outline-none focus:border-tg-blue font-mono"
              />
            </div>
            <p className="text-[11px] text-tg-text-hint">
              Synchronizes issues, pull requests, releases, and milestones associated with this GitHub user.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-tg-text uppercase tracking-wider">ERP System API Endpoint (Optional)</label>
            <input
              type="url"
              value={erpApiUrl}
              onChange={(e) => setErpApiUrl(e.target.value)}
              placeholder="https://erp.yourdomain.com/api/v1/calendar"
              className="w-full bg-tg-bg border border-tg-border rounded-xl px-3.5 py-2.5 text-sm text-tg-text focus:outline-none focus:border-tg-blue"
            />
            <p className="text-[11px] text-tg-text-hint">
              Enterprise endpoint to retrieve ERP project deadlines and schedules.
            </p>
          </div>

          {tokenStatus && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                tokenStatus.ok
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                  : 'bg-red-500/10 border-red-500/30 text-red-400'
              }`}
            >
              {tokenStatus.ok ? <Check className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
              <span>{tokenStatus.message}</span>
            </div>
          )}

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleTestGithub}
              disabled={testingToken}
              className="flex-1 py-2.5 px-3 rounded-xl border border-tg-border bg-tg-surface text-tg-text text-sm font-medium hover:bg-tg-surface/80 active:scale-[0.99] transition-all flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {testingToken ? 'Testing...' : 'Test Connection'}
            </button>
            <button
              type="button"
              onClick={handleSaveGithubSettings}
              className="flex-1 py-2.5 px-3 rounded-xl bg-tg-blue text-white text-sm font-semibold hover:bg-tg-blue/90 active:scale-[0.99] transition-all"
            >
              Save Configuration
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* AI Voice Calling Panel */}
      <BottomSheet
        open={panel === 'aiCall'}
        desktopPane
        onClose={() => setPanel(null)}
        title="AI Voice Call"
        maxWidth="sm:max-w-md"
      >
        {showCustomPersonas ? (
          <div className="h-[75vh]">
            <CustomPersonaManager onBack={() => setShowCustomPersonas(false)} />
          </div>
        ) : (
          <div className="p-4 space-y-5 max-h-[75vh] overflow-y-auto">
            {/* Personas Picker */}
            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-tg-text-hint uppercase tracking-wider px-1">
                Select Companion
              </p>
              <div className="flex gap-3 overflow-x-auto pb-1 pt-1 scrollbar-none">
                {Object.values(AI_PERSONAS).map((p) => {
                  const isSelected = ui.aiPersona === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        ui.setAiPersona(p.id);
                        toast(`${p.name} selected`, 'info');
                      }}
                      className="flex flex-col items-center gap-1.5 shrink-0 group focus:outline-none"
                    >
                      <div
                        className={`w-14 h-14 rounded-full overflow-hidden flex items-center justify-center text-sm font-bold transition-all ${
                          isSelected
                            ? 'ring-2 ring-tg-blue ring-offset-2 ring-offset-tg-bg scale-105'
                            : 'opacity-70 hover:opacity-100'
                        }`}
                        style={{
                          background: `linear-gradient(135deg, ${p.gradient.from}, ${p.gradient.to})`,
                        }}
                      >
                        {p.avatar ? (
                          <img src={p.avatar} alt={p.name} className="w-full h-full object-cover" />
                        ) : (
                          p.gradient.initial
                        )}
                      </div>
                      <span className={`text-xs max-w-[64px] truncate text-center ${isSelected ? 'font-bold text-tg-blue' : 'text-tg-text-hint'}`}>
                        {p.name.split(' ')[0]}
                      </span>
                    </button>
                  );
                })}

                {customPersonas.map((p) => {
                  const isSelected = ui.aiPersona === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        ui.setAiPersona(p.id);
                        toast(`${p.name} selected`, 'info');
                      }}
                      className="flex flex-col items-center gap-1.5 shrink-0 group focus:outline-none"
                    >
                      <div
                        className={`w-14 h-14 rounded-full overflow-hidden flex items-center justify-center text-xl bg-tg-surface border border-tg-border/30 transition-all ${
                          isSelected
                            ? 'ring-2 ring-tg-blue ring-offset-2 ring-offset-tg-bg scale-105'
                            : 'opacity-70 hover:opacity-100'
                        }`}
                      >
                        {p.avatarImage ? (
                          <img src={p.avatarImage} alt={p.name} className="w-full h-full object-cover" />
                        ) : (
                          p.avatarEmoji
                        )}
                      </div>
                      <span className={`text-xs max-w-[64px] truncate text-center ${isSelected ? 'font-bold text-tg-blue' : 'text-tg-text-hint'}`}>
                        {p.name.split(' ')[0]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Characters Row */}
            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-tg-text-hint uppercase tracking-wider px-1">
                Custom Characters
              </p>
              <div className="bg-tg-surface rounded-xl border border-tg-border/30 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowCustomPersonas(true)}
                  className="w-full flex items-center justify-between p-3.5 hover:bg-tg-border/10 transition-colors text-left"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-tg-blue/10 flex items-center justify-center text-tg-blue shrink-0">
                      <Bot className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-tg-text">Manage Characters</p>
                      <p className="text-[11px] text-tg-text-hint">Create, edit, or auto-generate with AI</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 text-tg-text-hint text-xs">
                    <span>{customPersonas.length}</span>
                    <ChevronRight className="w-4 h-4" />
                  </div>
                </button>
              </div>
            </div>

            {/* Configuration */}
            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-tg-text-hint uppercase tracking-wider px-1">
                Configuration
              </p>
              <div className="bg-tg-surface rounded-xl border border-tg-border/30 divide-y divide-tg-border/20 overflow-hidden">
                {/* Cloudflare AI Setup Row */}
                <button
                  type="button"
                  onClick={() => setPanel('cloudflare')}
                  className="w-full flex items-center justify-between p-3.5 hover:bg-tg-border/10 transition-colors text-left"
                >
                  <div>
                    <p className="text-sm font-medium text-tg-text">Cloudflare AI</p>
                    <p className="text-[11px] text-tg-text-hint">Account & Token for Flux image generation</p>
                  </div>
                  <div className="flex items-center gap-1 text-tg-text-hint text-xs">
                    <span>{ui.cfAccountId ? 'Configured' : 'Not set'}</span>
                    <ChevronRight className="w-4 h-4" />
                  </div>
                </button>
              </div>
            </div>

            {/* Call Action Button */}
            <div className="pt-2">
              <button
                type="button"
                onClick={() => {
                  setPanel(null);
                  ui.startAiCall();
                }}
                className="w-full py-3 px-4 rounded-xl bg-tg-blue text-white text-sm font-semibold active:opacity-80 transition-opacity flex items-center justify-center gap-2 "
              >
                <Phone className="w-4 h-4" />
                <span>Start Voice Call</span>
              </button>
            </div>
          </div>
        )}
      </BottomSheet>

      {/* Discipline Streak BottomSheet */}
      <BottomSheet
        open={panel === 'streak'}
        desktopPane
        onClose={() => {
          setStreakAction(null);
          setStreakTrigger(null);
          setSwipedReleaseId(null);
          setPanel(null);
        }}
        title="Discipline streak"
        maxWidth="sm:max-w-md"
      >
        <div className="p-5 space-y-3">
          <StreakRoadmap bestStreak={bestRetentionDays} totalHours={Math.floor(diffSec / 3600)} />

          <div className="bg-tg-bg-secondary border border-tg-border/20  rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-full bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0">
                  <Flame className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  {retentionStart ? (
                    <p className="text-tg-text text-base font-bold font-mono tabular-nums tracking-tight">
                      {streakTimerLabel}
                    </p>
                  ) : (
                    <p className="text-tg-text text-sm font-bold">00d : 00h : 00m : 00s</p>
                  )}
                  <p className="mt-0.5 truncate text-[10.5px] font-medium text-tg-text-hint">
                    Best <span className="font-semibold text-tg-text-secondary">{bestRetentionDays}d</span>
                    {' · '}
                    {lastReleaseLabel ? (
                      <>
                        Last release <span className="font-semibold text-tg-text-secondary">{lastReleaseLabel}</span>
                      </>
                    ) : (
                      'No releases yet'
                    )}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setBreathSec(60);
                  setBreathActive(false);
                  setSosOpen(true);
                }}
                className="px-2.5 py-1.5 rounded-full bg-rose-500/15 text-rose-500 text-[11px] font-bold flex items-center gap-1 active:scale-95 transition-transform shrink-0"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>SOS</span>
              </button>
            </div>

            {retentionStart && (
              <div className="w-full h-1.5 rounded-full bg-tg-surface overflow-hidden">
                <div
                  className="h-full bg-amber-500 rounded-full transition-all duration-300"
                  style={{ width: `${Math.min(100, Math.round((retentionDays / nextMilestone) * 100))}%` }}
                />
              </div>
            )}

            <div className="flex items-center gap-2">
              {!retentionStart ? (
                <button
                  type="button"
                  onClick={() => {
                    startRetention();
                    toast('Streak started!', 'success');
                  }}
                  className="flex-1 py-2 rounded-xl bg-tg-blue text-white text-xs font-semibold active:scale-95 transition-transform"
                >
                  Start
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (!checkedInToday) {
                      checkInRetention();
                      toast(`Day ${retentionDays} checked in!`, 'success');
                    }
                  }}
                  disabled={checkedInToday}
                  className={`flex-1 py-2 rounded-xl text-xs font-semibold transition-all ${
                    checkedInToday
                      ? 'bg-emerald-500/15 text-emerald-500 cursor-default'
                      : 'bg-tg-blue text-white active:scale-95'
                  }`}
                >
                  {checkedInToday ? 'Checked In ✓' : 'Check In'}
                </button>
              )}
            </div>
          </div>

          {retentionUrgePlan && (
            <div className="flex items-center gap-2.5 rounded-2xl border border-tg-blue/25 bg-tg-blue/10 px-3 py-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-tg-blue/15 text-tg-blue">
                <Shield className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-tg-text-secondary">
                  Next urge plan
                </p>
                <p className="mt-0.5 text-xs font-semibold leading-snug text-tg-text">{retentionUrgePlan}</p>
              </div>
              {sosShieldActive && (
                <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-emerald-500/15 px-2 py-1 text-[9px] font-bold text-emerald-500">
                  <ShieldAlert className="h-3 w-3" />
                  SOS {sosShieldHours}h
                </span>
              )}
            </div>
          )}

          <div>
            <div className="flex items-baseline justify-between px-0.5 pb-1.5">
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-tg-text-secondary">
                Log a release
              </span>
              <span className="text-[10px] font-medium text-tg-text-hint">
                {retentionHardMode ? 'Hard mode · all releases reset' : 'Only relapse resets'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={openIntimacyConfirm}
                className="flex items-center gap-2.5 rounded-2xl p-2.5 text-left bg-tg-blue/10 border border-tg-blue/25 active:scale-[0.98] transition-transform"
              >
                <span className="w-8 h-8 rounded-full bg-tg-blue/15 text-tg-blue flex items-center justify-center shrink-0">
                  <Heart className="w-4 h-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[12.5px] font-bold leading-tight text-tg-text">Intimacy</span>
                  <span className="mt-0.5 block truncate text-[9.5px] font-medium text-tg-text-secondary">
                    {retentionHardMode ? 'Hard mode · resets' : 'Partner · keeps streak'}
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={openRelapseConfirm}
                className="flex items-center gap-2.5 rounded-2xl p-2.5 text-left bg-rose-500/10 border border-rose-500/20 active:scale-[0.98] transition-transform"
              >
                <span className="w-8 h-8 rounded-full bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0">
                  <RotateCcw className="w-4 h-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[12.5px] font-bold leading-tight text-tg-text">Relapse</span>
                  <span className="mt-0.5 block truncate text-[9.5px] font-medium text-tg-text-secondary">
                    Resets · choose restart
                  </span>
                </span>
              </button>
            </div>
          </div>

          <div>
            <div className="flex items-baseline justify-between px-0.5 pb-1.5">
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-tg-text-secondary">Recent</span>
              <span className="whitespace-nowrap text-[10px] font-medium text-tg-text-hint">
                {releaseHistory.length} event{releaseHistory.length === 1 ? '' : 's'}
                {(() => {
                  const recent = releaseHistory.slice(0, 3);
                  const canEdit = recent.some((ev) => ev.type === 'intimacy');
                  const canRestore = recent.some((ev) => ev.id === restorableRelapseId);
                  if (canEdit && canRestore) return ' · swipe left to edit or restore';
                  if (canEdit) return ' · swipe left to edit';
                  if (canRestore) return ' · swipe left to restore';
                  return '';
                })()}
              </span>
            </div>
            {releaseHistory.length === 0 ? (
              <div className="rounded-2xl bg-tg-surface px-3 py-3 text-center text-[11px] font-medium text-tg-text-hint">
                No releases logged yet
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl bg-tg-surface">
                {releaseHistory.slice(0, 3).map((ev, idx) => {
                  const isIntimacy = ev.type === 'intimacy';
                  const canRestore = !isIntimacy && ev.id === restorableRelapseId;
                  const swipeable = isIntimacy || canRestore;
                  const note = ev.brokeStreak
                    ? ev.day > 0
                      ? `${ev.day}d lost`
                      : 'reset'
                    : ev.day > 0
                      ? `kept ${ev.day}d`
                      : 'kept';
                  return (
                    <SwipeableLogRow
                      key={ev.id}
                      swipeable={swipeable}
                      kind={isIntimacy ? 'intimacy' : 'relapse'}
                      open={swipeable && swipedReleaseId === ev.id}
                      divider={idx > 0}
                      onSwipeStart={() =>
                        setSwipedReleaseId((cur) => (cur === ev.id ? cur : null))
                      }
                      onOpenChange={(next) => setSwipedReleaseId(next ? ev.id : null)}
                      onUpdate={() => openEditIntimacy(ev)}
                      onDelete={() => handleDeleteIntimacy(ev)}
                      onRestore={() => handleRestoreRelapse(ev)}
                      className="flex items-center gap-2.5 px-3 py-2.5"
                    >
                      {ev.photo ? (
                        <img
                          src={ev.photo}
                          alt=""
                          className="h-7 w-7 shrink-0 rounded-full border border-tg-border/30 object-cover"
                        />
                      ) : (
                        <span
                          className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                            isIntimacy ? 'bg-tg-blue/15 text-tg-blue' : 'bg-rose-500/15 text-rose-500'
                          }`}
                        >
                          {isIntimacy ? <Heart className="w-3.5 h-3.5" /> : <RotateCcw className="w-3.5 h-3.5" />}
                        </span>
                      )}
                      <span className="min-w-0 flex-1 truncate text-xs font-semibold text-tg-text">
                        {isIntimacy ? `Intimacy with ${ev.partner?.trim() || 'partner'}` : 'Relapse'}
                      </span>
                      <span className="shrink-0 whitespace-nowrap text-[10px] font-medium text-tg-text-secondary">
                        {formatReleaseWhen(ev.at)} ·{' '}
                        <b className={ev.brokeStreak ? 'font-bold text-rose-500' : 'font-bold text-tg-blue'}>{note}</b>
                      </span>
                    </SwipeableLogRow>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2.5 rounded-2xl bg-tg-bg-secondary border border-tg-border/20 px-3 py-2.5">
            <div className="min-w-0">
              <div className="text-[12.5px] font-semibold text-tg-text">Hard mode</div>
              <div className="mt-0.5 text-[10px] font-medium text-tg-text-secondary">
                Partner intimacy resets too
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={retentionHardMode}
              aria-label="Hard mode"
              onClick={() => setRetentionHardMode(!retentionHardMode)}
              className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${
                retentionHardMode ? 'bg-tg-blue' : 'bg-tg-border'
              }`}
            >
              <span
                className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
                  retentionHardMode ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setPanel(null)}
            className="w-full py-2.5 rounded-xl bg-tg-surface text-tg-text text-xs font-semibold active:opacity-80 transition-opacity"
          >
            Done
          </button>
        </div>
      </BottomSheet>

      {/* Confirm Intimacy BottomSheet */}
      <BottomSheet
        open={streakAction === 'intimacy'}
        onClose={closeIntimacySheet}
        showCloseButton={false}
        maxWidth="sm:max-w-md"
      >
        <div className="space-y-4 p-5 pb-7">
          <div className="flex flex-col items-center gap-1.5 px-2 text-center">
            <div className="mb-1 flex h-[52px] w-[52px] items-center justify-center rounded-full bg-tg-blue/15 text-tg-blue">
              <Heart className="h-6 w-6" />
            </div>
            <h3 className="text-[17px] font-bold tracking-tight text-tg-text">
              {editingIntimacy ? 'Edit intimacy' : 'Log intimacy'}
            </h3>
            <p className="max-w-[295px] text-[12.5px] leading-relaxed text-tg-text-secondary">
              {editingIntimacy
                ? 'Update who it was with or change the photo. Photos stay on device.'
                : hardModeResetsIntimacy
                  ? 'Hard mode is on, so intimacy with a partner resets your discipline streak to Day 0.'
                  : 'Sex with a partner keeps your discipline streak running. Only a relapse resets it.'}
            </p>
          </div>
          <div>
            <p className="mb-1.5 px-0.5 text-[10.5px] font-semibold text-tg-text-secondary">With who?</p>
            <div className="flex h-[42px] items-center gap-2 rounded-xl border border-tg-border/30 bg-tg-surface px-3 focus-within:border-tg-blue/60">
              <User className="h-4 w-4 shrink-0 text-tg-text-hint" />
              <input
                type="text"
                value={intimacyName}
                onChange={(e) => setIntimacyName(e.target.value)}
                placeholder="Name or @nickname"
                autoComplete="off"
                className="min-w-0 flex-1 bg-transparent text-[13px] font-semibold text-tg-text outline-none placeholder:font-medium placeholder:text-tg-text-hint"
              />
            </div>
          </div>
          <div>
            <p className="mb-1.5 px-0.5 text-[10.5px] font-semibold text-tg-text-secondary">
              Add a photo <span className="font-medium text-tg-text-hint">· optional · stays on device</span>
            </p>
            <div className="flex items-center gap-2.5">
              {intimacyPhoto && (
                <div className="relative h-[68px] w-[68px] shrink-0 overflow-hidden rounded-2xl bg-tg-surface">
                  <img src={intimacyPhoto} alt="Attached photo" className="h-full w-full object-cover" />
                  <PressButton
                    onPress={() => setIntimacyPhoto(null)}
                    ariaLabel="Remove photo"
                    className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-black/65 text-white active:scale-95"
                  >
                    <X className="h-3 w-3" />
                  </PressButton>
                </div>
              )}
              <label className="relative flex h-[68px] flex-1 cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-2xl border border-dashed border-tg-border/60 bg-tg-surface/60 text-[11.5px] font-semibold text-tg-text-secondary transition-opacity active:opacity-75">
                <ImageIcon className="h-4 w-4" />
                {intimacyPhotoBusy ? 'Processing…' : intimacyPhoto ? 'Change image' : 'Upload image'}
                <input
                  type="file"
                  accept="image/*"
                  aria-label="Upload intimacy photo"
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    setIntimacyPhotoBusy(true);
                    try {
                      const thumb = await fileToThumbDataUrl(file);
                      if (thumb) setIntimacyPhoto(thumb);
                      else toast('Could not read that image', 'error');
                    } finally {
                      setIntimacyPhotoBusy(false);
                    }
                  }}
                />
              </label>
            </div>
          </div>
          {!editingIntimacy && (
            <div
              className={`flex items-center justify-between gap-2.5 rounded-2xl border px-3 py-2.5 ${
                hardModeResetsIntimacy ? 'border-rose-500/25 bg-tg-bg' : 'border-tg-blue/25 bg-tg-bg'
              }`}
            >
              <span className="text-[11px] font-medium text-tg-text-secondary">Streak after logging</span>
              <span
                className={`flex items-center gap-1 text-xs font-bold ${
                  hardModeResetsIntimacy ? 'text-rose-500' : 'text-tg-blue'
                }`}
              >
                {hardModeResetsIntimacy ? (
                  <RotateCcw className="h-3.5 w-3.5" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                {hardModeResetsIntimacy ? '0 days · reset' : `${retentionDays} days · kept`}
              </span>
            </div>
          )}
          <div className="space-y-1">
            <PressButton
              onPress={confirmIntimacyLog}
              className={`h-[46px] w-full rounded-2xl text-[13.5px] font-bold text-white transition-transform active:scale-[0.99] ${
                !editingIntimacy && hardModeResetsIntimacy ? 'bg-[#FF453A]' : 'bg-tg-blue'
              }`}
            >
              {editingIntimacy
                ? 'Save changes'
                : hardModeResetsIntimacy
                  ? 'Log & reset streak'
                  : 'Keep streak & log'}
            </PressButton>
            <PressButton
              onPress={closeIntimacySheet}
              className="h-10 w-full text-[12.5px] font-semibold text-tg-text-secondary transition-opacity active:opacity-60"
            >
              Cancel
            </PressButton>
          </div>
        </div>
      </BottomSheet>

      {/* Confirm Relapse BottomSheet */}
      <BottomSheet
        open={streakAction === 'relapse'}
        onClose={() => {
          setStreakAction(null);
          setStreakTrigger(null);
        }}
        showCloseButton={false}
        maxWidth="sm:max-w-md"
      >
        <div className="space-y-3.5 p-5 pb-7">
          <div className="flex flex-col items-center gap-1.5 px-2 text-center">
            <div className="mb-1 flex h-[52px] w-[52px] items-center justify-center rounded-full bg-rose-500/15 text-rose-500">
              <RotateCcw className="h-6 w-6" />
            </div>
            <h3 className="text-[17px] font-bold tracking-tight text-tg-text">Log a relapse?</h3>
            <p className="max-w-[295px] text-[12.5px] leading-relaxed text-tg-text-secondary">
              {retentionStart
                ? `This ends your ${retentionDays}-day streak and saves your best of ${bestRetentionDays} ${
                    bestRetentionDays === 1 ? 'day' : 'days'
                  }. Next you'll choose how to start again.`
                : "Today is logged as a relapse. Next you'll choose how to start again."}
            </p>
          </div>
          <div>
            <p className="mb-1.5 px-0.5 text-[10.5px] font-semibold text-tg-text-secondary">
              What happened? (optional)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {STREAK_TRIGGERS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setStreakTrigger((v) => (v === t ? null : t))}
                  className={`h-[30px] rounded-full border px-3 text-[11.5px] font-semibold transition-colors ${
                    streakTrigger === t
                      ? 'border-transparent bg-rose-500/15 text-rose-500'
                      : 'border-tg-border/40 text-tg-text-secondary'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1">
            <button
              type="button"
              onClick={confirmRelapseReset}
              className="h-[46px] w-full rounded-2xl bg-[#FF453A] text-[13.5px] font-bold text-white transition-transform active:scale-[0.99]"
            >
              Log relapse
            </button>
            <button
              type="button"
              onClick={() => {
                setStreakAction(null);
                setStreakTrigger(null);
              }}
              className="h-10 w-full text-[12.5px] font-semibold text-tg-text-secondary transition-opacity active:opacity-60"
            >
              Cancel
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* After Relapse: choose restart BottomSheet */}
      <BottomSheet
        open={streakAction === 'relapse-choice'}
        onClose={() => setStreakAction(null)}
        showCloseButton={false}
        maxWidth="sm:max-w-md"
      >
        <div className="space-y-3 p-5 pb-7">
          <div className="flex flex-col items-center gap-1.5 px-2 text-center">
            <div className="mb-1 flex h-[52px] w-[52px] items-center justify-center rounded-full bg-tg-blue/15 text-tg-blue">
              <Flame className="h-6 w-6" />
            </div>
            <h3 className="text-[17px] font-bold tracking-tight text-tg-text">Start again?</h3>
            <p className="max-w-[295px] text-[12.5px] leading-relaxed text-tg-text-secondary">
              A slip doesn&apos;t undo your progress — your best of {bestRetentionDays}{' '}
              {bestRetentionDays === 1 ? 'day is' : 'days are'} saved. Pick how you want to restart.
            </p>
          </div>
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={restartPlain}
              className="flex w-full items-center gap-3 rounded-2xl border border-tg-blue/25 bg-tg-blue/10 p-3 text-left transition-transform active:scale-[0.985]"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-tg-blue/15 text-tg-blue">
                <Flame className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13.5px] font-bold tracking-tight text-tg-text">
                  Start again · Day 1
                </span>
                <span className="mt-0.5 block text-[11px] leading-snug text-tg-text-secondary">
                  Fresh count, Best {bestRetentionDays}d kept. Jump straight back in.
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-tg-text-hint" />
            </button>
            <button
              type="button"
              onClick={openRestartPlan}
              className="flex w-full items-center gap-3 rounded-2xl border border-tg-border/20 bg-tg-surface p-3 text-left transition-transform active:scale-[0.985]"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-tg-bg-secondary text-tg-text-secondary">
                <Shield className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13.5px] font-bold tracking-tight text-tg-text">
                  Restart with a plan
                </span>
                <span className="mt-0.5 block text-[11px] leading-snug text-tg-text-secondary">
                  Decide now what you&apos;ll do next time an urge hits.
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-tg-text-hint" />
            </button>
          </div>
          {restorableRelapseId && (
            <PressButton
              onPress={() => {
                const ev = retentionReleaseEvents.find((e) => e.id === restorableRelapseId);
                if (ev) handleRestoreRelapse(ev);
              }}
              className="h-9 w-full text-[12px] font-semibold text-emerald-400 transition-opacity active:opacity-60"
            >
              Logged by mistake? Restore my streak
            </PressButton>
          )}
          <p className="px-1.5 text-center text-[10.5px] leading-relaxed text-tg-text-hint">
            Starting with a simple if-then plan works better than punishing yourself.
          </p>
        </div>
      </BottomSheet>

      {/* Restart Plan BottomSheet */}
      <BottomSheet
        open={streakAction === 'relapse-plan'}
        onClose={() => setStreakAction('relapse-choice')}
        showCloseButton={false}
        maxWidth="sm:max-w-md"
      >
        <div className="space-y-3 p-5 pb-7">
          <div className="flex flex-col items-center gap-1.5 px-2 text-center">
            <div className="mb-1 flex h-[52px] w-[52px] items-center justify-center rounded-full bg-tg-blue/15 text-tg-blue">
              <Shield className="h-6 w-6" />
            </div>
            <h3 className="text-[17px] font-bold tracking-tight text-tg-text">Plan for the next urge</h3>
            <p className="max-w-[295px] text-[12.5px] leading-relaxed text-tg-text-secondary">
              Pick one if-then plan. When an urge comes, you&apos;ll already know your next move.
            </p>
          </div>
          <div>
            <p className="mb-1.5 px-0.5 text-[10.5px] font-semibold text-tg-text-secondary">
              If an urge hits, I will…
            </p>
            <div className="overflow-hidden rounded-2xl border border-tg-border/20 bg-tg-surface" role="radiogroup" aria-label="Next urge plan">
              {STREAK_PLAN_OPTIONS.map((opt, idx) => {
                const selected = planChoice === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setPlanChoice(opt)}
                    className={`flex w-full items-center justify-between gap-2.5 px-3.5 py-3 text-left text-[12.5px] font-semibold transition-colors ${
                      idx > 0 ? 'border-t border-tg-border/15' : ''
                    } ${selected ? 'bg-tg-blue/10 text-tg-text' : 'text-tg-text'}`}
                  >
                    <span>{opt}</span>
                    <span
                      className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border ${
                        selected ? 'border-tg-blue bg-tg-blue text-white' : 'border-tg-border/60 text-transparent'
                      }`}
                    >
                      <Check className="h-3 w-3" />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={shieldDraft}
            onClick={() => setShieldDraft((v) => !v)}
            className="flex w-full items-center gap-2.5 rounded-2xl border border-tg-border/20 bg-tg-surface px-3 py-2.5 text-left"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-rose-500/15 text-rose-500">
              <ShieldAlert className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[12px] font-semibold text-tg-text">Urge SOS first · 72h</span>
              <span className="mt-0.5 block text-[10px] leading-snug text-tg-text-secondary">
                Show SOS tools before you can log a relapse
              </span>
            </span>
            <span
              className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${
                shieldDraft ? 'bg-tg-blue' : 'bg-tg-border'
              }`}
            >
              <span
                className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
                  shieldDraft ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </span>
          </button>
          <div className="space-y-1">
            <button
              type="button"
              onClick={confirmRestartPlan}
              disabled={!planChoice}
              className="flex h-[46px] w-full items-center justify-center gap-1.5 rounded-2xl bg-tg-blue text-[13.5px] font-bold text-white transition-transform active:scale-[0.99] disabled:opacity-40"
            >
              <Check className="h-4 w-4" />
              Start Day 1 with plan
            </button>
            <button
              type="button"
              onClick={() => setStreakAction('relapse-choice')}
              className="h-10 w-full text-[12.5px] font-semibold text-tg-text-secondary transition-opacity active:opacity-60"
            >
              Back
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* Urge SOS & AI Coach BottomSheet */}
      <BottomSheet
        open={sosOpen}
        onClose={() => {
          setBreathActive(false);
          setSosOpen(false);
        }}
        title="Urge SOS · AI Coach"
        maxWidth="sm:max-w-md"
      >
        <div className="p-5 space-y-4">
          <div className="p-4 rounded-2xl bg-tg-surface border border-tg-border/30 text-center space-y-2">
            <p className="text-xs font-semibold text-tg-text-secondary">
              60-Second Reset Breathing
            </p>
            <p className="text-3xl font-bold font-mono text-tg-blue">{breathSec}s</p>
            <p className="text-[11px] text-tg-text-hint">
              {breathActive
                ? 'Inhale 4s · Hold 4s · Exhale 4s — let the urge pass'
                : 'Tap Start to calm your mind and reset'}
            </p>
            <button
              type="button"
              onClick={() => {
                if (breathSec === 0) setBreathSec(60);
                setBreathActive((v) => !v);
              }}
              className="px-4 py-1.5 rounded-full bg-tg-blue text-white text-xs font-semibold active:scale-95 transition-transform"
            >
              {breathActive ? 'Pause' : breathSec === 0 ? 'Restart 60s' : 'Start 60s Reset'}
            </button>
          </div>

          <div className="p-3.5 rounded-2xl bg-tg-bg-secondary border border-tg-border/30 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-tg-text">AI Coach Reminder</span>
              <button
                type="button"
                onClick={() => {
                  const msg = `Stay strong! You are on Day ${retentionDays}. Do not trade your long-term focus and energy for five minutes of regret. Go drink cold water or do 20 pushups right now.`;
                  speakText(msg);
                }}
                className="px-2.5 py-1 rounded-full bg-tg-blue/15 text-tg-blue text-[11px] font-semibold flex items-center gap-1 active:scale-95 transition-transform"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Speak</span>
              </button>
            </div>
            <p className="text-xs text-tg-text-secondary leading-relaxed">
              You are on <strong className="text-tg-text">Day {retentionDays}</strong>. Urges peak for only a few minutes—shift your state right now:
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {['20 Pushups', 'Cold Water', '10m Walk'].map((act) => (
                <button
                  key={act}
                  type="button"
                  onClick={() => toast(`Action: ${act} — stay locked in!`, 'success')}
                  className="py-2 px-2 rounded-xl bg-tg-surface hover:bg-tg-blue/15 hover:text-tg-blue text-tg-text text-[11px] font-semibold transition-colors"
                >
                  {act}
                </button>
              ))}
            </div>
          </div>

          {retentionStart && (
            <button
              type="button"
              onClick={openRelapseFromSos}
              className="w-full py-2.5 rounded-xl border border-rose-500/30 text-rose-500 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-rose-500/10 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Log a relapse…</span>
            </button>
          )}
        </div>
      </BottomSheet>

      {/* App Management BottomSheet */}
      <BottomSheet
        open={panel === 'apps'}
        desktopPane
        onClose={() => setPanel(null)}
        title="App Management"
        maxWidth="sm:max-w-md"
      >
        <div className="flex flex-col max-h-[75vh]">
          <div className="p-4 space-y-2.5 overflow-y-auto flex-1 min-h-0">
            {TOOLS_APPS.map((app) => {
              const enabled = !disabledApps.includes(app.id);
              const hasCustomIcon = Boolean(customIcons[app.id]);
              const iconUrl = customIcons[app.id] || app.iconSrc;
              return (
                <div
                  key={app.id}
                  className="p-3 rounded-2xl bg-tg-bg-secondary border border-tg-border/30 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <label className="relative w-11 h-11 rounded-2xl bg-tg-surface border border-tg-border/40 flex items-center justify-center overflow-hidden cursor-pointer shrink-0 group">
                      <img
                        src={iconUrl}
                        alt={app.name}
                        className="w-8 h-8 rounded-xl object-contain"
                      />
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () => {
                            if (typeof reader.result === 'string') {
                              setAppIcon(app.id, reader.result);
                              toast(`Updated ${app.name} icon`, 'success');
                            }
                          };
                          reader.readAsDataURL(file);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-tg-text truncate">{app.name}</p>
                      <div className="flex items-center gap-2 text-[11px] text-tg-text-hint">
                        <span>Tap icon to change</span>
                        {hasCustomIcon && (
                          <button
                            type="button"
                            onClick={() => {
                              resetAppIcon(app.id);
                              toast(`Reset ${app.name} icon`, 'info');
                            }}
                            className="text-tg-blue font-semibold hover:underline"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <Toggle
                    checked={enabled}
                    onChange={() => toggleApp(app.id)}
                  />
                </div>
              );
            })}
          </div>
          <div className="p-4 pt-2 border-t border-tg-border/20 shrink-0">
            <Button onClick={() => setPanel(null)}>Done</Button>
          </div>
        </div>
      </BottomSheet>

      {/* Cloudflare AI Panel */}
      <BottomSheet open={panel === 'api-hub'}
        desktopPane onClose={() => setPanel(null)} title="API Hub (Gemini Keys)" maxWidth="sm:max-w-md">
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs text-tg-text-hint">
              One place for Chat, Notes &amp; AI Call. Auto-rotates on 429 rate limits.
            </p>
            <a
              href="https://aistudio.google.com/app/apikey"
              target="_blank"
              rel="noreferrer"
              className="text-xs text-tg-blue hover:underline flex items-center gap-1 shrink-0"
            >
              <span>Get Key</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          {ui.geminiKeys.length > 0 && (
            <div className="space-y-1.5 max-h-56 overflow-y-auto">
              {ui.geminiKeys.map((item) => {
                const isActive = ui.activeGeminiKeyId === item.id;
                return (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs ${
                      isActive ? 'border-tg-blue/50 bg-tg-blue/10' : 'border-tg-border/20 bg-tg-bg/50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => ui.setActiveGeminiKey(item.id)}
                      className="flex-1 text-left min-w-0"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium text-tg-text truncate">{item.label}</span>
                        {isActive && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-tg-blue text-white font-semibold">
                            Active
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-tg-text-hint font-mono truncate">
                        {showToken ? item.key : `${item.key.slice(0, 6)}••••${item.key.slice(-4)}`}
                      </div>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => ui.toggleGeminiKey(item.id)}
                        className={`text-[11px] px-2 py-1 rounded-lg ${
                          item.enabled ? 'bg-emerald-500/15 text-emerald-500' : 'bg-tg-border/20 text-tg-text-hint'
                        }`}
                      >
                        {item.enabled ? 'On' : 'Off'}
                      </button>
                      <button
                        type="button"
                        onClick={() => ui.removeGeminiKey(item.id)}
                        className="text-[11px] px-2 py-1 rounded-lg text-red-400 hover:bg-red-500/10"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="space-y-2 pt-1">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newKeyLabel}
                onChange={(e) => setNewKeyLabel(e.target.value)}
                placeholder="Label prefix (optional)"
                className="flex-1 min-w-0 bg-tg-bg/60 border border-tg-border/25 rounded-xl px-3 py-2 text-xs text-tg-text focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowToken(!showToken)}
                className="text-tg-text-hint hover:text-tg-text p-2 shrink-0"
                title={showToken ? 'Hide keys' : 'Show keys'}
              >
                {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  const rawKeys = newKeyValue
                    .split(/[\n,\s]+/)
                    .map((k) => k.trim())
                    .filter((k) => k.length >= 10);
                  const existing = new Set(ui.geminiKeys.map((k) => k.key));
                  const unique = Array.from(new Set(rawKeys)).filter((k) => !existing.has(k));
                  if (unique.length === 0) {
                    toast('No new valid keys found', 'info');
                    return;
                  }
                  unique.forEach((k, idx) => {
                    const label = newKeyLabel.trim()
                      ? unique.length > 1
                        ? `${newKeyLabel.trim()} ${idx + 1}`
                        : newKeyLabel.trim()
                      : '';
                    ui.addGeminiKey(label, k);
                  });
                  setNewKeyLabel('');
                  setNewKeyValue('');
                  toast(`Added ${unique.length} key${unique.length > 1 ? 's' : ''} to Hub`, 'success');
                }}
                className="px-3.5 py-2 rounded-xl bg-tg-blue text-white text-xs font-medium shrink-0"
              >
                Add
              </button>
            </div>
            <textarea
              rows={3}
              value={newKeyValue}
              onChange={(e) => setNewKeyValue(e.target.value)}
              placeholder="Paste 1 key or multiple keys (one per line)..."
              className="w-full bg-tg-bg/60 border border-tg-border/25 rounded-xl px-3 py-2 text-xs text-tg-text font-mono focus:outline-none resize-y"
            />
          </div>
        </div>
      </BottomSheet>

      <BottomSheet open={panel === 'cloudflare'}
        desktopPane onClose={() => setPanel(null)} title="Cloudflare AI" maxWidth="sm:max-w-md">
        <div className="p-4 space-y-4">
          <p className="text-xs text-tg-text-hint leading-relaxed">
            Configure your Cloudflare Workers AI credentials to enable character auto-generation and Flux avatar portraits.
          </p>

          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-tg-text-hint uppercase tracking-wider">Account ID</label>
            <input
              type="text"
              value={ui.cfAccountId || ''}
              onChange={(e) => ui.setCfAccountId(e.target.value)}
              placeholder="Cloudflare Account ID"
              className="w-full bg-tg-surface border border-tg-border/40 rounded-xl px-3.5 py-2.5 text-xs text-tg-text placeholder:text-tg-text-hint/40 focus:outline-none focus:border-tg-blue font-mono"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-tg-text-hint uppercase tracking-wider">API Token</label>
            <div className="relative">
              <input
                type={showToken ? 'text' : 'password'}
                value={ui.cfApiToken || ''}
                onChange={(e) => ui.setCfApiToken(e.target.value)}
                placeholder="Cloudflare API Token"
                className="w-full bg-tg-surface border border-tg-border/40 rounded-xl px-3.5 py-2.5 text-xs text-tg-text placeholder:text-tg-text-hint/40 pr-10 focus:outline-none focus:border-tg-blue font-mono"
              />
              <button
                type="button"
                onClick={() => setShowToken(!showToken)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-tg-text-hint hover:text-tg-text"
              >
                {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              toast('Credentials saved');
              setPanel(null);
            }}
            className="w-full py-2.5 px-4 rounded-xl bg-tg-blue text-white text-xs font-semibold active:opacity-80 transition-opacity"
          >
            Save Credentials
          </button>
        </div>
      </BottomSheet>

      {/* Help & FAQ Panel */}
      <BottomSheet open={panel === 'help'}
        desktopPane onClose={() => setPanel(null)} title="Help & FAQ" maxWidth="sm:max-w-md">
        <div className="p-5 space-y-3">
          <p className="text-tg-text-secondary text-sm leading-relaxed">
            Connected directly to Telegram servers via MTProto WebSocket. Sessions are encrypted and stored locally in your browser.
          </p>
          <a
            href="https://telegram.org/faq"
            target="_blank"
            rel="noreferrer"
            className="block w-full text-center py-3 rounded-xl bg-tg-surface text-tg-blue text-sm font-semibold"
          >
            Open Telegram FAQ
          </a>
        </div>
      </BottomSheet>
    </div>
  );
}
