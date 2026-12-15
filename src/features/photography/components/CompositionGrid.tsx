'use client';
import React, { useRef, useState } from 'react';
import type { ImageAnalysis, CropCandidate } from '../types';

type CropRect = { x: number; y: number; width: number; height: number };
type Corner = 'nw' | 'ne' | 'sw' | 'se';

interface CompositionGridProps {
  crop: CropCandidate | null;
  analysis: ImageAnalysis | null;
  gridType: 'thirds' | 'golden' | 'center' | 'off';
  showFaces?: boolean;
  showSaliency?: boolean;
  editable?: boolean;
  onCropChange?: (crop: CropRect) => void;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

const CORNERS: Array<{
  id: Corner;
  pos: string;
  cursor: string;
  bracket: string;
}> = [
  {
    id: 'nw',
    pos: '-top-2 -left-2 items-start justify-start',
    cursor: 'cursor-nwse-resize',
    bracket: 'border-t-2 border-l-2',
  },
  {
    id: 'ne',
    pos: '-top-2 -right-2 items-start justify-end',
    cursor: 'cursor-nesw-resize',
    bracket: 'border-t-2 border-r-2',
  },
  {
    id: 'sw',
    pos: '-bottom-2 -left-2 items-end justify-start',
    cursor: 'cursor-nesw-resize',
    bracket: 'border-b-2 border-l-2',
  },
  {
    id: 'se',
    pos: '-bottom-2 -right-2 items-end justify-end',
    cursor: 'cursor-nwse-resize',
    bracket: 'border-b-2 border-r-2',
  },
];

export const CompositionGrid: React.FC<CompositionGridProps> = ({
  crop,
  gridType,
  editable = false,
  onCropChange,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const liveCropRef = useRef<CropRect | null>(null);
  const gestureRef = useRef<{
    kind: 'move' | 'resize';
    corner?: Corner;
    startX: number;
    startY: number;
    rect: DOMRect;
    crop0: CropRect;
  } | null>(null);
  const [liveCrop, setLiveCrop] = useState<CropRect | null>(null);
  const [dragging, setDragging] = useState(false);

  if (!crop) return null;

  const active: CropRect = liveCrop ?? crop;
  const left = `${active.x * 100}%`;
  const top = `${active.y * 100}%`;
  const width = `${active.width * 100}%`;
  const height = `${active.height * 100}%`;

  const beginGesture = (e: React.PointerEvent, kind: 'move' | 'resize', corner?: Corner) => {
    if (!editable || !onCropChange || !containerRef.current || !boxRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const crop0 = { x: crop.x, y: crop.y, width: crop.width, height: crop.height };
    gestureRef.current = {
      kind,
      corner,
      startX: e.clientX,
      startY: e.clientY,
      rect,
      crop0,
    };
    liveCropRef.current = crop0;
    setLiveCrop(crop0);
    setDragging(true);
    try {
      boxRef.current.setPointerCapture(e.pointerId);
    } catch {
      // pointer capture unsupported for this pointer
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const g = gestureRef.current;
    if (!g) return;
    e.preventDefault();
    const dx = (e.clientX - g.startX) / g.rect.width;
    const dy = (e.clientY - g.startY) / g.rect.height;
    const c0 = g.crop0;
    let next: CropRect;
    if (g.kind === 'move') {
      next = {
        x: clamp(c0.x + dx, 0, 1 - c0.width),
        y: clamp(c0.y + dy, 0, 1 - c0.height),
        width: c0.width,
        height: c0.height,
      };
    } else {
      const corner = g.corner ?? 'se';
      const sx = corner === 'ne' || corner === 'se' ? 1 : -1;
      const sy = corner === 'sw' || corner === 'se' ? 1 : -1;
      const ratio = c0.width / c0.height;
      const anchorX = sx > 0 ? c0.x : c0.x + c0.width;
      const anchorY = sy > 0 ? c0.y : c0.y + c0.height;
      const px = (e.clientX - g.rect.left) / g.rect.width;
      const py = (e.clientY - g.rect.top) / g.rect.height;
      const wByX = Math.abs(px - anchorX);
      const hByY = Math.abs(py - anchorY) * ratio;
      let w = (wByX + hByY) / 2;
      const minW = Math.max(0.08, 44 / g.rect.width);
      const maxWByX = sx > 0 ? 1 - anchorX : anchorX;
      const maxH = sy > 0 ? 1 - anchorY : anchorY;
      const maxW = Math.min(maxWByX, maxH * ratio);
      w = clamp(w, Math.min(minW, maxW), maxW);
      const h = w / ratio;
      next = {
        x: sx > 0 ? anchorX : anchorX - w,
        y: sy > 0 ? anchorY : anchorY - h,
        width: w,
        height: h,
      };
    }
    liveCropRef.current = next;
    setLiveCrop(next);
  };

  const endGesture = (e: React.PointerEvent) => {
    const g = gestureRef.current;
    if (!g) return;
    gestureRef.current = null;
    try {
      if (boxRef.current?.hasPointerCapture(e.pointerId)) {
        boxRef.current.releasePointerCapture(e.pointerId);
      }
    } catch {
      // capture already released
    }
    const final = liveCropRef.current;
    const start = g.crop0;
    liveCropRef.current = null;
    setDragging(false);
    setLiveCrop(null);
    if (
      final &&
      onCropChange &&
      (final.x !== start.x ||
        final.y !== start.y ||
        final.width !== start.width ||
        final.height !== start.height)
    ) {
      onCropChange(final);
    }
  };

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 pointer-events-none overflow-hidden select-none"
    >
      {/* Dimmed backdrop outside active crop box (Subtle Apple-style letterbox without optical brightness illusion) */}
      <div
        className={`absolute inset-0 bg-black/25 ${dragging ? '' : 'transition-all duration-300 ease-out'}`}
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
        ref={boxRef}
        onPointerDown={(e) => beginGesture(e, 'move')}
        onPointerMove={handlePointerMove}
        onPointerUp={endGesture}
        onPointerCancel={endGesture}
        onLostPointerCapture={endGesture}
        className={`absolute ${dragging ? '' : 'transition-all duration-300 ease-out'} ${
          editable
            ? 'pointer-events-auto touch-none cursor-move outline outline-[1.5px] outline-white/70'
            : ''
        }`}
        style={{ left, top, width, height }}
      >
        {/* Rule of Thirds 3x3 Grid (Fine Apple Lines) */}
        {gridType === 'thirds' && (
          <div className="w-full h-full relative pointer-events-none">
            <div className="absolute top-[33.33%] left-0 right-0 h-[0.5px] bg-white/25" />
            <div className="absolute top-[66.66%] left-0 right-0 h-[0.5px] bg-white/25" />
            <div className="absolute left-[33.33%] top-0 bottom-0 w-[0.5px] bg-white/25" />
            <div className="absolute left-[66.66%] top-0 bottom-0 w-[0.5px] bg-white/25" />
          </div>
        )}

        {/* Golden Ratio (Phi Lines) */}
        {gridType === 'golden' && (
          <div className="w-full h-full relative pointer-events-none">
            <div className="absolute top-[38.2%] left-0 right-0 h-[0.5px] bg-[#ffd60a]/35" />
            <div className="absolute top-[61.8%] left-0 right-0 h-[0.5px] bg-[#ffd60a]/35" />
            <div className="absolute left-[38.2%] top-0 bottom-0 w-[0.5px] bg-[#ffd60a]/35" />
            <div className="absolute left-[61.8%] top-0 bottom-0 w-[0.5px] bg-[#ffd60a]/35" />
          </div>
        )}

        {/* Center Crosshairs */}
        {gridType === 'center' && (
          <div className="w-full h-full relative pointer-events-none">
            <div className="absolute top-1/2 left-0 right-0 h-[0.5px] bg-white/30" />
            <div className="absolute left-1/2 top-0 bottom-0 w-[0.5px] bg-white/30" />
          </div>
        )}

        {editable && onCropChange ? (
          CORNERS.map((c) => (
            <div
              key={c.id}
              onPointerDown={(e) => beginGesture(e, 'resize', c.id)}
              className={`absolute z-10 w-8 h-8 p-2 flex touch-none ${c.pos} ${c.cursor}`}
              aria-label={`Resize crop ${c.id}`}
              data-crop-handle={c.id}
            >
              <span className={`w-4 h-4 border-[#ffd60a] ${c.bracket}`} />
            </div>
          ))
        ) : (
          <>
            {/* Clean Apple Pro Corner Brackets ⌜ ⌝ ⌞ ⌟ (Yellow #ffd60a Pro Accent) */}
            <div className="absolute -top-[1px] -left-[1px] w-3.5 h-3.5 border-t-2 border-l-2 border-[#ffd60a]" />
            <div className="absolute -top-[1px] -right-[1px] w-3.5 h-3.5 border-t-2 border-r-2 border-[#ffd60a]" />
            <div className="absolute -bottom-[1px] -left-[1px] w-3.5 h-3.5 border-b-2 border-l-2 border-[#ffd60a]" />
            <div className="absolute -bottom-[1px] -right-[1px] w-3.5 h-3.5 border-b-2 border-r-2 border-[#ffd60a]" />
          </>
        )}
      </div>
    </div>
  );
};
