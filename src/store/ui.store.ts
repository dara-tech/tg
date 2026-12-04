import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type AccentId = 'blue' | 'purple' | 'emerald' | 'orange' | 'rose' | 'slate';
export type BgThemeId = 'white' | 'clay' | 'cream' | 'zen' | 'manga' | 'bento' | 'dark' | 'black' | 'sblack';
export type NavStyleId = 'pill' | 'classic' | 'card' | 'minimal';
export type BubbleStyleId = 'modern' | 'squircle' | 'sharp' | 'pill' | 'glass';

export const BUBBLE_STYLES: Record<
  BubbleStyleId,
  { name: string; short: string; desc: string; previewRadius: string }
> = {
  modern:   { name: 'Classic Smooth', short: 'Classic',  desc: 'Rounded with corner tuck (18px)', previewRadius: 'rounded-[16px] rounded-br-[4px]' },
  squircle: { name: 'iOS Squircle',   short: 'Squircle', desc: 'Ultra-smooth curved pebble (24px)', previewRadius: 'rounded-[22px] rounded-br-[6px]' },
  sharp:    { name: 'Minimal Sharp',  short: 'Sharp',    desc: 'Contemporary tech minimal (10px)', previewRadius: 'rounded-[10px] rounded-br-[2px]' },
  pill:     { name: 'Full Capsule',   short: 'Capsule',  desc: 'Pill capsule rounded corners',     previewRadius: 'rounded-full rounded-br-md' },
  glass:    { name: 'Frosted Glass',  short: 'Glass',    desc: 'Translucent frosted glass blur',  previewRadius: 'rounded-[16px] backdrop-blur-md' },
};

export const BUBBLE_COLOR_PRESETS: Array<{ id: string; name: string; gradient: string | null; color: string | null }> = [
  { id: 'theme', name: 'Default', gradient: null, color: null },
  { id: 'ocean', name: 'Ocean', gradient: 'linear-gradient(135deg, #06B6D4 0%, #3B82F6 100%)', color: '#0EA5E9' },
  { id: 'sunset', name: 'Sunset', gradient: 'linear-gradient(135deg, #F97316 0%, #EC4899 100%)', color: '#F43F5E' },
  { id: 'aurora', name: 'Aurora', gradient: 'linear-gradient(135deg, #10B981 0%, #06B6D4 100%)', color: '#10B981' },
  { id: 'violet', name: 'Violet', gradient: 'linear-gradient(135deg, #8B5CF6 0%, #D946EF 100%)', color: '#8B5CF6' },
  { id: 'charcoal', name: 'Charcoal', gradient: '#18181B', color: '#18181B' },
  { id: 'cherry', name: 'Cherry', gradient: 'linear-gradient(135deg, #E11D48 0%, #BE123C 100%)', color: '#E11D48' },
];
export type ChatWallpaperId =
  | 'default'
  | 'telegram-doodle'
  | 'manga-screentone'
  | 'bento-mesh'
  | 'emerald-mist'
  | 'ocean-dusk'
  | 'sunset-linen'
  | 'midnight-aurora'
  | 'custom';

export const CHAT_WALLPAPERS: Record<
  Exclude<ChatWallpaperId, 'custom'>,
  { name: string; gradient?: string; pattern?: boolean }
