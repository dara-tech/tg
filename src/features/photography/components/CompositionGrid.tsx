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
      {/* Dimmed backdrop outside active crop box (Apple style cinematic letterbox) */}
      <div
        className="absolute inset-0 bg-black/60 transition-all duration-300 ease-out"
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
        {/* Subtle Framing Border */}
        <div className="absolute inset-0 border border-white/40 shadow-sm" />

        {/* Rule of Thirds 3x3 Grid (Fine Apple Lines) */}
        {gridType === 'thirds' && (
          <div className="w-full h-full relative">
            <div className="absolute top-[33.33%] left-0 right-0 h-[0.5px] bg-white/35" />
            <div className="absolute top-[66.66%] left-0 right-0 h-[0.5px] bg-white/35" />
            <div className="absolute left-[33.33%] top-0 bottom-0 w-[0.5px] bg-white/35" />
            <div className="absolute left-[66.66%] top-0 bottom-0 w-[0.5px] bg-white/35" />
          </div>
        )}

        {/* Golden Ratio (Phi Lines) */}
        {gridType === 'golden' && (
          <div className="w-full h-full relative">
            <div className="absolute top-[38.2%] left-0 right-0 h-[0.5px] bg-[#ffd60a]/40" />
            <div className="absolute top-[61.8%] left-0 right-0 h-[0.5px] bg-[#ffd60a]/40" />
            <div className="absolute left-[38.2%] top-0 bottom-0 w-[0.5px] bg-[#ffd60a]/40" />
            <div className="absolute left-[61.8%] top-0 bottom-0 w-[0.5px] bg-[#ffd60a]/40" />
          </div>
        )}

        {/* Center Crosshairs */}
        {gridType === 'center' && (
          <div className="w-full h-full relative">
            <div className="absolute top-1/2 left-0 right-0 h-[0.5px] bg-white/40" />
            <div className="absolute left-1/2 top-0 bottom-0 w-[0.5px] bg-white/40" />
          </div>
        )}

        {/* Solid Apple Pro Corner Brackets ⌜ ⌝ ⌞ ⌟ */}
        <div className="absolute -top-[1.5px] -left-[1.5px] w-4 h-4 border-t-[2.5px] border-l-[2.5px] border-white" />
        <div className="absolute -top-[1.5px] -right-[1.5px] w-4 h-4 border-t-[2.5px] border-r-[2.5px] border-white" />
        <div className="absolute -bottom-[1.5px] -left-[1.5px] w-4 h-4 border-b-[2.5px] border-l-[2.5px] border-white" />
        <div className="absolute -bottom-[1.5px] -right-[1.5px] w-4 h-4 border-b-[2.5px] border-r-[2.5px] border-white" />
      </div>
    </div>
  );
};
