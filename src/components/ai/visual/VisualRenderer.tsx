'use client';

import type { VisualBlock, VisualResponseV1 } from './schema';

function renderBlock(block: VisualBlock, idx: number, renderMarkdown: (t: string) => React.ReactNode) {
  if (!block || typeof block !== 'object') return null;
  switch (block.type) {
    case 'heading': {
      const cls =
        block.level === 1
          ? 'text-sm font-bold'
          : block.level === 2
          ? 'text-[13px] font-bold'
          : 'text-xs font-semibold';
      return (
        <div key={idx} className={cls}>
          {block.text}
        </div>
      );
    }

    case 'markdown': {
      const mdText = block.text ?? (block as unknown as { content?: string }).content ?? '';
      return <div key={idx}>{renderMarkdown(String(mdText))}</div>;
    }

    case 'alert': {
      const styles =
        block.variant === 'error'
          ? 'bg-red-500/10 border-red-500/30 text-red-500'
          : block.variant === 'warning'
          ? 'bg-amber-500/10 border-amber-500/30 text-amber-600'
          : block.variant === 'success'
          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600'
          : 'bg-tg-blue/10 border-tg-blue/30 text-tg-blue';
      return (
        <div key={idx} className={`rounded-xl border px-3 py-2 text-[11px] space-y-0.5 ${styles}`}>
          {block.title && <p className="font-semibold">{block.title}</p>}
          <p className="text-tg-text">{block.text}</p>
        </div>
      );
    }

    case 'card':
      return (
        <div key={idx} className="rounded-xl bg-tg-bg/80 border border-tg-border/20 p-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold truncate">{block.title}</p>
            {block.subtitle && <p className="text-[10px] text-tg-text-secondary truncate">{block.subtitle}</p>}
          </div>
          <div className="text-right shrink-0">
            {block.value && <p className="text-sm font-bold text-tg-blue">{block.value}</p>}
            {block.badge && (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-tg-blue/10 text-tg-blue">
                {block.badge}
              </span>
            )}
          </div>
        </div>
      );

    case 'grid': {
      const items = Array.isArray(block.items) ? block.items : [];
      if (items.length === 0) return null;
      return (
        <div
          key={idx}
          className={`grid gap-2 ${block.columns === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}
        >
          {items.map((item, i) => (
            <div key={i} className="rounded-xl bg-tg-bg/80 border border-tg-border/20 p-2.5">
              <p className="text-[10px] text-tg-text-secondary truncate">{item?.title ?? ''}</p>
              <p className="text-xs font-bold text-tg-text mt-0.5 truncate">{item?.value ?? ''}</p>
              {item?.subtitle && <p className="text-[10px] text-tg-text-hint truncate">{item.subtitle}</p>}
            </div>
          ))}
        </div>
      );
    }

    case 'table': {
      const headers = Array.isArray(block.headers) ? block.headers : [];
      const rows = Array.isArray(block.rows) ? block.rows : [];
      if (headers.length === 0 && rows.length === 0) return null;
      return (
        <div key={idx} className="overflow-x-auto rounded-xl border border-tg-border/20 bg-tg-bg/70">
          <table className="w-full text-[11px] text-left">
            {headers.length > 0 && (
              <thead className="bg-tg-surface border-b border-tg-border/15">
                <tr>
                  {headers.map((h, i) => (
                    <th key={i} className="px-2.5 py-1.5 font-semibold text-tg-text-secondary whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody className="divide-y divide-tg-border/10">
              {rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {(Array.isArray(row) ? row : []).map((cell, cIdx) => (
                    <td key={cIdx} className="px-2.5 py-1.5 text-tg-text whitespace-nowrap">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    case 'chart': {
      const maxVal = Math.max(...block.data.map((d) => d.value), 1);
      return (
        <div key={idx} className="rounded-xl bg-tg-bg/80 border border-tg-border/20 p-3 space-y-2">
          {block.title && <p className="text-[11px] font-semibold">{block.title}</p>}
          <div className="space-y-1.5">
            {block.data.map((d, i) => (
              <div key={i} className="space-y-0.5">
                <div className="flex justify-between text-[10px]">
                  <span className="text-tg-text-secondary truncate">{d.label}</span>
                  <span className="font-semibold">{d.value}</span>
                </div>
                <div className="h-2 rounded-full bg-tg-surface overflow-hidden">
                  <div
                    className="h-full rounded-full bg-tg-blue"
                    style={{ width: `${Math.max(4, Math.min(100, (d.value / maxVal) * 100))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    case 'timeline': {
      const items = Array.isArray(block.items) ? block.items : [];
      if (items.length === 0) return null;
      return (
        <div key={idx} className="space-y-2 pl-2 border-l-2 border-tg-blue/30">
          {items.map((item, i) => (
            <div key={i} className="relative pl-2">
              <span className="absolute -left-[13px] top-1 w-2 h-2 rounded-full bg-tg-blue" />
              <p className="text-[10px] text-tg-blue font-semibold">{item?.time ?? ''}</p>
              <p className="text-xs font-medium">{item?.title ?? ''}</p>
              {item?.detail && <p className="text-[10px] text-tg-text-secondary">{item.detail}</p>}
            </div>
          ))}
        </div>
      );
    }

    case 'progress': {
      const max = block.max || 100;
      const pct = Math.max(0, Math.min(100, (block.value / max) * 100));
      return (
        <div key={idx} className="rounded-xl bg-tg-bg/80 border border-tg-border/20 p-2.5 space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="font-medium">{block.label}</span>
            <span className="text-tg-blue font-semibold">{Math.round(pct)}%</span>
          </div>
          <div className="h-2 rounded-full bg-tg-surface overflow-hidden">
            <div className="h-full rounded-full bg-tg-blue transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>
      );
    }

    case 'code':
      return (
        <pre key={idx} className="rounded-xl bg-black/80 text-emerald-300 p-2.5 text-[10px] font-mono overflow-x-auto">
          <code>{block.code}</code>
        </pre>
      );

    default:
      return null;
  }
}

export function VisualRenderer({
  response,
  renderMarkdown,
}: {
  response: VisualResponseV1;
  renderMarkdown: (t: string) => React.ReactNode;
}) {
  return (
    <div className="space-y-2.5">
      {response.blocks.map((block, idx) => renderBlock(block, idx, renderMarkdown))}
    </div>
  );
}
