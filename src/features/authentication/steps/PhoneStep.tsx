'use client';
import { useState } from 'react';
import { ArrowRight, ChevronDown, QrCode } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useAuthStore } from '@/store/auth.store';
import { sendCode } from '@/services/auth.real';
import { isMTProtoConfigured } from '@/services/telegram.real';
import { resetMTProtoSession } from '@/core/telegram/mtproto.client';
import { toast } from '@/components/ui/Toast';

const COUNTRY_CODES = [
  { code: '+855', name: 'Cambodia' },
  { code: '+66', name: 'Thailand' },
  { code: '+84', name: 'Vietnam' },
  { code: '+856', name: 'Laos' },
  { code: '+60', name: 'Malaysia' },
  { code: '+65', name: 'Singapore' },
  { code: '+62', name: 'Indonesia' },
  { code: '+63', name: 'Philippines' },
  { code: '+86', name: 'China' },
  { code: '+81', name: 'Japan' },
  { code: '+82', name: 'South Korea' },
  { code: '+91', name: 'India' },
  { code: '+61', name: 'Australia' },
  { code: '+44', name: 'United Kingdom' },
  { code: '+1', name: 'United States' },
];

export function PhoneStep({ onNext, onQr }: { onNext: () => void; onQr: () => void }) {
  const [phone, setPhone]         = useState('');
  const [countryCode, setCountry] = useState('+855');
  const [loading, setLoading]     = useState(false);
  const [error, setError]         = useState('');
  const [showHelp, setShowHelp]   = useState(false);
  const { setPhone: storePhone, setPhoneCodeHash } = useAuthStore();

  const handleSend = async () => {
    const digits = phone.replace(/\D/g, '');
    if (!digits) return setError('Enter your phone number');
    if (digits.length < 6) return setError('Enter a valid phone number');
    if (!isMTProtoConfigured()) {
      setError('Set NEXT_PUBLIC_API_ID and NEXT_PUBLIC_API_HASH in .env.local first');
      return;
    }

    const full = phone.trim().startsWith('+')
      ? `+${digits}`
      : `${countryCode}${digits.replace(/^0+/, '')}`;

    setLoading(true); setError('');
    try {
      const res = await sendCode(full);
      storePhone(full);
      setPhoneCodeHash(res.phone_code_hash);
      onNext();
    } catch (e: unknown) {
      const err = e as { error_message?: string; message?: string };
      setError(err?.error_message || err?.message || 'Failed to send code');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col items-center px-6 safe-top pb-10">
      <div className="mt-12 flex flex-col items-center">
        <div className="relative">
          <div className="absolute inset-0 rounded-full bg-tg-blue/35 blur-2xl scale-150" aria-hidden />
          <div className="relative w-16 h-16 rounded-2xl bg-gradient-to-tr from-sky-500 to-tg-blue flex items-center justify-center shadow-lg shadow-sky-500/25">
            <svg viewBox="0 0 24 24" className="w-8 h-8 fill-white" style={{ marginRight: '2px', marginBottom: '1px' }}>
              <path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z"/>
            </svg>
          </div>
        </div>
      </div>

      <div className="w-full max-w-sm mt-7">
        <h1 className="text-tg-text text-2xl font-bold">Log in to Telegram</h1>
        <p className="text-tg-text-secondary text-sm mt-1.5 leading-relaxed">
          Enter your phone number to continue
        </p>
      </div>

      <div className="w-full max-w-sm mt-6">
        <div className={`flex items-stretch rounded-2xl bg-tg-surface border transition-colors ${
          error ? 'border-tg-red' : 'border-tg-border/50 focus-within:border-tg-blue'
        } focus-within:ring-2 focus-within:ring-tg-blue/20`}>
          <div className="relative flex items-center shrink-0">
            <select
              value={countryCode}
              onChange={(e) => { setCountry(e.target.value); setError(''); }}
              aria-label="Country code"
              className="appearance-none bg-transparent text-tg-text text-sm font-semibold pl-3.5 pr-7 h-12 outline-none cursor-pointer"
            >
              {COUNTRY_CODES.map((c) => (
                <option key={c.code} value={c.code} className="bg-tg-surface text-tg-text">
                  {c.code} {c.name}
                </option>
              ))}
            </select>
            <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-tg-text-hint pointer-events-none" />
          </div>
          <div className="w-px my-2.5 bg-tg-border/60" />
          <input
            type="tel"
            placeholder="Phone number"
            value={phone}
            onChange={(e) => { setPhone(e.target.value); setError(''); }}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            autoComplete="tel"
            inputMode="tel"
            className="flex-1 min-w-0 bg-transparent h-12 px-3.5 text-tg-text text-sm outline-none placeholder:text-tg-text-hint"
          />
        </div>
        {error && <p className="text-tg-red text-xs mt-2">{error}</p>}

        <div className="mt-4 space-y-4">
          <Button onClick={handleSend} loading={loading} disabled={!phone.trim()}>
            Continue
            <ArrowRight className="w-4 h-4" />
          </Button>

          <div className="flex items-center gap-3">
            <div className="flex-1 h-px bg-tg-border/40" />
            <span className="text-tg-text-hint text-xs">or</span>
            <div className="flex-1 h-px bg-tg-border/40" />
          </div>

          <Button
            variant="secondary"
            onClick={onQr}
            className="border border-tg-border/50 bg-transparent"
          >
            <QrCode className="w-4 h-4 text-tg-text-secondary" />
            Log in with QR code
          </Button>

          <button
            type="button"
            onClick={() => setShowHelp((v) => !v)}
            className="w-full text-center text-tg-blue text-sm font-medium py-1"
          >
            Trouble signing in?
          </button>

          {showHelp && (
            <div className="rounded-2xl bg-tg-surface border border-tg-border/40 p-4">
              <p className="text-tg-text-secondary text-xs leading-relaxed">
                Codes not arriving or the session looks stuck? Clear the local connection keys, then request a fresh code.
              </p>
              <button
                type="button"
                onClick={() => {
                  resetMTProtoSession();
                  setError('');
                  setShowHelp(false);
                  toast('Session keys cleared. Ready for fresh login.', 'info');
                }}
                className="mt-3 text-tg-blue text-xs font-semibold"
              >
                Clear stale session keys
              </button>
            </div>
          )}
        </div>
      </div>

      <p className="mt-8 text-tg-text-hint text-[11px] text-center max-w-sm leading-relaxed">
        By continuing, you agree to the{' '}
        <span className="underline underline-offset-2">Terms of Service</span> and{' '}
        <span className="underline underline-offset-2">Privacy Policy</span>.
      </p>
    </div>
  );
}
