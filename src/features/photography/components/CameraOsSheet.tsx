'use client';
import { useState, type ReactNode } from 'react';
import { Aperture, Scan, Layers, Check, ArrowRight } from 'lucide-react';
import clsx from 'clsx';
import type { FilmLook } from '../engine/films';
import { CINE_PROFILES } from '../engine/films';
import type { CoachInfo, SceneInsight } from '../engine/scene';
import { formatShutterLabel, recommendSettings, type AssistantRecommendation } from '../engine/cameraOs';

export interface CameraOsBodyProps {
  onClose: () => void;
  look: FilmLook;
  onUpdate: (patch: Partial<FilmLook>) => void;
  scene: SceneInsight | null;
  coach: CoachInfo | null;
  motion: { score: number; shutterLabel: string } | null;
  onApplyAssistant: (settings: Partial<FilmLook>) => void;
}

type OsTab = 'pro' | 'ai' | 'compute';

const TABS: Array<{ id: OsTab; label: string; Icon: typeof Aperture }> = [
  { id: 'pro', label: 'Pro', Icon: Aperture },
  { id: 'ai', label: 'AI', Icon: Scan },
  { id: 'compute', label: 'Compute', Icon: Layers },
];

const ISO_STOPS = [0, 100, 200, 400, 800, 1600, 3200];
const SHUTTER_STOPS = [0, 1 / 1000, 1 / 500, 1 / 250, 1 / 125, 1 / 60, 1 / 30, 1 / 8, 1 / 2, 1, 2, 4];

const QUICK_PROMPTS = [
  'Night street',
  'Portrait',
  'Food close-up',
  'Landscape',
  'Action / sports',
  'Architecture',
  'Reflection / glass',
  'Cinematic film',
  'Long exposure',
  'Macro detail',
];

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
      className="flex items-center justify-between gap-2.5 w-full bg-[#1C1C20] rounded-[14px] px-3 py-2.5 cursor-pointer text-left"
    >
      <div className="min-w-0">
        <p className="text-xs font-semibold text-white">{title}</p>
        <p className="text-[10px] text-[#8E8E93] leading-snug mt-px">{detail}</p>
      </div>
      <span
        className={clsx(
          'w-9 h-[22px] rounded-full flex items-center p-0.5 transition-colors shrink-0',
          on ? 'bg-[#30D158]' : 'bg-[#2C2C31]'
        )}
      >
        <span
          className={clsx(
            'w-[18px] h-[18px] rounded-full bg-white transition-transform',
            on ? 'translate-x-3.5' : 'translate-x-0'
          )}
        />
      </span>
    </button>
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
    <div className="flex gap-1.5 overflow-x-auto scrollbar-hide py-0.5 -mx-0.5 px-0.5">
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            onClick={() => onChange(opt.value)}
            className={clsx(
              'h-8 px-3 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 transition-all active:scale-95 cursor-pointer',
              active ? 'bg-[#F5F5F7] text-black' : 'bg-[#26262B] text-[#C7C7CC]'
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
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
    <div className="py-1.5">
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
        onChange={(e) => onChange(parseFloat(e.target.value))}
        aria-label={label}
        className="w-full accent-[#FF453A] cursor-pointer"
      />
    </div>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <p className="text-[9px] font-mono font-bold uppercase tracking-[0.14em] text-[#7C7C82] px-0.5 pt-2 pb-1">
      {children}
    </p>
  );
}

