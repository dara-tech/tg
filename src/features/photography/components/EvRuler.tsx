'use client';
import { useRef } from 'react';
import { signedValue } from '../engine/films';

interface EvRulerProps {
  ev: number;
  onChange: (ev: number) => void;
}

const MIN = -2;
const MAX = 2;

export function EvRuler({ ev, onChange }: EvRulerProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const setFromClientY = (clientY: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    const raw = MAX - ratio * (MAX - MIN);
    const snapped = Math.round(raw * 3) / 3;
    onChange(Math.max(MIN, Math.min(MAX, snapped)));
  };

  const knobRatio = (MAX - ev) / (MAX - MIN);

  return (
    <div className="flex flex-col items-center gap-1.5 select-none">
      <div
        ref={trackRef}
        role="slider"
        aria-label="Exposure compensation"
        aria-valuemin={MIN}
        aria-valuemax={MAX}
        aria-valuenow={ev}
        tabIndex={0}
        className="relative h-[168px] w-11 touch-none cursor-ns-resize"
        onPointerDown={(e) => {
          draggingRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          setFromClientY(e.clientY);
        }}
        onPointerMove={(e) => {
          if (draggingRef.current) setFromClientY(e.clientY);
        }}
        onPointerUp={(e) => {
          draggingRef.current = false;
          try {
            e.currentTarget.releasePointerCapture(e.pointerId);
          } catch {
            // capture already released (e.g. pointer cancelled by the OS)
          }
        }}
        onPointerCancel={(e) => {
          draggingRef.current = false;
          try {
            e.currentTarget.releasePointerCapture(e.pointerId);
          } catch {
            // capture already released
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            onChange(Math.min(MAX, Math.round((ev + 1 / 3) * 3) / 3));
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            onChange(Math.max(MIN, Math.round((ev - 1 / 3) * 3) / 3));
          }
        }}
      >
        <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-px bg-white/25" />
        {[2, 1, 0, -1, -2].map((tick) => {
          const ratio = (MAX - tick) / (MAX - MIN);
          return (
            <div
              key={tick}
              className="absolute left-1/2 -translate-x-1/2 flex items-center gap-1"
              style={{ top: `${ratio * 100}%` }}
            >
              <span className="w-2 h-px bg-white/45" />
              <span className="text-[9px] font-mono text-white/60 -translate-y-1/2 leading-none">
                {tick > 0 ? `+${tick}` : tick}
              </span>
            </div>
          );
        })}
        <div
          className="absolute left-1/2 w-3.5 h-3.5 rounded-full bg-white  ring-2 ring-black/30 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
          style={{ top: `${knobRatio * 100}%` }}
        />
      </div>
      <button
        type="button"
        onDoubleClick={() => onChange(0)}
        onClick={() => onChange(0)}
        className="px-2 py-1 rounded-full bg-black/50 backdrop-blur-md border border-white/15 text-[10px] font-mono font-bold text-white/90 active:scale-95 cursor-pointer"
        title="Tap to reset exposure"
      >
        EV {signedValue(ev, 1)}
      </button>
    </div>
  );
}
