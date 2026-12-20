'use client';
import { Check, X } from 'lucide-react';
import clsx from 'clsx';
import {
  FILM_SIMS,
  signedValue,
  type FilmLook,
  type FilmRecipe,
  type FilmSimId,
} from '../engine/films';
import type { HwCapabilities, HwRange, VideoInputInfo } from '../engine/hardware';
import type { CoachInfo, SceneInsight } from '../engine/scene';
import { formatShutterLabel } from '../engine/cameraOs';
import { LookControlsBody } from './QMenuSheet';
import { ProPanelBody } from './ProPanel';
import { CameraOsBody } from './CameraOsSheet';

export type ControlsTab = 'look' | 'pro' | 'os';

const TABS: Array<{ id: ControlsTab; label: string }> = [
  { id: 'look', label: 'Look' },
  { id: 'pro', label: 'Pro' },
  { id: 'os', label: 'Camera OS' },
];

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[9px] font-mono font-bold uppercase tracking-[0.14em] text-[#7C7C82] px-0.5 pt-2 pb-1">
      {children}
    </p>
  );
}

/* ------------------------------------------------------------------ */
/* Film simulation picker sheet                                        */
/* ------------------------------------------------------------------ */

interface FilmPickerSheetProps {
  isOpen: boolean;
  onClose: () => void;
  value: FilmSimId;
  onChange: (id: FilmSimId) => void;
}

export function FilmPickerSheet({ isOpen, onClose, value, onChange }: FilmPickerSheetProps) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-[170] flex flex-col justify-end select-none">
      <button
        type="button"
        aria-label="Close Film simulation"
        onClick={onClose}
        className="absolute inset-0 bg-black/55 backdrop-blur-[2px] animate-in fade-in duration-200 cursor-default"
      />
      <div className="relative w-full max-h-[74vh] flex flex-col rounded-t-[26px] bg-[#161619] animate-in slide-in-from-bottom-4 duration-200 overflow-hidden pb-[max(env(safe-area-inset-bottom),18px)]">
        <div className="w-[38px] h-1 rounded-full bg-[#8E8E93]/35 mx-auto mt-2.5 mb-1 shrink-0" />
        <div className="flex items-center justify-between px-4 pt-1.5 pb-2.5 shrink-0">
          <h2 className="text-[16px] font-bold tracking-tight text-white">Film simulation</h2>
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
          {FILM_SIMS.map((f) => {
            const selected = value === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  onChange(f.id);
                  onClose();
                }}
                className={clsx(
                  'flex items-center gap-3 p-2.5 rounded-[15px] text-left transition-colors active:scale-[0.99] cursor-pointer',
                  selected ? 'bg-[#26262B]' : 'bg-[#1C1C20]'
                )}
              >
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: f.dot }} />
                <span className="flex-1 min-w-0 flex flex-col gap-px">
                  <span className="text-[12.5px] font-bold text-white">{f.name}</span>
                  <span className="text-[10px] text-[#8E8E93] truncate">{f.description}</span>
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
          <p className="text-[10px] leading-normal text-[#636368] text-center px-1 pt-2">
            Film, grain and color bake into every shot. Tone, WB and more live in Controls.
          </p>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Unified Controls sheet: Look · Pro · Camera OS                      */
/* ------------------------------------------------------------------ */

export interface ControlsSheetProps {
  isOpen: boolean;
  onClose: () => void;
  tab: ControlsTab;
  onTabChange: (tab: ControlsTab) => void;
  look: FilmLook;
  onUpdate: (patch: Partial<FilmLook>) => void;
  recipes: FilmRecipe[];
  activeRecipeId: string | null;
  onCycleRecipe: () => void;
  onApplyRecipe: (id: string) => void;
  onSaveRecipe: (name: string) => void;
  onToggleLevel: () => void;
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
  grid: FilmLook['grid'];
  onGridChange: (g: FilmLook['grid']) => void;
  streamInfo: { width: number; height: number; frameRate: number } | null;
  scene: SceneInsight | null;
  coach: CoachInfo | null;
  motion: { score: number; shutterLabel: string } | null;
  onApplyAssistant: (settings: Partial<FilmLook>) => void;
  proHud: boolean;
  onToggleProHud: () => void;
  showHistogram: boolean;
  onToggleHistogram: () => void;
  showEvRuler: boolean;
  onToggleEvRuler: () => void;
  torchOn: boolean;
  onToggleTorch: () => void;
  focalMm: number;
}

function ToolPill({
  label,
  on,
  onToggle,
}: {
  label: string;
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onToggle}
      className={clsx(
        'h-8 px-3 rounded-full text-[11px] font-bold transition-all active:scale-95 cursor-pointer',
        on ? 'bg-[#F5F5F7] text-black' : 'bg-[#1C1C20] text-[#C7C7CC]'
      )}
    >
      {label}
    </button>
  );
}

