import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, Lock, Server, User, Loader2, ShieldCheck } from 'lucide-react';
import { usePreartAuth } from '../contexts/PreartAuthContext';
import { getPreartApiBaseUrl } from '../services/preartApi';

export default function PreartLoginView() {
  const navigate = useNavigate();
  const { login } = usePreartAuth();

  const [username, setUsername] = useState('dara');
  const [password, setPassword] = useState('Dev@2026#');
  const [apiUrl, setApiUrl] = useState(() => getPreartApiBaseUrl());
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      setError('Please enter both username and password.');
      return;
    }

    if (apiUrl.trim()) {
      localStorage.setItem('preart_api_url', apiUrl.trim().replace(/\/+$/, ''));
    }

    setSubmitting(true);
    try {
      await login({ username: username.trim(), password });
    } catch (err: any) {
      setError(err?.message || 'Sign in failed. Check your credentials and backend URL.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="h-full min-h-0 overflow-y-auto bg-tg-bg text-tg-text flex flex-col">
      <header className="flex items-center gap-3 px-4 py-3 pt-[max(env(safe-area-inset-top),12px)] border-b border-tg-border/15 bg-tg-surface/90 backdrop-blur">
        <button
          type="button"
          onClick={() => navigate('/tools')}
          className="p-2 -ml-2 rounded-full hover:bg-tg-bg transition-colors"
          aria-label="Back to Tools"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-tg-blue/15 text-tg-blue flex items-center justify-center font-bold text-sm">
            PA
          </div>
          <div>
            <h1 className="text-sm font-semibold leading-tight">PreART Medical System</h1>
            <p className="text-[11px] text-tg-text-hint">Sign in to continue</p>
          </div>
        </div>
      </header>

      <div className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-tg-border/15 bg-tg-surface shadow-sm p-6 space-y-5">
          <div className="text-center space-y-1.5">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-tg-blue/15 text-tg-blue flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-semibold">PreART Sign In</h2>
            <p className="text-xs text-tg-text-hint">
              Connects to your PreART backend ({getPreartApiBaseUrl()})
            </p>
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-400">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium opacity-80 block">Username</label>
              <div className="relative">
                <User className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-45" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter username"
                  autoComplete="username"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-black/15 dark:border-white/15 bg-transparent text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/40"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium opacity-80 block">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-45" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  autoComplete="current-password"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-black/15 dark:border-white/15 bg-transparent text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/40"
                />
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setShowServerConfig((v) => !v)}
                className="text-xs text-orange-600 dark:text-orange-400 hover:underline flex items-center gap-1"
              >
                <Server className="w-3.5 h-3.5" />
                {showServerConfig ? 'Hide backend URL' : 'Configure backend URL'}
              </button>

              {showServerConfig && (
                <div className="mt-2 space-y-2 p-3 rounded-xl bg-black/5 dark:bg-white/5">
                  <input
                    type="url"
                    value={apiUrl}
                    onChange={(e) => setApiUrl(e.target.value)}
                    placeholder="http://localhost:3001"
                    className="w-full px-3 py-2 rounded-lg border border-black/15 dark:border-white/15 bg-white dark:bg-zinc-950 text-xs focus:outline-none"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setApiUrl('https://alien-relying-sbjct-selections.trycloudflare.com')}
                      className="px-2 py-1 rounded-md text-[11px] bg-black/10 dark:bg-white/10 hover:opacity-80"
                    >
                      Cloudflare Tunnel
                    </button>
                    <button
                      type="button"
                      onClick={() => setApiUrl('http://localhost:3001')}
                      className="px-2 py-1 rounded-md text-[11px] bg-black/10 dark:bg-white/10 hover:opacity-80"
                    >
                      Local (:3001)
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-xl bg-tg-blue text-white font-medium text-sm shadow-sm hover:opacity-95 disabled:opacity-60 flex items-center justify-center gap-2 transition-opacity"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                'Sign In'
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
