'use client';
import { useState } from 'react';
import { X, Sun, RotateCcw, RefreshCw, ArrowLeft, ArrowRight, ArrowUp, ArrowDown } from 'lucide-react';
import clsx from 'clsx';

interface ReviewStudioSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onApply: (opts: { dx: number; dy: number; intensity: number }) => void;
  onReset: () => void;
  busy: boolean;
  active: boolean;
}

const DIRECTIONS: Array<{ id: string; label: string; dx: number; dy: number; Icon: typeof Sun }> = [
  { id: 'left', label: 'Left', dx: -1, dy: 0, Icon: ArrowLeft },
  { id: 'top', label: 'Top', dx: 0, dy: -1, Icon: ArrowUp },
  { id: 'right', label: 'Right', dx: 1, dy: 0, Icon: ArrowRight },
  { id: 'bottom', label: 'Bottom', dx: 0, dy: 1, Icon: ArrowDown },
];

export function ReviewStudioSheet({
  isOpen,
  onClose,
  onApply,
  onReset,
  busy,
  active,
}: ReviewStudioSheetProps) {
  const [dx, setDx] = useState<number>(1);
  const [dy, setDy] = useState<number>(0);
  const [intensity, setIntensity] = useState<number>(60);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[170] flex flex-col justify-end select-none">
      <button
        type="button"
        aria-label="Close AI Studio"
        onClick={onClose}
        className="absolute inset-0 bg-black/55 backdrop-blur-[2px] animate-in fade-in duration-200 cursor-default"
      />
      <div className="relative w-full max-h-[84vh] overflow-y-auto scrollbar-hide rounded-t-[28px] bg-[#141416]/95 backdrop-blur-xl border-t border-white/10 px-4 pt-2.5 pb-[max(env(safe-area-inset-bottom),18px)] animate-in slide-in-from-bottom-4 duration-200">
        <div className="w-9 h-1 rounded-full bg-white/25 mx-auto mb-3" />

        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Sun className="w-4.5 h-4.5 text-[#FF453A]" />
            <h2 className="text-white text-lg font-bold tracking-tight">AI Relighting</h2>
            {active && (
              <span className="text-[9px] font-mono font-bold text-[#FF453A] uppercase tracking-widest border border-[#FF453A]/50 rounded px-1.5 py-0.5">
                Applied
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-full bg-white/[0.08] border border-white/10 flex items-center justify-center text-white/80 active:scale-95 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-2xl bg-white/[0.05] border border-white/10 p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-white/40 mb-2">
            Light direction
          </p>
          <div className="grid grid-cols-4 gap-1.5">
            {DIRECTIONS.map((d) => {
              const selected = dx === d.dx && dy === d.dy;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    setDx(d.dx);
                    setDy(d.dy);
                  }}
                  className={clsx(
                    'h-12 rounded-xl border flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-all cursor-pointer',
                    selected
                      ? 'bg-[#FF453A]/15 border-[#FF453A]/70 text-white'
                      : 'bg-white/[0.05] border-white/10 text-white/65'
                  )}
                >
                  <d.Icon className="w-4 h-4" />
                  <span className="text-[9px] font-bold uppercase tracking-wider">{d.label}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-3">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-semibold text-white/70">Intensity</span>
              <span className="text-[11px] font-mono font-bold text-white">{intensity}%</span>
            </div>
            <input
              type="range"
              min={10}
              max={100}
              step={5}
              value={intensity}
              onChange={(e) => setIntensity(parseFloat(e.target.value))}
              className="w-full accent-[#FF453A] cursor-pointer"
            />
          </div>

          <p className="text-[10px] text-white/45 mt-2 leading-snug">
            Rebalances lighting from the reconstructed surface shading. Apply re-renders this photo;
            Reset restores the original lighting.
          </p>
        </div>

        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={onReset}
            disabled={busy || !active}
            className="h-11 px-4 rounded-full bg-white/10 border border-white/15 text-white text-xs font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-all disabled:opacity-40 cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={() => onApply({ dx, dy, intensity })}
            disabled={busy}
            className="flex-1 h-11 rounded-full bg-[#FF453A] text-white text-sm font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-60 cursor-pointer"
          >
            {busy ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Sun className="w-4 h-4" />
            )}
            <span>{busy ? 'Relighting…' : 'Apply relight'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
