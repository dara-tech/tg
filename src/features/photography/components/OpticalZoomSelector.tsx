'use client';
import React, { useState, useRef } from 'react';
import { IPHONE_OPTICAL_PRESETS, type OpticalPreset } from '../engine/optical';

interface OpticalZoomSelectorProps {
  currentZoom: number;
  onSelectZoom: (zoom: number) => void;
  minZoom?: number;
  maxZoom?: number;
}

export const OpticalZoomSelector: React.FC<OpticalZoomSelectorProps> = ({
  currentZoom,
  onSelectZoom,
  minZoom = 0.5,
  maxZoom = 25,
}) => {
  const [showSlider, setShowSlider] = useState(false);
  const hideTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Determine active preset (if close to an optical preset)
  const activePreset = IPHONE_OPTICAL_PRESETS.find(
    (p) => Math.abs(p.multiplier - currentZoom) < 0.1
  );

  const handlePresetClick = (preset: OpticalPreset) => {
    onSelectZoom(preset.multiplier);
    // If clicking already active preset, toggle the continuous zoom slider
    if (activePreset?.id === preset.id) {
      setShowSlider((prev) => !prev);
    }
  };

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    onSelectZoom(val);

    // Auto-hide slider after 3 seconds of inactivity
    if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current);
    hideTimeoutRef.current = setTimeout(() => {
      setShowSlider(false);
    }, 3500);
  };

  return (
    <div className="flex flex-col items-center gap-1.5 z-20 pointer-events-auto select-none">
      {/* Continuous iPhone Zoom Dial / Slider (When Opened) */}
      {showSlider && (
        <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-black/75 backdrop-blur-md border border-white/15 shadow-xl animate-fadeIn mb-1">
          <span className="text-[10px] font-mono text-white/50">{minZoom}x</span>
          <input
            type="range"
            min={minZoom}
            max={maxZoom}
            step={0.1}
            value={currentZoom}
            onChange={handleSliderChange}
            className="w-36 h-1 bg-white/20 rounded-lg appearance-none cursor-pointer accent-[#ffd60a]"
          />
          <span className="text-[10px] font-mono text-[#ffd60a] font-bold min-w-[28px] text-right">
            {currentZoom.toFixed(1)}x
          </span>
        </div>
      )}

      {/* Iconic iPhone Pro Lens Selector Pill */}
      <div
        className="flex items-center gap-1 bg-black/60 backdrop-blur-md px-1.5 py-1 rounded-full border border-white/15 shadow-2xl"
        style={{
          boxShadow: '0 4px 20px rgba(0, 0, 0, 0.6), inset 0 1px 1px rgba(255, 255, 255, 0.1)',
        }}
      >
        {IPHONE_OPTICAL_PRESETS.map((preset) => {
          const isSelected = activePreset?.id === preset.id;
          const displayLabel = isSelected
            ? currentZoom !== preset.multiplier
              ? `${currentZoom.toFixed(1)}x`
              : preset.activeLabel
            : preset.label;

          return (
            <button
              key={preset.id}
              onClick={() => handlePresetClick(preset)}
              className={`min-w-[30px] h-[30px] px-1 rounded-full text-[11px] font-mono font-bold flex items-center justify-center transition-all duration-200 active:scale-90 cursor-pointer ${
                isSelected
                  ? 'bg-black/90 text-[#ffd60a] border border-[#ffd60a]/70 shadow-md scale-105 ring-1 ring-[#ffd60a]/30'
                  : 'text-white/70 hover:text-white hover:bg-white/10'
              }`}
              title={`${preset.focalLength} (${preset.description}) - Tap to switch optical lens`}
              aria-label={`Switch to ${preset.multiplier}x optical zoom`}
            >
              <span>{displayLabel}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
