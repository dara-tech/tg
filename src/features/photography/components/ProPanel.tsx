'use client';
import {
  X,
  Check,
  Minus,
  Camera,
  Crosshair,
  Sun,
  Gauge,
  LayoutGrid,
} from 'lucide-react';
import clsx from 'clsx';
import type { GridStyle } from '../engine/films';
import { GRID_STYLES, signedValue } from '../engine/films';
import type { HwCapabilities, HwRange, VideoInputInfo } from '../engine/hardware';

interface ProPanelProps {
  isOpen: boolean;
  onClose: () => void;
  lenses: VideoInputInfo[];
  activeDeviceId: string | null;
  onSelectLens: (deviceId: string) => void;
  zoom: number;
  zoomRange: { min: number; max: number; step: number };
  zoomMode: string;
  onZoomChange: (v: number) => void;
  hwCaps: HwCapabilities | null;
  hwEv: number;
  hwEvRange: HwRange | null;
  onHwEvChange: (v: number) => void;
  grid: GridStyle;
  onGridChange: (g: GridStyle) => void;
  streamInfo: { width: number; height: number; frameRate: number } | null;
}

function CapRow({
  label,
  ok,
  detail,
}: {
  label: string;
  ok: boolean;
  detail?: string;
}) {
  return (
    <div className="flex items-center justify-between py-1.5 border-b border-white/[0.06] last:border-b-0">
      <span className="text-[11px] font-semibold text-white/70">{label}</span>
      <span
        className={clsx(
          'flex items-center gap-1 text-[10px] font-mono font-bold',
          ok ? 'text-emerald-400' : 'text-white/30'
        )}
      >
        {ok ? <Check className="w-3 h-3" /> : <Minus className="w-3 h-3" />}
        {detail ?? (ok ? 'Available' : 'Unsupported')}
      </span>
    </div>
  );
}