export function CameraOsBody({
  onClose,
  look,
  onUpdate,
  scene,
  coach,
  motion,
  onApplyAssistant,
}: CameraOsBodyProps) {
  const [tab, setTab] = useState<OsTab>('pro');
  const [prompt, setPrompt] = useState('');
  const [rec, setRec] = useState<AssistantRecommendation | null>(null);

  const runAssistant = (text: string) => {
    setPrompt(text);
    setRec(recommendSettings(text));
  };

  return (
    <div className="flex flex-col gap-1.5">
      {/* Sub tabs */}
      <div className="grid grid-cols-3 gap-0.5 bg-[#17171A] rounded-[15px] p-[3px]">
        {TABS.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={clsx(
                'h-8 rounded-[12px] text-[11px] font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-colors cursor-pointer',
                active ? 'bg-[#2A2A2F] text-white' : 'text-[#8E8E93]'
              )}
            >
              <t.Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* ---------------- PRO ---------------- */}
      {tab === 'pro' && (
        <div className="flex flex-col gap-1.5">
          <SectionLabel>Manual exposure</SectionLabel>
          <div className="rounded-2xl bg-[#1C1C20] p-3.5">
            <p className="text-[10px] font-semibold text-[#8E8E93] mb-1.5">ISO</p>
            <ChipRow
              options={ISO_STOPS.map((v) => ({ label: v === 0 ? 'Auto' : String(v), value: v }))}
              value={look.iso}
              onChange={(iso) => onUpdate({ iso })}
            />
            <p className="text-[10px] font-semibold text-[#8E8E93] mt-3 mb-1.5">Shutter speed</p>
            <ChipRow
              options={SHUTTER_STOPS.map((v) => ({ label: formatShutterLabel(v), value: v }))}
              value={look.shutter}
              onChange={(shutter) => onUpdate({ shutter })}
            />
            <div className="mt-2">
              <SliderRow
                label="White balance (Kelvin)"
                value={look.kelvin}
                min={0}
                max={9500}
                step={100}
                display={look.kelvin === 0 ? 'Auto' : `${look.kelvin}K`}
                onChange={(v) => onUpdate({ kelvin: Math.round(v / 100) * 100 })}
              />
            </div>
          </div>

          <SectionLabel>Capture profile</SectionLabel>
          <div className="flex flex-col gap-1.5">
            <ToggleRow
              title="ProRAW"
              detail="Skips grading · saves ungraded lossless PNG"
              on={look.raw}
              onToggle={() => onUpdate({ raw: !look.raw, ...(look.raw ? {} : { bracket: false }) })}
            />
            <ToggleRow
              title="LOG profile"
              detail="Flat, wide-latitude capture for colour grading"
              on={look.log}
              onToggle={() => onUpdate({ log: !look.log })}
            />
            <ToggleRow
              title="False colour"
              detail="IRE exposure zones: red clipped, green mid-grey"
              on={look.falseColor}
              onToggle={() => onUpdate({ falseColor: !look.falseColor })}
            />
            <ToggleRow
              title="Focus stacking"
              detail="Fuses sharpest regions across a focus bracket"
              on={look.focusStack}
              onToggle={() => onUpdate({ focusStack: !look.focusStack })}
            />
          </div>
        </div>
      )}

      {/* ---------------- AI ---------------- */}
      {tab === 'ai' && (
        <div className="flex flex-col gap-1.5">
          {/* Scene Intelligence */}
          <SectionLabel>AI Scene Intelligence</SectionLabel>
          <div className="rounded-2xl bg-[#1C1C20] p-3.5">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-white">
                {scene ? scene.label : 'Analyzing scene…'}
                {scene && (
                  <span className="ml-1.5 text-[11px] font-mono text-[#FF453A]">
                    {Math.round(scene.confidence * 100)}%
                  </span>
                )}
              </p>
              {scene?.mode && (
                <span className="px-2 h-6 rounded-full bg-[#FF453A]/20 text-[#FF453A] text-[10px] font-mono font-bold flex items-center">
                  {scene.mode === 'night' ? 'NIGHT AUTO' : 'HDR AUTO'}
                </span>
              )}
            </div>
            {scene && (
              <>
                <div className="mt-2 h-1 rounded-full bg-[#26262B] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#FF453A] transition-all duration-500"
                    style={{ width: `${Math.round(scene.confidence * 100)}%` }}
                  />
                </div>
                <ul className="mt-2.5 space-y-1">
                  {scene.tips.map((tip) => (
                    <li key={tip} className="flex items-start gap-1.5 text-[11px] text-[#C7C7CC] leading-snug">
                      <Check className="w-3 h-3 text-[#30D158] mt-0.5 shrink-0" />
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          {/* Live Color Science */}
          <SectionLabel>Live Color Science</SectionLabel>
          <div className="rounded-2xl bg-[#1C1C20] p-3.5">
            <div className="grid grid-cols-3 gap-1.5">
              {CINE_PROFILES.map((p) => {
                const active = look.cine === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onUpdate({ cine: p.id })}
                    className={clsx(
                      'rounded-xl px-2 py-2 text-left active:scale-95 transition-all cursor-pointer',
                      active ? 'bg-[#FF453A]/15' : 'bg-[#26262B]'
                    )}
                  >
                    <p className={clsx('text-[11px] font-bold leading-tight', active ? 'text-white' : 'text-white/80')}>
                      {p.name}
                    </p>
                    <p className="text-[9px] font-mono text-[#7C7C82] mt-0.5">{p.short}</p>
                  </button>
                );
              })}
            </div>
            <p className="text-[10px] text-[#8E8E93] mt-2 leading-snug">
              {CINE_PROFILES.find((p) => p.id === look.cine)?.description}
            </p>
          </div>

          {/* Coach + Perfect Moment + Motion */}
          <SectionLabel>Intelligence</SectionLabel>
          <div className="flex flex-col gap-1.5">
            <ToggleRow
              title="Composition Coach"
              detail="Live framing hints with subject and thirds targets"
              on={look.coach}
              onToggle={() => onUpdate({ coach: !look.coach })}
            />
            {look.coach && coach && (
              <div className="rounded-xl bg-[#26262B] px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-white">{coach.tip}</span>
                  <span className="text-[10px] font-mono font-bold text-[#FF453A]">{coach.score}%</span>
                </div>
                {coach.exposureHint && (
                  <p className="text-[10px] text-[#8E8E93] mt-0.5">{coach.exposureHint}</p>
                )}
              </div>
            )}
            <ToggleRow
              title="Perfect Moment Detection"
              detail="Burst capture · keeps the sharpest, best-exposed frame"
              on={look.burst}
              onToggle={() => onUpdate({ burst: !look.burst })}
            />
            <ToggleRow
              title="Motion Intelligence"
              detail="Picks the sharpest of a quick burst and recommends shutter speed"
              on={look.motion}
              onToggle={() => onUpdate({ motion: !look.motion })}
            />
            {look.motion && motion && (
              <div className="rounded-xl bg-[#26262B] px-3 py-2 flex items-center justify-between">
                <span className="text-[11px] text-[#C7C7CC]">Subject motion</span>
                <span className="text-[10px] font-mono font-bold text-[#FF453A]">
                  {motion.score}% · {motion.shutterLabel}
                </span>
              </div>
            )}
          </div>

          {/* AI Camera Assistant */}
          <SectionLabel>AI Camera Assistant</SectionLabel>
          <div className="rounded-2xl bg-[#1C1C20] p-3.5">
            <p className="text-[11px] text-[#8E8E93] leading-snug mb-2">
              Describe what you are photographing and get recommended camera settings.
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') runAssistant(prompt);
                }}
                placeholder="e.g. street food at night…"
                className="flex-1 h-10 rounded-xl bg-[#26262B] px-3 text-sm text-white placeholder:text-white/35 outline-none focus:ring-1 focus:ring-[#FF453A] min-w-0"
              />
              <button
                type="button"
                onClick={() => runAssistant(prompt)}
                className="h-10 px-3.5 rounded-xl bg-[#F5F5F7] text-black text-xs font-bold active:scale-95 transition-all cursor-pointer shrink-0 flex items-center gap-1"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                <span>Ask</span>
              </button>
            </div>
            <div className="flex gap-1.5 overflow-x-auto scrollbar-hide mt-2 pb-0.5">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => runAssistant(q)}
                  className="h-7 px-2.5 rounded-full bg-[#26262B] text-[10px] font-semibold text-[#C7C7CC] whitespace-nowrap shrink-0 active:scale-95 cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
            {rec && (
              <div className="mt-3 rounded-xl bg-[#26262B] p-3">
                <p className="text-[12px] font-bold text-white">{rec.title}</p>
                <ul className="mt-1.5 space-y-1">
                  {rec.notes.map((note) => (
                    <li key={note} className="text-[11px] text-[#C7C7CC] leading-snug flex items-start gap-1.5">
                      <span className="w-1 h-1 rounded-full bg-[#FF453A] mt-1.5 shrink-0" />
                      <span>{note}</span>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => {
                    onApplyAssistant(rec.settings);
                    onClose();
                  }}
                  className="mt-2.5 w-full h-9 rounded-full bg-[#FF453A] text-white text-xs font-bold active:scale-[0.98] transition-transform cursor-pointer"
                >
                  Apply settings
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------------- COMPUTE ---------------- */}
      {tab === 'compute' && (
        <div className="flex flex-col gap-1.5">
          <SectionLabel>Fusion engines</SectionLabel>
          <div className="flex flex-col gap-1.5">
            <ToggleRow
              title="AI Night Fusion"
              detail={`Stacks ${6} frames · aligns, denoises, recovers shadows`}
              on={look.night}
              onToggle={() =>
                onUpdate(look.night ? { night: false } : { night: true, hdr: false })
              }
            />
            <ToggleRow
              title="Intelligent HDR"
              detail={`HDR bracketing ${look.htpBracket ? '−2 / 0 / +2' : '−1 / 0 / +1'} EV · natural tone-mapped fusion`}
              on={look.hdr}
              onToggle={() =>
                onUpdate(look.hdr ? { hdr: false } : { hdr: true, night: false })
              }
            />
          </div>

          <SectionLabel>Computational long exposure</SectionLabel>
          <div className="rounded-2xl bg-[#1C1C20] p-3.5">
            <ToggleRow
              title="Long exposure"
              detail="Merges a frame burst into one long exposure"
              on={look.longExposure}
              onToggle={() => onUpdate({ longExposure: !look.longExposure })}
            />
            <div className="mt-2">
              <ChipRow
                options={[
                  { label: 'Smooth · silky motion', value: 'smooth' },
                  { label: 'Trails · light painting', value: 'trails' },
                ]}
                value={look.leMode}
                onChange={(leMode) => onUpdate({ leMode: leMode as FilmLook['leMode'] })}
              />
              <p className="text-[10px] text-[#7C7C82] mt-1.5">
                Duration follows manual shutter: {formatShutterLabel(look.shutter)}
              </p>
            </div>
          </div>

          <SectionLabel>AI Beauty Engine</SectionLabel>
          <div className="rounded-2xl bg-[#1C1C20] p-3.5">
            <ToggleRow
              title="Beauty"
              detail="Face-mesh retouch · skin texture · under-eye · smile lines · eyes · teeth"
              on={look.beauty}
              onToggle={() => onUpdate({ beauty: !look.beauty })}
            />
            <SliderRow
              label="Skin smooth"
              value={look.beautyStrength}
              min={0}
              max={100}
              step={5}
              display={`${look.beautyStrength}%`}
              onChange={(beautyStrength) => onUpdate({ beautyStrength })}
            />
            <SliderRow
              label="Texture"
              value={look.beautyTexture}
              min={0}
              max={100}
              step={5}
              display={`${look.beautyTexture}%`}
              onChange={(beautyTexture) => onUpdate({ beautyTexture })}
            />
            <SliderRow
              label="Tone glow"
              value={look.beautyTone}
              min={0}
              max={100}
              step={5}
              display={`${look.beautyTone}%`}
              onChange={(beautyTone) => onUpdate({ beautyTone })}
            />
            <SliderRow
              label="Under-eye"
              value={look.beautyUnderEye}
              min={0}
              max={100}
              step={5}
              display={`${look.beautyUnderEye}%`}
              onChange={(beautyUnderEye) => onUpdate({ beautyUnderEye })}
            />
            <SliderRow
              label="Smile lines"
              value={look.beautySmile}
              min={0}
              max={100}
              step={5}
              display={`${look.beautySmile}%`}
              onChange={(beautySmile) => onUpdate({ beautySmile })}
            />
            <SliderRow
              label="Eye brilliance"
              value={look.beautyEyes}
              min={0}
              max={100}
              step={5}
              display={`${look.beautyEyes}%`}
              onChange={(beautyEyes) => onUpdate({ beautyEyes })}
            />
            <SliderRow
              label="Teeth"
              value={look.beautyTeeth}
              min={0}
              max={100}
              step={5}
              display={`${look.beautyTeeth}%`}
              onChange={(beautyTeeth) => onUpdate({ beautyTeeth })}
            />
          </div>

          <SectionLabel>AI Portrait Engine</SectionLabel>
          <div className="rounded-2xl bg-[#1C1C20] p-3.5">
            <ToggleRow
              title="Portrait engine"
              detail="Subject segmentation · hair detail · skin-tone preservation"
              on={look.portrait}
              onToggle={() => onUpdate({ portrait: !look.portrait })}
            />
            <SliderRow
              label="Bokeh strength"
              value={look.bokehStrength}
              min={15}
              max={100}
              step={5}
              display={`${look.bokehStrength}%`}
              onChange={(bokehStrength) => onUpdate({ bokehStrength })}
            />
          </div>

          <SectionLabel>Reflection removal</SectionLabel>
          <div className="rounded-2xl bg-[#1C1C20] p-3.5">
            <ToggleRow
              title="Remove glass reflections"
              detail="Suppresses bright veil · restores contrast and colour"
              on={look.reflection}
              onToggle={() => onUpdate({ reflection: !look.reflection })}
            />
            <SliderRow
              label="Strength"
              value={look.reflectionStrength}
              min={15}
              max={100}
              step={5}
              display={`${look.reflectionStrength}%`}
              onChange={(reflectionStrength) => onUpdate({ reflectionStrength })}
            />
          </div>

          <SectionLabel>Super Resolution</SectionLabel>
          <ToggleRow
            title="Super Resolution ×2"
            detail="Computational detail reconstruction · edge-aware 2× upscale"
            on={look.superRes}
            onToggle={() => onUpdate({ superRes: !look.superRes })}
          />
        </div>
      )}
    </div>
  );
}
