'use client';

import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  ChevronLeft,
  Mic,
  Square,
  Upload,
  Play,
  Pause,
  Copy,
  Trash2,
  CheckSquare,
  RefreshCw,
  Clock,
  FileAudio,
  Check,
  Volume2,
  Sparkles,
  Send,
  X,
  SlidersHorizontal,
  RotateCcw,
  Zap,
} from 'lucide-react';
import { toast } from '@/components/ui/Toast';

export interface TranscribeResult {
  transcript: string;
  summary: string;
  actionItems: string[];
  keyDetails: string[];
  language?: string;
}

export interface SavedTranscriptItem {
  id: string;
  title: string;
  audioName?: string;
  duration?: number;
  result: TranscribeResult;
  createdAt: number;
}

const STORAGE_KEY = 'tg_voice_transcripts_v1';

const SAMPLE_VOICE_NOTES = [
  {
    id: 's1',
    label: 'កិច្ចប្រជុំការងារ & Deadline (Work Meeting)',
    tag: 'Meeting',
    text: 'ជម្រាបសួរក្រុមការងារ! ខ្ញុំសូមរំលឹកពីគម្រោង App ថ្មីរបស់យើង គឺត្រូវបញ្ចប់នៅថ្ងៃសុក្រសប្តាហ៍នេះ វេលាម៉ោង ៥ ល្ងាច។ សុខា សូមជួយរៀបចំរបាយការណ៍បច្ចេកវិទ្យា និងវិក្កយបត្រចំណាយ $350 សម្រាប់ Cloud Server ផ្ញើជូនខ្ញុំផង។',
  },
  {
    id: 's2',
    label: 'ការកម្ម៉ង់ទំនិញ & ទារ KHQR (Customer Order)',
    tag: 'Order',
    text: 'សួស្តីបង! ខ្ញុំចង់កម្ម៉ង់អាវយឺតពណ៌សទំហំ L ចំនួន ២ និងខោខូវប៊យទំហំ ៣២ ចំនួន ១។ សរុបទាំងអស់ $45 មែនទេបង? សូមផ្ញើ KHQR របស់បងមក ខ្ញុំនឹងផ្ទេរលុយជូនឥឡូវនេះ។',
  },
  {
    id: 's3',
    label: 'ការណាត់ជួបអតិថិជន (Client Meeting)',
    tag: 'Client',
    text: 'Hello team, the client has confirmed the strategic review meeting for tomorrow at 2:30 PM at the Phnom Penh office. Please ensure the presentation slides and financial models are ready by 11:00 AM.',
  },
];

