'use client';
import { useEffect, useRef } from 'react';

interface LiveHistogramProps {
  binsRef: React.RefObject<Float32Array>;
  active: boolean;
}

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
      if (!canvas || !bins) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      let max = 0.0001;
      for (let i = 0; i < bins.length; i++) if (bins[i] > max) max = bins[i];
      const barW = w / bins.length;
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      for (let i = 0; i < bins.length; i++) {
        const bh = Math.max(1, (bins[i] / max) * (h - 2));
        ctx.fillRect(i * barW, h - bh, Math.max(1, barW - 0.8), bh);
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [active, binsRef]);

  return (
    <div className="w-[88px] h-[34px] rounded-lg bg-black/45 backdrop-blur-md border border-white/10 px-1.5 py-1 pointer-events-none">
      <canvas ref={canvasRef} width={76} height={26} className="w-full h-full block" />
    </div>
  );
}
