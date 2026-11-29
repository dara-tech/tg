'use client';
import React from 'react';
import type { ImageAnalysis, CropCandidate } from '../types';

interface CompositionGridProps {
  crop: CropCandidate | null;
  analysis: ImageAnalysis | null;
  gridType: 'thirds' | 'golden' | 'center' | 'off';
  showFaces: boolean;
  showSaliency: boolean;
}

export const CompositionGrid: React.FC<CompositionGridProps> = ({
  crop,
  analysis,
  gridType,
  showFaces,
}) => {
  if (!crop) return null;

  // Convert crop relative to parent (0% to 100%)
  const left = `${crop.x * 100}%`;
  const top = `${crop.y * 100}%`;
  const width = `${crop.width * 100}%`;
  const height = `${crop.height * 100}%`;

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden">
      {/* Dimmed backdrop outside active crop box */}
      <div
        className="absolute inset-0 bg-black/55 transition-all duration-300"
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

      {/* The Active Crop Boundary Box */}
      <div
        className="absolute border-2 border-white/90 shadow-[0_0_15px_rgba(0,0,0,0.5)] transition-all duration-300"
        style={{ left, top, width, height }}
      >
        {/* Rule of Thirds 3x3 Grid */}
        {gridType === 'thirds' && (
          <div className="w-full h-full relative">
            {/* Horizontal Third Lines */}
            <div className="absolute top-[33.33%] left-0 right-0 h-[1px] bg-white/40 shadow-xs" />
            <div className="absolute top-[66.66%] left-0 right-0 h-[1px] bg-white/40 shadow-xs" />

            {/* Vertical Third Lines */}
            <div className="absolute left-[33.33%] top-0 bottom-0 w-[1px] bg-white/40 shadow-xs" />
            <div className="absolute left-[66.66%] top-0 bottom-0 w-[1px] bg-white/40 shadow-xs" />

            {/* 4 Rule of Thirds Power Points */}
            {[
              { x: '33.33%', y: '33.33%' },
              { x: '66.66%', y: '33.33%' },
              { x: '33.33%', y: '66.66%' },
              { x: '66.66%', y: '66.66%' },
            ].map((pt, i) => (
              <div
                key={i}
                className="absolute w-2 h-2 rounded-full border border-white bg-tg-blue/80 -translate-x-1/2 -translate-y-1/2 shadow-xs"
                style={{ left: pt.x, top: pt.y }}
              />
            ))}
          </div>
        )}

        {/* Golden Ratio (Phi Grid: 0.382 and 0.618) */}
        {gridType === 'golden' && (
          <div className="w-full h-full relative">
            <div className="absolute top-[38.2%] left-0 right-0 h-[1px] bg-amber-400/60" />
            <div className="absolute top-[61.8%] left-0 right-0 h-[1px] bg-amber-400/60" />
            <div className="absolute left-[38.2%] top-0 bottom-0 w-[1px] bg-amber-400/60" />
            <div className="absolute left-[61.8%] top-0 bottom-0 w-[1px] bg-amber-400/60" />
          </div>
        )}

        {/* Center Crosshairs */}
        {gridType === 'center' && (
          <div className="w-full h-full relative">
            <div className="absolute top-1/2 left-0 right-0 h-[1px] bg-sky-400/50" />
            <div className="absolute left-1/2 top-0 bottom-0 w-[1px] bg-sky-400/50" />
            <div className="absolute top-1/2 left-1/2 w-6 h-6 border border-sky-400/60 rounded-full -translate-x-1/2 -translate-y-1/2" />
          </div>
        )}

        {/* Corner handles */}
        <div className="absolute -top-1 -left-1 w-3 h-3 border-t-2 border-l-2 border-white" />
        <div className="absolute -top-1 -right-1 w-3 h-3 border-t-2 border-r-2 border-white" />
        <div className="absolute -bottom-1 -left-1 w-3 h-3 border-b-2 border-l-2 border-white" />
        <div className="absolute -bottom-1 -right-1 w-3 h-3 border-b-2 border-r-2 border-white" />
      </div>

      {/* Detected Faces & Landmarks Overlay */}
      {showFaces && analysis && analysis.faces.map((f) => (
        <div
          key={f.id}
          className="absolute border border-emerald-400/70 bg-emerald-500/10 rounded-lg pointer-events-none transition-all"
          style={{
            left: `${f.bounds.x * 100}%`,
            top: `${f.bounds.y * 100}%`,
            width: `${f.bounds.width * 100}%`,
            height: `${f.bounds.height * 100}%`,
          }}
        >
          {/* Eyes & Nose Markers */}
          <div
            className="absolute w-1.5 h-1.5 rounded-full bg-emerald-400 -translate-x-1/2 -translate-y-1/2 shadow-xs"
            style={{
              left: `${((f.landmarks.leftEye[0] - f.bounds.x) / f.bounds.width) * 100}%`,
              top: `${((f.landmarks.leftEye[1] - f.bounds.y) / f.bounds.height) * 100}%`,
            }}
          />
          <div
            className="absolute w-1.5 h-1.5 rounded-full bg-emerald-400 -translate-x-1/2 -translate-y-1/2 shadow-xs"
            style={{
              left: `${((f.landmarks.rightEye[0] - f.bounds.x) / f.bounds.width) * 100}%`,
              top: `${((f.landmarks.rightEye[1] - f.bounds.y) / f.bounds.height) * 100}%`,
            }}
          />
        </div>
      ))}
    </div>
  );
};
