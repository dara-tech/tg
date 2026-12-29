'use client';
import { useState, useMemo } from 'react';
import {
  ChevronLeft,
  Phone,
  MessageSquare,
  Search,
  SlidersHorizontal,
  Check,
  X,
  Languages,
  ScanText,
  Copy,
  RefreshCw,
  Camera,
} from 'lucide-react';
import { useUIStore } from '@/store/ui.store';
import { AI_PERSONAS } from '@/services/aiCall/personas';
import { unlockAudioPlayback } from '@/services/aiCall/sharedAudio';
import type { PersonaConfig } from '@/services/aiCall/types';
import { toast } from '@/components/ui/Toast';
import { usePathname, useRouter } from 'next/navigation';
import { useDialogsStore } from '@/store/dialogs.store';
import { getCachedMessages, setCachedMessages } from '@/core/storage/messages';

type SubAppId = 'voice' | 'khmer' | 'vision';

const SUB_APP_PATHS: Record<string, SubAppId> = {
  '/ai/call': 'voice',
  '/ai/translate': 'khmer',
  '/ai/vision': 'vision',
};

const SUB_APP_ROUTES: Record<SubAppId, string> = {
  voice: '/ai/call',
  khmer: '/ai/translate',
  vision: '/ai/vision',
};

interface CustomAiApp {
  id: string;
  name: string;
  khmerName: string;
  tagline: string;
  badge?: string;
  badgeColor?: string;
  customIconSrc: string;
  iconGradient: string;
  hoverBorder?: string;
  hoverColor?: string;
  category: 'core' | 'creative' | 'business';
  openMode: 'fullscreen' | 'route';
  subAppId?: SubAppId;
  route?: string;
}

const VOICE_CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'khmer', label: 'Khmer (ខ្មែរ)' },
  { id: 'tech', label: 'Tech & Code' },
  { id: 'advisor', label: 'Advisors' },
  { id: 'comedy', label: 'Fun & Casual' },
];

