'use client';
import { X } from 'lucide-react';
import clsx from 'clsx';

export type VideoQuality = '720p' | '1080p' | '4K';
export type VideoFps = 30 | 60;
export type VideoGrid = 'off' | 'thirds' | 'golden' | 'center';

interface VideoControlsSheetProps {
  isOpen: boolean;
  onClose: () => void;
  quality: VideoQuality;
  fps: VideoFps;
  micOn: boolean;
  stabilization: boolean;
  grid: VideoGrid;
  onQualityChange: (q: VideoQuality) => void;
  onFpsChange: (fps: VideoFps) => void;
  onToggleMic: () => void;
  onToggleStabilization: () => void;
  onGridChange: (g: VideoGrid) => void;
}

const QUALITIES: VideoQuality[] = ['720p', '1080p', '4K'];
const FPS_OPTIONS: VideoFps[] = [30, 60];
const GRIDS: Array<{ id: VideoGrid; label: string }> = [
  { id: 'off', label: 'Off' },
  { id: 'thirds', label: 'Thirds' },
  { id: 'golden', label: 'Golden' },
  { id: 'center', label: 'Center' },
];

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[9px] font-mono font-bold uppercase tracking-[0.14em] text-[#7C7C82] px-0.5 pt-2 pb-1">
      {children}
    </p>
  );
}

function ToggleRow({
  title,
  sub,
  on,
  onToggle,
}: {
  title: string;
  sub: string;
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onToggle}
      className="flex items-center justify-between gap-3 w-full bg-[#1C1C20] rounded-[14px] px-3 py-2.5 text-left cursor-pointer active:scale-[0.99] transition-transform"
    >
      <span className="min-w-0">
        <span className="block text-xs font-semibold text-white">{title}</span>
        <span className="block text-[10px] text-[#8E8E93] mt-px">{sub}</span>
      </span>
      <span
        className={clsx(
          'relative w-10 h-6 rounded-full transition-colors shrink-0',
          on ? 'bg-[#30D158]' : 'bg-[#2C2C31]'
        )}
      >
        <span
          className={clsx(
            'absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform',
            on ? 'translate-x-4' : 'translate-x-0'
          )}
        />
      </span>
    </button>
  );
}

export function VideoControlsSheet({
  isOpen,
  onClose,
  quality,
  fps,
  micOn,
  stabilization,
  grid,
  onQualityChange,
  onFpsChange,
  onToggleMic,
  onToggleStabilization,
  onGridChange,
}: VideoControlsSheetProps) {
  if (!isOpen) return null;
  const pill = (active: boolean) =>
    clsx(
      'h-[30px] px-3 rounded-full text-[11px] font-semibold transition-colors cursor-pointer',
      active ? 'bg-[#F5F5F7] text-black font-bold' : 'bg-[#1C1C20] text-[#C7C7CC]'
    );
  return (
    <div className="fixed inset-0 z-[170] flex flex-col justify-end select-none">
      <button
        type="button"
        aria-label="Close video controls"
        onClick={onClose}
        className="absolute inset-0 bg-black/55 backdrop-blur-[2px] animate-in fade-in duration-200 cursor-default"
      />
      <div className="relative w-full max-h-[78vh] flex flex-col rounded-t-[26px] bg-[#161619] animate-in slide-in-from-bottom-4 duration-200 overflow-hidden pb-[max(env(safe-area-inset-bottom),18px)]">
        <div className="w-[38px] h-1 rounded-full bg-[#8E8E93]/35 mx-auto mt-2.5 mb-1 shrink-0" />
        <div className="flex items-center justify-between px-4 pt-1.5 pb-2.5 shrink-0">
          <h2 className="text-[16px] font-bold tracking-tight text-white">Video controls</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1 w-[30px] h-[30px] rounded-full bg-[#232327] flex items-center justify-center text-[#A1A1A6] active:scale-95 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto scrollbar-hide px-4 pb-2 flex flex-col gap-1.5">
          <SectionLabel>Quality</SectionLabel>
          <div className="flex flex-wrap gap-1.5">
            {QUALITIES.map((q) => (
              <button key={q} type="button" onClick={() => onQualityChange(q)} className={pill(quality === q)}>
                {q}
              </button>
            ))}
          </div>

          <SectionLabel>Frame rate</SectionLabel>
          <div className="flex flex-wrap gap-1.5">
            {FPS_OPTIONS.map((f) => (
              <button key={f} type="button" onClick={() => onFpsChange(f)} className={pill(fps === f)}>
                {f} fps
              </button>
            ))}
          </div>

          <SectionLabel>Audio</SectionLabel>
          <ToggleRow
            title="Record microphone"
            sub="Stereo sound · AAC"
            on={micOn}
            onToggle={onToggleMic}
          />

          <SectionLabel>Stabilization</SectionLabel>
          <ToggleRow
            title="Electronic stabilization"
            sub="Smoother handheld clips when supported"
            on={stabilization}
            onToggle={onToggleStabilization}
          />

          <SectionLabel>Grid</SectionLabel>
          <div className="flex flex-wrap gap-1.5">
            {GRIDS.map((g) => (
              <button key={g.id} type="button" onClick={() => onGridChange(g.id)} className={pill(grid === g.id)}>
                {g.label}
              </button>
            ))}
          </div>

          <p className="text-[10px] leading-normal text-[#636368] text-center px-1 pt-3">
            Video records clean at full quality. Film looks and 48MP capture apply to photos only.
          </p>
        </div>
      </div>
    </div>
  );
}