export function ControlsSheet({
  isOpen,
  onClose,
  tab,
  onTabChange,
  look,
  onUpdate,
  recipes,
  activeRecipeId,
  onCycleRecipe,
  onApplyRecipe,
  onSaveRecipe,
  onToggleLevel,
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
  scene,
  coach,
  motion,
  onApplyAssistant,
  proHud,
  onToggleProHud,
  showHistogram,
  onToggleHistogram,
  showEvRuler,
  onToggleEvRuler,
  torchOn,
  onToggleTorch,
  focalMm,
}: ControlsSheetProps) {
  if (!isOpen) return null;

  const readouts: Array<{ label: string; value: string }> = [
    { label: 'ISO', value: look.iso > 0 ? String(look.iso) : 'Auto' },
    { label: 'Shutter', value: look.shutter > 0 ? formatShutterLabel(look.shutter) : 'Auto' },
    { label: 'Focal', value: `${focalMm}mm` },
    { label: 'EV', value: signedValue(look.ev, 1) },
  ];

  return (
    <div className="fixed inset-0 z-[170] flex flex-col justify-end select-none">
      <button
        type="button"
        aria-label="Close Controls"
        onClick={onClose}
        className="absolute inset-0 bg-black/55 backdrop-blur-[2px] animate-in fade-in duration-200 cursor-default"
      />
      <div className="relative w-full h-[82vh] flex flex-col rounded-t-[26px] bg-[#161619] animate-in slide-in-from-bottom-4 duration-200 overflow-hidden pb-[max(env(safe-area-inset-bottom),18px)]">
        <div className="w-[38px] h-1 rounded-full bg-[#8E8E93]/35 mx-auto mt-2.5 mb-1 shrink-0" />
        <div className="flex items-center justify-between px-4 pt-1.5 pb-2.5 shrink-0">
          <h2 className="text-[16px] font-bold tracking-tight text-white">Controls</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1 w-[30px] h-[30px] rounded-full bg-[#232327] flex items-center justify-center text-[#A1A1A6] active:scale-95 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Section tabs */}
        <div
          className="mx-4 mb-2 grid grid-cols-3 gap-0.5 bg-[#17171A] rounded-[15px] p-[3px] shrink-0"
          role="tablist"
          aria-label="Controls sections"
        >
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onTabChange(t.id)}
                className={clsx(
                  'h-9 rounded-[12px] text-[11.5px] tracking-tight transition-colors cursor-pointer',
                  active
                    ? 'bg-[#2A2A2F] text-white font-bold'
                    : 'text-[#8E8E93] hover:text-white/80 font-semibold'
                )}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto scrollbar-hide px-4 pb-2 flex flex-col gap-1.5">
          {tab === 'look' && (
            <LookControlsBody
              look={look}
              onUpdate={onUpdate}
              recipes={recipes}
              activeRecipeId={activeRecipeId}
              onCycleRecipe={onCycleRecipe}
              onApplyRecipe={onApplyRecipe}
              onSaveRecipe={onSaveRecipe}
              onToggleLevel={onToggleLevel}
            />
          )}

          {tab === 'pro' && (
            <div className="flex flex-col gap-1.5">
              <SectionLabel>Heads-up display</SectionLabel>
              <button
                type="button"
                role="switch"
                aria-checked={proHud}
                onClick={onToggleProHud}
                className="flex items-center justify-between gap-2.5 w-full bg-[#1C1C20] rounded-[14px] px-3 py-2.5 cursor-pointer text-left"
              >
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-white">Pro HUD</span>
                  <span className="block text-[10px] text-[#8E8E93] mt-px">
                    Focal · shutter · ISO · WB · EV
                  </span>
                </span>
                <span
                  className={clsx(
                    'w-9 h-[22px] rounded-full flex items-center p-0.5 transition-colors shrink-0',
                    proHud ? 'bg-[#30D158]' : 'bg-[#2C2C31]'
                  )}
                >
                  <span
                    className={clsx(
                      'w-[18px] h-[18px] rounded-full bg-white transition-transform',
                      proHud ? 'translate-x-3.5' : 'translate-x-0'
                    )}
                  />
                </span>
              </button>

              <div className="grid grid-cols-4 gap-1.5 mt-1">
                {readouts.map((r) => (
                  <div key={r.label} className="bg-[#1C1C20] rounded-xl px-1.5 py-2 text-center">
                    <span className="block font-mono text-[8px] uppercase tracking-[0.1em] text-[#7C7C82]">
                      {r.label}
                    </span>
                    <span className="block text-[11.5px] font-bold text-white mt-0.5 tabular-nums truncate">
                      {r.value}
                    </span>
                  </div>
                ))}
              </div>

              <ProPanelBody
                lenses={lenses}
                activeDeviceId={activeDeviceId}
                onSelectLens={onSelectLens}
                zoom={zoom}
                zoomRange={zoomRange}
                zoomMode={zoomMode}
                onZoomChange={onZoomChange}
                hwCaps={hwCaps}
                hwEv={hwEv}
                hwEvRange={hwEvRange}
                onHwEvChange={onHwEvChange}
                grid={grid}
                onGridChange={onGridChange}
                streamInfo={streamInfo}
              />

              <SectionLabel>Live tools</SectionLabel>
              <div className="flex flex-wrap gap-1.5">
                <ToolPill label="Histogram" on={showHistogram} onToggle={onToggleHistogram} />
                <ToolPill label="EV ruler" on={showEvRuler} onToggle={onToggleEvRuler} />
                <ToolPill
                  label="Coach tips"
                  on={look.coach}
                  onToggle={() => onUpdate({ coach: !look.coach })}
                />
                <ToolPill label="Torch" on={torchOn} onToggle={onToggleTorch} />
              </div>
            </div>
          )}

          {tab === 'os' && (
            <CameraOsBody
              onClose={onClose}
              look={look}
              onUpdate={onUpdate}
              scene={scene}
              coach={coach}
              motion={motion}
              onApplyAssistant={onApplyAssistant}
            />
          )}
        </div>
      </div>
    </div>
  );
}