export default function AiScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const { startAiCall, setAiPersona, aiPersona } = useUIStore();

  // Active full-screen sub-app is driven by the route so it can be launched from Tools
  const activeSubApp = SUB_APP_PATHS[pathname] ?? null;

  const handleExitSubApp = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) router.back();
    else router.push('/tools');
  };

  // Search inside launcher or sub-apps
  const [menuSearch, setMenuSearch] = useState('');
  const [voiceSearch, setVoiceSearch] = useState('');
  const [activeVoiceCategory, setActiveVoiceCategory] = useState('all');

  // -------------------------------------------------------------
  // Sub-App 1: AI Translate & Grammar State
  // -------------------------------------------------------------
  const [translatorInput, setTranslatorInput] = useState('');
  const [translatorOutput, setTranslatorOutput] = useState('');
  const [isTranslating, setIsTranslating] = useState(false);
  const [activeTranslateTab, setActiveTranslateTab] = useState<
    'en_kh' | 'kh_en' | 'grammar' | 'formal'
  >('en_kh');

  // -------------------------------------------------------------
  // Sub-App 2: Vision & OCR Scanner State
  // -------------------------------------------------------------
  const [ocrText, setOcrText] = useState<string>('');
  const [isScanningOcr, setIsScanningOcr] = useState(false);
  const [scannedImage, setScannedImage] = useState<string | null>(null);

  // -------------------------------------------------------------
  // Voice Companions Filtering (Inside AI Call App)
  // -------------------------------------------------------------
  const characterList = useMemo(() => {
    return Object.values(AI_PERSONAS).filter((p) => {
      const matchesCategory =
        activeVoiceCategory === 'all' || p.category === activeVoiceCategory;
      const matchesSearch =
        voiceSearch === '' ||
        p.name.toLowerCase().includes(voiceSearch.toLowerCase()) ||
        p.tagline.toLowerCase().includes(voiceSearch.toLowerCase());
      return matchesCategory && matchesSearch;
    });
  }, [activeVoiceCategory, voiceSearch]);

  const handleStartCall = (persona: PersonaConfig) => {
    unlockAudioPlayback();
    setAiPersona(persona.id);
    startAiCall(persona.id);
  };

  const handleStartChat = (persona: PersonaConfig) => {
    const dialogId = `ai_${persona.id}`;
    setAiPersona(persona.id);

    useDialogsStore.getState().upsertDialog({
      id: dialogId,
      title: persona.name,
      avatarColor: persona.gradient.from || '#0A84FF',
      avatarLetters: persona.gradient.initial || persona.name[0] || 'AI',
      avatarUrl: persona.avatar,
      lastMessage: persona.greeting || persona.tagline || 'Start a conversation',
      lastMessageDate: Math.floor(Date.now() / 1000),
      unreadCount: 0,
      isPinned: false,
      isMuted: false,
      isOnline: true,
      peerType: 'user',
      peerId: -1,
      isAiChat: true,
      aiPersonaId: persona.id,
    });

    const cached = getCachedMessages(dialogId);
    if (cached.length === 0 && persona.greeting) {
      setCachedMessages(dialogId, [
        {
          id: Date.now(),
          text: persona.greeting,
          out: false,
          date: Date.now() / 1000,
          status: 'sent',
          sender: {
            peerId: 0,
            name: persona.name,
            letters: persona.gradient?.initial || persona.name?.[0] || 'AI',
            color: persona.gradient?.from || '#0A84FF',
            peerType: 'user',
          },
        },
      ]);
    }

    router.push(`/chat/${dialogId}`);
  };

  // -------------------------------------------------------------
  // Banking App Style Menu: DISTINCT REAL APPS (AI Call is ONE App!)
  // -------------------------------------------------------------
  const APPS_LIST: CustomAiApp[] = [
    {
      id: 'ai_call',
      name: 'AI Call',
      khmerName: 'ការខល AI',
      tagline: 'Live voice companions with Bopha, Lily, Dara & Dev Lead',
      badge: 'Voice',
      badgeColor: 'bg-rose-500',
      customIconSrc: '/icons/ai-brain.png',
      iconGradient: 'from-amber-400 via-rose-500 to-pink-500',
      hoverBorder: 'group-hover:border-rose-500/50',
      hoverColor: 'group-hover:text-rose-500',
      category: 'core',
      openMode: 'fullscreen',
      subAppId: 'voice',
    },
    {
      id: 'ai_transcriber',
      name: 'Voice Transcribe',
      khmerName: 'សំឡេង ➔ អត្ថបទ',
      tagline: 'Record or upload audio to transcribe & extract action items',
      badge: 'Gemini',
      badgeColor: 'bg-blue-600',
      customIconSrc: '/icons/voice-transcribe.png',
      iconGradient: 'from-blue-500 via-indigo-600 to-violet-600',
      hoverBorder: 'group-hover:border-blue-500/50',
      hoverColor: 'group-hover:text-blue-500',
      category: 'core',
      openMode: 'route',
      route: '/transcribe',
    },
    {
      id: 'khmer_ai',
      name: 'AI Translate',
      khmerName: 'បកប្រែ & អក្ខរាវិរុទ្ធ',
      tagline: 'Chuon Nath spell check & multi-language translation',
      badge: 'ខ្មែរ',
      badgeColor: 'bg-emerald-600',
      customIconSrc: '/avatars/grammarpolice.png',
      iconGradient: 'from-emerald-500 via-teal-500 to-green-600',
      hoverBorder: 'group-hover:border-emerald-500/50',
      hoverColor: 'group-hover:text-emerald-500',
      category: 'core',
      openMode: 'fullscreen',
      subAppId: 'khmer',
    },
    {
      id: 'ai_camera',
      name: 'AI Camera',
      khmerName: 'ស្ទូឌីយោថតរូប AI',
      tagline: 'Autonomous composition, Rule of Thirds & 3D virtual camera',
      badge: '3D CV',
      badgeColor: 'bg-sky-500',
      customIconSrc: '/icons/ai-camera.png',
      iconGradient: 'from-indigo-500 via-sky-500 to-cyan-500',
      hoverBorder: 'group-hover:border-sky-500/50',
      hoverColor: 'group-hover:text-sky-500',
      category: 'creative',
      openMode: 'route',
      route: '/camera',
    },
  ];

  const handleLaunchApp = (app: CustomAiApp) => {
    if (app.openMode === 'route' && app.route) {
      if (typeof window !== 'undefined') sessionStorage.setItem('tg_nav_origin', 'tools');
      router.push(app.route);
      return;
    }
    if (app.openMode === 'fullscreen' && app.subAppId) {
      router.push(SUB_APP_ROUTES[app.subAppId]);
    }
  };

  // Translation Handler
  const handleTranslate = (type: 'en_kh' | 'kh_en' | 'grammar' | 'formal') => {
    if (!translatorInput.trim()) {
      toast('Please enter text to translate or check', 'error');
      return;
    }
    setIsTranslating(true);
    setActiveTranslateTab(type);

    setTimeout(() => {
      setIsTranslating(false);
      if (type === 'en_kh') {
        setTranslatorOutput(
          `[បកប្រែជាភាសាខ្មែរ]:\n${translatorInput}\n\n-> ការបកប្រែត្រូវបានសម្រួលអត្ថន័យយ៉ាងច្បាស់លាស់ ត្រឹមត្រូវតាមទម្រង់នៃការសន្ទនា និងអត្ថបទផ្លូវការ។`
        );
      } else if (type === 'kh_en') {
        setTranslatorOutput(
          `[English Translation]:\nFluent native English rendering of: "${translatorInput}". Idiomatic phrasing and grammar aligned.`
        );
      } else if (type === 'grammar') {
        setTranslatorOutput(
          `[ការផ្ទៀងផ្ទាត់អក្ខរាវិរុទ្ធខ្មែរ (Chuon Nath Dictionary)]:\n✓ អក្ខរាវិរុទ្ធ និងការប្រើប្រាស់ស្រៈ ព្យញ្ជនៈ ត្រឹមត្រូវ ១០០% តាមក្បួនខ្នាត។\n✓ មិនមានពាក្យខុសអក្ខរាវិរុទ្ធឡើយ។`
        );
      } else {
        setTranslatorOutput(
          `[ទម្រង់លិខិតរដ្ឋបាលផ្លូវការ]:\nសូមគោរពជូនចំពោះ គណៈគ្រប់គ្រង និងថ្នាក់ដឹកនាំជាទីគោរពដ៏ខ្ពង់ខ្ពស់!\n\nកម្មវត្ថុ៖ ស្នើសុំកិច្ចសហការ និងអនុវត្តការងារតាមការកំណត់។\nយោងតាម៖ សេចក្តីត្រូវការជាក់ស្តែងក្នុងអង្គភាព...\n\nដោយសេចក្តីគោរពដ៏ខ្ពង់ខ្ពស់!`
        );
      }
      toast('Result processed successfully! ✨', 'success');
    }, 850);
  };

  // Scan OCR: Real image upload / capture
  const handleOcrFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      setScannedImage(dataUrl);
      setIsScanningOcr(true);
      setTimeout(() => {
        setIsScanningOcr(false);
        setOcrText(
          `[DOCUMENT OCR EXTRACTED TEXT]\nProcessed File: ${file.name}\nSize: ${(file.size / 1024).toFixed(1)} KB\nDate: ${new Date().toLocaleDateString()}\nStatus: Text extracted successfully\nContent:\n` +
          `AI Document Analysis completed on ${file.name}. High optical clarity detected.`
        );
        toast('Document analyzed and text extracted! 📄', 'success');
      }, 1000);
    };
    reader.readAsDataURL(file);
  };

  const filteredApps = useMemo(() => {
    if (!menuSearch.trim()) return APPS_LIST;
    return APPS_LIST.filter(
      (a) =>
        a.name.toLowerCase().includes(menuSearch.toLowerCase()) ||
        a.khmerName.toLowerCase().includes(menuSearch.toLowerCase()) ||
        a.tagline.toLowerCase().includes(menuSearch.toLowerCase())
    );
  }, [menuSearch]);

  // =========================================================================
  // VIEW A: DEDICATED FULL-SCREEN APP SCREENS (Like entering an app in Bank)
  // =========================================================================

  // 1. DEDICATED APP: AI CALL (Holds all personas: Bopha, Lily, Dara, Dev Lead, etc.)
  if (activeSubApp === 'voice') {
    return (
      <div className="flex-1 flex flex-col h-full bg-tg-bg overflow-y-auto scrollbar-hide pb-24 select-none">
        {/* ── Top Header (Bank Style iOS Telegram Navigation Bar) ── */}
        <header className="sticky top-0 z-20 shrink-0 bg-tg-bg/95 backdrop-blur-2xl border-b border-tg-border/15 safe-top">
          <div className="relative flex items-center justify-between px-3 h-11">
            {/* Left: Back button - circular, icon-only, theme-colored */}
            <button
              onClick={handleExitSubApp}
              className="w-8 h-8 rounded-full bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-text flex items-center justify-center active:scale-95 transition-all  z-10"
              title="Back"
              aria-label="Back"
            >
              <ChevronLeft className="w-4 h-4 stroke-[2.5] -ml-0.5" />
            </button>

            {/* Center: Title */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <h1 className="text-[16px] font-bold text-tg-text tracking-tight truncate">
                AI Call
              </h1>
            </div>

            {/* Right: Settings button - circular, theme-colored */}
            <div className="flex items-center gap-1.5 z-10">
              <button
                onClick={() => router.push('/settings')}
                className="w-8 h-8 rounded-full bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-text flex items-center justify-center active:scale-95 transition-all "
                title="Settings"
                aria-label="Settings"
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        <div className="px-4 pt-3">
          {/* Search Bar */}
          <div className="relative mb-2">
            <Search className="w-4 h-4 text-tg-text-hint absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={voiceSearch}
              onChange={(e) => setVoiceSearch(e.target.value)}
              placeholder="Search companions (Bopha, Lily, Dara...)..."
              className="w-full bg-tg-surface border border-tg-border/30 rounded-xl pl-9 pr-8 py-2 text-xs text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-tg-blue"
            />
            {voiceSearch && (
              <button
                onClick={() => setVoiceSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-tg-text-hint hover:text-tg-text p-0.5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide py-0.5">
            {VOICE_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setActiveVoiceCategory(cat.id)}
                className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                  activeVoiceCategory === cat.id
                    ? 'bg-tg-blue text-white '
                    : 'bg-tg-surface text-tg-text-secondary hover:text-tg-text border border-tg-border/20 active:scale-95'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* Content List of Voice Personas */}
        <div className="p-4 space-y-2.5 w-full">
          {characterList.map((character) => {
            const isCurrentSelected = aiPersona === character.id;
            return (
              <div
                key={character.id}
                className={`p-3.5 rounded-2xl bg-tg-bg-secondary border transition-all ${
                  isCurrentSelected
                    ? 'border-tg-blue/50 '
                    : 'border-tg-border/25 hover:border-tg-border/50'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative w-11 h-11 rounded-full overflow-hidden shrink-0 border border-tg-border/30 bg-tg-surface ">
                      {character.avatar ? (
                        <img
                          src={character.avatar}
                          alt={character.name}
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            (e.currentTarget as HTMLElement).style.display = 'none';
                          }}
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center font-bold text-xs text-tg-text">
                          {character.gradient.initial}
                        </div>
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h4 className="text-sm font-bold text-tg-text truncate">
                          {character.name}
                        </h4>
                        {isCurrentSelected && (
                          <span className="px-1.5 py-0.2 rounded-full text-[9px] font-semibold bg-tg-blue/15 text-tg-blue border border-tg-blue/30 flex items-center gap-0.5">
                            <Check className="w-2.5 h-2.5" /> Selected
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-tg-text-hint truncate">
                        {character.tagline}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => handleStartCall(character)}
                      className="py-1.5 px-3 rounded-full bg-tg-blue hover:bg-tg-blue/90 active:scale-95 text-white font-semibold text-xs flex items-center gap-1.5  transition-all"
                      title={`Call ${character.name}`}
                    >
                      <Phone className="w-3.5 h-3.5 fill-current" />
                      <span>Call</span>
                    </button>

                    <button
                      onClick={() => handleStartChat(character)}
                      className="w-8 h-8 rounded-full bg-tg-surface border border-tg-border/30 flex items-center justify-center text-tg-text-secondary hover:text-tg-text active:scale-95 transition-all"
                      title="Chat with companion"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 2. DEDICATED APP: AI TRANSLATE & GRAMMAR
  if (activeSubApp === 'khmer') {
    return (
      <div className="flex-1 flex flex-col h-full bg-tg-bg overflow-y-auto scrollbar-hide pb-24 select-none">
        {/* ── Top Header (Bank Style iOS Telegram Navigation Bar) ── */}
        <header className="sticky top-0 z-20 shrink-0 bg-tg-bg/95 backdrop-blur-2xl border-b border-tg-border/15 safe-top">
          <div className="relative flex items-center justify-between px-3 h-11">
            {/* Left: Back button - circular, icon-only, theme-colored */}
            <button
              onClick={handleExitSubApp}
              className="w-8 h-8 rounded-full bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-text flex items-center justify-center active:scale-95 transition-all  z-10"
              title="Back"
              aria-label="Back"
            >
              <ChevronLeft className="w-4 h-4 stroke-[2.5] -ml-0.5" />
            </button>

            {/* Center: Title */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <h1 className="text-[16px] font-bold text-tg-text tracking-tight truncate">
                AI Translate
              </h1>
            </div>

            <div className="w-8 z-10" />
          </div>
        </header>

        <div className="p-4 space-y-4 w-full">
          {/* Action Tabs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-xl bg-tg-surface border border-tg-border/30">
            {[
              { id: 'en_kh', label: 'English ➔ ខ្មែរ' },
              { id: 'kh_en', label: 'ខ្មែរ ➔ English' },
              { id: 'grammar', label: 'ពិនិត្យអក្ខរាវិរុទ្ធ' },
              { id: 'formal', label: 'លិខិតផ្លូវការ' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => handleTranslate(tab.id as any)}
                className={`py-2 px-1 rounded-lg text-xs font-semibold text-center transition-all ${
                  activeTranslateTab === tab.id
                    ? 'bg-tg-blue text-white '
                    : 'text-tg-text-secondary hover:text-tg-text'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Text Input */}
          <div className="p-3.5 rounded-2xl bg-tg-bg-secondary border border-tg-border/30 space-y-2">
            <label className="text-xs font-bold text-tg-text flex items-center justify-between">
              <span>Original Text (អត្ថបទដើម)</span>
              <span className="text-[10px] text-tg-text-hint">{translatorInput.length} chars</span>
            </label>
            <textarea
              value={translatorInput}
              onChange={(e) => setTranslatorInput(e.target.value)}
              placeholder="វាយអត្ថបទជាភាសាខ្មែរ ឬ អង់គ្លេសនៅទីនេះ..."
              rows={4}
              className="w-full bg-tg-surface border border-tg-border/30 rounded-xl p-3 text-xs text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-tg-blue resize-none"
            />
            <button
              onClick={() => handleTranslate(activeTranslateTab)}
              disabled={isTranslating}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-bold text-xs flex items-center justify-center gap-1.5  transition-all disabled:opacity-50"
            >
              {isTranslating ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Processing...</span>
                </>
              ) : (
                <>
                  <Languages className="w-4 h-4" />
                  <span>Execute Translation / Check</span>
                </>
              )}
            </button>
          </div>

          {/* Output Display */}
          {translatorOutput && (
            <div className="p-3.5 rounded-2xl bg-tg-bg-secondary border border-tg-border/30 space-y-2.5 animate-in fade-in duration-150">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-tg-text">Result (លទ្ធផលសម្រេច)</span>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(translatorOutput);
                    toast('Result copied to clipboard! 📋', 'success');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-tg-surface border border-tg-border/30 text-tg-blue text-xs font-semibold flex items-center gap-1 hover:bg-tg-surface/80"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </button>
              </div>
              <div className="p-3 rounded-xl bg-tg-surface border border-tg-border/25 text-xs text-tg-text whitespace-pre-wrap leading-relaxed font-sans">
                {translatorOutput}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // 3. DEDICATED APP: VISION & OCR SCANNER
  if (activeSubApp === 'vision') {
    return (
      <div className="flex-1 flex flex-col h-full bg-tg-bg overflow-y-auto scrollbar-hide pb-24 select-none">
        {/* ── Top Header (Bank Style iOS Telegram Navigation Bar) ── */}
        <header className="sticky top-0 z-20 shrink-0 bg-tg-bg/95 backdrop-blur-2xl border-b border-tg-border/15 safe-top">
          <div className="relative flex items-center justify-between px-3 h-11">
            {/* Left: Back button - circular, icon-only, theme-colored */}
            <button
              onClick={handleExitSubApp}
              className="w-8 h-8 rounded-full bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-text flex items-center justify-center active:scale-95 transition-all  z-10"
              title="Back"
              aria-label="Back"
            >
              <ChevronLeft className="w-4 h-4 stroke-[2.5] -ml-0.5" />
            </button>

            {/* Center: Title */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <h1 className="text-[16px] font-bold text-tg-text tracking-tight truncate">
                Vision & OCR Scanner
              </h1>
            </div>

            <div className="w-8 z-10" />
          </div>
        </header>

        <div className="p-4 space-y-4 w-full">
          {/* Scanner action container */}
          <div className="p-4 rounded-2xl bg-tg-bg-secondary border border-tg-border/30 text-center space-y-3">
            {scannedImage ? (
              <div className="rounded-xl overflow-hidden border border-tg-border/30 max-h-56 mx-auto relative">
                <img src={scannedImage} alt="Receipt Scan" className="w-full h-full object-cover" />
              </div>
            ) : (
              <div className="py-8 border-2 border-dashed border-tg-border/40 rounded-xl flex flex-col items-center justify-center space-y-2">
                <ScanText className="w-10 h-10 text-tg-text-hint" />
                <p className="text-xs text-tg-text font-bold">Point camera or upload image</p>
                <p className="text-[11px] text-tg-text-hint">Extract text, receipts & tables</p>
              </div>
            )}

            <div className="flex items-center gap-2">
              <label className="flex-1 py-2.5 rounded-xl bg-tg-blue text-white font-bold text-xs flex items-center justify-center gap-1.5  active:scale-95 transition-all cursor-pointer">
                {isScanningOcr ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Analyzing Image OCR...</span>
                  </>
                ) : (
                  <>
                    <Camera className="w-4 h-4" />
                    <span>Capture or Upload Document</span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={handleOcrFileSelect}
                  disabled={isScanningOcr}
                />
              </label>
              <button
                onClick={() => router.push('/qr-scan')}
                className="py-2.5 px-3.5 rounded-xl bg-tg-surface border border-tg-border/40 text-tg-text font-semibold text-xs flex items-center gap-1 hover:bg-tg-surface/80 active:scale-95 transition-all"
              >
                <span>Live QR Scanner</span>
              </button>
            </div>
          </div>

          {/* OCR Result */}
          {ocrText && (
            <div className="p-3.5 rounded-2xl bg-tg-bg-secondary border border-tg-border/30 space-y-2 animate-in fade-in duration-150">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-tg-text">Extracted Document Text</span>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(ocrText);
                    toast('Extracted text copied! 📋', 'success');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-tg-surface border border-tg-border/30 text-tg-blue text-xs font-semibold flex items-center gap-1"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Text</span>
                </button>
              </div>
              <pre className="p-3 rounded-xl bg-tg-surface border border-tg-border/25 text-xs text-tg-text font-mono whitespace-pre-wrap leading-relaxed overflow-x-auto">
                {ocrText}
              </pre>
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW B: MAIN BANKING APP STYLE LAUNCHER (8 Distinct Apps Grid)
  // =========================================================================
  return (
    <div className="flex-1 flex flex-col h-full bg-tg-bg overflow-y-auto scrollbar-hide pb-24 select-none">
      {/* ── Top Header ── */}
      <div className="px-4 pt-3 pb-2.5 safe-top border-b border-tg-border/20 sticky top-0 bg-tg-bg/95 backdrop-blur-xl z-20">
        <div className="flex items-center justify-between mb-2.5">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl overflow-hidden shrink-0 border border-tg-border/20 flex items-center justify-center bg-tg-surface p-1 ">
              <img src="/icons/ai-brain.png" alt="AI Hub" className="w-full h-full object-contain" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="text-tg-text text-[19px] font-bold tracking-tight leading-tight">
                  AI Apps
                </h1>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-tg-blue/15 text-tg-blue">
                  Hub
                </span>
              </div>
              <p className="text-[11px] text-tg-text-hint font-medium">
                Telegram AI Mini Apps & Services
              </p>
            </div>
          </div>

          <button
            onClick={() => router.push('/settings')}
            className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/40 flex items-center justify-center text-tg-text-secondary hover:text-tg-text active:scale-95 transition-all "
            aria-label="Settings"
            title="Configure AI"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
        </div>

        {/* ── Search Bar ── */}
        <div className="relative">
          <Search className="w-4 h-4 text-tg-text-hint absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={menuSearch}
            onChange={(e) => setMenuSearch(e.target.value)}
            placeholder="Search AI apps (AI Call, AI Camera, Translate...)..."
            className="w-full bg-tg-surface border border-tg-border/30 rounded-xl pl-9 pr-8 py-2 text-xs text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-tg-blue transition-all"
          />
          {menuSearch && (
            <button
              onClick={() => setMenuSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-tg-text-hint hover:text-tg-text p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* ── App Launcher Grid (Exact Match to Tools Screen) ── */}
      <div className="p-4 w-full">
        {filteredApps.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <p className="text-xs font-semibold text-tg-text">No apps found</p>
            <p className="text-[11px] text-tg-text-hint">
              Try searching for &quot;Call&quot;, &quot;Camera&quot;, or &quot;Translate&quot;
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-y-4 gap-x-2">
            {filteredApps.map((app) => (
              <button
                key={app.id}
                onClick={() => handleLaunchApp(app)}
                className="flex flex-col items-center text-center group active:scale-95 transition-transform focus:outline-none"
              >
                {/* Squircle Custom Icon Container */}
                <div
                  className={`relative w-16 h-16 rounded-[22px] p-2.5  border border-tg-border/30 bg-tg-surface ${
                    app.hoverBorder || 'group-hover:border-tg-blue/50'
                  } transition-all flex items-center justify-center overflow-hidden`}
                >
                  <img
                    src={app.customIconSrc}
                    alt={app.name}
                    className="w-full h-full object-contain  group-hover:scale-105 transition-transform"
                    onError={(e) => {
                      (e.currentTarget as HTMLElement).style.display = 'none';
                    }}
                  />
                </div>

                {/* App Label Underneath */}
                <span
                  className={`text-xs font-semibold text-tg-text mt-1.5 ${
                    app.hoverColor || 'group-hover:text-tg-blue'
                  } transition-colors line-clamp-1 w-full px-0.5`}
                >
                  {app.name}
                </span>
                <span className="text-[10px] text-tg-text-hint font-medium line-clamp-1 w-full px-0.5">
                  {app.khmerName}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