> = {
  'default':          { name: 'Theme Default' },
  'telegram-doodle':  { name: 'Telegram Classic', gradient: 'linear-gradient(155deg, rgba(16,185,129,0.18) 0%, rgba(14,165,233,0.16) 50%, rgba(139,92,246,0.18) 100%)', pattern: true },
  'manga-screentone': { name: 'Manga Halftone',   gradient: 'radial-gradient(circle at 7px 7px, rgba(0,0,0,0.18) 1.5px, #FFFFFF 1.5px)', pattern: true },
  'bento-mesh':       { name: 'Bento Grid',       gradient: 'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.08) 1px, #09090B 1px)', pattern: true },
  'emerald-mist':     { name: 'Emerald Mist',     gradient: 'linear-gradient(160deg, #064e3b 0%, #0f766e 48%, #022c22 100%)', pattern: true },
  'ocean-dusk':       { name: 'Ocean Dusk',       gradient: 'linear-gradient(160deg, #0f172a 0%, #1e3a8a 52%, #0c4a6e 100%)', pattern: true },
  'sunset-linen':     { name: 'Warm Sunset',      gradient: 'linear-gradient(155deg, #fef3c7 0%, #fed7aa 48%, #fecdd3 100%)', pattern: true },
  'midnight-aurora':  { name: 'Midnight Aurora',  gradient: 'linear-gradient(160deg, #09090b 0%, #312e81 50%, #581c87 100%)', pattern: true },
};
export type KhmerFontId =
  | 'krasar'
  | 'kantumruy-pro'
  | 'hanuman'
  | 'noto-sans-khmer'
  | 'noto-serif-khmer'
  | 'battambang'
  | 'siemreap'
  | 'nokora'
  | 'koh-santepheap'
  | 'kdam-thmor-pro'
  | 'konkhmer-sleokchher'
  | 'suwannaphum'
  | 'content'
  | 'koulen'
  | 'dangrek'
  | 'moul'
  | 'moulpali'
  | 'preahvihear'
  | 'bayon'
  | 'bokor'
  | 'chenla'
  | 'freehand'
  | 'fasthand'
  | 'taprom'
  | 'odor-mean-chey'
  | 'angkor'
  | 'metal';

export interface KhmerFontMeta {
  name: string;
  googleFamily: string;
  query: string;
  category: 'Sans' | 'Serif' | 'Display' | 'Handwriting';
}

export type VoiceModelId = 'edge-piseth' | 'gemini-live' | 'google-translate' | 'native';
export type VoiceAlertPersona = 'slang' | 'assistant' | 'cute' | 'minimal';

export type EnglishFontId =
  | 'google-sans'
  | 'inter'
  | 'system'
  | 'roboto'
  | 'jakarta'
  | 'poppins'
  | 'jetbrains-mono';

export interface EnglishFontMeta {
  name: string;
  category: string;
  stack: string;
  googleQuery?: string;
}

export const ENGLISH_FONTS: Record<EnglishFontId, EnglishFontMeta> = {
  'google-sans': {
    name: 'Google Sans',
    category: 'Default',
    stack: '"Google Sans", "Google Sans Text", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto',
  },
  inter: {
    name: 'Inter',
    category: 'Modern UI',
    stack: '"Inter", -apple-system, BlinkMacSystemFont, sans-serif',
    googleQuery: 'Inter:wght@400;500;600;700',
  },
  system: {
    name: 'SF Pro / System',
    category: 'Native',
    stack: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto',
  },
  roboto: {
    name: 'Roboto',
    category: 'Clean',
    stack: '"Roboto", -apple-system, BlinkMacSystemFont, sans-serif',
    googleQuery: 'Roboto:wght@400;500;700',
  },
  jakarta: {
    name: 'Plus Jakarta Sans',
    category: 'Rounded',
    stack: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif',
    googleQuery: 'Plus+Jakarta+Sans:wght@400;500;600;700',
  },
  poppins: {
    name: 'Poppins',
    category: 'Geometric',
    stack: '"Poppins", -apple-system, BlinkMacSystemFont, sans-serif',
    googleQuery: 'Poppins:wght@400;500;600;700',
  },
  'jetbrains-mono': {
    name: 'JetBrains Mono',
    category: 'Monospace',
    stack: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
    googleQuery: 'JetBrains+Mono:wght@400;500;600;700',
  },
};

