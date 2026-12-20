'use client';
import { useState } from 'react';
import {
  Film,
  Grip,
  TrendingUp,
  SlidersHorizontal,
  Thermometer,
  Droplet,
  Aperture,
  RectangleHorizontal,
  SquareDashed,
  Timer,
  Layers,
  Camera,
  Contrast,
  Focus,
  Sun,
  Moon,
  Cpu,
  Scan,
} from 'lucide-react';
import clsx from 'clsx';
import {
  FILM_ASPECTS,
  FILM_SIMS,
  signedValue,
  type FilmLook,
  type FilmRecipe,
  type FilmSimId,
} from '../engine/films';

type TileId =
  | 'film'
  | 'grain'
  | 'tone'
  | 'ev'
  | 'wb'
  | 'color'
  | 'clarity'
  | 'detail'
  | 'aspect'
  | 'level'
  | 'timer'
  | 'bracket'
  | 'roll'
  | 'smart'
  | 'zebra'
  | 'peaking'
  | 'hdr'
  | 'night';

export interface LookControlsBodyProps {
  look: FilmLook;
  onUpdate: (patch: Partial<FilmLook>) => void;
  recipes: FilmRecipe[];
  activeRecipeId: string | null;
  onCycleRecipe: () => void;
  onApplyRecipe: (id: string) => void;
  onSaveRecipe: (name: string) => void;
  onToggleLevel: () => void;
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[9px] font-mono font-bold uppercase tracking-[0.14em] text-[#7C7C82] px-0.5 pt-2 pb-1">
      {children}
    </p>
  );
}

function SliderRow({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className="text-[11px] font-semibold text-[#C7C7CC]">{label}</span>
        <span className="text-[11px] font-mono font-bold text-[#FF453A]">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={label}
        className="w-full accent-[#FF453A] cursor-pointer"
      />
    </div>
  );
}

