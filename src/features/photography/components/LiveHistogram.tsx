'use client';
import { useEffect, useRef } from 'react';

interface LiveHistogramProps {
  /** 96 bins: 32 red, 32 green, 32 blue (normalized per channel) */
  binsRef: React.RefObject<Float32Array>;
  active: boolean;
}

const CHANNELS: Array<{ offset: number; color: string }> = [
  { offset: 0, color: 'rgba(255,82,82,0.80)' },
  { offset: 32, color: 'rgba(74,222,128,0.72)' },
  { offset: 64, color: 'rgba(96,165,250,0.80)' },
];

export function LiveHistogram({ binsRef, active }: LiveHistogramProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!active) return;
    let raf = 0;
    let lastDraw = 0;
    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      if (t - lastDraw < 100) return;
      lastDraw = t;
      const canvas = canvasRef.current;
      const bins = binsRef.current;
      if (!canvas || !bins || bins.length < 96) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      let max = 0.0001;
      for (let i = 0; i < 96; i++) if (bins[i] > max) max = bins[i];
      const barW = w / 32;
      ctx.globalCompositeOperation = 'lighter';
      for (const ch of CHANNELS) {
        ctx.fillStyle = ch.color;
        for (let i = 0; i < 32; i++) {
          const v = bins[ch.offset + i];
          if (v <= 0) continue;
          const bh = Math.max(1, (v / max) * (h - 2));
          ctx.fillRect(i * barW, h - bh, Math.max(1, barW - 0.6), bh);
        }
      }
      ctx.globalCompositeOperation = 'source-over';
      const clipped = bins[31] > 0.03 || bins[63] > 0.03 || bins[95] > 0.03;
      if (clipped) {
        ctx.fillStyle = '#FF453A';
        ctx.fillRect(w - 5, 0, 5, 5);
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [active, binsRef]);

  return (
    <div className="w-[96px] h-[34px] rounded-lg bg-black/50 backdrop-blur-md border border-white/10 px-1.5 py-1 pointer-events-none">
      <canvas ref={canvasRef} width={84} height={26} className="w-full h-full block" />
    </div>
  );
}
