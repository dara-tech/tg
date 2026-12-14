'use client';
import { useState, useRef, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/Button';
import { useAuthStore } from '@/store/auth.store';
import { signIn, resendCode } from '@/services/auth.real';
import { isMTProtoConfigured } from '@/services/telegram.real';
import { toast } from '@/components/ui/Toast';
import { RefreshCw, RotateCcw, Lock } from 'lucide-react';
import clsx from 'clsx';

export function CodeStep({ onNext, onBack }: { onNext: () => void; onBack: () => void }) {
  const [code, setCode] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [countdown, setCountdown] = useState(60);
  const [error, setError] = useState('');
  const { phone, phoneCodeHash, setPhoneCodeHash, setAuthorized } = useAuthStore();
  const inputRef = useRef<HTMLInputElement>(null);
  const isVerifyingRef = useRef<boolean>(false);

  // Focus input automatically on mount
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // 60-second countdown timer for Resend Code
  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  const handleVerify = useCallback(async (codeStr: string) => {
    // Prevent duplicate concurrent requests (which Telegram invalidates with PHONE_CODE_EXPIRED)
    if (isVerifyingRef.current) return;
    if (!codeStr || codeStr.length < 5) return;

    if (!isMTProtoConfigured()) {
      setError('Set NEXT_PUBLIC_API_ID and NEXT_PUBLIC_API_HASH in .env.local first');
      return;
    }

    if (!phone || !phoneCodeHash) {
      setError('Session expired or interrupted. Please request a new code.');
      return;
    }

    isVerifyingRef.current = true;
    setLoading(true);
    setError('');

    try {
      const res = await signIn(phone, phoneCodeHash, codeStr);
      const user = res.user as { id?: number } | undefined;
      setAuthorized(user?.id ?? 1);
      window.location.href = '/dialogs';
    } catch (e: unknown) {
      const err = e as { error_message?: string; message?: string };
      const errMsg = err?.error_message || err?.message || '';

      if (errMsg === 'SESSION_PASSWORD_NEEDED') {
        onNext();
        return;
      }

      if (errMsg.includes('PHONE_CODE_EXPIRED')) {
        setError('Code has expired or was already used. Tap "Resend Code" to get a fresh code.');
        setCountdown(0); // Allow immediate resend
      } else if (errMsg.includes('PHONE_CODE_INVALID')) {
        setError('Incorrect verification code. Please check your Telegram app and try again.');
      } else {
        setError(errMsg || 'Verification failed. Please try again.');
      }

      setCode('');
      inputRef.current?.focus();
    } finally {
      setLoading(false);
      isVerifyingRef.current = false;
    }
  }, [phone, phoneCodeHash, onNext, setAuthorized]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/\D/g, '').slice(0, 5);
    setCode(val);
    if (error) setError('');

    // Trigger auto-verification when all 5 digits are entered
    if (val.length === 5) {
      handleVerify(val);
    }
  };

  const handleResend = async () => {
    if (!phone) {
      onBack();
      return;
    }

    setResending(true);
    setError('');
    try {
      const res = await resendCode(phone, phoneCodeHash);
      if (res?.phone_code_hash) {
        setPhoneCodeHash(res.phone_code_hash);
      }
      setCountdown(60);
      setCode('');
      toast('A new verification code was sent to your Telegram app.', 'success');
      inputRef.current?.focus();
    } catch (err: any) {
      console.error('Failed to resend code:', err);
      setError(err?.error_message || err?.message || 'Failed to resend code. Please wait a moment.');
    } finally {
      setResending(false);
    }
  };

  const maskedPhone = phone
    ? `${phone.slice(0, 4)} ••• ••• ${phone.slice(-2)}`
    : 'your Telegram app';

  return (
    <div className="flex flex-col items-center px-6 safe-top select-none pb-10">
      <div className="mt-12 flex flex-col items-center">
        <div className="relative">
          <div className="absolute inset-0 rounded-full bg-tg-blue/35 blur-2xl scale-150" aria-hidden />
          <div className="relative w-16 h-16 rounded-2xl bg-gradient-to-tr from-sky-500 to-tg-blue flex items-center justify-center shadow-lg shadow-sky-500/25">
            <svg className="w-8 h-8 text-white fill-none stroke-current" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"/>
            </svg>
          </div>
        </div>
      </div>

      <div className="w-full max-w-sm mt-7">
        <h1 className="text-tg-text text-2xl font-bold">Enter code</h1>
        <p className="text-tg-text-secondary text-sm mt-1.5 leading-relaxed">
          We sent a 5-digit code to {maskedPhone}
        </p>
      </div>

      {/* ── Single-input overlay with 5 visual display slots (Zero flicker) ── */}
      <div
        className="relative flex gap-2.5 sm:gap-3 mt-6 mb-6 cursor-pointer justify-center"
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
                'w-12 h-14 sm:w-14 sm:h-16 rounded-xl flex items-center justify-center text-2xl font-bold bg-tg-surface border select-none transition-colors duration-150',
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

      {/* Error message */}
      {error && (
        <div className="w-full max-w-sm text-tg-red text-sm mb-4 text-center animate-in fade-in duration-150">
          {error}
        </div>
      )}

      {/* Actions container with identical padding, width and button heights */}
      <div className="w-full max-w-sm space-y-4">
        <Button
          onClick={() => handleVerify(code)}
          loading={loading}
          disabled={code.length < 5 || loading}
          className="w-full"
        >
          Verify
        </Button>

        {/* Resend Code Button with Countdown */}
        <Button
          type="button"
          variant="secondary"
          onClick={handleResend}
          disabled={resending || countdown > 0}
          className="w-full border border-tg-border/50 text-sm font-semibold"
        >
          {resending ? (
            <>
              <RefreshCw className="w-4 h-4 animate-spin text-tg-blue" />
              <span>Sending new code...</span>
            </>
          ) : countdown > 0 ? (
            <span className="text-tg-text-hint">Resend code in {countdown}s</span>
          ) : (
            <>
              <RotateCcw className="w-4 h-4 text-tg-blue" />
              <span className="text-tg-blue font-semibold">Resend code</span>
            </>
          )}
        </Button>

        <button
          onClick={onBack}
          className="w-full text-center text-tg-blue text-sm font-medium py-2 transition-colors cursor-pointer"
        >
          Change phone number
        </button>
      </div>

      <div className="mt-10 flex items-center justify-center gap-1.5 text-tg-text-hint text-[11px]">
        <Lock className="w-3 h-3" />
        <span>Encrypted session · Telegram MTProto</span>
      </div>
    </div>
  );
}