export const KHMER_FONTS: Record<KhmerFontId, KhmerFontMeta> = {
  'krasar':              { name: 'Krasar (EPR Custom)', googleFamily: 'Krasar',              query: 'Kantumruy+Pro:wght@400;700',       category: 'Sans' },
  'kantumruy-pro':       { name: 'Kantumruy Pro',       googleFamily: 'Kantumruy Pro',       query: 'Kantumruy+Pro:wght@400;700',       category: 'Sans' },
  'hanuman':             { name: 'Hanuman',             googleFamily: 'Hanuman',             query: 'Hanuman:wght@400;700',             category: 'Serif' },
  'noto-sans-khmer':     { name: 'Noto Sans Khmer',     googleFamily: 'Noto Sans Khmer',     query: 'Noto+Sans+Khmer:wght@400;700',     category: 'Sans' },
  'noto-serif-khmer':    { name: 'Noto Serif Khmer',    googleFamily: 'Noto Serif Khmer',    query: 'Noto+Serif+Khmer:wght@400;700',    category: 'Serif' },
  'battambang':          { name: 'Battambang',          googleFamily: 'Battambang',          query: 'Battambang:wght@400;700',          category: 'Sans' },
  'siemreap':            { name: 'Siemreap',            googleFamily: 'Siemreap',            query: 'Siemreap',                         category: 'Sans' },
  'nokora':              { name: 'Nokora',              googleFamily: 'Nokora',              query: 'Nokora:wght@400;700',              category: 'Sans' },
  'koh-santepheap':      { name: 'Koh Santepheap',      googleFamily: 'Koh Santepheap',      query: 'Koh+Santepheap:wght@400;700',      category: 'Serif' },
  'kdam-thmor-pro':      { name: 'Kdam Thmor Pro',      googleFamily: 'Kdam Thmor Pro',      query: 'Kdam+Thmor+Pro',                   category: 'Sans' },
  'konkhmer-sleokchher': { name: 'Konkhmer Sleokchher', googleFamily: 'Konkhmer Sleokchher', query: 'Konkhmer+Sleokchher',              category: 'Display' },
  'suwannaphum':         { name: 'Suwannaphum',         googleFamily: 'Suwannaphum',         query: 'Suwannaphum:wght@400;700',         category: 'Serif' },
  'content':             { name: 'Content',             googleFamily: 'Content',             query: 'Content:wght@400;700',             category: 'Sans' },
  'koulen':              { name: 'Koulen',              googleFamily: 'Koulen',              query: 'Koulen',                           category: 'Display' },
  'dangrek':             { name: 'Dangrek',             googleFamily: 'Dangrek',             query: 'Dangrek',                          category: 'Display' },
  'moul':                { name: 'Moul',                googleFamily: 'Moul',                query: 'Moul',                             category: 'Display' },
  'moulpali':            { name: 'Moulpali',            googleFamily: 'Moulpali',            query: 'Moulpali',                         category: 'Display' },
  'preahvihear':         { name: 'Preahvihear',         googleFamily: 'Preahvihear',         query: 'Preahvihear',                      category: 'Serif' },
  'bayon':               { name: 'Bayon',               googleFamily: 'Bayon',               query: 'Bayon',                            category: 'Display' },
  'bokor':               { name: 'Bokor',               googleFamily: 'Bokor',               query: 'Bokor',                            category: 'Display' },
  'chenla':              { name: 'Chenla',              googleFamily: 'Chenla',              query: 'Chenla',                           category: 'Serif' },
  'freehand':            { name: 'Freehand',            googleFamily: 'Freehand',            query: 'Freehand',                         category: 'Handwriting' },
  'fasthand':            { name: 'Fasthand',            googleFamily: 'Fasthand',            query: 'Fasthand',                         category: 'Handwriting' },
  'taprom':              { name: 'Taprom',              googleFamily: 'Taprom',              query: 'Taprom',                           category: 'Display' },
  'odor-mean-chey':      { name: 'Odor Mean Chey',      googleFamily: 'Odor Mean Chey',      query: 'Odor+Mean+Chey',                   category: 'Display' },
  'angkor':              { name: 'Angkor',              googleFamily: 'Angkor',              query: 'Angkor',                           category: 'Display' },
  'metal':               { name: 'Metal',               googleFamily: 'Metal',               query: 'Metal',                            category: 'Display' },
};

export const ALL_KHMER_GOOGLE_FONTS_URL =
  'https://fonts.googleapis.com/css2?' +
  Object.values(KHMER_FONTS).map((f) => `family=${f.query}`).join('&') +
  '&display=swap';

export const NAV_STYLES: Record<NavStyleId, { name: string; short: string; desc: string }> = {
  pill:    { name: 'Floating Pill', short: 'Pill',    desc: 'Rounded capsule' },
  classic: { name: 'Classic Bar',   short: 'Classic', desc: 'Full-width docked' },
  card:    { name: 'Solid Dock',    short: 'Dock',    desc: 'Filled active tab' },
  minimal: { name: 'Minimal',       short: 'Minimal', desc: 'Clean icons & dot' },
};

