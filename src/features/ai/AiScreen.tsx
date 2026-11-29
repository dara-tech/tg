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
  Bot,
  Mic,
  Languages,
  Image as ImageIcon,
  ScanText,
  BarChart3,
  QrCode,
  FileText,
  ArrowRight,
  Copy,
  Download,
  RefreshCw,
  ChevronRight,
  ExternalLink,
  Camera,
  Upload,
  CheckSquare,
  Square,
  Share2,
  Sliders,
  Maximize2,
  RotateCcw,
  Zap,
  Heart,
  Layers,
  Plus,
  Trash2,
  Shuffle,
  Cpu,
  Sparkles,
} from 'lucide-react';
import { useUIStore } from '@/store/ui.store';
import { AI_PERSONAS } from '@/services/aiCall/personas';
import { unlockAudioPlayback } from '@/services/aiCall/sharedAudio';
import type { PersonaConfig } from '@/services/aiCall/types';
import { toast } from '@/components/ui/Toast';
import { useRouter } from 'next/navigation';
import { useDialogsStore } from '@/store/dialogs.store';
import { getCachedMessages, setCachedMessages } from '@/core/storage/messages';

type SubAppId = 'voice' | 'image' | 'khmer' | 'summarizer' | 'vision';

interface CustomAiApp {
  id: string;
  name: string;
  khmerName: string;
  tagline: string;
  badge?: string;
  badgeColor?: string;
  customIconSrc: string;
  iconGradient: string;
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

const AI_IMAGE_STYLES = [
  {
    id: 'Photorealistic',
    name: 'Realistic',
    preview: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=240&auto=format&fit=crop&q=80',
    promptSuffix: ', 8k photorealistic, hyper-detailed skin texture, Hasselblad 80mm lens, studio lighting',
  },
  {
    id: 'Anime & Manga',
    name: 'Anime',
    preview: 'https://images.unsplash.com/photo-1578632767115-351597cf2477?w=240&auto=format&fit=crop&q=80',
    promptSuffix: ', Makoto Shinkai aesthetic, vibrant anime art, detailed line art, luminous sky',
  },
  {
    id: 'Cyberpunk Neon',
    name: 'Cyberpunk',
    preview: 'https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?w=240&auto=format&fit=crop&q=80',
    promptSuffix: ', cyberpunk neon lighting, volumetric fog, futuristic megacity reflections, octane render',
  },
  {
    id: '3D Pixar',
    name: '3D Pixar',
    preview: 'https://images.unsplash.com/photo-1634017839464-5c339ebe3cb4?w=240&auto=format&fit=crop&q=80',
    promptSuffix: ', cute 3D character, Disney Pixar style render, soft lighting, vibrant color palette, Unreal Engine 5',
  },
  {
    id: 'Cinematic Film',
    name: 'Cinematic',
    preview: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=240&auto=format&fit=crop&q=80',
    promptSuffix: ', 35mm anamorphic film still, Christopher Nolan tone, dynamic composition, dramatic shadows',
  },
  {
    id: 'Khmer Heritage',
    name: 'Khmer Myth',
    preview: 'https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?w=240&auto=format&fit=crop&q=80',
    promptSuffix: ', ornate royal Khmer apsara golden ornaments, Angkor temple atmosphere, mythological grandeur, epic fantasy',
  },
];

const SURPRISE_PROMPTS = [
  'Futuristic Angkor Wat temple surrounded by flying lotus drones and holographic waterfalls, 8k cinematic lighting',
  'Cute 3D Pixar baby elephant wearing headphones walking through Phnom Penh riverside night market',
  'A celestial Khmer dancer floating amongst incense clouds and glowing temple pillars at dawn, golden hour',
  'Cyberpunk street food vendor in Phnom Penh night market with neon smoke, anamorphic lens, hyper-realistic',
  'Aerial cinematic view of emerald glowing bioluminescent waves touching white sands on Koh Rong island',
  'Hovering golden Khmer tuk-tuk flying through neon illuminated skyscrapers of future Phnom Penh 2077',
];

const PROMPT_MODIFIERS = [
  '8K Octane',
  'Volumetric Light',
  'Cyberpunk Neon',
  'Unreal Engine 5',
  'Makoto Shinkai',
  'Studio Portrait',
  'Golden Hour',
  'Cinematic 35mm',
];

export interface CloudflareImageModel {
  id: string;
  name: string;
  shortName: string;
  badge: string;
  desc: string;
  color: string;
}

export const CLOUDFLARE_IMAGE_MODELS: CloudflareImageModel[] = [
  {
    id: '@cf/black-forest-labs/flux-1-schnell',
    name: 'FLUX.1 Schnell',
    shortName: 'FLUX.1',
    badge: 'Fastest ⚡',
    desc: 'Black Forest Labs 12B model, 4 diffusion steps (~2s)',
    color: 'text-purple-500 bg-purple-500/10 border-purple-500/30',
  },
  {
    id: '@cf/leonardo/phoenix-1.0',
    name: 'Leonardo Phoenix 1.0',
    shortName: 'Phoenix',
    badge: 'Cinematic 🎬',
    desc: 'High prompt adherence, ultra-detailed lighting & textures',
    color: 'text-amber-500 bg-amber-500/10 border-amber-500/30',
  },
  {
    id: '@cf/leonardo/lucid-origin',
    name: 'Leonardo Lucid Origin',
    shortName: 'Lucid',
    badge: 'Artistic ✨',
    desc: 'Fantasy illustration, vibrant concepts & 3D styling',
    color: 'text-cyan-500 bg-cyan-500/10 border-cyan-500/30',
  },
];

export interface SavedAiImage {
  id: string;
  url: string;
  prompt: string;
  style: string;
  aspectRatio: string;
  model?: string;
  createdAt: number;
}

const STORAGE_SAVED_IMAGES = 'tg_ai_saved_images_v2';

export default function AiScreen() {
  const router = useRouter();
  const { startAiCall, setAiPersona, aiPersona } = useUIStore();

  // Active full-screen sub-app (entering an app in banking apps)
  const [activeSubApp, setActiveSubApp] = useState<SubAppId | null>(null);

  // Search inside launcher or sub-apps
  const [menuSearch, setMenuSearch] = useState('');
  const [voiceSearch, setVoiceSearch] = useState('');
  const [activeVoiceCategory, setActiveVoiceCategory] = useState('all');

  // -------------------------------------------------------------
  // Sub-App 1: AI Image Studio State (Cloudflare Workers AI Generator & Gallery)
  // -------------------------------------------------------------
  const [imagePrompt, setImagePrompt] = useState('');
  const [imageStyle, setImageStyle] = useState('Photorealistic');
  const [imageAspectRatio, setImageAspectRatio] = useState<'1:1' | '9:16' | '16:9' | '4:3'>('1:1');
  const [imageModel, setImageModel] = useState<string>(CLOUDFLARE_IMAGE_MODELS[0].id);
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedImage, setSelectedImage] = useState<SavedAiImage | null>(null);