function ChipRow<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: Array<{ label: string; value: T }>;
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            onClick={() => onChange(opt.value)}
            className={clsx(
              'h-8 px-3 rounded-full text-[11px] font-bold transition-all active:scale-95 cursor-pointer',
              selected
                ? 'bg-[#F5F5F7] text-black'
                : 'bg-[#26262B] text-[#C7C7CC]'
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

function ToggleRow({
  title,
  detail,
  on,
  onToggle,
}: {
  title: string;
  detail: string;
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onToggle}
      className="flex items-center justify-between w-full text-left cursor-pointer"
    >
      <div className="text-left pr-3">
        <p className="text-[13px] font-semibold text-white">{title}</p>
        <p className="text-[10px] text-[#8E8E93] leading-snug">{detail}</p>
      </div>
      <span
        className={clsx(
          'w-10 h-6 rounded-full flex items-center p-0.5 transition-colors shrink-0',
          on ? 'bg-[#30D158]' : 'bg-[#2C2C31]'
        )}
      >
        <span
          className={clsx(
            'w-5 h-5 rounded-full bg-white transition-transform',
            on ? 'translate-x-4' : 'translate-x-0'
          )}
        />
      </span>
    </button>
  );
}

export function LookControlsBody({
  look,
  onUpdate,
  recipes,
  activeRecipeId,
  onCycleRecipe,
  onApplyRecipe,
  onSaveRecipe,
  onToggleLevel,
}: LookControlsBodyProps) {
  const [activeTile, setActiveTile] = useState<TileId>('film');
  const [saving, setSaving] = useState(false);
  const [recipeName, setRecipeName] = useState('');

  const sim = FILM_SIMS.find((s) => s.id === look.sim) ?? FILM_SIMS[0];
  const activeRecipe = recipes.find((r) => r.id === activeRecipeId) ?? null;
  const aspectLabel =
    FILM_ASPECTS.find((a) => Math.abs(a.value - look.aspect) < 0.01)?.label ?? '4:3';
  const wbLabel =
    look.wbShift === 0 ? '0' : look.wbShift > 0 ? `R+${look.wbShift}` : `B+${-look.wbShift}`;

  const tiles: Array<{
    id: TileId;
    label: string;
    value: string;
    Icon: React.ComponentType<{ className?: string }>;
    engaged: boolean;
  }> = [
    { id: 'film', label: 'Film', value: sim.short, Icon: Film, engaged: true },
    { id: 'grain', label: 'Grain', value: look.grain === 0 ? 'Off' : String(look.grain), Icon: Grip, engaged: look.grain > 0 },
    { id: 'tone', label: 'Tone', value: `${signedValue(look.shadow)}/${signedValue(look.highlight)}`, Icon: TrendingUp, engaged: look.shadow !== 0 || look.highlight !== 0 },
    { id: 'ev', label: 'EV', value: signedValue(look.ev, 1), Icon: SlidersHorizontal, engaged: look.ev !== 0 },
    { id: 'wb', label: 'WB', value: wbLabel, Icon: Thermometer, engaged: look.wbShift !== 0 },
    { id: 'color', label: 'Color', value: signedValue(look.color), Icon: Droplet, engaged: look.color !== 0 },
    { id: 'clarity', label: 'Clarity', value: signedValue(look.clarity), Icon: Aperture, engaged: look.clarity !== 0 },
    { id: 'detail', label: 'Detail', value: look.detail === 0 ? 'Off' : String(look.detail), Icon: Scan, engaged: look.detail > 0 },
    { id: 'aspect', label: 'Aspect', value: aspectLabel, Icon: RectangleHorizontal, engaged: Math.abs(look.aspect - 4 / 3) > 0.01 },
    { id: 'level', label: 'Level', value: look.level ? 'On' : 'Off', Icon: SquareDashed, engaged: look.level },
    { id: 'timer', label: 'Timer', value: look.timer === 0 ? 'Off' : `${look.timer}s`, Icon: Timer, engaged: look.timer !== 0 },
    { id: 'bracket', label: 'Bracket', value: look.bracket ? '3 sims' : 'Off', Icon: Layers, engaged: look.bracket },
    { id: 'roll', label: 'Roll', value: look.roll ? 'Film 36' : 'Off', Icon: Camera, engaged: look.roll },
    { id: 'smart', label: 'Smart', value: look.smart ? 'Auto' : 'Off', Icon: Cpu, engaged: look.smart },
    { id: 'zebra', label: 'Zebra', value: look.zebra ? 'On' : 'Off', Icon: Contrast, engaged: look.zebra },
    { id: 'peaking', label: 'Peaking', value: look.peaking ? 'On' : 'Off', Icon: Focus, engaged: look.peaking },
    { id: 'hdr', label: 'HDR', value: look.hdr ? 'Fusion' : 'Off', Icon: Sun, engaged: look.hdr },
    { id: 'night', label: 'Night', value: look.night ? '4 frames' : 'Off', Icon: Moon, engaged: look.night },
  ];

  const handleSaveClick = () => {
    if (!saving) {
      setSaving(true);
      return;
    }
    const finalName = recipeName.trim() || `Recipe ${recipes.length + 1}`;
    onSaveRecipe(finalName);
    setSaving(false);
    setRecipeName('');
  };

  return (
    <div className="flex flex-col gap-1.5">
      <SectionLabel>Look &amp; tone</SectionLabel>
      <div className="grid grid-cols-4 gap-1.5">
        {tiles.map((tile) => {
          const selected = activeTile === tile.id;
          return (
            <button
              key={tile.id}
              type="button"
              onClick={() => setActiveTile(tile.id)}
              className={clsx(
                'rounded-2xl pt-2.5 pb-2 px-1 flex flex-col items-center gap-1.5 active:scale-95 transition-all cursor-pointer',
                selected ? 'bg-[#FF453A]/15' : 'bg-[#1C1C20]'
              )}
            >
              <tile.Icon className={clsx('w-[18px] h-[18px]', selected ? 'text-[#FF453A]' : 'text-white/80')} />
              <span
                className={clsx(
                  'text-[9.5px] font-bold tracking-wider uppercase leading-none',
                  selected ? 'text-white' : 'text-white/80'
                )}
              >
                {tile.label}
              </span>
              <span
                className={clsx(
                  'text-[9.5px] font-mono leading-none truncate max-w-full',
                  tile.engaged ? 'text-[#FF453A]' : 'text-[#7C7C82]'
                )}
              >
                {tile.value}
              </span>
            </button>
          );
        })}
      </div>

      {/* Active tile control panel */}
      <div className="mt-0.5 rounded-2xl bg-[#1C1C20] p-3.5 min-h-[68px] flex flex-col justify-center">
        {activeTile === 'film' && (
          <ChipRow
            options={FILM_SIMS.map((s) => ({ label: s.name, value: s.id as FilmSimId }))}
            value={look.sim}
            onChange={(simId) => onUpdate({ sim: simId })}
          />
        )}
        {activeTile === 'grain' && (
          <SliderRow
            label="Film grain"
            value={look.grain}
            min={0}
            max={100}
            step={5}
            display={look.grain === 0 ? 'Off' : String(look.grain)}
            onChange={(grain) => onUpdate({ grain })}
          />
        )}
        {activeTile === 'tone' && (
          <div className="space-y-3">
            <SliderRow
              label="Shadow tone"
              value={look.shadow}
              min={-2}
              max={2}
              step={1}
              display={signedValue(look.shadow)}
              onChange={(shadow) => onUpdate({ shadow })}
            />
            <SliderRow
              label="Highlight tone"
              value={look.highlight}
              min={-2}
              max={2}
              step={1}
              display={signedValue(look.highlight)}
              onChange={(highlight) => onUpdate({ highlight })}
            />
          </div>
        )}
        {activeTile === 'ev' && (
          <SliderRow
            label="Exposure comp."
            value={look.ev}
            min={-2}
            max={2}
            step={1 / 3}
            display={signedValue(look.ev, 1)}
            onChange={(ev) => onUpdate({ ev })}
          />
        )}
        {activeTile === 'wb' && (
          <SliderRow
            label="White balance shift"
            value={look.wbShift}
            min={-4}
            max={4}
            step={1}
            display={wbLabel}
            onChange={(wbShift) => onUpdate({ wbShift })}
          />
        )}
        {activeTile === 'color' && (
          <SliderRow
            label="Color"
            value={look.color}
            min={-2}
            max={2}
            step={1}
            display={signedValue(look.color)}
            onChange={(color) => onUpdate({ color })}
          />
        )}
        {activeTile === 'clarity' && (
          <SliderRow
            label="Clarity"
            value={look.clarity}
            min={-2}
            max={2}
            step={1}
            display={signedValue(look.clarity)}
            onChange={(clarity) => onUpdate({ clarity })}
          />
        )}
        {activeTile === 'detail' && (
          <SliderRow
            label="Detail sharpening"
            value={look.detail}
            min={0}
            max={100}
            step={5}
            display={look.detail === 0 ? 'Off' : String(look.detail)}
            onChange={(detail) => onUpdate({ detail })}
          />
        )}
        {activeTile === 'aspect' && (
          <ChipRow
            options={FILM_ASPECTS.map((a) => ({ label: a.label, value: a.value }))}
            value={look.aspect}
            onChange={(aspect) => onUpdate({ aspect })}
          />
        )}
        {activeTile === 'level' && (
          <ToggleRow
            title="Horizon level"
            detail="Shows a level line over the viewfinder"
            on={look.level}
            onToggle={onToggleLevel}
          />
        )}
        {activeTile === 'timer' && (
          <ChipRow
            options={[
              { label: 'Off', value: 0 },
              { label: '3 seconds', value: 3 },
              { label: '10 seconds', value: 10 },
            ]}
            value={look.timer}
            onChange={(timer) => onUpdate({ timer: timer as FilmLook['timer'] })}
          />
        )}
        {activeTile === 'bracket' && (
          <ToggleRow
            title="Film bracketing"
            detail="One shutter saves 3 film looks"
            on={look.bracket}
            onToggle={() => onUpdate({ bracket: !look.bracket })}
          />
        )}
        {activeTile === 'roll' && (
          <ToggleRow
            title="Film roll counter"
            detail="Counts frames per 36-shot roll"
            on={look.roll}
            onToggle={() => onUpdate({ roll: !look.roll })}
          />
        )}
        {activeTile === 'smart' && (
          <ToggleRow
            title="Smart capture"
            detail="Detects low light or high contrast and picks Night or HDR automatically"
            on={look.smart}
            onToggle={() => onUpdate({ smart: !look.smart })}
          />
        )}
        {activeTile === 'zebra' && (
          <ToggleRow
            title="Highlight zebra"
            detail="Marks blown highlights on the preview"
            on={look.zebra}
            onToggle={() => onUpdate({ zebra: !look.zebra })}
          />
        )}
        {activeTile === 'peaking' && (
          <ToggleRow
            title="Focus peaking"
            detail="Outlines sharp in-focus edges in red"
            on={look.peaking}
            onToggle={() => onUpdate({ peaking: !look.peaking })}
          />
        )}
        {activeTile === 'hdr' && (
          <ToggleRow
            title="HDR exposure fusion"
            detail={`Merges 3 exposures (${look.htpBracket ? '−2 / 0 / +2' : '−1 / 0 / +1'} EV) into one frame`}
            on={look.hdr}
            onToggle={() =>
              onUpdate(look.hdr ? { hdr: false } : { hdr: true, night: false })
            }
          />
        )}
        {activeTile === 'night' && (
          <ToggleRow
            title="Night mode"
            detail="Stacks 4 frames to cut noise in low light"
            on={look.night}
            onToggle={() =>
              onUpdate(look.night ? { night: false } : { night: true, hdr: false })
            }
          />
        )}
      </div>

      {/* Highlight protection */}
      <div className="flex items-center gap-1.5 pt-2 px-0.5">
        <span className="text-[9px] font-mono font-bold uppercase tracking-[0.14em] text-[#7C7C82]">
          Highlight protection
        </span>
        <span className="px-1.5 py-px rounded-full bg-[#30D158]/15 text-[#30D158] text-[8px] font-mono font-bold uppercase tracking-[0.08em]">
          New
        </span>
      </div>
      <div className="rounded-2xl bg-[#1C1C20] p-3.5 flex flex-col gap-3.5">
        <ToggleRow
          title="Auto highlight guard"
          detail="Pulls exposure down when bright lights start clipping"
          on={look.htpGuard}
          onToggle={() => onUpdate({ htpGuard: !look.htpGuard })}
        />
        <SliderRow
          label="Filmic roll-off strength"
          value={look.htpRolloff}
          min={0}
          max={100}
          step={5}
          display={look.htpRolloff === 0 ? 'Off' : `${look.htpRolloff}%`}
          onChange={(htpRolloff) => onUpdate({ htpRolloff })}
        />
        <ToggleRow
          title="HDR bracket −2 / 0 / +2 EV"
          detail="Uses a dark exposure to recover burnt lights · needs sensor exposure comp."
          on={look.htpBracket}
          onToggle={() => onUpdate({ htpBracket: !look.htpBracket })}
        />
        <ToggleRow
          title="Chroma-safe saturation"
          detail="Bright colours compress toward luma so they never clip to white"
          on={look.htpChroma}
          onToggle={() => onUpdate({ htpChroma: !look.htpChroma })}
        />
      </div>
      <p className="text-[10px] leading-normal text-[#636368] px-0.5">
        Applies to live preview and capture. Zebra stripes still show any pixels that truly clip.
      </p>

      {/* Recipes */}
      <div className="flex items-center justify-between pt-2 px-0.5">
        <span className="text-[9px] font-mono font-bold uppercase tracking-[0.14em] text-[#7C7C82]">
          Recipes
        </span>
        <button
          type="button"
          onClick={onCycleRecipe}
          className="h-6 px-2.5 rounded-full bg-[#1C1C20] text-[10px] font-semibold text-[#C7C7CC] active:scale-95 transition-all cursor-pointer max-w-[190px] truncate"
          title="Tap to cycle saved recipes"
        >
          {activeRecipe ? activeRecipe.name : 'None'}
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {recipes.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => onApplyRecipe(r.id)}
            className={clsx(
              'h-8 px-3 rounded-full text-[11px] font-bold shrink-0 transition-all active:scale-95 cursor-pointer',
              activeRecipeId === r.id
                ? 'bg-[#F5F5F7] text-black'
                : 'bg-[#1C1C20] text-[#C7C7CC]'
            )}
          >
            {r.name}
          </button>
        ))}
        <button
          type="button"
          onClick={handleSaveClick}
          className="h-8 px-3 rounded-full text-[11px] font-bold bg-[#26262B] text-white active:scale-95 transition-all cursor-pointer"
        >
          {saving ? 'Save Recipe' : 'Save current…'}
        </button>
      </div>
      {saving && (
        <div className="flex items-center gap-2 mt-1">
          <input
            autoFocus
            type="text"
            value={recipeName}
            onChange={(e) => setRecipeName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSaveClick();
            }}
            placeholder={`Recipe ${recipes.length + 1}`}
            className="flex-1 h-10 rounded-xl bg-[#1C1C20] px-3 text-sm text-white placeholder:text-white/35 outline-none focus:ring-1 focus:ring-[#FF453A]"
          />
          <button
            type="button"
            onClick={() => {
              setSaving(false);
              setRecipeName('');
            }}
            className="h-10 px-3.5 rounded-xl bg-[#1C1C20] text-xs font-semibold text-[#C7C7CC] active:scale-95 cursor-pointer"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}
