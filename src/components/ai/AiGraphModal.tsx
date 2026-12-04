'use client';

import { useEffect, useRef, useState } from 'react';
import { X, RotateCcw } from 'lucide-react';

interface ModuleNode {
  id: string;
  label: string;
  route: string;
  store: string;
  color: string;
  x: number;
  y: number;
  z: number;
}

const MODULE_NODES: ModuleNode[] = [
  { id: 'ai', label: 'Ask AI', route: 'Global', store: 'Gemini 2.5 Flash', color: '#3b82f6', x: 0, y: 0, z: 0 },
  { id: 'books', label: 'My Book', route: '/books', store: 'useBooksStore', color: '#f59e0b', x: 140, y: -50, z: 60 },
  { id: 'erp', label: 'Bank & Spending', route: '/erp', store: 'tg_bank_statement_meta_v1', color: '#10b981', x: -140, y: -40, z: 70 },
  { id: 'notes', label: 'Notes', route: '/notes', store: 'tg_notes_v1', color: '#ec4899', x: 110, y: 90, z: -80 },
  { id: 'habits', label: 'Habits', route: '/habits', store: 'useHabitSavingStore', color: '#f97316', x: -110, y: 95, z: -70 },
  { id: 'calendar', label: 'Calendar', route: '/calendar', store: 'Route Context', color: '#8b5cf6', x: 0, y: -130, z: -60 },
  { id: 'telegram', label: 'Telegram', route: '/dialogs', store: 'useDialogsStore', color: '#06b6d4', x: 0, y: 120, z: 90 },
];

export function AiGraphModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [selected, setSelected] = useState<ModuleNode>(MODULE_NODES[0]);
  const rotRef = useRef({ x: 0.25, y: 0.4, vx: 0, vy: 0.004 });
  const dragRef = useRef<{ active: boolean; lx: number; ly: number }>({ active: false, lx: 0, ly: 0 });

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let t = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = canvas.clientWidth * dpr;
      canvas.height = canvas.clientHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const project = (nx: number, ny: number, nz: number, w: number, h: number) => {
      const { x: rx, y: ry } = rotRef.current;
      // Rotate Y
      const cosY = Math.cos(ry);
      const sinY = Math.sin(ry);
      const x1 = nx * cosY - nz * sinY;
      const z1 = nx * sinY + nz * cosY;
      // Rotate X
      const cosX = Math.cos(rx);
      const sinX = Math.sin(rx);
      const y2 = ny * cosX - z1 * sinX;
      const z2 = ny * sinX + z1 * cosX;

      const fov = 420;
      const scale = fov / (fov + z2 + 160);
      return {
        sx: w / 2 + x1 * scale,
        sy: h / 2 + y2 * scale,
        scale,
        z: z2,
      };
    };

    const draw = () => {
      t += 0.02;
      if (!dragRef.current.active) {
        rotRef.current.y += rotRef.current.vy;
        rotRef.current.x += rotRef.current.vx;
        rotRef.current.vx *= 0.95;
      }

      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      ctx.clearRect(0, 0, w, h);

      const projected = MODULE_NODES.map((n) => ({
        node: n,
        ...project(n.x, n.y, n.z, w, h),
      }));

      const center = projected[0];

      // Draw edges + animated data packets
      projected.slice(1).forEach((p, i) => {
        ctx.beginPath();
        ctx.moveTo(center.sx, center.sy);
        ctx.lineTo(p.sx, p.sy);
        ctx.strokeStyle = `${p.node.color}55`;
        ctx.lineWidth = 1.5 * p.scale;
        ctx.stroke();

        // Moving packet
        const prog = (t * 0.45 + i * 0.17) % 1;
        const px = center.sx + (p.sx - center.sx) * prog;
        const py = center.sy + (p.sy - center.sy) * prog;
        ctx.beginPath();
        ctx.arc(px, py, 3 * p.scale, 0, Math.PI * 2);
        ctx.fillStyle = p.node.color;
        ctx.fill();
      });

      // Sort back-to-front by z
      const sorted = [...projected].sort((a, b) => b.z - a.z);
      for (const item of sorted) {
        const isCenter = item.node.id === 'ai';
        const r = (isCenter ? 24 : 16) * item.scale;

        // Glow
        const grad = ctx.createRadialGradient(item.sx, item.sy, r * 0.2, item.sx, item.sy, r * 2);
        grad.addColorStop(0, `${item.node.color}aa`);
        grad.addColorStop(1, `${item.node.color}00`);
        ctx.beginPath();
        ctx.arc(item.sx, item.sy, r * 2, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();

        // Sphere
        ctx.beginPath();
        ctx.arc(item.sx, item.sy, r, 0, Math.PI * 2);
        ctx.fillStyle = item.node.color;
        ctx.fill();

        // Label
        ctx.font = `${isCenter ? '600 12px' : '500 11px'} system-ui, -apple-system, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(item.node.label, item.sx, item.sy + r + 14);
      }

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] bg-[#070b14] text-white flex flex-col">
      <div className="px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 border-b border-white/10 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold">3D AI Module Graph</h2>
          <p className="text-[11px] text-white/60">Drag to orbit • {MODULE_NODES.length - 1} linked modules</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              rotRef.current = { x: 0.25, y: 0.4, vx: 0, vy: 0.004 };
              setSelected(MODULE_NODES[0]);
            }}
            className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center"
            aria-label="Reset view"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 relative overflow-hidden">
        <canvas
          ref={canvasRef}
          className="w-full h-full touch-none cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => {
            dragRef.current = { active: true, lx: e.clientX, ly: e.clientY };
          }}
          onPointerMove={(e) => {
            if (!dragRef.current.active) return;
            const dx = e.clientX - dragRef.current.lx;
            const dy = e.clientY - dragRef.current.ly;
            rotRef.current.y += dx * 0.008;
            rotRef.current.x += dy * 0.008;
            dragRef.current.lx = e.clientX;
            dragRef.current.ly = e.clientY;
          }}
          onPointerUp={() => {
            dragRef.current.active = false;
          }}
          onPointerCancel={() => {
            dragRef.current.active = false;
          }}
        />
      </div>

      <div className="p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-white/10 bg-white/5">
        <div className="flex gap-1.5 overflow-x-auto pb-2 no-scrollbar">
          {MODULE_NODES.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => setSelected(n)}
              className={`text-[11px] font-medium px-2.5 py-1 rounded-full shrink-0 border transition-colors ${
                selected.id === n.id
                  ? 'bg-white text-black border-white'
                  : 'bg-white/10 text-white/80 border-white/10'
              }`}
            >
              {n.label}
            </button>
          ))}
        </div>
        <div className="text-xs text-white/80 flex items-center justify-between pt-1">
          <span>
            <strong>{selected.label}</strong> ({selected.route})
          </span>
          <span className="text-[11px] text-white/60 font-mono">{selected.store}</span>
        </div>
      </div>
    </div>
  );
}