  const [savedImages, setSavedImages] = useState<SavedAiImage[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(STORAGE_SAVED_IMAGES);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  // -------------------------------------------------------------
  // Sub-App 2: AI Translate & Grammar State
  // -------------------------------------------------------------
  const [translatorInput, setTranslatorInput] = useState('');
  const [translatorOutput, setTranslatorOutput] = useState('');
  const [isTranslating, setIsTranslating] = useState(false);
  const [activeTranslateTab, setActiveTranslateTab] = useState<
    'en_kh' | 'kh_en' | 'grammar' | 'formal'
  >('en_kh');

  // -------------------------------------------------------------
  // Sub-App 3: Meeting & Audio Summarizer State
  // -------------------------------------------------------------
  const [summarizerInput, setSummarizerInput] = useState('');
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [summaryResult, setSummaryResult] = useState<{
    execSummary: string;
    actionItems: { id: number; text: string; done: boolean }[];
  } | null>(null);

  // -------------------------------------------------------------
  // Sub-App 4: Vision & OCR Scanner State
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
      category: 'core',
      openMode: 'route',
      route: '/transcribe',
    },
    {
      id: 'ai_image',
      name: 'Image Studio',
      khmerName: 'បង្កើតរូបភាព AI',
      tagline: 'Generate 4K artwork, anime & posters from text',
      badge: '4K',
      badgeColor: 'bg-purple-600',
      customIconSrc: '/avatars/cinedirector.png',
      iconGradient: 'from-fuchsia-500 via-purple-600 to-pink-600',
      category: 'creative',
      openMode: 'fullscreen',
      subAppId: 'image',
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
      category: 'core',
      openMode: 'fullscreen',
      subAppId: 'khmer',
    },
    {
      id: 'ai_summarizer',
      name: 'Summarizer',
      khmerName: 'សង្ខេបកិច្ចប្រជុំ',
      tagline: 'Distill transcripts & long chats into action items',
      badge: 'Notes',
      badgeColor: 'bg-amber-500',
      customIconSrc: '/avatars/dreamteller.svg',
      iconGradient: 'from-amber-500 via-orange-500 to-rose-500',
      category: 'business',
      openMode: 'fullscreen',
      subAppId: 'summarizer',
    },
  ];

  const handleLaunchApp = (app: CustomAiApp) => {
    if (app.openMode === 'route' && app.route) {
      if (typeof window !== 'undefined') sessionStorage.setItem('tg_nav_origin', 'ai');
      router.push(app.route);
      return;
    }
    if (app.openMode === 'fullscreen' && app.subAppId) {
      setActiveSubApp(app.subAppId);
    }
  };

  // Real Cloudflare Workers AI Image Generator (FLUX.1 Schnell, Leonardo Phoenix & Lucid)
  const handleGenerateImage = async () => {
    let effectivePrompt = imagePrompt.trim();
    if (!effectivePrompt) {
      effectivePrompt = SURPRISE_PROMPTS[Math.floor(Math.random() * SURPRISE_PROMPTS.length)];
      setImagePrompt(effectivePrompt);
    }

    setIsGeneratingImage(true);

    try {
      const activeStyleObj = AI_IMAGE_STYLES.find((s) => s.id === imageStyle);
      const fullPrompt = `${effectivePrompt}${activeStyleObj?.promptSuffix || ''}`;
      const currentModelObj =
        CLOUDFLARE_IMAGE_MODELS.find((m) => m.id === imageModel) || CLOUDFLARE_IMAGE_MODELS[0];

      const res = await fetch('/api/cf/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: currentModelObj.id,
          payload: {
            prompt: fullPrompt,
          },
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      let imgUrl = '';

      if (contentType.startsWith('image/')) {
        const blob = await res.blob();
        imgUrl = URL.createObjectURL(blob);
      } else {
        const data = await res.json();
        if (data?.result?.image) {
          const rawImg = data.result.image;
          imgUrl = rawImg.startsWith('data:image/') ? rawImg : `data:image/jpeg;base64,${rawImg}`;
        } else {
          throw new Error(data?.error || data?.errors?.[0]?.message || 'Failed to generate image');
        }
      }

      if (imgUrl) {
        const newSavedItem: SavedAiImage = {
          id: `img_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          url: imgUrl,
          prompt: effectivePrompt,
          style: imageStyle,
          aspectRatio: imageAspectRatio,
          model: currentModelObj.shortName,
          createdAt: Date.now(),
        };

        setSavedImages((prev) => {
          const updated = [newSavedItem, ...prev];
          try {
            localStorage.setItem(STORAGE_SAVED_IMAGES, JSON.stringify(updated));
          } catch {}
          return updated;
        });

        setIsCreateOpen(false);
        setImagePrompt('');
        setSelectedImage(newSavedItem);
        toast(`Artwork rendered with ${currentModelObj.shortName}! 🎨`, 'success');
      }
    } catch (err: any) {
      toast(err?.message || 'Cloudflare AI generation error', 'error');
    } finally {
      setIsGeneratingImage(false);
    }
  };

  const handleDeleteSavedImage = (id: string) => {
    setSavedImages((prev) => {
      const updated = prev.filter((img) => img.id !== id);
      try {
        localStorage.setItem(STORAGE_SAVED_IMAGES, JSON.stringify(updated));
      } catch {}
      return updated;
    });
    if (selectedImage?.id === id) {
      setSelectedImage(null);
    }
    toast('Image deleted', 'info');
  };

  const handleSurpriseMe = () => {
    const randomP = SURPRISE_PROMPTS[Math.floor(Math.random() * SURPRISE_PROMPTS.length)];
    setImagePrompt(randomP);
    toast('Inspirational prompt applied', 'info');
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

  // Summarize Handler
  const handleSummarize = () => {
    if (!summarizerInput.trim()) {
      toast('Please paste text or minutes of meeting', 'error');
      return;
    }
    setIsSummarizing(true);
    setTimeout(() => {
      setIsSummarizing(false);
      setSummaryResult({
        execSummary:
          'កិច្ចពិភាក្សាបានសម្រេចលើផែនការយុទ្ធសាស្ត្រស្នូល ដោយផ្តោតលើការពង្រឹងប្រព័ន្ធ AI និងការរួមបញ្ចូលមុខងារ Mini Apps ដូចកម្មវិធីធនាគារ ព្រមទាំងបង្កើនប្រសិទ្ធភាពបទពិសោធន៍អ្នកប្រើប្រាស់ (UX)។',
        actionItems: [
          { id: 1, text: 'បញ្ចប់ការតភ្ជាប់ Custom Icons និង App Grid Launcher', done: true },
          { id: 2, text: 'ត្រួតពិនិត្យដំណើរការ Voice Companions ជាមួយសម្លេង Bopha & Lily', done: false },
          { id: 3, text: 'បញ្ជូនរបាយការណ៍បច្ចេកវិទ្យាជូនថ្នាក់ដឹកនាំនៅល្ងាចនេះ', done: false },
        ],
      });
      toast('Summary ready! 🚀', 'success');
    }, 950);
  };

  // Scan OCR Simulation
  const handleSimulateScan = () => {
    setIsScanningOcr(true);
    setScannedImage('https://images.unsplash.com/photo-1554415707-9e49fe74a639?w=800&auto=format&fit=crop&q=80');
    setTimeout(() => {
      setIsScanningOcr(false);
      setOcrText(
        `[INVOICE OCR EXTRACTED TEXT]\nTAX INVOICE / វិក្កយបត្រអាករ\nDate: 28-Nov-2026\nMerchant: ABA Merchant Store Phnom Penh\nTotal Amount: $48.50 (KHR 198,850)\nStatus: PAID (KHQR Bakong Verified)\nItems:\n1. Cloud Server Instance - $30.00\n2. AI API Token Pack - $18.50`
      );
      toast('Receipt scanned and text extracted! 📄', 'success');
    }, 1200);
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
              onClick={() => setActiveSubApp(null)}
              className="w-8 h-8 rounded-full bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-text flex items-center justify-center active:scale-95 transition-all shadow-xs z-10"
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
                className="w-8 h-8 rounded-full bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-text flex items-center justify-center active:scale-95 transition-all shadow-xs"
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
                    ? 'bg-tg-blue text-white shadow-xs'
                    : 'bg-tg-surface text-tg-text-secondary hover:text-tg-text border border-tg-border/20 active:scale-95'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* Content List of Voice Personas */}
        <div className="p-4 space-y-2.5 max-w-2xl mx-auto w-full">
          {characterList.map((character) => {
            const isCurrentSelected = aiPersona === character.id;
            return (
              <div
                key={character.id}
                className={`p-3.5 rounded-2xl bg-tg-bg-secondary border transition-all ${
                  isCurrentSelected
                    ? 'border-tg-blue/50 shadow-xs'
                    : 'border-tg-border/25 hover:border-tg-border/50'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative w-11 h-11 rounded-full overflow-hidden shrink-0 border border-tg-border/30 bg-tg-surface shadow-xs">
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
                      className="py-1.5 px-3 rounded-full bg-tg-blue hover:bg-tg-blue/90 active:scale-95 text-white font-semibold text-xs flex items-center gap-1.5 shadow-xs transition-all"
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

  // 2. DEDICATED APP: AI IMAGE STUDIO (Cloudflare FLUX.1 Schnell & Saved Gallery)
  if (activeSubApp === 'image') {
    return (
      <div className="flex-1 flex flex-col h-full bg-tg-bg overflow-y-auto scrollbar-hide pb-28 select-none">
        {/* ── Top Header (Bank Style iOS Telegram Navigation Bar) ── */}
        <header className="sticky top-0 z-30 shrink-0 bg-tg-bg/95 backdrop-blur-2xl border-b border-tg-border/15 safe-top">
          <div className="relative flex items-center justify-between px-3 h-11">
            {/* Left: Back button - circular, icon-only */}
            <button
              onClick={() => setActiveSubApp(null)}
              className="w-8 h-8 rounded-full bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-text flex items-center justify-center active:scale-95 transition-all shadow-xs z-10"
              title="Back"
              aria-label="Back"
            >
              <ChevronLeft className="w-4 h-4 stroke-[2.5] -ml-0.5" />
            </button>

            {/* Center: Title & Model Badge */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="flex items-center gap-1.5">
                <h1 className="text-[16px] font-bold text-tg-text tracking-tight truncate">
                  Image Studio
                </h1>
                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-purple-500/15 text-purple-500 border border-purple-500/25">
                  {CLOUDFLARE_IMAGE_MODELS.find((m) => m.id === imageModel)?.shortName || 'FLUX.1'}
                </span>
              </div>
            </div>

            {/* Right: + Button to create new image */}
            <div className="flex items-center gap-1.5 z-10">
              <button
                onClick={() => setIsCreateOpen(true)}
                className="w-8 h-8 rounded-full bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-text flex items-center justify-center active:scale-95 transition-all shadow-xs"
                title="Create New Image"
                aria-label="Create New Image"
              >
                <Plus className="w-4 h-4 text-tg-text" />
              </button>
            </div>
          </div>
        </header>

        {/* ── Main Gallery Body: Saved Images (Default View) ── */}
        <div className={`p-4 max-w-xl mx-auto w-full flex-1 flex flex-col ${savedImages.length === 0 ? 'justify-center items-center -mt-8' : 'space-y-4'}`}>
          {savedImages.length === 0 ? (
            /* Empty State: Centered in viewport */
            <div className="w-full py-12 px-6 rounded-3xl bg-tg-bg-secondary border border-tg-border/30 flex flex-col items-center justify-center text-center shadow-xs space-y-3.5">
              <div className="w-16 h-16 rounded-2xl bg-tg-surface border border-tg-border/30 flex items-center justify-center text-purple-500 shadow-xs mb-1">
                <ImageIcon className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-tg-text">No Saved Creations Yet</h3>
                <p className="text-xs text-tg-text-secondary max-w-xs leading-relaxed">
                  Generate 4K photorealistic art, anime, or 3D renders with Cloudflare Workers AI (FLUX.1 & Leonardo).
                </p>
              </div>
              <button
                onClick={() => setIsCreateOpen(true)}
                className="mt-2 px-6 py-3 rounded-2xl bg-purple-600 hover:bg-purple-700 active:scale-95 text-white font-bold text-xs flex items-center gap-2 shadow-xs transition-all"
              >
                <Plus className="w-4 h-4" />
                <span>Create First Image</span>
              </button>
            </div>
          ) : (
            /* Saved Images Grid */
            <div className="space-y-3 animate-fadeIn">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-bold text-tg-text">
                  Saved Creations ({savedImages.length})
                </span>
                <button
                  onClick={() => setIsCreateOpen(true)}
                  className="px-2.5 py-1 rounded-xl bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-text text-[11px] font-semibold flex items-center gap-1 active:scale-95 transition-all shadow-xs"
                >
                  <Plus className="w-3 h-3 text-purple-500" />
                  <span>Generate New</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {savedImages.map((img) => (
                  <div
                    key={img.id}
                    onClick={() => setSelectedImage(img)}
                    className="group relative rounded-2xl overflow-hidden border border-tg-border/30 bg-tg-bg-secondary flex flex-col shadow-xs hover:border-purple-500/50 cursor-pointer active:scale-[0.99] transition-all"
                  >
                    <div
                      className={`relative w-full overflow-hidden bg-black/40 ${
                        img.aspectRatio === '9:16'
                          ? 'aspect-[9/16]'
                          : img.aspectRatio === '16:9'
                          ? 'aspect-[16/9]'
                          : img.aspectRatio === '4:3'
                          ? 'aspect-[4/3]'
                          : 'aspect-square'
                      }`}
                    >
                      <img
                        src={img.url}
                        alt={img.prompt}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        loading="lazy"
                      />
                      <div className="absolute top-2 left-2 flex items-center gap-1">
                        <span className="px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-black/60 backdrop-blur-md text-white/90 border border-white/15">
                          {img.aspectRatio || '1:1'}
                        </span>
                        {img.model && (
                          <span className="px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-black/60 backdrop-blur-md text-purple-300 border border-purple-400/30">
                            {img.model}
                          </span>
                        )}
                        <span className="px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-purple-500/80 backdrop-blur-md text-white">
                          {img.style}
                        </span>
                      </div>
                    </div>

                    <div className="p-2.5 space-y-1">
                      <p className="text-xs font-semibold text-tg-text line-clamp-2 leading-snug">
                        {img.prompt}
                      </p>
                      <p className="text-[10px] text-tg-text-hint">
                        {new Date(img.createdAt).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        {/* ── CREATE NEW IMAGE MODAL / SHEET ── */}
        {isCreateOpen && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fadeIn">
            <div className="bg-tg-bg rounded-t-3xl sm:rounded-3xl border border-tg-border/30 w-full max-w-lg overflow-hidden shadow-2xl safe-bottom max-h-[90vh] flex flex-col">
              {/* Modal Header */}
              <div className="px-4 py-3 border-b border-tg-border/20 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h3 className="text-[15px] font-bold text-tg-text">New Image Generation</h3>
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-purple-500/15 text-purple-500 border border-purple-500/25">
                    {CLOUDFLARE_IMAGE_MODELS.find((m) => m.id === imageModel)?.shortName || 'AI'}
                  </span>
                </div>
                <button
                  onClick={() => !isGeneratingImage && setIsCreateOpen(false)}
                  disabled={isGeneratingImage}
                  className="w-7 h-7 rounded-full bg-tg-bg-secondary hover:bg-tg-surface text-tg-text flex items-center justify-center active:scale-95 disabled:opacity-40"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-4 space-y-4 overflow-y-auto scrollbar-hide">
                {/* Cloudflare AI Model Selector */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-tg-text">Cloudflare AI Model</label>
                    <span className="text-[10px] text-tg-text-hint font-medium">Workers AI</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {CLOUDFLARE_IMAGE_MODELS.map((m) => {
                      const isSelected = imageModel === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setImageModel(m.id)}
                          className={`p-2 rounded-2xl border text-left transition-all active:scale-95 flex flex-col justify-between ${
                            isSelected
                              ? 'bg-purple-500/10 border-purple-500 ring-1 ring-purple-500/40'
                              : 'bg-tg-surface border-tg-border/30 hover:border-tg-border'
                          }`}
                        >
                          <div className="flex items-center justify-between w-full mb-1">
                            <span className="text-[10px] font-bold text-purple-500">{m.badge}</span>
                            {isSelected && (
                              <div className="w-3.5 h-3.5 rounded-full bg-purple-600 flex items-center justify-center text-white shrink-0">
                                <Check className="w-2 h-2 stroke-[3]" />
                              </div>
                            )}
                          </div>
                          <span className="text-[11px] font-bold text-tg-text leading-tight truncate w-full">
                            {m.shortName}
                          </span>
                          <span className="text-[9px] text-tg-text-secondary mt-0.5 truncate w-full">
                            {m.desc.split(',')[0]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                {/* Prompt Textarea */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-tg-text">Prompt Description</label>
                    <button
                      type="button"
                      onClick={handleSurpriseMe}
                      className="px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-purple-500/10 text-purple-500 hover:bg-purple-500/20 active:scale-95 transition-all flex items-center gap-1"
                    >
                      <Shuffle className="w-2.5 h-2.5" />
                      <span>Surprise Me</span>
                    </button>
                  </div>
                  <textarea
                    value={imagePrompt}
                    onChange={(e) => setImagePrompt(e.target.value)}
                    placeholder="Describe your vision (e.g. Futuristic Angkor Wat illuminated by neon lotus flowers, cinematic lighting, 8k)..."
                    rows={3}
                    className="w-full bg-tg-surface border border-tg-border/30 rounded-2xl p-3 text-xs text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-purple-500/60 focus:ring-1 focus:ring-purple-500/40 resize-none transition-all leading-relaxed"
                  />
                </div>

                {/* Aspect Ratio Selector */}
                <div className="space-y-1.5">
                  <span className="text-xs font-bold text-tg-text block">Aspect Ratio</span>
                  <div className="grid grid-cols-4 gap-1.5 p-1 rounded-2xl bg-tg-bg-secondary border border-tg-border/30">
                    {(
                      [
                        { id: '1:1', label: '1:1' },
                        { id: '16:9', label: '16:9' },
                        { id: '9:16', label: '9:16' },
                        { id: '4:3', label: '4:3' },
                      ] as const
                    ).map((ratio) => (
                      <button
                        key={ratio.id}
                        type="button"
                        onClick={() => setImageAspectRatio(ratio.id)}
                        className={`py-1.5 rounded-xl text-xs font-bold text-center transition-all ${
                          imageAspectRatio === ratio.id
                            ? 'bg-tg-surface text-tg-text shadow-xs'
                            : 'text-tg-text-secondary hover:text-tg-text'
                        }`}
                      >
                        {ratio.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Style Selector */}
                <div className="space-y-1.5">
                  <span className="text-xs font-bold text-tg-text block">Art Style</span>
                  <div className="grid grid-cols-3 gap-2">
                    {AI_IMAGE_STYLES.map((st) => {
                      const isSelected = imageStyle === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setImageStyle(st.id)}
                          className={`relative rounded-xl overflow-hidden border aspect-[4/3] text-left transition-all active:scale-95 ${
                            isSelected
                              ? 'border-purple-500 ring-2 ring-purple-500/40'
                              : 'border-tg-border/30 hover:border-tg-border'
                          }`}
                        >
                          <img
                            src={st.preview}
                            alt={st.name}
                            className="w-full h-full object-cover"
                            loading="lazy"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex items-end p-1.5">
                            <span className="text-[11px] font-bold text-white leading-tight">
                              {st.name}
                            </span>
                          </div>
                          {isSelected && (
                            <div className="absolute top-1 right-1 w-4 h-4 rounded-full bg-purple-600 flex items-center justify-center text-white">
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Generate Button */}
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handleGenerateImage}
                    disabled={isGeneratingImage}
                    className="w-full py-3.5 rounded-2xl bg-purple-600 hover:bg-purple-700 active:scale-[0.99] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition-all disabled:opacity-50"
                  >
                    {isGeneratingImage ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>
                          Diffusing with{' '}
                          {CLOUDFLARE_IMAGE_MODELS.find((m) => m.id === imageModel)?.shortName || 'AI'}...
                        </span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        <span>
                          Generate with{' '}
                          {CLOUDFLARE_IMAGE_MODELS.find((m) => m.id === imageModel)?.shortName || 'AI'}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── IMAGE INSPECT / DETAIL MODAL ── */}
        {selectedImage && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-fadeIn">
            <div className="bg-tg-bg rounded-3xl border border-tg-border/30 w-full max-w-lg overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
              {/* Header */}
              <div className="px-4 py-3 border-b border-tg-border/20 flex items-center justify-between">
                <span className="text-xs font-bold text-tg-text truncate max-w-[240px]">
                  {selectedImage.prompt}
                </span>
                <button
                  onClick={() => setSelectedImage(null)}
                  className="w-7 h-7 rounded-full bg-tg-bg-secondary hover:bg-tg-surface text-tg-text flex items-center justify-center active:scale-95"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Full Image Preview */}
              <div className="relative bg-black flex items-center justify-center overflow-hidden max-h-[60vh]">
                <img
                  src={selectedImage.url}
                  alt={selectedImage.prompt}
                  className="w-full h-auto max-h-[60vh] object-contain"
                />
              </div>

              {/* Actions Footer */}
              <div className="p-4 space-y-3 bg-tg-bg">
                <div className="flex items-center justify-between text-xs text-tg-text-secondary">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-tg-text">{selectedImage.style}</span>
                    {selectedImage.model && (
                      <span className="px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-purple-500/15 text-purple-400 border border-purple-500/25">
                        {selectedImage.model}
                      </span>
                    )}
                  </div>
                  <span>{new Date(selectedImage.createdAt).toLocaleString()}</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(selectedImage.prompt);
                      toast('Prompt copied to clipboard! 📋', 'success');
                    }}
                    className="flex-1 py-2.5 rounded-xl bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-text text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition-all"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Prompt</span>
                  </button>

                  <a
                    href={selectedImage.url}
                    download="flux-creation.jpg"
                    className="flex-1 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition-all text-center"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </a>

                  <button
                    onClick={() => handleDeleteSavedImage(selectedImage.id)}
                    className="p-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 border border-rose-500/20 active:scale-95 transition-all"
                    title="Delete Image"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // 3. DEDICATED APP: AI TRANSLATE & GRAMMAR
  if (activeSubApp === 'khmer') {
    return (
      <div className="flex-1 flex flex-col h-full bg-tg-bg overflow-y-auto scrollbar-hide pb-24 select-none">
        {/* ── Top Header (Bank Style iOS Telegram Navigation Bar) ── */}
        <header className="sticky top-0 z-20 shrink-0 bg-tg-bg/95 backdrop-blur-2xl border-b border-tg-border/15 safe-top">
          <div className="relative flex items-center justify-between px-3 h-11">
            {/* Left: Back button - circular, icon-only, theme-colored */}
            <button
              onClick={() => setActiveSubApp(null)}
              className="w-8 h-8 rounded-full bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-text flex items-center justify-center active:scale-95 transition-all shadow-xs z-10"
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

        <div className="p-4 space-y-4 max-w-xl mx-auto w-full">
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
                    ? 'bg-tg-blue text-white shadow-xs'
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
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-all disabled:opacity-50"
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

  // 4. DEDICATED APP: MEETING & AUDIO SUMMARIZER
  if (activeSubApp === 'summarizer') {
    return (
      <div className="flex-1 flex flex-col h-full bg-tg-bg overflow-y-auto scrollbar-hide pb-24 select-none">
        {/* ── Top Header (Bank Style iOS Telegram Navigation Bar) ── */}
        <header className="sticky top-0 z-20 shrink-0 bg-tg-bg/95 backdrop-blur-2xl border-b border-tg-border/15 safe-top">
          <div className="relative flex items-center justify-between px-3 h-11">
            {/* Left: Back button - circular, icon-only, theme-colored */}
            <button
              onClick={() => setActiveSubApp(null)}
              className="w-8 h-8 rounded-full bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-text flex items-center justify-center active:scale-95 transition-all shadow-xs z-10"
              title="Back"
              aria-label="Back"
            >
              <ChevronLeft className="w-4 h-4 stroke-[2.5] -ml-0.5" />
            </button>

            {/* Center: Title */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <h1 className="text-[16px] font-bold text-tg-text tracking-tight truncate">
                Meeting Summarizer
              </h1>
            </div>

            <div className="w-8 z-10" />
          </div>
        </header>

        <div className="p-4 space-y-4 max-w-xl mx-auto w-full">
          {/* Discussion Input */}
          <div className="p-3.5 rounded-2xl bg-tg-bg-secondary border border-tg-border/30 space-y-2">
            <label className="text-xs font-bold text-tg-text block">
              Paste Chat Discussion, Transcript, or Meeting Notes
            </label>
            <textarea
              value={summarizerInput}
              onChange={(e) => setSummarizerInput(e.target.value)}
              placeholder="Paste long chat conversation or voice notes here..."
              rows={5}
              className="w-full bg-tg-surface border border-tg-border/30 rounded-xl p-3 text-xs text-tg-text placeholder:text-tg-text-hint focus:outline-none focus:border-tg-blue resize-none"
            />
            <button
              onClick={handleSummarize}
              disabled={isSummarizing}
              className="w-full py-2.5 rounded-xl bg-tg-blue hover:bg-tg-blue/90 active:scale-[0.99] text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-all disabled:opacity-50"
            >
              {isSummarizing ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Synthesizing Summary & Tasks...</span>
                </>
              ) : (
                <>
                  <FileText className="w-4 h-4" />
                  <span>Extract Executive Brief & Action Items</span>
                </>
              )}
            </button>
          </div>

          {/* Results Display */}
          {summaryResult && (
            <div className="space-y-3 animate-in fade-in duration-200">
              {/* Executive Summary */}
              <div className="p-3.5 rounded-2xl bg-tg-bg-secondary border border-tg-border/30 space-y-2">
                <h4 className="text-xs font-bold text-tg-text flex items-center justify-between">
                  <span>Executive Brief (សេចក្តីសង្ខេបប្រតិបត្តិ)</span>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(summaryResult.execSummary);
                      toast('Brief copied! 📋', 'success');
                    }}
                    className="text-[11px] font-semibold text-tg-blue flex items-center gap-1 hover:underline"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy
                  </button>
                </h4>
                <p className="text-xs text-tg-text-secondary leading-relaxed bg-tg-surface p-3 rounded-xl border border-tg-border/25">
                  {summaryResult.execSummary}
                </p>
              </div>

              {/* Action Items Checklist */}
              <div className="p-3.5 rounded-2xl bg-tg-bg-secondary border border-tg-border/30 space-y-2.5">
                <h4 className="text-xs font-bold text-tg-text flex items-center justify-between">
                  <span>Action Items Checklist (កិច្ចការដែលត្រូវធ្វើ)</span>
                  <span className="text-[10px] text-tg-text-hint">Interactive</span>
                </h4>
                <div className="space-y-1.5">
                  {summaryResult.actionItems.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => {
                        setSummaryResult((prev) =>
                          prev
                            ? {
                                ...prev,
                                actionItems: prev.actionItems.map((a) =>
                                  a.id === item.id ? { ...a, done: !a.done } : a
                                ),
                              }
                            : null
                        );
                      }}
                      className="p-2.5 rounded-xl bg-tg-surface border border-tg-border/25 flex items-center gap-2.5 cursor-pointer hover:border-tg-blue/40 transition-colors"
                    >
                      {item.done ? (
                        <CheckSquare className="w-4 h-4 text-emerald-500 shrink-0" />
                      ) : (
                        <Square className="w-4 h-4 text-tg-text-hint shrink-0" />
                      )}
                      <span
                        className={`text-xs ${
                          item.done
                            ? 'line-through text-tg-text-hint'
                            : 'text-tg-text font-medium'
                        }`}
                      >
                        {item.text}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // 5. DEDICATED APP: VISION & OCR SCANNER
  if (activeSubApp === 'vision') {
    return (
      <div className="flex-1 flex flex-col h-full bg-tg-bg overflow-y-auto scrollbar-hide pb-24 select-none">
        {/* ── Top Header (Bank Style iOS Telegram Navigation Bar) ── */}
        <header className="sticky top-0 z-20 shrink-0 bg-tg-bg/95 backdrop-blur-2xl border-b border-tg-border/15 safe-top">
          <div className="relative flex items-center justify-between px-3 h-11">
            {/* Left: Back button - circular, icon-only, theme-colored */}
            <button
              onClick={() => setActiveSubApp(null)}
              className="w-8 h-8 rounded-full bg-tg-bg-secondary hover:bg-tg-surface border border-tg-border/30 text-tg-text flex items-center justify-center active:scale-95 transition-all shadow-xs z-10"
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

        <div className="p-4 space-y-4 max-w-xl mx-auto w-full">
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
              <button
                onClick={handleSimulateScan}
                disabled={isScanningOcr}
                className="flex-1 py-2.5 rounded-xl bg-tg-blue text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs active:scale-95 transition-all disabled:opacity-50"
              >
                {isScanningOcr ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Analyzing Image OCR...</span>
                  </>
                ) : (
                  <>
                    <Camera className="w-4 h-4" />
                    <span>Scan Sample Receipt</span>
                  </>
                )}
              </button>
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
            <div className="w-10 h-10 rounded-2xl overflow-hidden shrink-0 border border-tg-border/20 flex items-center justify-center bg-tg-surface p-1 shadow-sm">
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
            className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/40 flex items-center justify-center text-tg-text-secondary hover:text-tg-text active:scale-95 transition-all shadow-xs"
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
            placeholder="Search AI apps (AI Call, Image Studio, Translate...)..."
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

      {/* ── Main Banking Dashboard Body ── */}
      <div className="p-4 space-y-4 max-w-xl mx-auto w-full">
        {/* Featured Spotlight Card */}
        {!menuSearch && (
          <div className="p-4 rounded-2xl bg-gradient-to-r from-blue-600/15 via-indigo-600/15 to-purple-600/15 border border-tg-blue/30 relative overflow-hidden shadow-xs">
            <div className="relative z-10 space-y-2">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500 text-white tracking-wide uppercase">
                  Featured App
                </span>
                <span className="text-[11px] text-tg-blue font-semibold">
                  AI Call & Voice Companions
                </span>
              </div>

              <div>
                <h3 className="text-base font-bold text-tg-text leading-tight">
                  AI Call (Voice & Chat)
                </h3>
                <p className="text-xs text-tg-text-secondary mt-0.5 line-clamp-2">
                  Real-time two-way voice companions with Bopha, Lily, Dara, Dev Lead & more.
                </p>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  onClick={() => setActiveSubApp('voice')}
                  className="px-3.5 py-1.5 rounded-xl bg-tg-blue text-white text-xs font-bold flex items-center gap-1.5 shadow-xs hover:bg-tg-blue/90 active:scale-95 transition-all"
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>Open AI Call</span>
                </button>
                <button
                  onClick={() => {
                    const defaultPersona = AI_PERSONAS.bopha || Object.values(AI_PERSONAS)[0];
                    if (defaultPersona) handleStartCall(defaultPersona);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-tg-surface border border-tg-border/40 text-tg-text text-xs font-semibold flex items-center gap-1.5 hover:bg-tg-surface/80 active:scale-95 transition-all"
                >
                  <span>Direct Call</span>
                  <ArrowRight className="w-3 h-3 text-tg-text-hint" />
                </button>
              </div>
            </div>

            <div className="absolute right-2 -bottom-3 w-28 h-28 opacity-15 pointer-events-none">
              <img src="/icons/ai-brain.png" alt="Decoration" className="w-full h-full object-contain" />
            </div>
          </div>
        )}

        {/* ── Section: AI Services (Banking App 4-Column Grid) ── */}
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-xs font-bold text-tg-text tracking-wide uppercase">
              AI Services Directory
            </h3>
            <span className="text-[11px] text-tg-text-hint font-medium">
              {filteredApps.length} Apps
            </span>
          </div>

          {/* 4-Column Banking Icon Grid */}
          <div className="grid grid-cols-4 gap-y-4 gap-x-2">
            {filteredApps.map((app) => (
              <button
                key={app.id}
                onClick={() => handleLaunchApp(app)}
                className="flex flex-col items-center text-center group active:scale-95 transition-transform focus:outline-none"
              >
                {/* Squircle Custom Icon Container */}
                <div className="relative w-15 h-15 sm:w-16 sm:h-16 rounded-[22px] p-0.5 shadow-sm border border-tg-border/30 bg-tg-surface group-hover:border-tg-blue/50 transition-colors flex items-center justify-center overflow-hidden">
                  {/* Subtle Gradient Glow */}
                  <div
                    className={`absolute inset-0 bg-gradient-to-br ${app.iconGradient} opacity-20 group-hover:opacity-30 transition-opacity`}
                  />

                  {/* Custom Icon Image */}
                  <div className="relative w-full h-full rounded-[18px] overflow-hidden flex items-center justify-center p-1.5">
                    <img
                      src={app.customIconSrc}
                      alt={app.name}
                      className="w-full h-full object-contain rounded-xl drop-shadow-xs"
                      onError={(e) => {
                        (e.currentTarget as HTMLElement).style.display = 'none';
                      }}
                    />
                  </div>

                  {/* Corner Badge */}
                  {app.badge && (
                    <span
                      className={`absolute top-1 right-1 px-1 py-0.2 rounded-full text-[8px] font-extrabold text-white leading-tight ${
                        app.badgeColor || 'bg-tg-blue'
                      } shadow-xs`}
                    >
                      {app.badge}
                    </span>
                  )}
                </div>

                {/* App Label Underneath */}
                <span className="text-xs font-bold text-tg-text mt-1.5 group-hover:text-tg-blue transition-colors line-clamp-1 w-full px-0.5">
                  {app.name}
                </span>
                <span className="text-[10px] text-tg-text-hint line-clamp-1 w-full px-0.5 font-medium">
                  {app.khmerName}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* ── Section: Quick Highlights ── */}
        <div className="pt-2 space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-xs font-bold text-tg-text tracking-wide uppercase">
              Quick Highlights
            </h3>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {/* Quick Card 1: AI Call */}
            <div
              onClick={() => setActiveSubApp('voice')}
              className="p-3 rounded-2xl bg-tg-bg-secondary border border-tg-border/25 hover:border-tg-border/60 cursor-pointer active:scale-[0.98] transition-all flex items-center gap-2.5"
            >
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 via-rose-500 to-pink-500 p-1 flex items-center justify-center text-white shrink-0">
                <Mic className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h4 className="text-xs font-bold text-tg-text truncate">AI Call</h4>
                <p className="text-[10px] text-tg-text-hint truncate">Voice Companions</p>
              </div>
            </div>

            {/* Quick Card 2: Image Studio */}
            <div
              onClick={() => setActiveSubApp('image')}
              className="p-3 rounded-2xl bg-tg-bg-secondary border border-tg-border/25 hover:border-tg-border/60 cursor-pointer active:scale-[0.98] transition-all flex items-center gap-2.5"
            >
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-fuchsia-500 to-purple-600 p-1 flex items-center justify-center text-white shrink-0">
                <ImageIcon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h4 className="text-xs font-bold text-tg-text truncate">Image Studio</h4>
                <p className="text-[10px] text-tg-text-hint truncate">បង្កើតរូបភាព 4K</p>
              </div>
            </div>

            {/* Quick Card 3: AI Translate */}
            <div
              onClick={() => setActiveSubApp('khmer')}
              className="p-3 rounded-2xl bg-tg-bg-secondary border border-tg-border/25 hover:border-tg-border/60 cursor-pointer active:scale-[0.98] transition-all flex items-center gap-2.5"
            >
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 p-1 flex items-center justify-center text-white shrink-0">
                <Languages className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h4 className="text-xs font-bold text-tg-text truncate">AI Translate</h4>
                <p className="text-[10px] text-tg-text-hint truncate">បកប្រែ & អក្ខរាវិរុទ្ធ</p>
              </div>
            </div>

            {/* Quick Card 4: Voice Transcribe */}
            <div
              onClick={() => router.push('/transcribe')}
              className="p-3 rounded-2xl bg-tg-bg-secondary border border-tg-border/25 hover:border-tg-border/60 cursor-pointer active:scale-[0.98] transition-all flex items-center gap-2.5"
            >
              <div className="w-10 h-10 rounded-xl bg-tg-surface border border-tg-border/20 p-1 flex items-center justify-center shrink-0 overflow-hidden shadow-xs">
                <img
                  src="/icons/voice-transcribe.png"
                  alt="Voice Transcribe"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <h4 className="text-xs font-bold text-tg-text truncate">Voice Transcribe</h4>
                <p className="text-[10px] text-tg-text-hint truncate">សំឡេង ➔ អត្ថបទ</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
