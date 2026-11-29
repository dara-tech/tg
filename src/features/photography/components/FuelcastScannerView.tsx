'use client';
import { useState, useRef, useEffect } from 'react';
import {
  ArrowLeft,
  HelpCircle,
  Image as ImageIcon,
  Zap,
  ZapOff,
  Scan,
  Barcode,
  Tag,
  Camera,
  Check,
  X,
  Plus,
} from 'lucide-react';
import type { FoodDetectionItem } from '../types';

interface FuelcastScannerViewProps {
  items: FoodDetectionItem[];
  selectedItem: FoodDetectionItem | null;
  onSelectItem: (item: FoodDetectionItem) => void;
  onCapture: () => void;
  onBack: () => void;
  onOpenDashboard: () => void;
  onUploadImage: (file: File) => void;
  isLiveCamera: boolean;
  setIsLiveCamera: (val: boolean) => void;
  cameraFacing: 'user' | 'environment';
  setCameraFacing: (facing: 'user' | 'environment') => void;
}

export function FuelcastScannerView({
  items,
  selectedItem,
  onSelectItem,
  onCapture,
  onBack,
  onOpenDashboard,
  onUploadImage,
  isLiveCamera,
  setIsLiveCamera,
  cameraFacing,
  setCameraFacing,
}: FuelcastScannerViewProps) {
  const [scanMode, setScanMode] = useState<'food' | 'barcode' | 'label'>('food');
  const [flashOn, setFlashOn] = useState<boolean>(false);
  const [showHelpModal, setShowHelpModal] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [shutterFlashing, setShutterFlashing] = useState<boolean>(false);

  // Default meal photo when not in live camera stream
  const sampleTableImage =
    'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=1200&auto=format&fit=crop&q=80';

  // Live camera stream
  useEffect(() => {
    let stream: MediaStream | null = null;
    let isCancelled = false;

    if (isLiveCamera && typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({
          video: {
            facingMode: cameraFacing,
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        })
        .then((s) => {
          if (!isCancelled) {
            stream = s;
            if (videoRef.current) {
              videoRef.current.srcObject = s;
              videoRef.current.play().catch(() => {});
            }
          } else {
            s.getTracks().forEach((t) => t.stop());
          }
        })
        .catch(() => {
          if (!isCancelled) {
            setIsLiveCamera(false);
          }
        });
    }

    return () => {
      isCancelled = true;
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [isLiveCamera, cameraFacing, setIsLiveCamera]);

  const handleShutter = () => {
    setShutterFlashing(true);
    setTimeout(() => {
      setShutterFlashing(false);
      onCapture();
    }, 180);
  };

  const activeItem = selectedItem || items[0] || null;

  return (
    <div className="relative w-full h-[100dvh] bg-black text-white overflow-hidden flex flex-col select-none">
      {/* ── Viewfinder Area ── */}
      <div className="relative w-full flex-1 overflow-hidden">
        {isLiveCamera ? (
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className="w-full h-full object-cover"
          />
        ) : (
          <img
            src={sampleTableImage}
            alt="Food Viewfinder"
            className="w-full h-full object-cover"
          />
        )}

        {/* Shutter flash animation */}
        {shutterFlashing && (
          <div className="absolute inset-0 bg-white z-50 animate-out fade-out duration-150 pointer-events-none" />
        )}

        {/* Subtle vignette for contrast */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-black/80 pointer-events-none" />

        {/* ── Top Bar ── */}
        <div className="absolute top-0 left-0 right-0 safe-top px-4 pt-3 pb-2 flex items-center justify-between z-30">
          <button
            onClick={onBack}
            className="w-10 h-10 rounded-full bg-black/40 backdrop-blur-md border border-white/15 flex items-center justify-center text-white active:scale-95 transition-all shadow-md"
            aria-label="Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          {/* Fuelcast Header Pill */}
          <div
            onClick={onOpenDashboard}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/40 backdrop-blur-md border border-white/15 cursor-pointer hover:bg-black/60 transition-all shadow-md"
          >
            <div className="w-4 h-4 text-orange-500">
              <svg viewBox="0 0 40 40" fill="none" className="w-full h-full">
                <path d="M6 10L18 6V20L6 16V10Z" fill="currentColor" />
                <path d="M6 30L18 34V20L6 24V30Z" fill="currentColor" />
                <path d="M34 10L22 6V20L34 16V10Z" fill="currentColor" />
                <path d="M34 30L22 34V20L34 24V30Z" fill="currentColor" />
              </svg>
            </div>
            <span className="text-xs font-bold tracking-wide">Fuelcast</span>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse ml-0.5" />
          </div>

          <button
            onClick={() => setShowHelpModal(true)}
            className="w-10 h-10 rounded-full bg-black/40 backdrop-blur-md border border-white/15 flex items-center justify-center text-white active:scale-95 transition-all shadow-md"
            aria-label="Help"
          >
            <HelpCircle className="w-5 h-5" />
          </button>
        </div>

        {/* ── AR Interactive Target Pins Overlaid Directly on Food ── */}
        {scanMode === 'food' && (
          <div className="absolute inset-0 pointer-events-none z-20">
            {items.map((item) => {
              const isSelected = activeItem?.id === item.id;

              return (
                <div
                  key={item.id}
                  className="absolute pointer-events-auto transition-all duration-300"
                  style={{
                    left: `${item.pinX}%`,
                    top: `${item.pinY}%`,
                  }}
                >
                  {/* Expanded Floating AR Tooltip Card for Selected Food */}
                  {isSelected ? (
                    <div className="relative -translate-x-1/2 -translate-y-full mb-3 cursor-pointer group">
                      <div
                        onClick={onCapture}
                        className="bg-black/75 backdrop-blur-xl border border-white/20 rounded-2xl p-2.5 shadow-2xl flex items-center gap-2.5 min-w-[210px] active:scale-95 transition-all"
                      >
                        <img
                          src={item.image}
                          alt={item.name}
                          className="w-11 h-11 rounded-xl object-cover border border-white/10 shrink-0"
                        />
                        <div className="flex-1 min-w-0 pr-1">
                          <p className="text-[13px] font-bold text-white leading-tight truncate">
                            {item.name}
                          </p>
                          <p className="text-[11px] text-white/70 font-semibold mb-1">
                            {item.calories} kcal
                          </p>
                          {/* Mini Macros Row */}
                          <div className="flex items-center gap-2 text-[10px] font-medium leading-none">
                            <span className="flex items-center gap-1 text-white/90">
                              <span className="w-1 h-2 rounded-full bg-[#ff5c00]" />
                              Carbs {item.carbs}g
                            </span>
                            <span className="flex items-center gap-1 text-white/90">
                              <span className="w-1 h-2 rounded-full bg-[#8b5cf6]" />
                              Pro {item.protein}g
                            </span>
                            <span className="flex items-center gap-1 text-white/90">
                              <span className="w-1 h-2 rounded-full bg-[#06b6d4]" />
                              Fat {item.fat}g
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Stem pointer line to food */}
                      <div className="w-[1.5px] h-3 bg-white/60 mx-auto" />
                      {/* Anchor Dot */}
                      <div className="w-3.5 h-3.5 rounded-full border-2 border-white bg-orange-500 mx-auto -mt-1 shadow-md shadow-orange-500/50 animate-pulse" />
                    </div>
                  ) : (
                    /* Inactive Circular Target Pin */
                    <button
                      onClick={() => onSelectItem(item)}
                      className="w-7 h-7 rounded-full bg-black/40 backdrop-blur-sm border-2 border-white flex items-center justify-center -translate-x-1/2 -translate-y-1/2 shadow-lg active:scale-125 transition-all group"
                      aria-label={`Select ${item.name}`}
                    >
                      <div className="w-2 h-2 rounded-full bg-white group-hover:bg-orange-500 transition-colors" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ── Mode Pill Switcher (Scan Food | Barcode | Food Label) ── */}
        <div className="absolute bottom-[170px] left-0 right-0 flex justify-center z-30 px-4">
          <div className="flex items-center gap-1 bg-black/60 backdrop-blur-xl border border-white/15 rounded-full p-1 shadow-2xl">
            <button
              onClick={() => setScanMode('food')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${
                scanMode === 'food'
                  ? 'bg-white/20 text-white shadow-sm'
                  : 'text-white/60 hover:text-white'
              }`}
            >
              <Scan className="w-3.5 h-3.5 text-orange-400" />
              <span>Scan Food</span>
            </button>
            <button
              onClick={() => setScanMode('barcode')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${
                scanMode === 'barcode'
                  ? 'bg-white/20 text-white shadow-sm'
                  : 'text-white/60 hover:text-white'
              }`}
            >
              <Barcode className="w-3.5 h-3.5" />
              <span>Barcode</span>
            </button>
            <button
              onClick={() => setScanMode('label')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${
                scanMode === 'label'
                  ? 'bg-white/20 text-white shadow-sm'
                  : 'text-white/60 hover:text-white'
              }`}
            >
              <Tag className="w-3.5 h-3.5" />
              <span>Food Label</span>
            </button>
          </div>
        </div>

        {/* ── Detected Items Preview Horizontal Carousel ── */}
        <div className="absolute bottom-[92px] left-0 right-0 z-30 px-3">
          <div className="flex items-center gap-2.5 overflow-x-auto scrollbar-hide py-1">
            {items.map((item) => {
              const isSelected = activeItem?.id === item.id;
              return (
                <div
                  key={item.id}
                  onClick={() => onSelectItem(item)}
                  className={`flex items-center gap-2.5 p-2 rounded-2xl backdrop-blur-xl border transition-all cursor-pointer shrink-0 min-w-[200px] ${
                    isSelected
                      ? 'bg-black/80 border-orange-500/60 shadow-lg shadow-orange-500/10'
                      : 'bg-black/50 border-white/10 hover:border-white/25'
                  }`}
                >
                  <img
                    src={item.image}
                    alt={item.name}
                    className="w-10 h-10 rounded-xl object-cover shrink-0"
                  />
                  <div className="flex-1 min-w-0 pr-1">
                    <p className="text-xs font-bold text-white truncate">
                      {item.name}
                    </p>
                    <p className="text-[11px] font-medium text-white/70">
                      {item.calories} kcal
                    </p>
                    <div className="flex items-center gap-1 text-[9px] text-white/50 mt-0.5 truncate">
                      <span>{item.serving}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Bottom Controls Row (Gallery | Shutter | Flash) ── */}
      <div className="w-full bg-black/95 safe-bottom px-6 py-4 flex items-center justify-between z-30 border-t border-white/10">
        {/* Photo Gallery Picker */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onUploadImage(f);
          }}
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          className="w-12 h-12 rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-white active:scale-95 transition-all hover:bg-white/15"
          aria-label="Upload Meal Photo"
          title="Upload Meal Photo"
        >
          <ImageIcon className="w-5 h-5" />
        </button>

        {/* Large Iconic Camera Shutter Button */}
        <button
          onClick={handleShutter}
          className="w-20 h-20 rounded-full border-[3.5px] border-white p-1 flex items-center justify-center active:scale-90 transition-transform shadow-2xl focus:outline-none"
          aria-label="Capture Food"
        >
          <div className="w-full h-full rounded-full bg-white active:bg-orange-500 transition-colors shadow-inner" />
        </button>

        {/* Flash Toggle */}
        <button
          onClick={() => setFlashOn(!flashOn)}
          className={`w-12 h-12 rounded-full border flex items-center justify-center active:scale-95 transition-all ${
            flashOn
              ? 'bg-[#ffd60a] border-[#ffd60a] text-black shadow-lg shadow-yellow-500/30'
              : 'bg-white/10 border-white/15 text-white hover:bg-white/15'
          }`}
          aria-label="Toggle Flash"
        >
          {flashOn ? <Zap className="w-5 h-5 fill-current" /> : <ZapOff className="w-5 h-5" />}
        </button>
      </div>

      {/* ── Info / Help Modal ── */}
      {showHelpModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#1c1c1e] border border-white/15 rounded-3xl p-6 max-w-sm w-full space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-orange-500/20 text-orange-500 flex items-center justify-center">
                  <Scan className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold text-white">How Fuelcast AI Works</h3>
              </div>
              <button
                onClick={() => setShowHelpModal(false)}
                className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-white/70 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-white/70 leading-relaxed">
              Fuelcast scans your whole plate in real-time, estimates portion size and gram weight, and computes exact calories, carbohydrates, protein, and fat.
            </p>
            <div className="space-y-2 text-xs text-white/80">
              <div className="flex items-start gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-orange-500 mt-1.5 shrink-0" />
                <span>Point your camera over the entire meal or table spread.</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-purple-500 mt-1.5 shrink-0" />
                <span>Tap any pin to view its instant macro breakdown.</span>
              </div>
              <div className="flex items-start gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 mt-1.5 shrink-0" />
                <span>Tap the white shutter to review and log into your daily goal!</span>
              </div>
            </div>
            <button
              onClick={() => setShowHelpModal(false)}
              className="w-full py-3 rounded-2xl bg-orange-500 text-white font-bold text-sm hover:bg-orange-600 active:scale-95 transition-all"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