export function ProPanel({
  isOpen,
  onClose,
  lenses,
  activeDeviceId,
  onSelectLens,
  zoom,
  zoomRange,
  zoomMode,
  onZoomChange,
  hwCaps,
  hwEv,
  hwEvRange,
  onHwEvChange,
  grid,
  onGridChange,
  streamInfo,
}: ProPanelProps) {
  if (!isOpen) return null;

  const zoomText = zoom < 1 ? '.5' : `${Number(zoom.toFixed(1))}×`;

  return (
    <div className="fixed inset-0 z-[170] flex flex-col justify-end select-none">
      <button
        type="button"
        aria-label="Close Pro Controls"
        onClick={onClose}
        className="absolute inset-0 bg-black/55 backdrop-blur-[2px] animate-in fade-in duration-200 cursor-default"
      />
      <div className="relative w-full max-h-[86vh] overflow-y-auto scrollbar-hide rounded-t-[28px] bg-[#141416]/95 backdrop-blur-xl border-t border-white/10 px-4 pt-2.5 pb-[max(env(safe-area-inset-bottom),18px)]  animate-in slide-in-from-bottom-4 duration-200">
        <div className="w-9 h-1 rounded-full bg-white/25 mx-auto mb-3" />

        {/* Header */}
        <div className="flex items-center justify-between mb-3.5">
          <div className="flex items-center gap-2">
            <Gauge className="w-4.5 h-4.5 text-[#FF453A]" />
            <h2 className="text-white text-lg font-bold tracking-tight">Pro Controls</h2>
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

        {/* Lenses */}
        <div className="mb-3.5">
          <div className="flex items-center gap-1.5 mb-2">
            <Camera className="w-3.5 h-3.5 text-white/50" />
            <span className="text-[10px] font-bold uppercase tracking-wider text-white/50">
              Camera lenses
            </span>
          </div>
          {lenses.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {lenses.map((lens) => {
                const selected = activeDeviceId
                  ? lens.deviceId === activeDeviceId
                  : false;
                return (
                  <button
                    key={lens.deviceId}
                    type="button"
                    onClick={() => onSelectLens(lens.deviceId)}
                    className={clsx(
                      'h-10 px-3.5 rounded-full text-xs font-bold transition-all active:scale-95 cursor-pointer border flex flex-col items-center justify-center leading-none gap-0.5',
                      selected
                        ? 'bg-white text-black border-white'
                        : 'bg-white/[0.06] text-white/80 border-white/10'
                    )}
                    title={lens.label}
                  >
                    <span>{lens.lensLabel}</span>
                    <span
                      className={clsx(
                        'text-[8px] font-medium max-w-[92px] truncate',
                        selected ? 'text-black/60' : 'text-white/40'
                      )}
                    >
                      {lens.label}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-[11px] text-white/45">
              Camera labels appear after camera access is granted on this device.
            </p>
          )}
        </div>

        {/* Zoom */}
        <div className="rounded-2xl bg-white/[0.05] border border-white/10 p-3.5 mb-3">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-white/60">
              Zoom
            </span>
            <span className="flex items-center gap-2">
              <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-white/40">
                {zoomMode}
              </span>
              <span className="text-[11px] font-mono font-bold text-[#FF453A]">{zoomText}</span>
            </span>
          </div>
          <input
            type="range"
            min={zoomRange.min}
            max={zoomRange.max}
            step={zoomRange.step}
            value={Math.min(zoomRange.max, Math.max(zoomRange.min, zoom))}
            onChange={(e) => onZoomChange(Number(e.target.value))}
            aria-label="Zoom"
            className="w-full accent-[#FF453A] cursor-pointer"
          />
          <div className="flex justify-between text-[9px] font-mono text-white/35 mt-0.5">
            <span>{zoomRange.min}×</span>
            {hwCaps?.zoom && (
              <span>
                Sensor zoom {Number(hwCaps.zoom.min.toFixed(1))}–
                {Number(hwCaps.zoom.max.toFixed(1))}×
              </span>
            )}
            <span>{zoomRange.max}×</span>
          </div>
        </div>

        {/* Sensor exposure compensation */}
        {hwEvRange && (
          <div className="rounded-2xl bg-white/[0.05] border border-white/10 p-3.5 mb-3">
            <div className="flex items-center justify-between mb-1.5">
              <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-white/60">
                <Sun className="w-3.5 h-3.5" />
                Sensor exposure
              </span>
              <span className="flex items-center gap-2">
                <span className="text-[11px] font-mono font-bold text-[#FF453A]">
                  {signedValue(hwEv, 1)} EV
                </span>
                <button
                  type="button"
                  onClick={() => onHwEvChange(0)}
                  className="h-6 px-2 rounded-full bg-white/10 text-[10px] font-semibold text-white/70 active:scale-95 cursor-pointer"
                >
                  Auto
                </button>
              </span>
            </div>
            <input
              type="range"
              min={hwEvRange.min}
              max={hwEvRange.max}
              step={hwEvRange.step}
              value={Math.min(hwEvRange.max, Math.max(hwEvRange.min, hwEv))}
              onChange={(e) => onHwEvChange(Number(e.target.value))}
              aria-label="Sensor exposure compensation"
              className="w-full accent-[#FF453A] cursor-pointer"
            />
            <p className="text-[10px] text-white/40 mt-1">
              Drives real sensor auto-exposure on this device (
              {hwEvRange.min > 0 ? `+${hwEvRange.min}` : hwEvRange.min} to{' '}
              {hwEvRange.max > 0 ? `+${hwEvRange.max}` : hwEvRange.max} EV)
            </p>
          </div>
        )}

        {/* Grid */}
        <div className="rounded-2xl bg-white/[0.05] border border-white/10 p-3.5 mb-3">
          <div className="flex items-center gap-1.5 mb-2">
            <LayoutGrid className="w-3.5 h-3.5 text-white/50" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-white/60">
              Viewfinder grid
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {GRID_STYLES.map((g) => {
              const selected = grid === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onGridChange(g.id)}
                  className={clsx(
                    'h-9 px-3.5 rounded-full text-xs font-semibold transition-all active:scale-95 cursor-pointer border',
                    selected
                      ? 'bg-white text-black border-white'
                      : 'bg-white/[0.06] text-white/70 border-white/10'
                  )}
                >
                  {g.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Hardware access diagnostics */}
        <div className="rounded-2xl bg-white/[0.05] border border-white/10 p-3.5">
          <div className="flex items-center gap-1.5 mb-1.5">
            <Crosshair className="w-3.5 h-3.5 text-white/50" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-white/60">
              Hardware access
            </span>
          </div>
          <div className="mb-1">
            <CapRow
              label="Live stream"
              ok={Boolean(streamInfo && streamInfo.width > 0)}
              detail={
                streamInfo && streamInfo.width > 0
                  ? `${streamInfo.width}×${streamInfo.height} · ${Math.round(streamInfo.frameRate) || 30} fps`
                  : 'No stream'
              }
            />
            <CapRow
              label="Camera lenses detected"
              ok={lenses.length > 1}
              detail={`${lenses.length || 1}`}
            />
            <CapRow
              label="Sensor zoom"
              ok={Boolean(hwCaps?.zoom)}
              detail={
                hwCaps?.zoom
                  ? `${Number(hwCaps.zoom.min.toFixed(1))}–${Number(hwCaps.zoom.max.toFixed(1))}×`
                  : undefined
              }
            />
            <CapRow
              label="Sensor exposure comp."
              ok={Boolean(hwCaps?.exposureCompensation)}
              detail={
                hwCaps?.exposureCompensation
                  ? `${hwCaps.exposureCompensation.min}…+${hwCaps.exposureCompensation.max}`
                  : undefined
              }
            />
            <CapRow label="Hardware torch" ok={Boolean(hwCaps?.torch)} />
            <CapRow label="Focus modes" ok={Boolean(hwCaps?.focusMode)} />
            <CapRow label="White balance modes" ok={Boolean(hwCaps?.whiteBalanceMode)} />
            <CapRow
              label="Frame rate cap"
              ok={Boolean(hwCaps?.frameRate && hwCaps.frameRate.max > 30)}
              detail={
                hwCaps?.frameRate
                  ? `${hwCaps.frameRate.min}–${hwCaps.frameRate.max} fps`
                  : undefined
              }
            />
          </div>
          <p className="text-[10px] text-white/40 leading-relaxed mt-2">
            Controls marked unavailable are not exposed by this browser engine. HDR and Night
            mode automatically compensate in software when sensor exposure bracketing is absent.
          </p>
        </div>
      </div>
    </div>
  );
}
