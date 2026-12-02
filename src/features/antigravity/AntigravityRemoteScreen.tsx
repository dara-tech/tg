'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ExternalLink, QrCode, Trash2, Link2, Sparkles, RotateCw } from 'lucide-react';
import { toast } from '@/components/ui/Toast';

interface SavedSession {
  id: string;
  label: string;
  url: string;
  addedAt: string;
}

const STORAGE_KEY = 'antigravity_remote_sessions';

function extractSessionLabel(url: string): string {
  try {
    const match = url.match(/\/r\/([a-zA-Z0-9-]+)/) || url.match(/%2Fr%2F([a-zA-Z0-9-]+)/);
    if (match?.[1]) return `Session ${match[1].slice(0, 8)}`;
  } catch {
    // ignore
  }
  return 'Antigravity Remote';
}

export default function AntigravityRemoteScreen() {
  const router = useRouter();
  const [labelInput, setLabelInput] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [sessions, setSessions] = useState<SavedSession[]>([]);
  const [activeUrl, setActiveUrl] = useState<string | null>(null);
  const [iframeKey, setIframeKey] = useState<number>(0);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setSessions(JSON.parse(raw));
    } catch {
      // ignore
    }
  }, []);

  const saveSessions = (next: SavedSession[]) => {
    setSessions(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const upsertSession = (cleanUrl: string, customLabel?: string) => {
    const existing = sessions.filter((s) => s.url !== cleanUrl);
    const updated: SavedSession[] = [
      {
        id: `${Date.now()}`,
        label: (customLabel ?? labelInput).trim() || extractSessionLabel(cleanUrl),
        url: cleanUrl,
        addedAt: new Date().toLocaleString(),
      },
      ...existing,
    ].slice(0, 20);
    saveSessions(updated);
  };

  const handleSaveOnly = () => {
    const clean = urlInput.trim();
    if (!clean) {
      toast('Please paste an Antigravity Remote link', 'error');
      return;
    }
    if (!/^https?:\/\//i.test(clean)) {
      toast('Invalid URL (must start with https://)', 'error');
      return;
    }
    upsertSession(clean);
    setUrlInput('');
    setLabelInput('');
    toast('Session saved', 'success');
  };

  const handleConnect = (targetUrl?: string) => {
    const clean = (targetUrl ?? urlInput).trim();
    if (!clean) {
      toast('Please paste an Antigravity Remote link', 'error');
      return;
    }
    if (!/^https?:\/\//i.test(clean)) {
      toast('Invalid URL (must start with https://)', 'error');
      return;
    }

    upsertSession(clean, targetUrl ? sessions.find((s) => s.url === clean)?.label : undefined);
    if (!targetUrl) {
      setUrlInput('');
      setLabelInput('');
    }
    setActiveUrl(clean);
  };

  const handleDelete = (id: string) => {
    saveSessions(sessions.filter((s) => s.id !== id));
  };

  if (activeUrl) {
    return (
      <div className="h-screen flex flex-col bg-tg-bg text-tg-text">
        <div className="bg-tg-bg/90 backdrop-blur-xl border-b border-tg-border/15 safe-top">
          <div className="max-w-md mx-auto px-4 py-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setActiveUrl(null)}
              className="w-9 h-9 rounded-full flex items-center justify-center bg-tg-surface border border-tg-border/20 text-tg-text active:scale-95 transition-all shrink-0"
              aria-label="Close session"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-bold truncate flex-1 text-center">
              {extractSessionLabel(activeUrl)}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setIframeKey((k) => k + 1)}
                className="w-9 h-9 rounded-full flex items-center justify-center bg-tg-surface border border-tg-border/20 text-tg-text active:scale-95 transition-all"
                aria-label="Reload session"
              >
                <RotateCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => window.open(activeUrl, '_blank', 'noopener,noreferrer')}
                className="w-9 h-9 rounded-full flex items-center justify-center bg-tg-surface border border-tg-border/20 text-tg-text active:scale-95 transition-all"
                aria-label="Open in browser"
              >
                <ExternalLink className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
        <iframe
          key={iframeKey}
          src={activeUrl}
          title="Antigravity Remote"
          className="flex-1 w-full border-0 bg-white"
          allow="clipboard-read; clipboard-write; microphone; camera"
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-tg-bg text-tg-text pb-24">
      {/* Header */}
      <div className="sticky top-0 z-20 bg-tg-bg/90 backdrop-blur-xl border-b border-tg-border/15 safe-top">
        <div className="max-w-md mx-auto px-4 py-3 flex items-center justify-between">
          <button
            type="button"
            onClick={() => router.back()}
            className="w-9 h-9 rounded-full flex items-center justify-center bg-tg-surface border border-tg-border/20 text-tg-text active:scale-95 transition-all"
            aria-label="Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2">
            <img src="/icons/antigravity.png" alt="Antigravity" className="w-5 h-5 rounded-md object-cover" />
            <h1 className="text-[15px] font-bold tracking-tight">Antigravity Remote</h1>
          </div>
          <button
            type="button"
            onClick={() => router.push('/qr-scan')}
            className="w-9 h-9 rounded-full flex items-center justify-center bg-[#2481cc] text-white active:scale-95 transition-all"
            aria-label="Scan QR"
          >
            <QrCode className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="max-w-md mx-auto px-4 pt-4 space-y-4">
        {/* Google Sign-In First Card */}
        <button
          type="button"
          onClick={() =>
            window.open(
              'https://accounts.google.com/ServiceLogin?continue=https%3A%2F%2Fantigravity.google.com%2F',
              '_blank',
              'noopener,noreferrer'
            )
          }
          className="w-full p-4 rounded-2xl bg-tg-bg-secondary border border-tg-border/20 flex items-center justify-between active:scale-[0.99] transition-all"
        >
          <div className="flex items-center gap-3.5 text-left">
            <div className="w-11 h-11 rounded-2xl bg-white/10 border border-tg-border/25 flex items-center justify-center shrink-0">
              <img src="/icons/antigravity.png" alt="Google" className="w-6 h-6 rounded-md object-cover" />
            </div>
            <div>
              <p className="text-sm font-bold text-tg-text">1. Sign in with Google</p>
              <p className="text-xs text-tg-text-hint">Sign in first before opening a remote session</p>
            </div>
          </div>
          <ExternalLink className="w-4 h-4 text-tg-text-hint shrink-0" />
        </button>

        {/* Scan QR Card */}
        <button
          type="button"
          onClick={() => router.push('/qr-scan')}
          className="w-full p-4 rounded-2xl bg-tg-bg-secondary border border-tg-border/20 flex items-center justify-between active:scale-[0.99] transition-all"
        >
          <div className="flex items-center gap-3.5 text-left">
            <div className="w-11 h-11 rounded-2xl bg-[#2481cc]/15 border border-[#2481cc]/30 text-[#2481cc] flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-tg-text">Scan Antigravity QR</p>
              <p className="text-xs text-tg-text-hint">Scan remote QR code to connect</p>
            </div>
          </div>
          <ExternalLink className="w-4 h-4 text-tg-text-hint shrink-0" />
        </button>

        {/* Paste & Save Link Card */}
        <div className="p-4 rounded-2xl bg-tg-bg-secondary border border-tg-border/20 space-y-2.5">
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-[#2481cc]" />
            <span className="text-xs font-bold text-tg-text">Add Remote Session</span>
          </div>
          <input
            type="text"
            value={labelInput}
            onChange={(e) => setLabelInput(e.target.value)}
            placeholder="Session name (optional, e.g. MacBook Pro)"
            className="w-full bg-tg-bg border border-tg-border/25 rounded-full px-4 py-2 text-xs text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-[#2481cc]"
          />
          <input
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://antigravity.google.com/r/..."
            className="w-full bg-tg-bg border border-tg-border/25 rounded-full px-4 py-2 text-xs text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-[#2481cc]"
          />
          <div className="flex items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={handleSaveOnly}
              className="flex-1 py-2.5 rounded-full bg-tg-surface border border-tg-border/25 text-tg-text text-xs font-bold active:scale-95 transition-all"
            >
              Save Session
            </button>
            <button
              type="button"
              onClick={() => handleConnect()}
              className="flex-1 py-2.5 rounded-full bg-[#2481cc] text-white text-xs font-bold active:scale-95 transition-all"
            >
              Save &amp; Connect
            </button>
          </div>
        </div>

        {/* Saved Sessions */}
        <div className="space-y-2">
          <h2 className="text-xs font-bold text-tg-text-hint px-1">Recent Sessions</h2>
          {sessions.length === 0 ? (
            <div className="p-6 rounded-2xl bg-tg-bg-secondary/50 border border-tg-border/15 text-center text-xs text-tg-text-hint">
              No saved remote sessions yet. Scan a QR code or paste a link above.
            </div>
          ) : (
            <div className="space-y-2">
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className="p-3.5 rounded-2xl bg-tg-bg-secondary border border-tg-border/20 flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => handleConnect(s.url)}
                    className="flex-1 text-left min-w-0"
                  >
                    <p className="text-sm font-semibold text-tg-text truncate">{s.label}</p>
                    <p className="text-[11px] text-tg-text-hint truncate">{s.url}</p>
                  </button>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleConnect(s.url)}
                      className="px-3 py-1.5 rounded-full bg-[#2481cc]/15 text-[#2481cc] text-xs font-bold active:scale-95 transition-all"
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(s.id)}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-rose-400 hover:bg-rose-500/10 active:scale-95 transition-all"
                      aria-label="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
