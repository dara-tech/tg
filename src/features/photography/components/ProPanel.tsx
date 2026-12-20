'use client';
import {
  Check,
  Minus,
  Camera,
  Crosshair,
  Sun,
  LayoutGrid,
} from 'lucide-react';
import clsx from 'clsx';
import type { GridStyle } from '../engine/films';
import { GRID_STYLES, signedValue } from '../engine/films';
import type { HwCapabilities, HwRange, VideoInputInfo } from '../engine/hardware';

export interface ProPanelBodyProps {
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

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[9px] font-mono font-bold uppercase tracking-[0.14em] text-[#7C7C82] px-0.5 pt-2 pb-1">
      {children}
    </p>
  );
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
    <div className="flex items-center justify-between py-1.5">
      <span className="text-[11px] font-semibold text-[#C7C7CC]">{label}</span>
      <span
        className={clsx(
          'flex items-center gap-1 text-[10px] font-mono font-bold',
          ok ? 'text-[#30D158]' : 'text-white/30'
        )}
      >
        {ok ? <Check className="w-3 h-3" /> : <Minus className="w-3 h-3" />}
        {detail ?? (ok ? 'Available' : 'Unsupported')}
      </span>
    </div>
  );
}

export function ProPanelBody({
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
}: ProPanelBodyProps) {
  const zoomText = zoom < 1 ? '.5' : `${Number(zoom.toFixed(1))}×`;

  return (
    <div className="flex flex-col gap-1.5">
      {/* Lenses */}
      <SectionLabel>Lenses</SectionLabel>
      {lenses.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          {lenses.map((lens) => {
            const selected = activeDeviceId ? lens.deviceId === activeDeviceId : false;
            return (
              <button
                key={lens.deviceId}
                type="button"
                onClick={() => onSelectLens(lens.deviceId)}
                className={clsx(
                  'flex items-center justify-between px-3 py-2.5 rounded-[14px] text-left active:scale-[0.99] transition-colors cursor-pointer',
                  selected ? 'bg-[#26262B]' : 'bg-[#1C1C20]'
                )}
                title={lens.label}
              >
                <span className="text-xs font-semibold text-white">
                  {lens.lensLabel}
                  <small className="text-[10px] text-[#8E8E93] font-medium ml-1.5">{lens.label}</small>
                </span>
                <span
                  className={clsx(
                    'w-[18px] h-[18px] rounded-full flex items-center justify-center shrink-0',
                    selected ? 'bg-[#F5F5F7] text-black' : 'opacity-0 text-black'
                  )}
                >
                  <Check className="w-3 h-3" strokeWidth={2.6} />
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <p className="text-[11px] text-[#8E8E93] px-0.5">
          Camera labels appear after camera access is granted on this device.
        </p>
      )}

      {/* Zoom */}
      <SectionLabel>Zoom</SectionLabel>
      <div className="rounded-2xl bg-[#1C1C20] p-3.5">
        <div className="flex items-center justify-between mb-1">
          <span className="text-[11px] font-semibold text-[#C7C7CC]">Zoom</span>
          <span className="flex items-center gap-2">
            <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-[#7C7C82]">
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
        <div className="flex justify-between text-[9px] font-mono text-[#7C7C82] mt-0.5">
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
        <div className="rounded-2xl bg-[#1C1C20] p-3.5">
          <div className="flex items-center justify-between mb-1">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#C7C7CC]">
              <Sun className="w-3.5 h-3.5 text-[#7C7C82]" />
              Sensor exposure
            </span>
            <span className="flex items-center gap-2">
              <span className="text-[11px] font-mono font-bold text-[#FF453A]">
                {signedValue(hwEv, 1)} EV
              </span>
              <button
                type="button"
                onClick={() => onHwEvChange(0)}
                className="h-6 px-2 rounded-full bg-[#26262B] text-[10px] font-semibold text-[#C7C7CC] active:scale-95 cursor-pointer"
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
          <p className="text-[10px] text-[#7C7C82] mt-1">
            Drives real sensor auto-exposure on this device (
            {hwEvRange.min > 0 ? `+${hwEvRange.min}` : hwEvRange.min} to{' '}
            {hwEvRange.max > 0 ? `+${hwEvRange.max}` : hwEvRange.max} EV)
          </p>
        </div>
      )}

      {/* Grid */}
      <SectionLabel>Viewfinder grid</SectionLabel>
      <div className="rounded-2xl bg-[#1C1C20] p-3.5">
        <div className="flex items-center gap-1.5 mb-2">
          <LayoutGrid className="w-3.5 h-3.5 text-[#7C7C82]" />
          <span className="text-[11px] font-semibold text-[#C7C7CC]">Grid style</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {GRID_STYLES.map((g) => {
            const selected = grid === g.id;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => onGridChange(g.id)}
                className={clsx(
                  'h-8 px-3 rounded-full text-[11px] font-bold transition-all active:scale-95 cursor-pointer',
                  selected ? 'bg-[#F5F5F7] text-black' : 'bg-[#26262B] text-[#C7C7CC]'
                )}
              >
                {g.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Hardware access diagnostics */}
      <SectionLabel>Hardware access</SectionLabel>
      <div className="rounded-2xl bg-[#1C1C20] p-3.5">
        <div className="flex items-center gap-1.5 mb-1">
          <Crosshair className="w-3.5 h-3.5 text-[#7C7C82]" />
          <span className="text-[11px] font-semibold text-[#C7C7CC]">Diagnostics</span>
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
        <p className="text-[10px] text-[#7C7C82] leading-relaxed mt-2">
          Controls marked unavailable are not exposed by this browser engine. HDR and Night
          mode automatically compensate in software when sensor exposure bracketing is absent.
        </p>
      </div>
    </div>
  );
}
