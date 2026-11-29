'use client';
import { useState, useRef, useEffect } from 'react';
import { Button } from '@/components/ui/Button';
import { useAuthStore } from '@/store/auth.store';
import { signIn } from '@/services/auth.real';
import { isMTProtoConfigured } from '@/services/telegram.real';
import clsx from 'clsx';

export function CodeStep({ onNext, onBack }: { onNext: () => void; onBack: () => void }) {
  const [code, setCode] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { phone, phoneCodeHash, setAuthorized } = useAuthStore();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/\D/g, '').slice(0, 5);
    setCode(val);
    if (error) setError('');
    if (val.length === 5) {
      handleVerify(val);
    }
  };

  const handleVerify = async (codeStr: string) => {
    if (!isMTProtoConfigured()) {
      setError('Set NEXT_PUBLIC_API_ID and NEXT_PUBLIC_API_HASH in .env.local first');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await signIn(phone, phoneCodeHash, codeStr);
      const user = res.user as { id?: number } | undefined;
      setAuthorized(user?.id ?? 1);
      window.location.href = '/dialogs';
    } catch (e: unknown) {
      const err = e as { error_message?: string; message?: string };
      if (err?.error_message === 'SESSION_PASSWORD_NEEDED') {
        onNext();
        return;
      }
      setError(err?.error_message || err?.message || 'Invalid code');
      setCode('');
      inputRef.current?.focus();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col items-center px-6 safe-top select-none">
      <div className="mt-12 mb-8 flex flex-col items-center gap-3">
        <div className="w-16 h-16 rounded-full bg-tg-blue/20 flex items-center justify-center">
          <svg className="w-8 h-8 text-tg-blue" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"/>
          </svg>
        </div>
        <h1 className="text-tg-text text-2xl font-bold">{phone}</h1>
        <p className="text-tg-text-secondary text-sm text-center">
          We&apos;ve sent a code to your phone. Enter it below.
        </p>
      </div>

      {/* ── Single-input overlay with 5 visual display slots (Zero flicker) ── */}
      <div
        className="relative flex gap-3 mb-6 cursor-pointer"
        onClick={() => inputRef.current?.focus()}
      >
        {/* Invisible single real input capturing all keyboard & paste events */}
        <input
          ref={inputRef}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="one-time-code"
          maxLength={5}
          value={code}
          onChange={handleChange}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          className="absolute inset-0 w-full h-full opacity-0 z-20 cursor-pointer pointer-events-auto"
          aria-label="Verification Code"
          autoFocus
        />

        {/* 5 Visual OTP Display Slots */}
        {Array.from({ length: 5 }).map((_, i) => {
          const digit = code[i] || '';
          const isCurrentSlot = isFocused && (i === code.length || (i === 4 && code.length === 5));

          return (
            <div
              key={i}
              className={clsx(
                'w-12 h-14 rounded-xl flex items-center justify-center text-2xl font-bold bg-tg-surface border select-none transition-colors duration-150',
                isCurrentSlot
                  ? 'border-tg-blue ring-2 ring-tg-blue/25 text-tg-text'
                  : digit
                  ? 'border-tg-border text-tg-text'
                  : 'border-tg-border/60 text-tg-text-hint'
              )}
            >
              {digit ? (
                digit
              ) : isCurrentSlot ? (
                <span className="w-0.5 h-6 bg-tg-blue animate-pulse rounded-full" />
              ) : null}
            </div>
          );
        })}
      </div>

      {error && <p className="text-tg-red text-sm mb-4 animate-in fade-in duration-150">{error}</p>}

      <Button
        onClick={() => handleVerify(code)}
        loading={loading}
        disabled={code.length < 5}
      >
        Verify
      </Button>
      <button onClick={onBack} className="mt-4 text-tg-blue text-sm hover:underline">
        Change number
      </button>
    </div>
  );
}