export const ACCENT_COLORS: Record<AccentId, { name: string; short: string; primary: string; dark: string }> = {
  blue:    { name: 'Royal Blue',      short: 'Blue',   primary: '#2563EB', dark: '#1D4ED8' },
  purple:  { name: 'Electric Purple', short: 'Purple', primary: '#7C3AED', dark: '#6D28D9' },
  emerald: { name: 'Emerald Mint',    short: 'Mint',   primary: '#059669', dark: '#047857' },
  orange:  { name: 'Sunset Orange',   short: 'Orange', primary: '#EA580C', dark: '#C2410C' },
  rose:    { name: 'Neon Rose',       short: 'Rose',   primary: '#E11D48', dark: '#BE123C' },
  slate:   { name: 'Midnight Slate',  short: 'Slate',  primary: '#334155', dark: '#0F172A' },
};

export const BG_THEMES: Record<BgThemeId, { name: string; subtitle: string; short: string; preview: string; isDark: boolean }> = {
  white: { name: 'Pure White',    subtitle: 'Clean & Bright',        short: 'White', preview: '#FFFFFF', isDark: false },
  zen:   { name: 'Zen Porcelain', subtitle: 'Ultra-Clean & Calm',    short: 'Zen',   preview: '#FAF9F6', isDark: false },
  clay:  { name: 'Clay Dim',      subtitle: 'Soft Ceramic',          short: 'Dim',   preview: '#F1F5F9', isDark: false },
  cream: { name: 'Warm Cream',    subtitle: 'Paper & Linen',         short: 'Cream', preview: '#FAF7F2', isDark: false },
  manga: { name: 'Manga UI',      subtitle: 'Ink & Screentone',      short: 'Manga', preview: 'linear-gradient(135deg, #000000 50%, #FFFFFF 50%)', isDark: false },
  bento: { name: 'Bento Grid',    subtitle: 'Modular Frosted Glass', short: 'Bento', preview: 'linear-gradient(135deg, #27272A 0%, #09090B 100%)', isDark: true },
  dark:  { name: 'Dark Slate',    subtitle: 'Modern Charcoal',       short: 'Slate', preview: '#0F172A', isDark: true },
  black: { name: 'OLED Black',    subtitle: 'Pitch Dark',            short: 'Black',  preview: '#000000', isDark: true },
  sblack:{ name: 'sblack',        subtitle: 'X Lights Out Pure Black',short: 'sblack', preview: '#000000', isDark: true },
};

interface UIState {
  theme: BgThemeId;
  accent: AccentId;
  navStyle: NavStyleId;
  bubbleStyle: BubbleStyleId;
  bubbleColor: string | null;
  khmerFont: KhmerFontId;
  englishFont: EnglishFontId;
  chatWallpaper: ChatWallpaperId;
  chatWallpaperImage: string | null;
  chatWallpaperDim: number;
  chatWallpaperBlur: boolean;
  fontSize: number;
  language: string;
  notifySound: boolean;
  notifyVibration: boolean;
  notifyPreview: boolean;
  voiceNotifications: boolean;
  voiceModel: VoiceModelId;
  voiceAlertPersona: VoiceAlertPersona;
  voiceReadContent: boolean;
  lastSeenPrivacy: 'everybody' | 'contacts' | 'nobody';
  autoDownloadPhotos: boolean;
  autoDownloadVideos: boolean;
  sidebarOpen: boolean;
  activeCallId: number | null;
  activeCallName: string;
  isAiCall: boolean;
  aiPersona: string;
  aiApiKey: string;
  geminiKeys: Array<{ id: string; label: string; key: string; enabled: boolean }>;
  activeGeminiKeyId: string | null;
  cfAccountId: string;
  cfApiToken: string;
  setTheme: (t: BgThemeId) => void;
  setAccent: (a: AccentId) => void;
  setNavStyle: (s: NavStyleId) => void;
  setBubbleStyle: (s: BubbleStyleId) => void;
  setBubbleColor: (c: string | null) => void;
  setKhmerFont: (f: KhmerFontId) => void;
  setEnglishFont: (f: EnglishFontId) => void;
  setChatWallpaper: (w: ChatWallpaperId) => void;
  setChatWallpaperImage: (img: string | null) => void;
  setChatWallpaperDim: (dim: number) => void;
  setChatWallpaperBlur: (blur: boolean) => void;
  setFontSize: (s: number) => void;
  setLanguage: (l: string) => void;
  setNotify: (k: 'notifySound' | 'notifyVibration' | 'notifyPreview', v: boolean) => void;
  setVoiceNotifications: (v: boolean) => void;
  setVoiceModel: (m: VoiceModelId) => void;
  setVoiceAlertPersona: (p: VoiceAlertPersona) => void;
  setVoiceReadContent: (enabled: boolean) => void;
  setLastSeenPrivacy: (p: 'everybody' | 'contacts' | 'nobody') => void;
  setAutoDownload: (k: 'autoDownloadPhotos' | 'autoDownloadVideos', v: boolean) => void;
  setSidebarOpen: (v: boolean) => void;
  setActiveCall: (id: number | null, name?: string, isAi?: boolean) => void;
  startAiCall: (persona?: string) => void;
  setAiPersona: (persona: string) => void;
  setAiApiKey: (key: string) => void;
  addGeminiKey: (label: string, key: string) => void;
  removeGeminiKey: (id: string) => void;
  toggleGeminiKey: (id: string) => void;
  setActiveGeminiKey: (id: string) => void;
  rotateGeminiKey: () => string;
  setAiApiKey: (key: string) => void;
  setCfAccountId: (id: string) => void;
  setCfApiToken: (token: string) => void;
}

