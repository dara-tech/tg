'use client';
import React, { useState, useRef, useEffect } from 'react';
import { Camera, X, RefreshCw, SwitchCamera, Zap, ZapOff, Sun } from 'lucide-react';
import { setDeviceTorch, applyLightingToCanvas } from '../engine/lighting';

interface CameraCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (blob: Blob) => void;
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  isOpen,
  onClose,
  onCapture,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment');
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [flashOn, setFlashOn] = useState<boolean>(false);
  const [autoLightOn, setAutoLightOn] = useState<boolean>(true);

  useEffect(() => {
    if (!isOpen) {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
        setStream(null);
      }
      return;
    }

    let isCancelled = false;

    async function startCamera() {
      try {
        setErrorMsg(null);
        if (stream) {
          stream.getTracks().forEach((track) => track.stop());
        }

        const media = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode,
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });

        if (!isCancelled) {
          setStream(media);
          if (videoRef.current) {
            videoRef.current.srcObject = media;
            videoRef.current.play().catch(() => {});
          }
        }
      } catch (err: any) {
        if (!isCancelled) {
          setErrorMsg(err?.message || 'Unable to access camera on this device.');
        }
      }
    }

    startCamera();

    return () => {
      isCancelled = true;
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [isOpen, facingMode]);

  const handleSnap = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d', { colorSpace: 'display-p3' });
    } catch {}
    if (!ctx) ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (autoLightOn) {
      ctx.filter = 'brightness(1.06) contrast(1.02)';
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (blob) {
          onCapture(blob);
          onClose();
        }
      },
      'image/jpeg',
      0.95
    );
  };

  const toggleFlash = async () => {
    const next = !flashOn;
    setFlashOn(next);
    if (facingMode === 'environment') {
      await setDeviceTorch(stream, next);
    }
  };

  const toggleCamera = () => {
    setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'));
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex flex-col justify-between items-center p-4 select-none animate-in fade-in duration-200">
      {/* Top Header */}
      <div className="w-full max-w-xl flex items-center justify-between z-10 pt-2">
        <div className="flex items-center gap-2 text-white">
          <Camera className="w-5 h-5 text-tg-blue" />
          <span className="text-sm font-bold">AI Smart Viewfinder</span>
        </div>

        <div className="flex items-center gap-2">
          {/* Flash / Torch Toggle */}
          <button
            onClick={toggleFlash}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${
              flashOn ? 'bg-[#ffd60a] text-black shadow-sm' : 'bg-white/20 text-white'
            }`}
            title="Torch Flash"
          >
            {flashOn ? <Zap className="w-4 h-4 fill-current" /> : <ZapOff className="w-4 h-4" />}
          </button>

          {/* Auto Light Toggle */}
          <button
            onClick={() => setAutoLightOn((p) => !p)}
            className={`h-8 px-2 rounded-full flex items-center gap-1 text-[11px] font-bold transition-all ${
              autoLightOn
                ? 'bg-amber-400 text-black shadow-sm'
                : 'bg-white/20 text-white/70'
            }`}
            title="Smart Auto HDR Light"
          >
            <Sun className={`w-3.5 h-3.5 ${autoLightOn ? 'fill-current' : ''}`} />
            <span>HDR</span>
          </button>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/20 text-white flex items-center justify-center hover:bg-white/30 active:scale-95 transition-all"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Viewfinder Box */}
      <div className="relative w-full max-w-xl aspect-[3/4] sm:aspect-[4/3] rounded-3xl overflow-hidden bg-black border border-white/20 shadow-2xl flex items-center justify-center my-auto">
        {errorMsg ? (
          <div className="p-6 text-center text-white/80 space-y-2">
            <p className="text-sm font-bold text-rose-400">Camera Access Notice</p>
            <p className="text-xs text-white/60">{errorMsg}</p>
            <p className="text-[11px] text-tg-text-hint">You can also upload any photo directly from your gallery.</p>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              playsInline
              muted
              className={`w-full h-full object-cover transition-[filter] duration-300 ${
                autoLightOn ? 'brightness-[1.18] contrast-[1.08] saturate-[1.08]' : ''
              }`}
            />

            {/* Live Rule of Thirds Framing Guides */}
            <div className="absolute inset-0 pointer-events-none">
              <div className="absolute top-[33.33%] left-0 right-0 h-[1px] bg-white/30" />
              <div className="absolute top-[66.66%] left-0 right-0 h-[1px] bg-white/30" />
              <div className="absolute left-[33.33%] top-0 bottom-0 w-[1px] bg-white/30" />
              <div className="absolute left-[66.66%] top-0 bottom-0 w-[1px] bg-white/30" />
              <div className="absolute top-1/2 left-1/2 w-8 h-8 border border-white/40 rounded-full -translate-x-1/2 -translate-y-1/2" />
            </div>

            {/* Live Indicator */}
            <div className="absolute top-4 left-4 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/50 backdrop-blur-md border border-white/10 text-white text-[11px] font-semibold">
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
              <span>LIVE AI GUIDES</span>
            </div>
          </>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="w-full max-w-xl flex items-center justify-around py-4 z-10">
        <button
          onClick={toggleCamera}
          className="w-12 h-12 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25 active:scale-95 transition-all shadow-md"
          title="Switch Camera"
        >
          <SwitchCamera className="w-5 h-5" />
        </button>

        {/* Shutter Button */}
        <button
          onClick={handleSnap}
          disabled={!!errorMsg}
          className="w-20 h-20 rounded-full border-4 border-white p-1 flex items-center justify-center hover:scale-105 active:scale-95 transition-all shadow-2xl disabled:opacity-40"
        >
          <div className="w-full h-full rounded-full bg-white active:bg-gray-200 transition-colors shadow-inner" />
        </button>

        <div className="w-12" />
      </div>
    </div>
  );
};
