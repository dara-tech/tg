import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

export function ErrorText({ message }: { message: string }) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
    } catch {
      const el = document.createElement('textarea');
      el.value = message;
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      el.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="min-w-0 flex-1">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="block w-full text-left"
      >
        <span
          className={`break-all font-mono text-[11px] leading-4 text-tg-red ${
            expanded ? '' : 'line-clamp-2'
          }`}
        >
          {message}
        </span>
      </button>
      <div className="mt-1.5 flex items-center gap-3 text-[10px]">
        <button
          type="button"
          onClick={copy}
          className="inline-flex items-center gap-1 font-semibold text-tg-blue"
        >
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          {copied ? 'បានចម្លង' : 'ចម្លង'}
        </button>
        {!expanded && message.length > 120 && (
          <span className="text-tg-text-hint">ចុចដើម្បីមើលពេញ</span>
        )}
      </div>
    </div>
  );
}

export function PreartErrorNotice({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-2xl border border-tg-red/25 bg-tg-red/10 px-4 py-3">
      <ErrorText message={message} />
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 pt-0.5 text-[11px] font-semibold text-tg-red"
        >
          ព្យាយាមម្ដងទៀត
        </button>
      )}
    </div>
  );
}
