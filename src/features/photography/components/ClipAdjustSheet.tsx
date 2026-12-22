'use client';
import { RotateCcw, X } from 'lucide-react';
import clsx from 'clsx';
import {
  CLIP_GRADE_PRESETS,
  CLIP_GRADE_SLIDERS,
  gradeMatchesPreset,
  isDefaultClipGrade,
  type ClipGrade,
  type ClipGradeKey,
} from '../engine/clipGrade';

interface ClipAdjustSheetProps {
  isOpen: boolean;
  onClose: () => void;
  grade: ClipGrade;
  onChange: (patch: Partial<ClipGrade>) => void;
  onReset: () => void;
  busy?: boolean;
}

export function ClipAdjustSheet({
  isOpen,
  onClose,
  grade,
  onChange,
  onReset,
  busy = false,
}: ClipAdjustSheetProps) {
  if (!isOpen) return null;
  const dirty = !isDefaultClipGrade(grade);

  return (
    <div className="fixed inset-0 z-[170] flex flex-col justify-end select-none">
      <button
        type="button"
        aria-label="Close color adjust"
        onClick={onClose}
        className="absolute inset-0 bg-black/35 animate-in fade-in duration-200 cursor-default"
      />
      <div className="relative w-full max-h-[58vh] flex flex-col rounded-t-[26px] bg-[#161619] animate-in slide-in-from-bottom-4 duration-200 overflow-hidden pb-[max(env(safe-area-inset-bottom),14px)]">
        <div className="w-[38px] h-1 rounded-full bg-[#8E8E93]/35 mx-auto mt-2.5 mb-1 shrink-0" />
        <div className="flex items-center justify-between px-4 pt-1.5 pb-2 shrink-0">
          <div className="flex items-baseline gap-2 min-w-0">
            <h2 className="text-[16px] font-bold tracking-tight text-white">Color adjust</h2>
            {dirty && (
              <span className="text-[9px] font-mono font-bold uppercase tracking-[0.12em] text-[#FF453A]">
                Edited
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1 w-[30px] h-[30px] rounded-full bg-[#232327] flex items-center justify-center text-[#A1A1A6] active:scale-95 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto scrollbar-hide px-4 pb-2 flex flex-col gap-2">
          <div className="flex gap-1.5 overflow-x-auto scrollbar-hide -mx-4 px-4 pb-0.5">
            {CLIP_GRADE_PRESETS.map((p) => {
              const active = gradeMatchesPreset(grade, p.grade);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onChange({ ...p.grade })}
                  className={clsx(
                    'h-[30px] px-3 rounded-full text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0',
                    active ? 'bg-[#F5F5F7] text-black font-bold' : 'bg-[#1C1C20] text-[#C7C7CC]'
                  )}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <div className="bg-[#1C1C20] rounded-[16px] px-3 py-2.5 flex flex-col gap-2.5">
            {CLIP_GRADE_SLIDERS.map((s) => {
              const value = grade[s.key];
              return (
                <div key={s.key}>
                  <div className="flex items-center justify-between mb-0.5">
                    <span className="text-[11px] font-semibold text-[#C7C7CC]">{s.label}</span>
                    <span className="text-[11px] font-mono font-bold text-[#FF453A] tabular-nums">
                      {s.display(value)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={s.min}
                    max={s.max}
                    step={s.step}
                    value={value}
                    onChange={(e) => onChange({ [s.key]: Number(e.target.value) } as Partial<ClipGrade>)}
                    onDoubleClick={() => onChange({ [s.key]: 0 } as Partial<ClipGrade>)}
                    aria-label={s.label}
                    className="w-full accent-[#FF453A] cursor-pointer"
                  />
                </div>
              );
            })}
          </div>

          <p className="text-[10px] leading-normal text-[#636368] text-center px-1">
            Preview updates live above. Color is baked into the clip when you Save or Send to
            Telegram. Double-tap a slider to reset it.
          </p>
        </div>

        <div className="flex items-center gap-2 px-4 pt-2 shrink-0">
          <button
            type="button"
            onClick={onReset}
            disabled={!dirty || busy}
            className="h-11 px-4 rounded-full bg-[#1C1C20] text-[#C7C7CC] text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-all disabled:opacity-40 cursor-pointer shrink-0"
            title="Reset color"
            aria-label="Reset color"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 h-11 rounded-full bg-[#F5F5F7] text-black text-[13px] font-bold flex items-center justify-center active:scale-[0.98] transition-transform cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
