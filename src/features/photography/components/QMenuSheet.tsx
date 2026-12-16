'use client';
import { useEffect, useState } from 'react';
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
  X,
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

interface QMenuSheetProps {
  isOpen: boolean;
  onClose: () => void;
  look: FilmLook;
  onUpdate: (patch: Partial<FilmLook>) => void;
  recipes: FilmRecipe[];
  activeRecipeId: string | null;
  onCycleRecipe: () => void;
  onApplyRecipe: (id: string) => void;
  onSaveRecipe: (name: string) => void;
  onToggleLevel: () => void;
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
        <span className="text-[11px] font-bold uppercase tracking-wider text-white/60">{label}</span>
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
    <div className="flex flex-wrap gap-2">
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            onClick={() => onChange(opt.value)}
            className={clsx(
              'h-9 px-3.5 rounded-full text-xs font-semibold transition-all active:scale-95 cursor-pointer border',
              selected
                ? 'bg-white text-black border-white'
                : 'bg-white/[0.06] text-white/70 border-white/10'
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function QMenuSheet({
  isOpen,
  onClose,
  look,
  onUpdate,
  recipes,
  activeRecipeId,
  onCycleRecipe,
  onApplyRecipe,
  onSaveRecipe,
  onToggleLevel,
}: QMenuSheetProps) {
  const [activeTile, setActiveTile] = useState<TileId>('film');
  const [saving, setSaving] = useState(false);
  const [recipeName, setRecipeName] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setSaving(false);
      setRecipeName('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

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
    { id: 'night', label: 'Night', value: look.night ? '6 frames' : 'Off', Icon: Moon, engaged: look.night },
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
    <div className="fixed inset-0 z-[170] flex flex-col justify-end select-none">
      <button
        type="button"
        aria-label="Close Q Menu"
        onClick={onClose}
        className="absolute inset-0 bg-black/55 backdrop-blur-[2px] animate-in fade-in duration-200 cursor-default"
      />
      <div className="relative w-full max-h-[86vh] overflow-y-auto scrollbar-hide rounded-t-[28px] bg-[#141416]/95 backdrop-blur-xl border-t border-white/10 px-4 pt-2.5 pb-[max(env(safe-area-inset-bottom),18px)]  animate-in slide-in-from-bottom-4 duration-200">
        <div className="w-9 h-1 rounded-full bg-white/25 mx-auto mb-3" />

        {/* Header */}
        <div className="flex items-center justify-between mb-3.5">
          <h2 className="text-white text-lg font-bold tracking-tight">Q Menu</h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCycleRecipe}
              className="h-8 px-3 rounded-full bg-white/[0.08] border border-white/10 text-[11px] font-semibold text-white/85 active:scale-95 transition-all cursor-pointer max-w-[190px] truncate"
              title="Tap to cycle saved recipes"
            >
              Recipe: {activeRecipe ? activeRecipe.name : 'None'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="w-8 h-8 rounded-full bg-white/[0.08] border border-white/10 flex items-center justify-center text-white/80 active:scale-95 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tile grid */}
        <div className="grid grid-cols-4 gap-2">
          {tiles.map((tile) => {
            const selected = activeTile === tile.id;
            return (
              <button
                key={tile.id}
                type="button"
                onClick={() => setActiveTile(tile.id)}
                className={clsx(
                  'rounded-2xl border pt-3 pb-2.5 px-1 flex flex-col items-center gap-1.5 active:scale-95 transition-all cursor-pointer',
                  selected
                    ? 'bg-[#FF453A]/15 border-[#FF453A]/70'
                    : 'bg-white/[0.06] border-white/10'
                )}
              >
                <tile.Icon className={clsx('w-5 h-5', selected ? 'text-[#FF453A]' : 'text-white/85')} />
                <span
                  className={clsx(
                    'text-[10px] font-bold tracking-wider uppercase leading-none',
                    selected ? 'text-white' : 'text-white/85'
                  )}
                >
                  {tile.label}
                </span>
                <span
                  className={clsx(
                    'text-[10px] font-mono leading-none truncate max-w-full',
                    tile.engaged ? 'text-[#FF453A]' : 'text-white/40'
                  )}
                >
                  {tile.value}
                </span>
              </button>
            );
          })}
        </div>

        {/* Active tile control panel */}
        <div className="mt-3 rounded-2xl bg-white/[0.05] border border-white/10 p-3.5 min-h-[68px] flex flex-col justify-center">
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
            <button
              type="button"
              onClick={onToggleLevel}
              className="flex items-center justify-between w-full cursor-pointer"
            >
              <div className="text-left">
                <p className="text-sm font-semibold text-white">Horizon level</p>
                <p className="text-[11px] text-white/50">Shows a level line over the viewfinder</p>
              </div>
              <span
                className={clsx(
                  'w-11 h-6 rounded-full flex items-center p-0.5 transition-colors',
                  look.level ? 'bg-[#FF453A]' : 'bg-white/20'
                )}
              >
                <span
                  className={clsx(
                    'w-5 h-5 rounded-full bg-white  transition-transform',
                    look.level ? 'translate-x-5' : 'translate-x-0'
                  )}
                />
              </span>
            </button>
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
            <button
              type="button"
              onClick={() => onUpdate({ bracket: !look.bracket })}
              className="flex items-center justify-between w-full cursor-pointer"
            >
              <div className="text-left">
                <p className="text-sm font-semibold text-white">Film bracketing</p>
                <p className="text-[11px] text-white/50">One shutter saves 3 film looks</p>
              </div>
              <span
                className={clsx(
                  'w-11 h-6 rounded-full flex items-center p-0.5 transition-colors',
                  look.bracket ? 'bg-[#FF453A]' : 'bg-white/20'
                )}
              >
                <span
                  className={clsx(
                    'w-5 h-5 rounded-full bg-white  transition-transform',
                    look.bracket ? 'translate-x-5' : 'translate-x-0'
                  )}
                />
              </span>
            </button>
          )}
          {activeTile === 'roll' && (
            <button
              type="button"
              onClick={() => onUpdate({ roll: !look.roll })}
              className="flex items-center justify-between w-full cursor-pointer"
            >
              <div className="text-left">
                <p className="text-sm font-semibold text-white">Film roll counter</p>
                <p className="text-[11px] text-white/50">Counts frames per 36-shot roll</p>
              </div>
              <span
                className={clsx(
                  'w-11 h-6 rounded-full flex items-center p-0.5 transition-colors',
                  look.roll ? 'bg-[#FF453A]' : 'bg-white/20'
                )}
              >
                <span
                  className={clsx(
                    'w-5 h-5 rounded-full bg-white  transition-transform',
                    look.roll ? 'translate-x-5' : 'translate-x-0'
                  )}
                />
              </span>
            </button>
          )}
          {activeTile === 'smart' && (
            <button
              type="button"
              onClick={() => onUpdate({ smart: !look.smart })}
              className="flex items-center justify-between w-full cursor-pointer"
            >
              <div className="text-left">
                <p className="text-sm font-semibold text-white">Smart capture</p>
                <p className="text-[11px] text-white/50">
                  Detects low light or high contrast and picks Night or HDR automatically
                </p>
              </div>
              <span
                className={clsx(
                  'w-11 h-6 rounded-full flex items-center p-0.5 transition-colors',
                  look.smart ? 'bg-[#FF453A]' : 'bg-white/20'
                )}
              >
                <span
                  className={clsx(
                    'w-5 h-5 rounded-full bg-white  transition-transform',
                    look.smart ? 'translate-x-5' : 'translate-x-0'
                  )}
                />
              </span>
            </button>
          )}
          {activeTile === 'zebra' && (
            <button
              type="button"
              onClick={() => onUpdate({ zebra: !look.zebra })}
              className="flex items-center justify-between w-full cursor-pointer"
            >
              <div className="text-left">
                <p className="text-sm font-semibold text-white">Highlight zebra</p>
                <p className="text-[11px] text-white/50">Marks blown highlights on the preview</p>
              </div>
              <span
                className={clsx(
                  'w-11 h-6 rounded-full flex items-center p-0.5 transition-colors',
                  look.zebra ? 'bg-[#FF453A]' : 'bg-white/20'
                )}
              >
                <span
                  className={clsx(
                    'w-5 h-5 rounded-full bg-white  transition-transform',
                    look.zebra ? 'translate-x-5' : 'translate-x-0'
                  )}
                />
              </span>
            </button>
          )}
          {activeTile === 'peaking' && (
            <button
              type="button"
              onClick={() => onUpdate({ peaking: !look.peaking })}
              className="flex items-center justify-between w-full cursor-pointer"
            >
              <div className="text-left">
                <p className="text-sm font-semibold text-white">Focus peaking</p>
                <p className="text-[11px] text-white/50">Outlines sharp in-focus edges in red</p>
              </div>
              <span
                className={clsx(
                  'w-11 h-6 rounded-full flex items-center p-0.5 transition-colors',
                  look.peaking ? 'bg-[#FF453A]' : 'bg-white/20'
                )}
              >
                <span
                  className={clsx(
                    'w-5 h-5 rounded-full bg-white  transition-transform',
                    look.peaking ? 'translate-x-5' : 'translate-x-0'
                  )}
                />
              </span>
            </button>
          )}
          {activeTile === 'hdr' && (
            <button
              type="button"
              onClick={() =>
                onUpdate(look.hdr ? { hdr: false } : { hdr: true, night: false })
              }
              className="flex items-center justify-between w-full cursor-pointer"
            >
              <div className="text-left">
                <p className="text-sm font-semibold text-white">HDR exposure fusion</p>
                <p className="text-[11px] text-white/50">
                  Merges 3 exposures (−1 / 0 / +1 EV) into one frame
                </p>
              </div>
              <span
                className={clsx(
                  'w-11 h-6 rounded-full flex items-center p-0.5 transition-colors',
                  look.hdr ? 'bg-[#FF453A]' : 'bg-white/20'
                )}
              >
                <span
                  className={clsx(
                    'w-5 h-5 rounded-full bg-white  transition-transform',
                    look.hdr ? 'translate-x-5' : 'translate-x-0'
                  )}
                />
              </span>
            </button>
          )}
          {activeTile === 'night' && (
            <button
              type="button"
              onClick={() =>
                onUpdate(look.night ? { night: false } : { night: true, hdr: false })
              }
              className="flex items-center justify-between w-full cursor-pointer"
            >
              <div className="text-left">
                <p className="text-sm font-semibold text-white">Night mode</p>
                <p className="text-[11px] text-white/50">
                  Stacks 6 frames to cut noise in low light
                </p>
              </div>
              <span
                className={clsx(
                  'w-11 h-6 rounded-full flex items-center p-0.5 transition-colors',
                  look.night ? 'bg-[#FF453A]' : 'bg-white/20'
                )}
              >
                <span
                  className={clsx(
                    'w-5 h-5 rounded-full bg-white  transition-transform',
                    look.night ? 'translate-x-5' : 'translate-x-0'
                  )}
                />
              </span>
            </button>
          )}
        </div>

        {/* Saved recipes */}
        {recipes.length > 0 && (
          <div className="mt-3 flex items-center gap-2 overflow-x-auto scrollbar-hide">
            <span className="text-[10px] font-bold uppercase tracking-wider text-white/40 shrink-0">
              Recipes
            </span>
            {recipes.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => onApplyRecipe(r.id)}
                className={clsx(
                  'h-7 px-3 rounded-full text-[11px] font-semibold shrink-0 transition-all active:scale-95 cursor-pointer border',
                  activeRecipeId === r.id
                    ? 'bg-[#FF453A]/20 border-[#FF453A]/70 text-white'
                    : 'bg-white/[0.06] border-white/10 text-white/70'
                )}
              >
                {r.name}
              </button>
            ))}
          </div>
        )}

        {/* Save as Recipe */}
        <div className="mt-3">
          {saving && (
            <div className="flex items-center gap-2 mb-2">
              <input
                autoFocus
                type="text"
                value={recipeName}
                onChange={(e) => setRecipeName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveClick();
                }}
                placeholder={`Recipe ${recipes.length + 1}`}
                className="flex-1 h-10 rounded-xl bg-white/10 border border-white/15 px-3 text-sm text-white placeholder:text-white/35 outline-none focus:border-[#FF453A]"
              />
              <button
                type="button"
                onClick={() => {
                  setSaving(false);
                  setRecipeName('');
                }}
                className="h-10 px-3.5 rounded-xl bg-white/10 text-xs font-semibold text-white/70 active:scale-95 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={handleSaveClick}
            className="w-full h-11 rounded-full bg-white text-black text-sm font-bold active:scale-[0.98] transition-transform cursor-pointer"
          >
            {saving ? 'Save Recipe' : 'Save as Recipe'}
          </button>
        </div>
      </div>
    </div>
  );
}
