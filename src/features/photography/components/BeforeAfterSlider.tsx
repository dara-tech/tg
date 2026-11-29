'use client';
import React, { useState, useRef, useCallback } from 'react';

interface BeforeAfterSliderProps {
  originalSrc: string;
  croppedSrc: string;
}

export const BeforeAfterSlider: React.FC<BeforeAfterSliderProps> = ({
  originalSrc,
  croppedSrc,
}) => {
  const [sliderPos, setSliderPos] = useState(50); // percentage 0 - 100
  const containerRef = useRef<HTMLDivElement>(null);
  const isDragging = useRef(false);

  const handlePointerDown = () => {
    isDragging.current = true;
  };

  const handlePointerUp = () => {
    isDragging.current = false;
  };

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging.current || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    setSliderPos((x / rect.width) * 100);
  }, []);

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerMove={handlePointerMove}
      className="relative w-full h-full max-h-[500px] rounded-2xl overflow-hidden select-none cursor-ew-resize border border-tg-border/30 bg-black flex items-center justify-center"
    >
      {/* Background (After / Recomposed Photo) */}
      <img
        src={croppedSrc}
        alt="After AI Composition"
        className="w-full h-full object-contain pointer-events-none"
      />

      {/* Foreground (Before / Original Photo) clipped by slider */}
      <div
        className="absolute inset-0 overflow-hidden"
        style={{ width: `${sliderPos}%` }}
      >
        <img
          src={originalSrc}
          alt="Original Framing"
          className="absolute inset-0 w-full h-full object-contain pointer-events-none"
          style={{ width: containerRef.current ? `${containerRef.current.clientWidth}px` : '100%' }}
        />
      </div>

      {/* Divider Bar */}
      <div
        className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_10px_rgba(0,0,0,0.8)] flex items-center justify-center -translate-x-1/2"
        style={{ left: `${sliderPos}%` }}
      >
        <div className="w-7 h-7 rounded-full bg-white text-black font-bold text-[10px] flex items-center justify-center shadow-lg border border-gray-300">
          ↔
        </div>
      </div>

      {/* Labels */}
      <div className="absolute top-3 left-3 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-md text-white text-[10px] font-semibold tracking-wider uppercase">
        Original
      </div>
      <div className="absolute top-3 right-3 px-2 py-0.5 rounded-full bg-tg-blue text-white text-[10px] font-semibold tracking-wider uppercase">
        AI Composed
      </div>
    </div>
  );
};
