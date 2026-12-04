'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { X, RotateCcw, ArrowUpRight, MessageSquare } from 'lucide-react';
import { useBooksStore } from '@/store/books.store';
import { useHabitSavingStore } from '@/store/habitSaving.store';
import { useDialogsStore } from '@/store/dialogs.store';

interface ModuleNode {
  id: string;
  label: string;
  route: string;
  store: string;
  stat: string;
  prompt: string;
  color: string;
  x: number;
  y: number;
  z: number;
}

function useLiveModuleNodes(): ModuleNode[] {
  const books = useBooksStore((s) => s.books);
  const habits = useHabitSavingStore((s) => s.habits);
  const savingGoals = useHabitSavingStore((s) => s.savingGoals);
  const dialogs = useDialogsStore((s) => s.dialogs);

  return useMemo(() => {
    let txCount = 0;
    let notesCount = 0;
    try {
      const txRaw = localStorage.getItem('tg_bank_transactions_v1');
      if (txRaw) txCount = (JSON.parse(txRaw) as any[]).length || 0;
      const notesRaw = localStorage.getItem('tg_notes_v1') || localStorage.getItem('notes-storage');
      if (notesRaw) {
        const parsed = JSON.parse(notesRaw);
        notesCount = Array.isArray(parsed) ? parsed.length : (parsed?.state?.notes?.length || 0);
      }
    } catch {}

    const unreadCount = dialogs.filter((d) => d.unreadCount > 0).length;
    const totalSaved = savingGoals.reduce((sum, g) => sum + (g.currentAmount || 0), 0);

    return [
      {
        id: 'ai',
        label: 'Ask AI',
        route: '/',
        store: 'Gemini 2.5 Flash',
        stat: '6 modules linked',
        prompt: 'What can you help me with across all my modules?',
        color: '#3b82f6',
        x: 0,
        y: 0,
        z: 0,
      },
      {
        id: 'books',
        label: 'My Book',
        route: '/books',
        store: 'useBooksStore',
        stat: `${books.length} books`,
        prompt: 'Summarize my current book and reading progress',
        color: '#f59e0b',
        x: 145,
        y: -55,
        z: 65,
      },
      {
        id: 'erp',
        label: 'Bank & Spending',
        route: '/erp',
        store: 'tg_bank_transactions_v1',
        stat: `${txCount} transactions`,
        prompt: 'Analyze my bank statement and spending',
        color: '#10b981',
        x: -145,
        y: -45,
        z: 75,
      },
      {
        id: 'notes',
        label: 'Notes',
        route: '/notes',
        store: 'tg_notes_v1',
        stat: `${notesCount} notes`,
        prompt: 'Summarize my notes and find action items',
        color: '#ec4899',
        x: 115,
        y: 90,
        z: -85,
      },
      {
        id: 'habits',
        label: 'Habits',
        route: '/habits',
        store: 'useHabitSavingStore',
        stat: `${habits.length} habits • $${totalSaved}`,
        prompt: 'How are my habit streaks and saving goals?',
        color: '#f97316',
        x: -115,
        y: 95,
        z: -75,
      },
      {
        id: 'calendar',
        label: 'Calendar',
        route: '/calendar',
        store: 'Schedule',
        stat: 'Daily planner',
        prompt: 'Help me plan my day and prioritize tasks',
        color: '#8b5cf6',
        x: 0,
        y: -135,
        z: -65,
      },
      {
        id: 'telegram',
        label: 'Telegram',
        route: '/dialogs',
        store: 'useDialogsStore',
        stat: `${unreadCount} unread / ${dialogs.length} chats`,
        prompt: 'Summarize my unread Telegram chats',
        color: '#06b6d4',
        x: 0,
        y: 125,
        z: 95,
      },
    ];
  }, [books.length, habits.length, savingGoals, dialogs]);
}

const STARS = Array.from({ length: 65 }, (_, i) => ({
  x: ((i * 73) % 200) - 100,
  y: ((i * 137) % 200) - 100,
  z: ((i * 53) % 200) - 100,
  s: (i % 3) * 0.5 + 0.6,
}));