export default function VoiceTranscribeScreen() {
  const router = useRouter();

  // Mode: 'record' | 'upload' | 'history'
  const [activeTab, setActiveTab] = useState<'record' | 'upload'>('record');
  const [historyDrawerOpen, setHistoryDrawerOpen] = useState(false);

  // Recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [waveLevels, setWaveLevels] = useState<number[]>(() => Array(28).fill(15));

  // File upload state
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);

  // Processing state
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentResult, setCurrentResult] = useState<TranscribeResult | null>(null);
  const [checkedActions, setCheckedActions] = useState<Record<number, boolean>>({});

  // History state
  const [history, setHistory] = useState<SavedTranscriptItem[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioElementRef = useRef<HTMLAudioElement | null>(null);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close().catch(() => {});
      }
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  // Save transcript to history
  const saveToHistory = (res: TranscribeResult, title?: string, duration?: number) => {
    const newItem: SavedTranscriptItem = {
      id: `tr_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      title: title || res.summary?.slice(0, 36) || res.transcript.slice(0, 36) || 'Voice Note',
      duration,
      result: res,
      createdAt: Date.now(),
    };

    setHistory((prev) => {
      const updated = [newItem, ...prev];
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  // Start real-time audio recording with Live Waveform Analyser
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];

      // Setup Web Audio API Analyser for real-time waveform bars
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const audioCtx = new AudioCtx();
      audioContextRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      analyserRef.current = analyser;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const updateWaveform = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArray);

        // Map 28 frequency bins to heights (15% to 100%)
        const bars: number[] = [];
        for (let i = 0; i < 28; i++) {
          const val = dataArray[i % dataArray.length] || 0;
          const pct = Math.max(14, Math.min(100, Math.round((val / 255) * 100)));
          bars.push(pct);
        }
        setWaveLevels(bars);
        animFrameRef.current = requestAnimationFrame(updateWaveform);
      };
      updateWaveform();

      let mimeType = 'audio/webm';
      if (!MediaRecorder.isTypeSupported('audio/webm')) {
        mimeType = 'audio/mp4';
      }

      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const fullBlob = new Blob(audioChunksRef.current, { type: mimeType });
        setAudioBlob(fullBlob);
        const url = URL.createObjectURL(fullBlob);
        setAudioUrl(url);

        if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
        setWaveLevels(Array(28).fill(16));

        stream.getTracks().forEach((track) => track.stop());
      };

      recorder.start(250);
      setIsRecording(true);
      setRecordingSeconds(0);

      timerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);

      toast('Recording started... Speak now 🎙️', 'info');
    } catch (err: any) {
      toast('Microphone access denied or not available', 'error');
    }
  };

  // Stop recording
  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (timerRef.current) clearInterval(timerRef.current);
      toast('Audio captured! Ready to transcribe.', 'success');
    }
  };

  // Reset current recording
  const resetRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (timerRef.current) clearInterval(timerRef.current);
    }
    setAudioBlob(null);
    setAudioUrl(null);
    setUploadedFile(null);
    setRecordingSeconds(0);
    setCurrentResult(null);
  };

  // Process audio (Live or Uploaded)
  const handleTranscribeAudio = async (blobToProcess?: Blob, durationSec?: number) => {
    const targetBlob = blobToProcess || audioBlob;
    if (!targetBlob) {
      toast('No audio recorded or selected', 'error');
      return;
    }

    setIsProcessing(true);
    setCheckedActions({});

    try {
      const reader = new FileReader();
      const base64Data = await new Promise<string>((resolve, reject) => {
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(targetBlob);
      });

      const res = await fetch('/api/ai/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: base64Data,
          mimeType: targetBlob.type || 'audio/webm',
        }),
      });

      const data = await res.json();
      if (data?.success && data.result) {
        setCurrentResult(data.result);
        saveToHistory(
          data.result,
          uploadedFile?.name || `Voice Note (${formatTime(recordingSeconds)})`,
          durationSec || recordingSeconds
        );
        toast('Transcribed & analyzed successfully! 🚀', 'success');
      } else {
        throw new Error(data?.error || 'Transcription failed');
      }
    } catch (err: any) {
      toast(err?.message || 'Error transcribing audio', 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  // Run sample note for instant demo
  const handleRunSample = async (sample: typeof SAMPLE_VOICE_NOTES[0]) => {
    setIsProcessing(true);
    setCheckedActions({});
    try {
      const res = await fetch('/api/ai/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sampleText: sample.text }),
      });
      const data = await res.json();
      if (data?.success && data.result) {
        setCurrentResult(data.result);
        saveToHistory(data.result, sample.label, 12);
        toast('Sample analyzed successfully! 🚀', 'success');
      }
    } catch {
      toast('Sample processing error', 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  // Handle uploaded audio file
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setUploadedFile(file);
      setAudioBlob(file);
      const url = URL.createObjectURL(file);
      setAudioUrl(url);
      setRecordingSeconds(0);
      toast(`Loaded ${file.name}`, 'info');
    }
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Toggle playback of recorded audio
  const togglePlayAudio = () => {
    if (!audioElementRef.current) return;
    if (isPlayingAudio) {
      audioElementRef.current.pause();
      setIsPlayingAudio(false);
    } else {
      audioElementRef.current.play();
      setIsPlayingAudio(true);
    }
  };

  // Copy formatted note for Telegram
  const handleCopyFormatted = () => {
    if (!currentResult) return;
    const text = `🎙️ [Telegram Voice Note]\n\n📝 Transcript:\n${currentResult.transcript}\n\n📌 Summary:\n${currentResult.summary}\n\n✅ Action Items:\n${currentResult.actionItems.map((a) => `• ${a}`).join('\n')}\n\n💡 Key Details:\n${currentResult.keyDetails.map((k) => `• ${k}`).join('\n')}`;
    navigator.clipboard.writeText(text);
    toast('Formatted note copied for Telegram! 📋', 'success');
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-tg-bg overflow-y-auto scrollbar-hide pb-28 select-none">
      {/* ── Top Header (Bank Style iOS Telegram Navigation Bar) ── */}
      <header className="sticky top-0 z-30 shrink-0 bg-tg-bg/95 backdrop-blur-2xl border-b border-tg-border/15 safe-top">
        <div className="relative flex items-center justify-between px-3 h-11">
          {/* Left: Back button - circular, icon-only, theme-colored */}
          <button
            onClick={() => router.back()}
            className="w-8 h-8 rounded-full bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-text flex items-center justify-center active:scale-95 transition-all shadow-xs z-10"
            title="Back"
            aria-label="Back"
          >
            <ChevronLeft className="w-4 h-4 stroke-[2.5] -ml-0.5" />
          </button>

          {/* Center: Title & Model Badge */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="flex items-center gap-1.5">
              <img
                src="/icons/voice-transcribe.png"
                alt="Voice Transcribe"
                className="w-5 h-5 object-contain"
              />
              <h1 className="text-[16px] font-bold text-tg-text tracking-tight truncate">
                Voice Transcribe
              </h1>
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-blue-500/15 text-blue-500 border border-blue-500/25">
                AI
              </span>
            </div>
          </div>

          {/* Right: History drawer button with counter */}
          <div className="flex items-center gap-1.5 z-10">
            <button
              onClick={() => setHistoryDrawerOpen(true)}
              className="w-8 h-8 rounded-full bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-text flex items-center justify-center active:scale-95 transition-all shadow-xs relative"
              title="Saved History"
              aria-label="Saved History"
            >
              <Clock className="w-4 h-4" />
              {history.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-blue-600 text-white text-[8px] font-bold flex items-center justify-center shadow-xs">
                  {history.length}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* ── Segmented Navigation (Record vs Upload) ── */}
      <div className="px-4 pt-3 pb-1">
        <div className="flex bg-tg-bg-secondary p-1 rounded-2xl border border-tg-border/30 max-w-xl mx-auto w-full">
          <button
            onClick={() => setActiveTab('record')}
            className={`flex-1 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'record'
                ? 'bg-tg-surface text-tg-text shadow-xs'
                : 'text-tg-text-secondary hover:text-tg-text'
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            <span>Live Recording</span>
          </button>
          <button
            onClick={() => setActiveTab('upload')}
            className={`flex-1 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'upload'
                ? 'bg-tg-surface text-tg-text shadow-xs'
                : 'text-tg-text-secondary hover:text-tg-text'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload Audio File</span>
          </button>
        </div>
      </div>

      {/* ── Main Container ── */}
      <div className="p-4 space-y-4 max-w-xl mx-auto w-full">
        {/* ========================================================================= */}
        {/* SECTION 1: VOICE CONSOLE (RECORD OR UPLOAD) */}
        {/* ========================================================================= */}
        {activeTab === 'record' ? (
          /* Live Record Card */
          <div className="p-5 rounded-3xl bg-tg-bg-secondary border border-tg-border/30 flex flex-col items-center justify-center text-center shadow-xs space-y-4">
            {/* Live Frequency Waveform Visualizer */}
            <div className="w-full h-14 flex items-center justify-center gap-1 px-4">
              {waveLevels.map((lvl, i) => (
                <div
                  key={i}
                  className={`w-1 rounded-full transition-all duration-75 ${
                    isRecording
                      ? 'bg-gradient-to-t from-blue-600 to-indigo-500'
                      : audioBlob
                      ? 'bg-blue-500/50'
                      : 'bg-tg-border/40'
                  }`}
                  style={{ height: `${lvl}%` }}
                />
              ))}
            </div>

            {/* Timer & Status */}
            <div className="space-y-0.5">
              <div className="flex items-center justify-center gap-2">
                {isRecording && <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />}
                <span className="text-2xl font-black font-mono tracking-wider text-tg-text">
                  {formatTime(recordingSeconds)}
                </span>
              </div>
              <p className="text-xs text-tg-text-secondary font-medium">
                {isRecording
                  ? 'Listening live (Khmer & English speech)...'
                  : audioBlob
                  ? 'Audio captured! Tap Transcribe below.'
                  : 'Tap the button to start speaking'}
              </p>
            </div>

            {/* Record / Stop Button */}
            <div className="flex items-center gap-3 pt-1">
              {!isRecording ? (
                <button
                  onClick={startRecording}
                  className="px-6 py-3 rounded-full bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-bold text-xs flex items-center gap-2 shadow-xs transition-all"
                >
                  <Mic className="w-4 h-4" />
                  <span>Start Recording</span>
                </button>
              ) : (
                <button
                  onClick={stopRecording}
                  className="px-6 py-3 rounded-full bg-rose-600 hover:bg-rose-700 active:scale-95 text-white font-bold text-xs flex items-center gap-2 shadow-sm transition-all"
                >
                  <Square className="w-3.5 h-3.5 fill-white" />
                  <span>Stop Recording</span>
                </button>
              )}
            </div>

            {/* Audio Preview Pill (When Audio Blob exists) */}
            {audioBlob && !isRecording && (
              <div className="w-full pt-4 border-t border-tg-border/20 space-y-3">
                <audio
                  ref={audioElementRef}
                  src={audioUrl || ''}
                  onEnded={() => setIsPlayingAudio(false)}
                  className="hidden"
                />

                <div className="flex items-center justify-between p-2.5 rounded-2xl bg-tg-surface border border-tg-border/20">
                  <div className="flex items-center gap-2.5">
                    <button
                      onClick={togglePlayAudio}
                      className="w-9 h-9 rounded-full bg-blue-600 text-white flex items-center justify-center active:scale-95 shadow-xs"
                    >
                      {isPlayingAudio ? (
                        <Pause className="w-4 h-4 fill-white" />
                      ) : (
                        <Play className="w-4 h-4 fill-white ml-0.5" />
                      )}
                    </button>
                    <div className="text-left">
                      <p className="text-xs font-bold text-tg-text">Captured Voice Note</p>
                      <p className="text-[10px] text-tg-text-hint">{formatTime(recordingSeconds)}</p>
                    </div>
                  </div>

                  <button
                    onClick={resetRecording}
                    className="p-2 rounded-xl text-tg-text-hint hover:text-rose-500 hover:bg-rose-500/10 active:scale-95 transition-all"
                    title="Delete Recording"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Primary Transcribe CTA */}
                <button
                  onClick={() => handleTranscribeAudio()}
                  disabled={isProcessing}
                  className="w-full py-3.5 rounded-2xl bg-blue-600 hover:opacity-90 active:scale-[0.99] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition-all disabled:opacity-50"
                >
                  {isProcessing ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Transcribing with Gemini 2.5...</span>
                    </>
                  ) : (
                    <>
                      <Zap className="w-4 h-4 fill-white" />
                      <span>Transcribe & Extract Notes Now</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        ) : (
          /* File Upload Box */
          <div className="space-y-3">
            <div
              onClick={() => fileInputRef.current?.click()}
              className="p-8 rounded-3xl bg-tg-bg-secondary border-2 border-dashed border-tg-border/40 hover:border-blue-500/60 cursor-pointer flex flex-col items-center justify-center text-center transition-all group"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*,.ogg,.mp3,.m4a,.wav,.aac,.webm"
                onChange={handleFileChange}
                className="hidden"
              />
              <div className="w-14 h-14 rounded-2xl bg-tg-surface border border-tg-border/30 flex items-center justify-center p-2 mb-2.5 group-hover:scale-105 transition-transform shadow-xs">
                <img
                  src="/icons/voice-transcribe.png"
                  alt="Voice Transcribe"
                  className="w-full h-full object-contain"
                />
              </div>
              <h3 className="text-sm font-bold text-tg-text">
                {uploadedFile ? uploadedFile.name : 'Choose Audio or Voice Note'}
              </h3>
              <p className="text-xs text-tg-text-secondary mt-1 max-w-xs leading-relaxed">
                Supports Telegram Voice (.ogg), MP3, M4A, WAV, or AAC
              </p>
              {uploadedFile && (
                <span className="mt-3 px-3 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                  Ready: {(uploadedFile.size / 1024 / 1024).toFixed(2)} MB
                </span>
              )}
            </div>

            {uploadedFile && (
              <button
                onClick={() => handleTranscribeAudio()}
                disabled={isProcessing}
                className="w-full py-3.5 rounded-2xl bg-blue-600 hover:opacity-90 active:scale-[0.99] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition-all disabled:opacity-50"
              >
                {isProcessing ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Transcribing with Gemini 2.5...</span>
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4 fill-white" />
                    <span>Transcribe Audio File</span>
                  </>
                )}
              </button>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* SECTION 2: DEMO PRESETS (Instant 1-Tap Samples) */}
        {/* ========================================================================= */}
        <div className="p-3.5 rounded-3xl bg-tg-bg-secondary border border-tg-border/30 space-y-2">
          <span className="text-[11px] font-bold text-tg-text-secondary block px-1">
            សាកល្បងជាមួយគំរូសំឡេង (Instant Demo Samples):
          </span>
          <div className="space-y-1.5">
            {SAMPLE_VOICE_NOTES.map((sample) => (
              <button
                key={sample.id}
                onClick={() => handleRunSample(sample)}
                disabled={isProcessing}
                className="w-full p-2.5 rounded-2xl bg-tg-surface border border-tg-border/20 hover:border-blue-500/40 text-left transition-all active:scale-[0.99] flex items-center justify-between group"
              >
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-md bg-blue-500/10 text-blue-500 border border-blue-500/20">
                      {sample.tag}
                    </span>
                    <p className="text-xs font-semibold text-tg-text truncate group-hover:text-blue-500">
                      {sample.label}
                    </p>
                  </div>
                  <p className="text-[10px] text-tg-text-hint truncate mt-0.5">
                    "{sample.text}"
                  </p>
                </div>
                <div className="w-6 h-6 rounded-full bg-tg-bg-secondary flex items-center justify-center shrink-0 group-hover:bg-blue-600 group-hover:text-white transition-colors text-tg-text-secondary">
                  <Play className="w-2.5 h-2.5 fill-current ml-0.5" />
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* ========================================================================= */}
        {/* SECTION 3: STRUCTURED OUTPUT RESULTS */}
        {/* ========================================================================= */}
        {currentResult && (
          <div className="space-y-3 pt-1 animate-fadeIn">
            {/* Header bar */}
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold text-tg-text flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                <span>Transcription Result</span>
              </span>
              <button
                onClick={handleCopyFormatted}
                className="px-2.5 py-1 rounded-xl bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-text text-[11px] font-semibold flex items-center gap-1 active:scale-95 transition-all shadow-xs"
              >
                <Copy className="w-3 h-3 text-blue-500" />
                <span>Copy All</span>
              </button>
            </div>

            {/* 1. Executive Brief */}
            <div className="p-4 rounded-3xl bg-tg-bg-secondary border border-tg-border/30 space-y-1.5 shadow-xs">
              <span className="text-xs font-bold text-tg-text flex items-center gap-1.5">
                <span>📌 Executive Brief (សេចក្តីសង្ខេប)</span>
              </span>
              <p className="text-xs text-tg-text-secondary leading-relaxed bg-tg-surface p-3 rounded-2xl border border-tg-border/20">
                {currentResult.summary}
              </p>
            </div>

            {/* 2. Interactive Action Items Checklist */}
            {currentResult.actionItems?.length > 0 && (
              <div className="p-4 rounded-3xl bg-tg-bg-secondary border border-tg-border/30 space-y-2 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-tg-text">
                    ✅ Action Items (កិច្ចការត្រូវធ្វើ)
                  </span>
                  <span className="text-[10px] text-tg-text-hint">Interactive</span>
                </div>
                <div className="space-y-1.5">
                  {currentResult.actionItems.map((item, idx) => {
                    const isChecked = !!checkedActions[idx];
                    return (
                      <div
                        key={idx}
                        onClick={() =>
                          setCheckedActions((prev) => ({ ...prev, [idx]: !prev[idx] }))
                        }
                        className="p-2.5 rounded-2xl bg-tg-surface border border-tg-border/20 flex items-center gap-2.5 cursor-pointer hover:border-blue-500/40 transition-all select-none"
                      >
                        {isChecked ? (
                          <CheckSquare className="w-4 h-4 text-emerald-500 shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 text-tg-text-hint shrink-0" />
                        )}
                        <span
                          className={`text-xs ${
                            isChecked
                              ? 'line-through text-tg-text-hint'
                              : 'text-tg-text font-medium'
                          }`}
                        >
                          {item}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 3. Key Mentions */}
            {currentResult.keyDetails?.length > 0 && (
              <div className="p-4 rounded-3xl bg-tg-bg-secondary border border-tg-border/30 space-y-2 shadow-xs">
                <span className="text-xs font-bold text-tg-text">
                  💡 Key Details (តួលេខ & កាលបរិច្ឆេទ)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {currentResult.keyDetails.map((detail, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-1 rounded-xl text-[11px] font-medium bg-tg-surface border border-tg-border/25 text-tg-text"
                    >
                      {detail}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* 4. Full Transcript Box */}
            <div className="p-4 rounded-3xl bg-tg-bg-secondary border border-tg-border/30 space-y-2 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-tg-text">📝 Full Transcript (អត្ថបទដើម)</span>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(currentResult.transcript);
                    toast('Transcript copied!', 'success');
                  }}
                  className="text-[10px] font-semibold text-blue-500 hover:underline flex items-center gap-1"
                >
                  <Copy className="w-3 h-3" />
                  <span>Copy</span>
                </button>
              </div>
              <p className="text-xs text-tg-text leading-relaxed bg-tg-surface p-3.5 rounded-2xl border border-tg-border/20 whitespace-pre-wrap">
                {currentResult.transcript}
              </p>
            </div>

            {/* Primary Action: Send to Telegram */}
            <button
              onClick={handleCopyFormatted}
              className="w-full py-3.5 rounded-2xl bg-blue-600 hover:opacity-90 active:scale-[0.99] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition-all"
            >
              <Send className="w-4 h-4" />
              <span>Copy Formatted Note for Telegram Chat</span>
            </button>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* DRAWER: SAVED HISTORY SHEET */}
      {/* ========================================================================= */}
      {historyDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fadeIn">
          <div className="bg-tg-bg rounded-t-3xl sm:rounded-3xl border border-tg-border/30 w-full max-w-lg overflow-hidden shadow-2xl safe-bottom max-h-[85vh] flex flex-col">
            {/* Drawer Header */}
            <div className="px-4 py-3 border-b border-tg-border/20 flex items-center justify-between">
              <h3 className="text-[15px] font-bold text-tg-text">Saved Transcripts</h3>
              <button
                onClick={() => setHistoryDrawerOpen(false)}
                className="w-7 h-7 rounded-full bg-tg-bg-secondary hover:bg-tg-surface text-tg-text flex items-center justify-center active:scale-95"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="p-4 space-y-2.5 overflow-y-auto scrollbar-hide">
              {history.length === 0 ? (
                <div className="py-12 text-center text-tg-text-secondary">
                  <Clock className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <p className="text-xs">No saved transcripts yet.</p>
                </div>
              ) : (
                history.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => {
                      setCurrentResult(item.result);
                      setHistoryDrawerOpen(false);
                      toast('Loaded transcript', 'info');
                    }}
                    className="p-3.5 rounded-2xl bg-tg-bg-secondary border border-tg-border/30 hover:border-blue-500/40 cursor-pointer transition-all active:scale-[0.99] space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-tg-text truncate max-w-[220px]">
                        {item.title}
                      </span>
                      <span className="text-[10px] text-tg-text-hint">
                        {new Date(item.createdAt).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </span>
                    </div>
                    <p className="text-[11px] text-tg-text-secondary line-clamp-2 leading-relaxed">
                      {item.result.summary || item.result.transcript}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