export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      theme: 'black',
      accent: 'purple',
      navStyle: 'minimal',
      bubbleStyle: 'modern',
      bubbleColor: null,
      khmerFont: 'hanuman',
      englishFont: 'google-sans',
      chatWallpaper: 'default',
      chatWallpaperImage: null,
      chatWallpaperDim: 20,
      chatWallpaperBlur: false,
      fontSize: 14,
      language: 'English',
      notifySound: true,
      notifyVibration: true,
      notifyPreview: true,
      voiceNotifications: true,
      voiceModel: 'edge-piseth',
      voiceAlertPersona: 'slang',
      voiceReadContent: true,
      lastSeenPrivacy: 'everybody',
      autoDownloadPhotos: true,
      autoDownloadVideos: false,
      sidebarOpen: false,
      activeCallId: null,
      activeCallName: '',
      isAiCall: false,
      aiPersona: 'telegram',
      aiApiKey: '',
      geminiKeys: [],
      activeGeminiKeyId: null,
      cfAccountId: typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_CF_ACCOUNT_ID || '' : '',
      cfApiToken: typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_CF_API_TOKEN || '' : '',
      setTheme: (theme) => set({ theme }),
      setAccent: (accent) => set({ accent }),
      setNavStyle: (navStyle) => set({ navStyle }),
      setBubbleStyle: (bubbleStyle) => set({ bubbleStyle }),
      setBubbleColor: (bubbleColor) => set({ bubbleColor }),
      setKhmerFont: (khmerFont) => set({ khmerFont }),
      setEnglishFont: (englishFont) => set({ englishFont }),
      setChatWallpaper: (chatWallpaper) => set({ chatWallpaper }),
      setChatWallpaperImage: (chatWallpaperImage) => set({ chatWallpaperImage }),
      setChatWallpaperDim: (chatWallpaperDim) => set({ chatWallpaperDim }),
      setChatWallpaperBlur: (chatWallpaperBlur) => set({ chatWallpaperBlur }),
      setFontSize: (fontSize) => set({ fontSize }),
      setLanguage: (language) => set({ language }),
      setNotify: (k, v) => set({ [k]: v } as Partial<UIState>),
      setVoiceNotifications: (voiceNotifications) => set({ voiceNotifications }),
      setVoiceModel: (voiceModel) => set({ voiceModel }),
      setVoiceAlertPersona: (voiceAlertPersona) => set({ voiceAlertPersona }),
      setVoiceReadContent: (voiceReadContent) => set({ voiceReadContent }),
      setLastSeenPrivacy: (lastSeenPrivacy) => set({ lastSeenPrivacy }),
      setAutoDownload: (k, v) => set({ [k]: v } as Partial<UIState>),
      setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
      setActiveCall: (activeCallId, activeCallName = '', isAi = false) => set({ activeCallId, activeCallName, isAiCall: isAi }),
      startAiCall: (persona) => set((s) => {
        const pClean = (persona || s.aiPersona || 'telegram').toLowerCase().trim();
        return {
          activeCallId: 999999,
          activeCallName: pClean.toUpperCase(),
          isAiCall: true,
          aiPersona: pClean,
        };
      }),
      setAiPersona: (aiPersona) => set({ aiPersona: (aiPersona || 'telegram').toLowerCase().trim() }),
      setAiApiKey: (aiApiKey) => set({ aiApiKey }),
      addGeminiKey: (label: string, key: string) =>
        set((s) => {
          const cleanKey = key.trim();
          if (!cleanKey) return s;
          const id = `gk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          const next = [...s.geminiKeys, { id, label: label.trim() || `Key ${s.geminiKeys.length + 1}`, key: cleanKey, enabled: true }];
          const activeId = s.activeGeminiKeyId || id;
          const activeKey = next.find((k) => k.id === activeId)?.key || cleanKey;
          return { geminiKeys: next, activeGeminiKeyId: activeId, aiApiKey: activeKey };
        }),
      removeGeminiKey: (id: string) =>
        set((s) => {
          const next = s.geminiKeys.filter((k) => k.id !== id);
          const nextActive = s.activeGeminiKeyId === id ? next.find((k) => k.enabled) || next[0] || null : next.find((k) => k.id === s.activeGeminiKeyId) || null;
          return { geminiKeys: next, activeGeminiKeyId: nextActive?.id ?? null, aiApiKey: nextActive?.key ?? '' };
        }),
      toggleGeminiKey: (id: string) =>
        set((s) => {
          const next = s.geminiKeys.map((k) => (k.id === id ? { ...k, enabled: !k.enabled } : k));
          const currentActive = next.find((k) => k.id === s.activeGeminiKeyId);
          const fallback = next.find((k) => k.enabled) || null;
          const resolved = currentActive?.enabled ? currentActive : fallback;
          return { geminiKeys: next, activeGeminiKeyId: resolved?.id ?? null, aiApiKey: resolved?.key ?? '' };
        }),
      setActiveGeminiKey: (id: string) =>
        set((s) => {
          const target = s.geminiKeys.find((k) => k.id === id);
          if (!target) return s;
          return { activeGeminiKeyId: target.id, aiApiKey: target.key };
        }),
      rotateGeminiKey: () => {
        let rotatedKey = '';
        set((s) => {
          const enabled = s.geminiKeys.filter((k) => k.enabled);
          if (enabled.length <= 1) return s;
          const idx = enabled.findIndex((k) => k.id === s.activeGeminiKeyId);
          const next = enabled[(idx + 1) % enabled.length];
          rotatedKey = next.key;
          return { activeGeminiKeyId: next.id, aiApiKey: next.key };
        });
        return rotatedKey;
      },
      setCfAccountId: (cfAccountId) => set({ cfAccountId: cfAccountId.trim() }),
      setCfApiToken: (cfApiToken) => set({ cfApiToken: cfApiToken.trim() }),
    }),
    {
      name: 'tg-ui',
      version: 2,
      migrate: (persistedState: any, version: number) => {
        if (version < 2 && persistedState) {
          if (persistedState.navStyle === 'pill') {
            persistedState.navStyle = 'minimal';
          }
        }
        return persistedState as UIState;
      },
      partialize: (s) => ({
        theme: s.theme,
        accent: s.accent,
        navStyle: s.navStyle,
        khmerFont: s.khmerFont,
        englishFont: s.englishFont,
        chatWallpaper: s.chatWallpaper,
        chatWallpaperImage: s.chatWallpaperImage,
        chatWallpaperDim: s.chatWallpaperDim,
        chatWallpaperBlur: s.chatWallpaperBlur,
        fontSize: s.fontSize,
        language: s.language,
        notifySound: s.notifySound,
        notifyVibration: s.notifyVibration,
        notifyPreview: s.notifyPreview,
        voiceNotifications: s.voiceNotifications,
        voiceModel: s.voiceModel,
        voiceAlertPersona: s.voiceAlertPersona,
        voiceReadContent: s.voiceReadContent,
        lastSeenPrivacy: s.lastSeenPrivacy,
        autoDownloadPhotos: s.autoDownloadPhotos,
        autoDownloadVideos: s.autoDownloadVideos,
        aiPersona: s.aiPersona,
        aiApiKey: s.aiApiKey,
        geminiKeys: s.geminiKeys,
        activeGeminiKeyId: s.activeGeminiKeyId,
        cfAccountId: s.cfAccountId,
        cfApiToken: s.cfApiToken,
      }),
    }
  )
);
