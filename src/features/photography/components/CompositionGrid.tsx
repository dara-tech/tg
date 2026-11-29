'use client';
import React from 'react';
import type { ImageAnalysis, CropCandidate } from '../types';

interface CompositionGridProps {
  crop: CropCandidate | null;
  analysis: ImageAnalysis | null;
  gridType: 'thirds' | 'golden' | 'center' | 'off';
  showFaces?: boolean;
  showSaliency?: boolean;
}

export const CompositionGrid: React.FC<CompositionGridProps> = ({
  crop,
  gridType,
}) => {
  if (!crop) return null;

  // Convert crop relative to parent (0% to 100%)
  const left = `${crop.x * 100}%`;
  const top = `${crop.y * 100}%`;
  const width = `${crop.width * 100}%`;
  const height = `${crop.height * 100}%`;

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden select-none">
      {/* Dimmed backdrop outside active crop box (Subtle Apple-style letterbox without optical brightness illusion) */}
      <div
        className="absolute inset-0 bg-black/25 transition-all duration-300 ease-out"
        style={{
          clipPath: `polygon(
            0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%,
            ${left} ${top},
            ${left} calc(${top} + ${height}),
            calc(${left} + ${width}) calc(${top} + ${height}),
            calc(${left} + ${width}) ${top},
            ${left} ${top}
          )`,
        }}
      />

      {/* The Active Crop Framing Box with iconic Apple Corner Brackets */}
      <div
        className="absolute transition-all duration-300 ease-out"
        style={{ left, top, width, height }}
      >
        {/* Rule of Thirds 3x3 Grid (Fine Apple Lines) */}
        {gridType === 'thirds' && (
          <div className="w-full h-full relative">
            <div className="absolute top-[33.33%] left-0 right-0 h-[0.5px] bg-white/25" />
            <div className="absolute top-[66.66%] left-0 right-0 h-[0.5px] bg-white/25" />
            <div className="absolute left-[33.33%] top-0 bottom-0 w-[0.5px] bg-white/25" />
            <div className="absolute left-[66.66%] top-0 bottom-0 w-[0.5px] bg-white/25" />
          </div>
        )}

        {/* Golden Ratio (Phi Lines) */}
        {gridType === 'golden' && (
          <div className="w-full h-full relative">
            <div className="absolute top-[38.2%] left-0 right-0 h-[0.5px] bg-[#ffd60a]/35" />
            <div className="absolute top-[61.8%] left-0 right-0 h-[0.5px] bg-[#ffd60a]/35" />
            <div className="absolute left-[38.2%] top-0 bottom-0 w-[0.5px] bg-[#ffd60a]/35" />
            <div className="absolute left-[61.8%] top-0 bottom-0 w-[0.5px] bg-[#ffd60a]/35" />
          </div>
        )}

        {/* Center Crosshairs */}
        {gridType === 'center' && (
          <div className="w-full h-full relative">
            <div className="absolute top-1/2 left-0 right-0 h-[0.5px] bg-white/30" />
            <div className="absolute left-1/2 top-0 bottom-0 w-[0.5px] bg-white/30" />
          </div>
        )}

        {/* Clean Apple Pro Corner Brackets ⌜ ⌝ ⌞ ⌟ (Yellow #ffd60a Pro Accent) */}
        <div className="absolute -top-[1px] -left-[1px] w-3.5 h-3.5 border-t-2 border-l-2 border-[#ffd60a]" />
        <div className="absolute -top-[1px] -right-[1px] w-3.5 h-3.5 border-t-2 border-r-2 border-[#ffd60a]" />
        <div className="absolute -bottom-[1px] -left-[1px] w-3.5 h-3.5 border-b-2 border-l-2 border-[#ffd60a]" />
        <div className="absolute -bottom-[1px] -right-[1px] w-3.5 h-3.5 border-b-2 border-r-2 border-[#ffd60a]" />
      </div>
    </div>
  );
};
