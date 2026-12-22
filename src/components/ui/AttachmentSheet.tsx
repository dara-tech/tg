'use client';
import { useEffect, useRef, useState } from 'react';
import {
  BarChart2,
  ChevronRight,
  Coffee,
  FileText,
  Image as ImageIcon,
  ImagePlus,
  Layers,
  LocateFixed,
  Lock,
  MapPin,
  Music,
  Navigation,
  Play,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Star,
  Trash2,
  User,
  Utensils,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { toast } from './Toast';
import { fetchRealContacts, isMTProtoConfigured, type RealContactItem } from '@/services/telegram.real';
import { getCartoTileUrl, latLngToTile } from '@/lib/mapTiles';
import {
  deviceMediaAssetToFile,
  getDeviceThumbnails,
  hasNativePhotoLibrary,
  listDeviceMedia,
  openAppSettings,
  type DeviceMediaAsset,
} from '@/services/deviceMedia.service';
import { getPhotoBlob, listPhotos, type PhotoMeta } from '@/features/photography/photoLibrary.service';
import clsx from 'clsx';

interface AttachmentSheetProps {
  open: boolean;
  onClose: () => void;
  onFileSelect: (files: FileList | File[], asDocument?: boolean) => void;
  onSendLocation?: (lat: number, long: number) => void;
  onSendContact?: (contact: RealContactItem) => void;
  onSendPoll?: (question: string, options: string[]) => void;
  canSendPoll?: boolean;
}

type AttachTab = 'gallery' | 'file' | 'location' | 'poll' | 'contact';

const NEARBY_PLACES = [
  {
    name: 'Doors Music & Tapas',
    addr: "No 18' Street 47 & 84",
    lat: 11.5731,
    long: 104.9212,
    gradient: 'linear-gradient(150deg,#F97316,#EA580C)',
    icon: Music,
  },
  {
    name: 'Metro Hassakan (Metro Cafe)',
    addr: '#271, St. 148 and Sisowath Quay',
    lat: 11.5698,
    long: 104.9308,
    gradient: 'linear-gradient(150deg,#FBBF24,#D97706)',
    icon: Coffee,
  },
  {
    name: 'Backyard Cafe',
    addr: '11B Street 246',
    lat: 11.5582,
    long: 104.9265,
    gradient: 'linear-gradient(150deg,#FB923C,#F97316)',
    icon: Coffee,
  },
  {
    name: 'Kravanh Restaurant',
    addr: '#112, Sothearos Blvd',
    lat: 11.5564,
    long: 104.9315,
    gradient: 'linear-gradient(150deg,#F87171,#DC2626)',
    icon: Utensils,
  },
  {
    name: 'Independence Monument',
    addr: 'Norodom Blvd, Phnom Penh',
    lat: 11.5564,
    long: 104.9282,
    gradient: 'linear-gradient(150deg,#FB7185,#E11D48)',
    icon: Star,
  },
];

const FILE_STEPS = [
  {
    title: 'Tap Browse Files',
    body: "Your device's file picker opens on top of the app.",
  },
  {
    title: 'Pick what to share',
    body: 'Only the files you select are handed to the chat — nothing else on your device is read.',
  },
];

function formatDuration(seconds?: number) {
  const total = Math.max(0, Math.round(seconds ?? 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function MediaTile({
  thumb,
  video,
  duration,
  selected,
  order,
  onToggle,
}: {
  thumb?: string;
  video?: boolean;
  duration?: number;
  selected: boolean;
  order: number;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={selected}
      className="relative aspect-square overflow-hidden rounded-[10px] bg-tg-bg transition-transform active:scale-[0.97]"
    >
      {thumb ? (
        <img src={thumb} alt="" draggable={false} loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <span className="grid h-full w-full place-items-center bg-tg-surface/60 text-tg-text-hint">
          <ImageIcon className="h-5 w-5 opacity-60" />
        </span>
      )}
      {video && (
        <>
          <span className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/45 to-transparent" />
          <span className="absolute left-1/2 top-1/2 grid h-9 w-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-white backdrop-blur-sm">
            <Play className="ml-0.5 h-4 w-4 fill-current" />
          </span>
          <span className="absolute bottom-1.5 right-1.5 rounded-full bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular-nums text-white">
            {formatDuration(duration)}
          </span>
        </>
      )}
      {selected && (
        <span className="pointer-events-none absolute inset-0 rounded-[10px] bg-black/20 ring-[3px] ring-inset ring-tg-blue" />
      )}
      <span
        className={clsx(
          'absolute right-1.5 top-1.5 grid h-[22px] w-[22px] place-items-center rounded-full text-[11px] font-bold leading-none tabular-nums transition-all',
          selected ? 'bg-tg-blue text-white' : 'border-[1.5px] border-white/75 bg-black/25'
        )}
      >
        {selected ? order : ''}
      </span>
    </button>
  );
}

function InfoSteps({ steps }: { steps: Array<{ title: string; body: string }> }) {
  return (
    <div className="mt-3 rounded-[22px] bg-tg-bg/55 px-3.5 py-1">
      {steps.map((s, i) => (
        <div key={s.title} className={clsx('flex items-start gap-3 py-[11px]', i > 0 && 'border-t border-tg-border/50')}>
          <span className="attach-accent mt-px grid h-6 w-6 shrink-0 place-items-center rounded-full bg-tg-blue/[0.18] text-[11.5px] font-bold tabular-nums">
            {i + 1}
          </span>
          <div className="min-w-0">
            <p className="text-[13.5px] font-semibold leading-[1.35] tracking-[-0.005em] text-tg-text">{s.title}</p>
            <p className="mt-0.5 text-xs leading-[1.5] text-tg-text-secondary">{s.body}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

export function AttachmentSheet({
  open,
  onClose,
  onFileSelect,
  onSendLocation,
  onSendContact,
  onSendPoll,
  canSendPoll = true,
}: AttachmentSheetProps) {
  const galleryRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const recenterTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const thumbsRef = useRef<Record<string, string>>({});
  const galleryBusyRef = useRef(false);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const [activeTab, setActiveTab] = useState<AttachTab>('gallery');
  const [searchOpen, setSearchOpen] = useState(false);
  const [placeQuery, setPlaceQuery] = useState('');
  const [coords, setCoords] = useState<{ lat: number; long: number; accuracy: number }>({
    lat: 11.5564,
    long: 104.9282,
    accuracy: 5,
  });
  const [mapStyle, setMapStyle] = useState<'night' | 'day'>('night');
  const [recentering, setRecentering] = useState(false);

  const [question, setQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [contacts, setContacts] = useState<RealContactItem[]>([]);
  const [contactQuery, setContactQuery] = useState('');

  const [galleryStatus, setGalleryStatus] = useState<
    'idle' | 'loading' | 'ready' | 'empty' | 'denied' | 'unavailable'
  >('idle');
  const [deviceAssets, setDeviceAssets] = useState<DeviceMediaAsset[]>([]);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [galleryLimited, setGalleryLimited] = useState(false);
  const [galleryHasMore, setGalleryHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selectedMedia, setSelectedMedia] = useState<string[]>([]);
  const [sendingMedia, setSendingMedia] = useState(false);
  const [localPhotos, setLocalPhotos] = useState<PhotoMeta[]>([]);

  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = 'hidden';
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCoords({
            lat: pos.coords.latitude,
            long: pos.coords.longitude,
            accuracy: Math.max(5, Math.round(pos.coords.accuracy || 5)),
          });
        },
        () => {}
      );
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  useEffect(() => {
    if (open && activeTab === 'contact' && isMTProtoConfigured() && contacts.length === 0) {
      fetchRealContacts().then(setContacts).catch(() => {});
    }
  }, [open, activeTab, contacts.length]);

  useEffect(
    () => () => {
      if (recenterTimer.current) clearTimeout(recenterTimer.current);
    },
    []
  );

  const applyThumbs = (incoming: Record<string, string>) => {
    if (!Object.keys(incoming).length) return;
    thumbsRef.current = { ...thumbsRef.current, ...incoming };
    setThumbs(thumbsRef.current);
  };

  const fetchThumbsFor = async (assets: DeviceMediaAsset[]) => {
    const missing = assets.map((a) => a.id).filter((id) => !thumbsRef.current[id]);
    for (let i = 0; i < missing.length; i += 12) {
      try {
        applyThumbs(await getDeviceThumbnails(missing.slice(i, i + 12), 300));
      } catch {
        break;
      }
    }
  };

  const loadDeviceMedia = async (offset: number) => {
    if (offset === 0) {
      if (galleryBusyRef.current) return;
      galleryBusyRef.current = true;
      setGalleryStatus('loading');
    } else {
      setLoadingMore(true);
    }
    try {
      const page = await listDeviceMedia(60, offset);
      if (page.status === 'denied') {
        setDeviceAssets([]);
        setGalleryHasMore(false);
        setGalleryStatus('denied');
        return;
      }
      setGalleryLimited(page.status === 'limited');
      setDeviceAssets((prev) => {
        if (offset === 0) return page.assets;
        const seen = new Set(prev.map((a) => a.id));
        return [...prev, ...page.assets.filter((a) => !seen.has(a.id))];
      });
      setGalleryHasMore(Boolean(page.hasMore));
      setGalleryStatus(offset === 0 && page.assets.length === 0 ? 'empty' : 'ready');
      void fetchThumbsFor(page.assets);
    } catch {
      // Older native builds lack media listing — fall back to the picker + app library surface
      setGalleryStatus('unavailable');
    } finally {
      galleryBusyRef.current = false;
      if (offset > 0) setLoadingMore(false);
    }
  };

  useEffect(() => {
    if (!open || activeTab !== 'gallery') return;
    const useNative = hasNativePhotoLibrary() && galleryStatus !== 'unavailable';
    if (useNative) {
      if (galleryStatus === 'idle') void loadDeviceMedia(0);
      return;
    }
    let alive = true;
    listPhotos()
      .then((photos) => {
        if (alive) setLocalPhotos(photos);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [open, activeTab, galleryStatus]);

  useEffect(() => {
    if (!open || activeTab !== 'gallery' || galleryStatus !== 'ready' || !galleryHasMore) return;
    const el = loadMoreRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !loadingMore) {
          void loadDeviceMedia(deviceAssets.length);
        }
      },
      { rootMargin: '240px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [open, activeTab, galleryStatus, galleryHasMore, loadingMore, deviceAssets.length]);

  const resetAndClose = () => {
    setActiveTab('gallery');
    setSearchOpen(false);
    setPlaceQuery('');
    setQuestion('');
    setPollOptions(['', '']);
    setContactQuery('');
    setSelectedMedia([]);
    setSendingMedia(false);
    setGalleryStatus((s) => (s === 'denied' || s === 'empty' ? 'idle' : s));
    onClose();
  };

  const toggleMedia = (key: string) => {
    setSelectedMedia((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const handleSendSelected = async () => {
    if (!selectedMedia.length || sendingMedia) return;
    setSendingMedia(true);
    try {
      const files: File[] = [];
      const nativeGrid = hasNativePhotoLibrary() && galleryStatus !== 'unavailable';
      if (nativeGrid) {
        for (const id of selectedMedia) {
          const asset = deviceAssets.find((a) => a.id === id);
          if (!asset) continue;
          files.push(await deviceMediaAssetToFile(asset));
        }
      } else {
        for (const key of selectedMedia) {
          if (!key.startsWith('local:')) continue;
          const photoId = key.slice(6);
          const meta = localPhotos.find((p) => p.id === photoId);
          const blob = await getPhotoBlob(photoId);
          if (!meta || !blob) continue;
          const ext = blob.type === 'image/png' ? 'png' : 'jpg';
          files.push(new File([blob], `photo-${meta.createdAt}.${ext}`, { type: blob.type || 'image/jpeg' }));
        }
      }
      if (!files.length) {
        toast('Could not load selected items', 'error');
        setSendingMedia(false);
        return;
      }
      onFileSelect(files, false);
      setSelectedMedia([]);
      setSendingMedia(false);
      resetAndClose();
    } catch {
      toast('Could not load selected items', 'error');
      setSendingMedia(false);
    }
  };

  const handleShareCurrentLocation = () => {
    if (!navigator.geolocation) {
      onSendLocation?.(coords.lat, coords.long);
      resetAndClose();
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onSendLocation?.(pos.coords.latitude, pos.coords.longitude);
        resetAndClose();
      },
      () => {
        onSendLocation?.(coords.lat, coords.long);
        resetAndClose();
      }
    );
  };

  const handleRecenter = () => {
    if (recenterTimer.current) clearTimeout(recenterTimer.current);
    setRecentering(true);
    recenterTimer.current = setTimeout(() => setRecentering(false), 650);
    if (!navigator.geolocation) {
      toast('Geolocation not supported', 'error');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude,
          long: pos.coords.longitude,
          accuracy: Math.max(5, Math.round(pos.coords.accuracy || 5)),
        });
        toast('Location updated', 'success');
      },
      () => toast('Location permission denied', 'error')
    );
  };

  const handleToggleMapStyle = () => {
    const next = mapStyle === 'night' ? 'day' : 'night';
    setMapStyle(next);
    toast(next === 'day' ? 'Day map' : 'Night map', 'info');
  };

  const handleCreatePoll = () => {
    const opts = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (!question.trim() || opts.length < 2) {
      toast('Enter a question and at least 2 options', 'error');
      return;
    }
    onSendPoll?.(question.trim(), opts);
    resetAndClose();
  };

  if (!open) return null;

  const zoom = 15;
  const centerTile = latLngToTile(coords.lat, coords.long, zoom);
  const tileUrl = (dx: number, dy: number) =>
    getCartoTileUrl(centerTile.x + dx, centerTile.y + dy, zoom, mapStyle === 'night' ? 'dark_gray' : 'voyager');

  const filteredPlaces = NEARBY_PLACES.filter(
    (p) =>
      !placeQuery.trim() ||
      p.name.toLowerCase().includes(placeQuery.toLowerCase()) ||
      p.addr.toLowerCase().includes(placeQuery.toLowerCase())
  );

  const filteredContacts = contacts.filter(
    (c) =>
      !contactQuery.trim() ||
      c.name.toLowerCase().includes(contactQuery.toLowerCase()) ||
      (c.username && c.username.toLowerCase().includes(contactQuery.toLowerCase()))
  );

  const nativeGallery = hasNativePhotoLibrary() && galleryStatus !== 'unavailable';

  const TABS: Array<{ id: AttachTab; label: string; Icon: LucideIcon }> = [
    { id: 'gallery',  label: 'Gallery',  Icon: ImageIcon },
    { id: 'file',     label: 'File',     Icon: FileText },
    { id: 'location', label: 'Location', Icon: MapPin },
    ...(canSendPoll ? [{ id: 'poll' as const, label: 'Poll', Icon: BarChart2 }] : []),
    { id: 'contact',  label: 'Contact',  Icon: User },
  ];

  const renderHeader = (label: string, right?: React.ReactNode) => (
    <>
      <div className="mx-auto mt-[9px] h-1 w-9 shrink-0 rounded-full bg-tg-text-secondary/30" />
      <div className="relative flex min-h-[50px] shrink-0 items-center justify-center px-4 pb-1.5 pt-2">
        <button
          type="button"
          onClick={resetAndClose}
          className="absolute left-4 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-tg-surface text-tg-text transition-transform active:scale-95"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>
        <span className="text-[15px] font-semibold tracking-[-0.01em] text-tg-text">{label}</span>
        {right && <div className="absolute right-4 top-1/2 -translate-y-1/2">{right}</div>}
      </div>
    </>
  );

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end items-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/55 backdrop-blur-[2px] animate-fade-in"
        onClick={resetAndClose}
        aria-hidden="true"
      />

      {/* Bottom Sheet */}
      <div className="relative z-10 flex h-[84dvh] max-h-[760px] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] bg-tg-bg-secondary animate-slide-up">
        {/* TAB: LOCATION */}
        {activeTab === 'location' && (
          <div className="flex flex-1 min-h-0 flex-col bg-tg-bg-secondary">
            {/* Edge-to-Edge Map Header */}
            <div
              className={clsx(
                'relative h-[41%] min-h-[210px] w-full shrink-0 overflow-hidden transition-colors duration-300',
                mapStyle === 'night' ? 'bg-[#0A1A13]' : 'bg-[#F3ECDE]'
              )}
            >
              {/* 3x3 Seamless 256x256 Map Tiles centered on exact lat/long */}
              <div
                className={clsx(
                  'absolute inset-0 transition-transform duration-500 ease-out',
                  recentering && 'scale-[1.05]'
                )}
              >
                <div
                  className={clsx(
                    'pointer-events-none absolute left-1/2 top-1/2 grid h-[768px] w-[768px] grid-cols-3 grid-rows-3 select-none transition-[filter] duration-300',
                    mapStyle === 'night' && 'map-emerald-night'
                  )}
                  style={{
                    transform: `translate(${-256 - centerTile.fracX * 256}px, ${-256 - centerTile.fracY * 256}px)`,
                    willChange: 'transform',
                  }}
                >
                  {[-1, 0, 1].map((dy) =>
                    [-1, 0, 1].map((dx) => (
                      <img
                        key={`${mapStyle}_${dx}_${dy}`}
                        src={tileUrl(dx, dy)}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="block h-[256px] w-[256px]"
                      />
                    ))
                  )}
                </div>
              </div>

              {/* Fade map into the sheet body */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] h-16 bg-gradient-to-t from-tg-bg-secondary via-tg-bg-secondary/60 to-transparent" />

              {/* Floating Top Bar: X | Location pill | Search */}
              <div className="absolute inset-x-3.5 top-3.5 z-10 flex items-center justify-between">
                <button
                  onClick={resetAndClose}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-[rgba(8,22,16,0.76)] text-white backdrop-blur-xl transition-transform active:scale-95"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
                <span className="inline-flex h-[34px] items-center rounded-full bg-[rgba(8,22,16,0.76)] px-[17px] text-[13.5px] font-semibold tracking-[-0.005em] text-white backdrop-blur-xl">
                  Location
                </span>
                <button
                  onClick={() => setSearchOpen((v) => !v)}
                  className={clsx(
                    'flex h-9 w-9 items-center justify-center rounded-full backdrop-blur-xl transition-all active:scale-95',
                    searchOpen ? 'chat-go-gradient text-white' : 'bg-[rgba(8,22,16,0.76)] text-white'
                  )}
                  aria-label="Search places"
                >
                  <Search className="w-4 h-4" />
                </button>
              </div>

              {/* Center Location Pin with halo + cone */}
              <div
                className="pointer-events-none absolute left-1/2 top-[47%] z-[4] flex -translate-x-1/2 -translate-y-1/2 flex-col items-center"
                aria-hidden="true"
              >
                <div className="relative grid place-items-center">
                  <div className="attach-pin-halo pin-halo absolute h-[88px] w-[88px] rounded-full" />
                  <div className="chat-go-gradient relative z-[2] grid h-[42px] w-[42px] place-items-center rounded-full text-white">
                    <MapPin className="w-5 h-5" />
                  </div>
                </div>
                <div className="relative z-[2] -mt-[3px] h-[9px] w-[9px] rounded-full bg-tg-blue ring-[3px] ring-black/40" />
                <div className="attach-pin-cone -mt-1.5 h-[26px] w-[46px]" />
              </div>

              {/* Bottom-right floating map controls */}
              <div className="absolute bottom-[26px] right-3 z-10 flex flex-col gap-2">
                <button
                  onClick={handleToggleMapStyle}
                  className={clsx(
                    'attach-accent flex h-9 w-9 items-center justify-center rounded-full backdrop-blur-xl transition-all active:scale-95',
                    mapStyle === 'day'
                      ? 'border border-tg-blue/45 bg-[rgba(8,22,16,0.92)]'
                      : 'bg-[rgba(8,22,16,0.76)]'
                  )}
                  aria-label="Switch map style"
                >
                  <Layers className="w-4 h-4" />
                </button>
                <button
                  onClick={handleRecenter}
                  className="attach-accent flex h-9 w-9 items-center justify-center rounded-full bg-[rgba(8,22,16,0.76)] backdrop-blur-xl transition-transform active:scale-95"
                  aria-label="Recenter GPS"
                >
                  <Navigation className="w-4 h-4 fill-current" />
                </button>
              </div>
            </div>

            {/* Places Body */}
            <div className="relative z-[5] -mt-5 flex-1 min-h-0 overflow-y-auto scrollbar-hide rounded-t-[24px] bg-tg-bg-secondary px-4 pb-2.5 pt-3">
              {searchOpen && (
                <div className="mb-3 flex h-10 items-center gap-2 rounded-full bg-tg-bg/70 px-3.5">
                  <Search className="h-[15px] w-[15px] shrink-0 text-tg-text-hint" />
                  <input
                    autoFocus
                    value={placeQuery}
                    onChange={(e) => setPlaceQuery(e.target.value)}
                    placeholder="Search places"
                    aria-label="Search places"
                    className="min-w-0 flex-1 bg-transparent text-[13.5px] text-tg-text placeholder:text-tg-text-hint focus:outline-none"
                  />
                </div>
              )}

              {/* Send My Current Location */}
              <button
                onClick={handleShareCurrentLocation}
                className="flex w-full items-center gap-[13px] rounded-[22px] border border-tg-blue/20 bg-gradient-to-b from-tg-blue/25 to-tg-blue/10 px-3.5 py-3 text-left transition-transform active:scale-[0.985]"
              >
                <span className="chat-go-gradient grid h-11 w-11 shrink-0 place-items-center rounded-full text-white">
                  <LocateFixed className="w-5 h-5" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-[15px] font-semibold leading-tight tracking-[-0.01em] text-tg-text">
                    Send My Current Location
                  </span>
                  <span className="attach-accent text-xs font-medium opacity-80">
                    Accurate to {coords.accuracy} metres
                  </span>
                </span>
                <span className="attach-accent grid h-7 w-7 shrink-0 place-items-center rounded-full bg-tg-blue/15">
                  <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </button>

              <p className="mb-1.5 mt-3.5 px-1 text-[11px] font-bold uppercase tracking-[0.13em] text-tg-text-hint">
                Or choose a place
              </p>
              <div>
                {filteredPlaces.map((p) => {
                  const IconComp = p.icon;
                  return (
                    <button
                      key={p.name}
                      onClick={() => {
                        onSendLocation?.(p.lat, p.long);
                        resetAndClose();
                      }}
                      className="flex w-full items-center gap-[13px] rounded-2xl p-1.5 text-left transition-colors active:bg-tg-surface/80"
                    >
                      <span
                        className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-white"
                        style={{ background: p.gradient }}
                      >
                        <IconComp className="h-[17px] w-[17px]" />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-px">
                        <span className="truncate text-[15px] font-semibold leading-[1.3] tracking-[-0.01em] text-tg-text">
                          {p.name}
                        </span>
                        <span className="truncate text-xs leading-[1.35] text-tg-text-hint">{p.addr}</span>
                      </span>
                    </button>
                  );
                })}
                {filteredPlaces.length === 0 && (
                  <p className="py-6 pb-2.5 text-center text-[13px] text-tg-text-hint">
                    No places match &ldquo;{placeQuery.trim()}&rdquo;
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB: GALLERY */}
        {activeTab === 'gallery' && (
          <div className="flex flex-1 min-h-0 flex-col bg-tg-bg-secondary">
            {renderHeader(
              'Gallery',
              selectedMedia.length > 0 ? (
                <button
                  type="button"
                  onClick={handleSendSelected}
                  disabled={sendingMedia}
                  className="flex h-9 items-center gap-1.5 rounded-full bg-tg-blue px-3.5 text-[13px] font-semibold tracking-[-0.005em] text-white transition-transform active:scale-95 disabled:opacity-55"
                >
                  {sendingMedia ? (
                    <span>Sending…</span>
                  ) : (
                    <>
                      <span>Send</span>
                      <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-white/25 px-1 text-[11px] font-bold leading-none tabular-nums">
                        {selectedMedia.length}
                      </span>
                    </>
                  )}
                </button>
              ) : undefined
            )}

            {nativeGallery ? (
              galleryStatus === 'idle' || galleryStatus === 'loading' ? (
                <div className="flex-1 min-h-0 overflow-hidden px-3 pb-4 pt-2">
                  <div className="grid grid-cols-3 gap-1">
                    {Array.from({ length: 12 }).map((_, i) => (
                      <div key={i} className="aspect-square animate-pulse rounded-[10px] bg-tg-bg/70" />
                    ))}
                  </div>
                </div>
              ) : galleryStatus === 'denied' ? (
                <div className="flex flex-1 min-h-0 flex-col items-center justify-center px-8 pb-6 text-center">
                  <div className="attach-accent grid h-[58px] w-[58px] place-items-center rounded-[19px] bg-tg-blue/[0.16]">
                    <Lock className="h-[26px] w-[26px]" strokeWidth={1.8} />
                  </div>
                  <p className="mt-3.5 text-[16px] font-bold tracking-[-0.01em] text-tg-text">Photo access is off</p>
                  <p className="mt-1.5 max-w-[264px] text-[13px] leading-[1.5] text-tg-text-secondary">
                    Allow photo access in Settings to browse your gallery here, or pick photos with the system picker.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      void openAppSettings().then((opened) => {
                        if (!opened) toast('Open Settings to allow photo access', 'info');
                      });
                    }}
                    className="mt-4 inline-flex h-[44px] items-center justify-center rounded-full bg-tg-blue px-6 text-[14px] font-semibold text-white transition-transform active:scale-[0.97]"
                  >
                    Open Settings
                  </button>
                  <button
                    type="button"
                    onClick={() => galleryRef.current?.click()}
                    className="attach-accent mt-1.5 inline-flex h-10 items-center justify-center rounded-full px-4 text-[13px] font-semibold active:opacity-70"
                  >
                    Choose from Gallery
                  </button>
                </div>
              ) : galleryStatus === 'empty' ? (
                <div className="flex flex-1 min-h-0 flex-col items-center justify-center px-8 pb-6 text-center">
                  <div className="attach-accent grid h-[58px] w-[58px] place-items-center rounded-[19px] bg-tg-blue/[0.16]">
                    <ImageIcon className="h-[26px] w-[26px]" strokeWidth={1.8} />
                  </div>
                  <p className="mt-3.5 text-[16px] font-bold tracking-[-0.01em] text-tg-text">No photos or videos</p>
                  <p className="mt-1.5 max-w-[250px] text-[13px] leading-[1.5] text-tg-text-secondary">
                    Photos and videos on this device will show up here.
                  </p>
                  <button
                    type="button"
                    onClick={() => galleryRef.current?.click()}
                    className="mt-4 inline-flex h-[44px] items-center justify-center rounded-full bg-tg-blue px-6 text-[14px] font-semibold text-white transition-transform active:scale-[0.97]"
                  >
                    Choose from Gallery
                  </button>
                </div>
              ) : (
                <div className="flex-1 min-h-0 overflow-y-auto scrollbar-hide px-3 pb-4 pt-2">
                  <div className="grid grid-cols-3 gap-1">
                    {deviceAssets.map((asset) => {
                      const order = selectedMedia.indexOf(asset.id) + 1;
                      return (
                        <MediaTile
                          key={asset.id}
                          thumb={thumbs[asset.id]}
                          video={asset.type === 'video'}
                          duration={asset.duration}
                          selected={order > 0}
                          order={order}
                          onToggle={() => toggleMedia(asset.id)}
                        />
                      );
                    })}
                    {galleryLimited && (
                      <button
                        type="button"
                        onClick={() => galleryRef.current?.click()}
                        className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-[10px] bg-tg-bg/70 text-tg-text transition-colors active:bg-tg-surface/70"
                      >
                        <span className="attach-accent grid h-9 w-9 place-items-center rounded-full bg-tg-blue/[0.16]">
                          <ImagePlus className="h-[17px] w-[17px]" />
                        </span>
                        <span className="text-[11px] font-semibold leading-none">Choose more</span>
                      </button>
                    )}
                  </div>
                  {galleryHasMore && (
                    <div ref={loadMoreRef} className="flex h-10 items-center justify-center text-[11.5px] text-tg-text-hint">
                      {loadingMore ? 'Loading…' : ''}
                    </div>
                  )}
                </div>
              )
            ) : (
              <div className="flex-1 min-h-0 overflow-y-auto scrollbar-hide px-3 pb-4 pt-2">
                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    onClick={() => galleryRef.current?.click()}
                    className="flex aspect-square flex-col items-center justify-center gap-2 rounded-[10px] bg-tg-bg/70 text-tg-text transition-colors active:bg-tg-surface/70"
                  >
                    <span className="chat-go-gradient grid h-10 w-10 place-items-center rounded-full text-white">
                      <ImagePlus className="h-[18px] w-[18px]" />
                    </span>
                    <span className="text-[11.5px] font-semibold leading-none">Choose from Gallery</span>
                  </button>
                  {localPhotos.map((photo) => {
                    const key = `local:${photo.id}`;
                    const order = selectedMedia.indexOf(key) + 1;
                    return (
                      <MediaTile
                        key={photo.id}
                        thumb={photo.thumb}
                        selected={order > 0}
                        order={order}
                        onToggle={() => toggleMedia(key)}
                      />
                    );
                  })}
                </div>
                {localPhotos.length === 0 && (
                  <p className="mt-4 px-2 text-center text-[12px] leading-[1.5] text-tg-text-secondary">
                    Tap to choose photos or videos from your device.
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB: FILE */}
        {activeTab === 'file' && (
          <div className="flex flex-1 min-h-0 flex-col bg-tg-bg-secondary">
            {renderHeader('File')}
            <div className="flex-1 min-h-0 overflow-y-auto scrollbar-hide px-4 pb-4 pt-3">
              <div className="flex flex-col items-center rounded-[26px] bg-gradient-to-b from-tg-blue/20 to-tg-blue/5 px-[18px] pb-[18px] pt-[22px] text-center">
                <div className="attach-accent grid h-[58px] w-[58px] place-items-center rounded-[19px] bg-gradient-to-br from-tg-blue/25 to-tg-blue/20">
                  <FileText className="h-[26px] w-[26px]" strokeWidth={1.8} />
                </div>
                <p className="mt-3.5 text-[17px] font-bold tracking-[-0.015em] text-tg-text">Send a Document</p>
                <p className="mt-1.5 max-w-[256px] text-[13px] leading-[1.5] text-tg-text-secondary">
                  Share PDFs, audio files, archives, or any document.
                </p>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="chat-go-gradient mt-4 inline-flex h-[46px] items-center justify-center gap-2 rounded-full px-[22px] text-[14.5px] font-semibold tracking-[-0.005em] text-white transition-transform active:scale-[0.97]"
                >
                  <FileText className="h-[17px] w-[17px]" />
                  <span>Browse Files</span>
                </button>
                <p className="mt-[13px] flex items-center justify-center gap-1.5 text-[11.5px] leading-[1.4] text-tg-text-secondary">
                  <ShieldCheck className="attach-accent h-[13px] w-[13px] shrink-0" />
                  <span>System file picker · only chosen files are shared</span>
                </p>
              </div>
              <InfoSteps steps={FILE_STEPS} />
            </div>
          </div>
        )}

        {/* TAB: POLL */}
        {activeTab === 'poll' && (
          <div className="flex flex-1 min-h-0 flex-col bg-tg-bg-secondary">
            {renderHeader('Create Poll')}
            <div className="flex-1 min-h-0 overflow-y-auto scrollbar-hide px-4 pb-4 pt-3">
              <p className="mb-2 px-1 text-[11px] font-bold uppercase tracking-[0.12em] text-tg-text-hint">Question</p>
              <div className="overflow-hidden rounded-[18px] bg-tg-bg/70">
                <input
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ask a question..."
                  aria-label="Poll question"
                  className="w-full bg-transparent px-4 py-3.5 text-sm text-tg-text placeholder:text-tg-text-hint focus:outline-none"
                />
              </div>

              <p className="mb-2 mt-4 px-1 text-[11px] font-bold uppercase tracking-[0.12em] text-tg-text-hint">
                Answer options
              </p>
              <div className="overflow-hidden rounded-[18px] bg-tg-bg/70">
                {pollOptions.map((opt, idx) => (
                  <div
                    key={idx}
                    className={clsx('flex items-center pl-3 pr-2', idx > 0 && 'border-t border-tg-border/50')}
                  >
                    <span className="attach-accent grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full bg-tg-blue/[0.16] text-[11px] font-bold tabular-nums">
                      {idx + 1}
                    </span>
                    <input
                      value={opt}
                      onChange={(e) => {
                        const next = [...pollOptions];
                        next[idx] = e.target.value;
                        setPollOptions(next);
                      }}
                      placeholder={
                        idx === 0 ? 'Option 1 (e.g. Yes)' : idx === 1 ? 'Option 2 (e.g. No)' : `Option ${idx + 1}`
                      }
                      aria-label={`Option ${idx + 1}`}
                      className="min-w-0 flex-1 bg-transparent px-2.5 py-[13px] text-sm text-tg-text placeholder:text-tg-text-hint focus:outline-none"
                    />
                    {pollOptions.length > 2 && (
                      <button
                        type="button"
                        onClick={() => setPollOptions((prev) => prev.filter((_, i) => i !== idx))}
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-tg-text-hint transition-colors hover:text-rose-400"
                        aria-label="Remove option"
                      >
                        <Trash2 className="h-[15px] w-[15px]" />
                      </button>
                    )}
                  </div>
                ))}
                {pollOptions.length < 6 && (
                  <button
                    type="button"
                    onClick={() => setPollOptions((prev) => [...prev, ''])}
                    className="attach-accent flex w-full items-center gap-2 border-t border-tg-border/50 px-3.5 py-3 text-left text-[13.5px] font-semibold transition-colors active:bg-tg-surface/60"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Add an option</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handleCreatePoll}
                className="chat-go-gradient mt-[18px] inline-flex h-[46px] w-full items-center justify-center gap-2 rounded-full text-[14.5px] font-semibold tracking-[-0.005em] text-white transition-transform active:scale-[0.97]"
              >
                <Send className="h-[17px] w-[17px]" />
                <span>Send Poll</span>
              </button>
            </div>
          </div>
        )}

        {/* TAB: CONTACT */}
        {activeTab === 'contact' && (
          <div className="flex flex-1 min-h-0 flex-col bg-tg-bg-secondary">
            {renderHeader('Share Contact')}
            <div className="mx-4 mb-1.5 mt-1 flex h-10 shrink-0 items-center gap-2 rounded-full bg-tg-bg/70 px-3.5">
              <Search className="h-[15px] w-[15px] shrink-0 text-tg-text-hint" />
              <input
                value={contactQuery}
                onChange={(e) => setContactQuery(e.target.value)}
                placeholder="Search contacts"
                aria-label="Search contacts"
                className="min-w-0 flex-1 bg-transparent text-[13.5px] text-tg-text placeholder:text-tg-text-hint focus:outline-none"
              />
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto scrollbar-hide px-4 pb-4 pt-1">
              {filteredContacts.length === 0 ? (
                <p className="py-8 text-center text-[13px] text-tg-text-hint">
                  {contactQuery.trim() ? 'No contacts found' : 'No contacts available'}
                </p>
              ) : (
                <div className="rounded-[20px] bg-tg-bg/55 p-1">
                  {filteredContacts.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => {
                        onSendContact?.(c);
                        resetAndClose();
                      }}
                      className="flex w-full items-center gap-[11px] rounded-2xl px-2.5 py-2 text-left transition-colors active:bg-tg-surface/80"
                    >
                      <Avatar
                        letters={c.letters}
                        color={c.color}
                        size="sm"
                        online={c.online}
                        peerType="user"
                        peerId={c.id}
                        accessHash={c.accessHash}
                        hasPhoto={c.hasPhoto}
                        photoId={c.photoId}
                      />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-sm font-semibold text-tg-text">{c.name}</span>
                        <span className="mt-px truncate text-xs text-tg-text-hint">
                          {c.username || c.phone || 'Telegram user'}
                        </span>
                      </span>
                      <span className="attach-accent shrink-0 rounded-full bg-tg-blue/[0.16] px-3 py-[5px] text-[11.5px] font-bold">
                        Send
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Bottom Tab Bar — mirrors the app's bottom navigation */}
        <div
          className="w-full shrink-0 bg-tg-bg px-4 pb-2 pt-2"
          style={{ paddingBottom: 'max(8px, calc(env(safe-area-inset-bottom, 0px) - 14px))' }}
        >
          <div className="mx-auto w-full overflow-hidden rounded-t-none rounded-b-[38px] border border-tg-border/25 bg-tg-bg-secondary">
            <div className="flex items-stretch justify-around px-3 pb-2.5 pt-2">
              {TABS.map((t) => {
                const isActive = activeTab === t.id;
                const Icon = t.Icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    aria-label={t.label}
                    aria-current={isActive ? 'page' : undefined}
                    className="flex flex-1 flex-col items-center justify-center gap-1.5 px-1 py-1 transition-all active:scale-95"
                  >
                    <Icon
                      className={clsx('h-6 w-6 transition-transform', isActive ? 'scale-105 text-tg-text' : 'text-tg-text-hint')}
                      strokeWidth={isActive ? 2.2 : 1.75}
                    />
                    <span
                      className={clsx(
                        'h-1.5 w-1.5 rounded-full transition-all duration-200',
                        isActive ? 'scale-100 bg-[#ff3b30] opacity-100' : 'scale-0 bg-transparent opacity-0'
                      )}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <input
          ref={galleryRef}
          type="file"
          accept="image/*,video/*"
          multiple
          tabIndex={-1}
          className="hidden"
          onChange={(e) => {
            const files = e.target.files;
            if (files?.length) {
              onFileSelect(files, false);
              resetAndClose();
            }
            e.currentTarget.value = '';
          }}
        />
        <input
          ref={fileRef}
          type="file"
          multiple
          tabIndex={-1}
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              onFileSelect(e.target.files, true);
              resetAndClose();
            }
          }}
        />
      </div>
    </div>
  );
}