export function AiGraphModal({
  open,
  onClose,
  onAskModule,
}: {
  open: boolean;
  onClose: () => void;
  onAskModule?: (prompt: string) => void;
}) {
  const router = useRouter();
  const nodes = useLiveModuleNodes();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [selectedId, setSelectedId] = useState<string>('ai');
  const selected = nodes.find((n) => n.id === selectedId) || nodes[0];
  const selectedRef = useRef<string>(selected.id);
  selectedRef.current = selected.id;
  const nodesRef = useRef<ModuleNode[]>(nodes);
  nodesRef.current = nodes;

  const rotRef = useRef({ x: 0.28, y: 0.4, vx: 0, vy: 0.0035 });
  const dragRef = useRef<{ active: boolean; moved: boolean; lx: number; ly: number }>({
    active: false,
    moved: false,
    lx: 0,
    ly: 0,
  });
  const hitNodesRef = useRef<Array<{ node: ModuleNode; sx: number; sy: number; r: number }>>([]);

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
      const cosY = Math.cos(ry);
      const sinY = Math.sin(ry);
      const x1 = nx * cosY - nz * sinY;
      const z1 = nx * sinY + nz * cosY;
      const cosX = Math.cos(rx);
      const sinX = Math.sin(rx);
      const y2 = ny * cosX - z1 * sinX;
      const z2 = ny * sinX + z1 * cosX;

      const fov = 440;
      const scale = fov / (fov + z2 + 180);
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
        rotRef.current.vx *= 0.94;
      }

      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      ctx.clearRect(0, 0, w, h);

      const cs = getComputedStyle(canvas);
      const labelColor = cs.color || '#ffffff';

      STARS.forEach((st) => {
        const p = project(st.x * 2.8, st.y * 2.8, st.z * 2.8, w, h);
        if (p.scale > 0) {
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, st.s * p.scale, 0, Math.PI * 2);
          ctx.fillStyle = labelColor;
          ctx.globalAlpha = Math.min(0.3, 0.1 * p.scale);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      });

      const currentNodes = nodesRef.current;
      const projected = currentNodes.map((n) => ({
        node: n,
        ...project(n.x, n.y, n.z, w, h),
      }));

      const center = projected[0];

      ctx.save();
      ctx.translate(center.sx, center.sy);
      ctx.rotate(t * 0.25);
      ctx.scale(1, 0.36);
      ctx.beginPath();
      ctx.arc(0, 0, 44 * center.scale, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(96, 165, 250, 0.32)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      projected.slice(1).forEach((p, i) => {
        const isSel = selectedRef.current === p.node.id;
        ctx.beginPath();
        ctx.moveTo(center.sx, center.sy);
        ctx.lineTo(p.sx, p.sy);
        ctx.strokeStyle = isSel ? `${p.node.color}cc` : `${p.node.color}44`;
        ctx.lineWidth = (isSel ? 2.4 : 1.3) * p.scale;
        ctx.stroke();

        const prog = (t * 0.45 + i * 0.17) % 1;
        const px = center.sx + (p.sx - center.sx) * prog;
        const py = center.sy + (p.sy - center.sy) * prog;
        ctx.beginPath();
        ctx.arc(px, py, 3.2 * p.scale, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      });

      const sorted = [...projected].sort((a, b) => b.z - a.z);
      const hitList: Array<{ node: ModuleNode; sx: number; sy: number; r: number }> = [];

      for (const item of sorted) {
        const isCenter = item.node.id === 'ai';
        const isSel = selectedRef.current === item.node.id;
        const r = (isCenter ? 26 : isSel ? 20 : 16) * item.scale;
        hitList.push({ node: item.node, sx: item.sx, sy: item.sy, r: Math.max(r + 8, 22) });

        const glow = ctx.createRadialGradient(item.sx, item.sy, r * 0.2, item.sx, item.sy, r * 2.2);
        glow.addColorStop(0, `${item.node.color}${isSel ? 'cc' : '77'}`);
        glow.addColorStop(1, `${item.node.color}00`);
        ctx.beginPath();
        ctx.arc(item.sx, item.sy, r * 2.2, 0, Math.PI * 2);
        ctx.fillStyle = glow;
        ctx.fill();

        const sphere = ctx.createRadialGradient(
          item.sx - r * 0.35,
          item.sy - r * 0.35,
          r * 0.1,
          item.sx,
          item.sy,
          r
        );
        sphere.addColorStop(0, '#ffffff');
        sphere.addColorStop(0.28, item.node.color);
        sphere.addColorStop(1, '#090d16');
        ctx.beginPath();
        ctx.arc(item.sx, item.sy, r, 0, Math.PI * 2);
        ctx.fillStyle = sphere;
        ctx.fill();

        if (isSel) {
          ctx.beginPath();
          ctx.arc(item.sx, item.sy, r + 3.5, 0, Math.PI * 2);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }

        ctx.font = `${isCenter || isSel ? '600 12px' : '500 11px'} system-ui, -apple-system, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = labelColor;
        ctx.globalAlpha = isSel || isCenter ? 1 : 0.8;
        ctx.fillText(item.node.label, item.sx, item.sy + r + 15);
        ctx.globalAlpha = 1;
      }

      hitNodesRef.current = hitList;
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
    <div className="fixed inset-0 z-[60] bg-tg-bg text-tg-text flex flex-col">
      <div className="px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 border-b border-tg-border/15 bg-tg-bg/95 backdrop-blur-md flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full overflow-hidden border border-tg-border/20 shrink-0">
            <img src="/icons/ask-ai-clay.jpg" alt="Ask AI" className="w-full h-full object-cover scale-150" />
          </div>
          <div>
            <h2 className="text-sm font-semibold">3D AI Link Graph</h2>
            <p className="text-[11px] text-tg-text-secondary">Drag to orbit • Tap any node</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              rotRef.current = { x: 0.28, y: 0.4, vx: 0, vy: 0.0035 };
              setSelectedId('ai');
            }}
            className="w-8 h-8 rounded-full bg-tg-surface flex items-center justify-center active:scale-95 transition-transform"
            aria-label="Reset view"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-tg-surface flex items-center justify-center active:scale-95 transition-transform"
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
            dragRef.current = { active: true, moved: false, lx: e.clientX, ly: e.clientY };
          }}
          onPointerMove={(e) => {
            if (!dragRef.current.active) return;
            const dx = e.clientX - dragRef.current.lx;
            const dy = e.clientY - dragRef.current.ly;
            if (Math.abs(dx) > 2 || Math.abs(dy) > 2) dragRef.current.moved = true;
            rotRef.current.y += dx * 0.008;
            rotRef.current.x += dy * 0.008;
            dragRef.current.lx = e.clientX;
            dragRef.current.ly = e.clientY;
          }}
          onPointerUp={(e) => {
            if (!dragRef.current.moved && canvasRef.current) {
              const rect = canvasRef.current.getBoundingClientRect();
              const cx = e.clientX - rect.left;
              const cy = e.clientY - rect.top;
              for (let i = hitNodesRef.current.length - 1; i >= 0; i--) {
                const h = hitNodesRef.current[i];
                if (Math.hypot(cx - h.sx, cy - h.sy) <= h.r) {
                  setSelectedId(h.node.id);
                  break;
                }
              }
            }
            dragRef.current.active = false;
          }}
          onPointerCancel={() => {
            dragRef.current.active = false;
          }}
        />
      </div>

      <div className="p-3.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-tg-border/15 bg-tg-bg/95 backdrop-blur-md space-y-2.5">
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          {nodes.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => setSelectedId(n.id)}
              className={`text-[11px] font-medium px-2.5 py-1 rounded-full shrink-0 border flex items-center gap-1.5 transition-colors ${
                selected.id === n.id
                  ? 'bg-tg-blue text-white border-tg-blue'
                  : 'bg-tg-surface text-tg-text border-tg-border/20'
              }`}
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: selected.id === n.id ? '#ffffff' : n.color }} />
              {n.label}
            </button>
          ))}
        </div>
        <div className="rounded-2xl bg-tg-surface border border-tg-border/15 px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: selected.color }} />
              <span className="text-xs font-semibold truncate">{selected.label}</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-tg-bg text-tg-text-secondary">{selected.stat}</span>
            </div>
            <p className="text-[11px] text-tg-text-secondary mt-0.5 truncate font-mono">{selected.store}</p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {onAskModule && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onAskModule(selected.prompt);
                }}
                className="text-[11px] font-medium px-2.5 py-1.5 rounded-xl bg-tg-blue text-white flex items-center gap-1 active:scale-95 transition-transform"
              >
                <MessageSquare className="w-3 h-3" />
                Ask
              </button>
            )}
            {selected.id !== 'ai' && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  router.push(selected.route);
                }}
                className="text-[11px] font-medium px-2.5 py-1.5 rounded-xl bg-tg-bg border border-tg-border/20 text-tg-text flex items-center gap-1 active:scale-95 transition-transform"
              >
                Open
                <ArrowUpRight className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
