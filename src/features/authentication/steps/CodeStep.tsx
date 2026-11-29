'use client';
import { useState, useRef, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/Button';
import { useAuthStore } from '@/store/auth.store';
import { signIn, resendCode } from '@/services/auth.real';
import { isMTProtoConfigured } from '@/services/telegram.real';
import { toast } from '@/components/ui/Toast';
import { RefreshCw, RotateCcw } from 'lucide-react';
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
      toast('A new verification code was sent to your Telegram app! 📲', 'success');
      inputRef.current?.focus();
    } catch (err: any) {
      console.error('Failed to resend code:', err);
      setError(err?.error_message || err?.message || 'Failed to resend code. Please wait a moment.');
    } finally {
      setResending(false);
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
        <h1 className="text-tg-text text-2xl font-bold">{phone || 'Telegram Auth'}</h1>
        <p className="text-tg-text-secondary text-sm text-center max-w-xs leading-relaxed">
          We&apos;ve sent a code to your other Telegram session or SMS. Enter it below.
        </p>
      </div>

      {/* ── Single-input overlay with 5 visual display slots (Zero flicker) ── */}
      <div
        className="relative flex gap-3 mb-4 cursor-pointer"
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

      {/* Error message */}
      {error && (
        <div className="text-tg-red text-sm mb-4 text-center max-w-xs animate-in fade-in duration-150">
          {error}
        </div>
      )}

      {/* Verify Button */}
      <div className="w-full max-w-xs space-y-3">
        <Button
          onClick={() => handleVerify(code)}
          loading={loading}
          disabled={code.length < 5 || loading}
          className="w-full"
        >
          Verify
        </Button>

        {/* Resend Code Button with Countdown */}
        <button
          type="button"
          onClick={handleResend}
          disabled={resending || countdown > 0}
          className={clsx(
            'w-full py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all',
            countdown > 0
              ? 'border-tg-border/30 text-tg-text-hint bg-transparent cursor-not-allowed'
              : 'border-tg-blue/30 text-tg-blue bg-tg-blue/5 hover:bg-tg-blue/10 active:scale-98'
          )}
        >
          {resending ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>Sending new code...</span>
            </>
          ) : countdown > 0 ? (
            <span>Resend code in {countdown}s</span>
          ) : (
            <>
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Resend Code</span>
            </>
          )}
        </button>

        <button
          onClick={onBack}
          className="w-full text-center text-tg-text-hint hover:text-tg-text text-xs py-1 transition-colors"
        >
          Wrong number? Change phone number
        </button>
      </div>
    </div>
  );
}
