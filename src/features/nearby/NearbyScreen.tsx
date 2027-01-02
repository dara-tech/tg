'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import clsx from 'clsx';
import {
  ChevronLeft,
  ChevronRight,
  LocateFixed,
  Lock,
  MapPin,
  MapPinOff,
  MessageCircle,
  RefreshCw,
  TriangleAlert,
  Users,
  X,
} from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { BG_THEMES, useUIStore } from '@/store/ui.store';
import { getCartoTileUrl, latLngToTile } from '@/lib/mapTiles';
import {
  fetchNearby,
  isMTProtoConfigured,
  registerPeerAccessHash,
  type NearbyGroupItem,
  type NearbyUserItem,
} from '@/services/telegram.real';

type Phase = 'locating' | 'loading' | 'ready' | 'empty' | 'error' | 'blocked';
type Filter = 'all' | 'people' | 'groups';
type GeoFix = { lat: number; long: number; accuracy: number };
type SheetState = { kind: 'user' | 'group'; id: number } | null;

const MAP_ZOOM = 15;

const BLIP_SLOTS = [
  { x: 25, y: 28 },
  { x: 74, y: 24 },
  { x: 69, y: 66 },
  { x: 31, y: 68 },
  { x: 50, y: 15 },
  { x: 84, y: 47 },
];

function formatDistance(m?: number): string {
  if (typeof m !== 'number' || !Number.isFinite(m)) return '';
  if (m < 1000) return `${Math.max(1, Math.round(m))} m`;
  return `${(m / 1000).toFixed(1)} km`;
}

function formatCount(n: number): string {
  return n.toLocaleString('en-US');
}

function userSubtitle(u: NearbyUserItem): string {
  return [u.username, u.statusLabel].filter(Boolean).join(' · ') || 'Telegram user';
}

function groupSubtitle(g: NearbyGroupItem): string {
  return [g.members ? `${formatCount(g.members)} members` : '', g.address]
    .filter(Boolean)
    .join(' · ') || 'Location-based group';
}

export default function NearbyScreen() {
  const router = useRouter();
  const theme = useUIStore((s) => s.theme);
  const isDarkMap = BG_THEMES[theme]?.isDark ?? true;

  const [phase, setPhase] = useState<Phase>('locating');
  const [fix, setFix] = useState<GeoFix | null>(null);
  const [users, setUsers] = useState<NearbyUserItem[]>([]);
  const [groups, setGroups] = useState<NearbyGroupItem[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [sheet, setSheet] = useState<SheetState>(null);
  const [error, setError] = useState<{ title: string; sub: string } | null>(null);

  const scanIdRef = useRef(0);

  const runScan = useCallback(() => {
    const scanId = ++scanIdRef.current;

    if (!isMTProtoConfigured()) {
      setError({
        title: 'Telegram is not connected',
        sub: 'Sign in to your Telegram account to see nearby people.',
      });
      setPhase('error');
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setPhase('blocked');
      return;
    }

    setError(null);
    setPhase('locating');

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (scanIdRef.current !== scanId) return;
        const lat = pos.coords.latitude;
        const long = pos.coords.longitude;
        const accuracy = Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : 10;
        setFix({ lat, long, accuracy });
        setPhase('loading');

        fetchNearby(lat, long, accuracy)
          .then((res) => {
            if (scanIdRef.current !== scanId) return;
            setUsers(res.users);
            setGroups(res.groups);
            setFilter('all');
            setPhase(res.users.length + res.groups.length > 0 ? 'ready' : 'empty');
          })
          .catch(() => {
            if (scanIdRef.current !== scanId) return;
            setError({
              title: 'Couldn’t load nearby people',
              sub: 'Check your connection and try again.',
            });
            setPhase('error');
          });
      },
      (err) => {
        if (scanIdRef.current !== scanId) return;
        if (err.code === 1 || err.code === 2) {
          setPhase('blocked');
        } else {
          setError({
            title: 'Couldn’t get your location',
            sub: 'Location isn’t available right now. Check that location services are on and try again.',
          });
          setPhase('error');
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 }
    );
  }, []);

  useEffect(() => {
    runScan();
    return () => {
      scanIdRef.current++;
    };
  }, [runScan]);

  useEffect(() => {
    if (!sheet) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSheet(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sheet]);

  const busy = phase === 'locating' || phase === 'loading';
  const blocked = phase === 'blocked';
  const total = users.length + groups.length;

  const headerSub = blocked
    ? 'Location off'
    : phase === 'locating' || phase === 'loading'
      ? 'Scanning around you…'
      : phase === 'empty'
        ? 'No one nearby'
        : phase === 'error'
          ? 'Couldn’t refresh'
          : total === 0
            ? 'No one nearby'
            : `${users.length} ${users.length === 1 ? 'person' : 'people'} · ${groups.length} ${groups.length === 1 ? 'group' : 'groups'} nearby`;
  const headerSubWarn = blocked || phase === 'error';

  const centerTile = useMemo(
    () => (fix ? latLngToTile(fix.lat, fix.long, MAP_ZOOM) : null),
    [fix]
  );

  const blipItems = useMemo(() => {
    const out: Array<
      | { key: string; slot: { x: number; y: number }; kind: 'user'; user: NearbyUserItem }
      | { key: string; slot: { x: number; y: number }; kind: 'group'; group: NearbyGroupItem }
    > = [];
    let ui = 0;
    let gi = 0;
    while (out.length < BLIP_SLOTS.length && (ui < users.length || gi < groups.length)) {
      if (ui < users.length) {
        const u = users[ui++];
        out.push({ key: `u_${u.id}`, slot: BLIP_SLOTS[out.length], kind: 'user', user: u });
      }
      if (out.length < BLIP_SLOTS.length && gi < groups.length) {
        const g = groups[gi++];
        out.push({ key: `g_${g.id}`, slot: BLIP_SLOTS[out.length], kind: 'group', group: g });
      }
    }
    return out;
  }, [users, groups]);

  const filtered = useMemo(() => {
    const out: Array<
      { kind: 'user'; user: NearbyUserItem } | { kind: 'group'; group: NearbyGroupItem }
    > = [];
    if (filter === 'all' || filter === 'people') {
      for (const u of users) out.push({ kind: 'user', user: u });
    }
    if (filter === 'all' || filter === 'groups') {
      for (const g of groups) out.push({ kind: 'group', group: g });
    }
    return out;
  }, [filter, users, groups]);

  const sheetUser = sheet?.kind === 'user' ? users.find((u) => u.id === sheet.id) ?? null : null;
  const sheetGroup =
    sheet?.kind === 'group' ? groups.find((g) => g.id === sheet.id) ?? null : null;
  const sheetOpen = Boolean(sheetUser || sheetGroup);

  const openUserChat = (u: NearbyUserItem) => {
    if (u.accessHash && u.accessHash !== '0') registerPeerAccessHash(u.id, u.accessHash);
    setSheet(null);
    router.push(`/chat/u_${u.id}`);
  };

  const openGroupChat = (g: NearbyGroupItem) => {
    if (g.accessHash && g.accessHash !== '0') registerPeerAccessHash(g.id, g.accessHash);
    setSheet(null);
    router.push(`/chat/c_${g.id}`);
  };

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 bg-tg-bg text-tg-text overflow-hidden select-none">
      {/* Header */}
      <div className="flex items-center gap-2 px-3 pt-2 pb-2.5 safe-top border-b border-tg-border/15 bg-tg-bg/95 backdrop-blur-xl shrink-0">
        <button
          type="button"
          onClick={() => router.back()}
          aria-label="Back"
          className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/20 flex items-center justify-center text-tg-text active:scale-95 transition"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div className="flex-1 min-w-0 flex flex-col leading-tight pl-0.5">
          <h1 className="text-[16.5px] font-bold tracking-tight text-tg-text truncate">
            People Nearby
          </h1>
          <span
            className={clsx(
              'text-[11.5px] font-medium truncate mt-px',
              headerSubWarn ? 'text-amber-500' : 'text-tg-blue'
            )}
          >
            {headerSub}
          </span>
        </div>
        <button
          type="button"
          onClick={runScan}
          disabled={busy || blocked}
          aria-label="Refresh nearby people"
          className="w-9 h-9 rounded-full bg-tg-surface border border-tg-border/20 flex items-center justify-center text-tg-blue active:scale-95 transition disabled:opacity-50 disabled:active:scale-100"
        >
          <RefreshCw className={clsx('w-4 h-4', busy && 'animate-spin')} />
        </button>
      </div>

      {/* Scrollable body */}
      <div className="flex-1 min-h-0 overflow-y-auto scrollbar-hide pb-24 md:pb-6">
        <div className="mx-auto w-full max-w-[560px] pb-4">
          {/* Map hero */}
          <div
            className={clsx(
              'relative mx-3 mt-3 h-[210px] overflow-hidden rounded-[26px] border border-tg-border/15',
              isDarkMap ? 'bg-[#0f2936]' : 'bg-[#e8eef2]'
            )}
          >
            {centerTile ? (
              <div
                className={clsx(
                  'absolute left-1/2 top-1/2 w-[768px] h-[768px] grid grid-cols-3 grid-rows-3 pointer-events-none select-none transition-[filter,opacity] duration-300',
                  blocked && 'grayscale opacity-70'
                )}
                style={{
                  transform: `translate(${-256 - centerTile.fracX * 256}px, ${-256 - centerTile.fracY * 256}px)`,
                }}
              >
                {[-1, 0, 1].map((dy) =>
                  [-1, 0, 1].map((dx) => (
                    <img
                      key={`${dx}_${dy}`}
                      src={getCartoTileUrl(
                        centerTile.x + dx,
                        centerTile.y + dy,
                        MAP_ZOOM,
                        isDarkMap ? 'dark_all' : 'voyager'
                      )}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-[256px] h-[256px] block"
                    />
                  ))
                )}
              </div>
            ) : (
              <div
                className={clsx(
                  'absolute inset-0 flex items-center justify-center',
                  blocked && 'grayscale opacity-70'
                )}
              >
                <div className="w-40 h-40 rounded-full border border-tg-text-hint/15" />
                <div className="absolute w-72 h-72 rounded-full border border-tg-text-hint/10" />
              </div>
            )}

            {/* Bottom fade */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/35 to-transparent" />

            {/* Nearby blips (approximate positions) */}
            {phase === 'ready' && !blocked && (
              <div className="pointer-events-none absolute inset-0 z-[3]">
                {blipItems.map((b) =>
                  b.kind === 'user' ? (
                    <div
                      key={b.key}
                      className="absolute -translate-x-1/2 -translate-y-1/2"
                      style={{ left: `${b.slot.x}%`, top: `${b.slot.y}%` }}
                    >
                      <Avatar
                        size="xs"
                        letters={b.user.letters}
                        color={b.user.color}
                        peerType="user"
                        peerId={b.user.id}
                        accessHash={b.user.accessHash}
                        hasPhoto={b.user.hasPhoto}
                        photoId={b.user.photoId}
                        className="rounded-full ring-2 ring-white/30 shadow-lg"
                      />
                    </div>
                  ) : (
                    <div
                      key={b.key}
                      className="absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-white shadow-lg ring-2 ring-white/30"
                      style={{ left: `${b.slot.x}%`, top: `${b.slot.y}%`, background: b.group.color }}
                    >
                      <Users className="w-3.5 h-3.5" />
                    </div>
                  )
                )}
              </div>
            )}

            {/* Center pin */}
            <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-[4] flex flex-col items-center">
              {!blocked && (
                <span className="absolute w-[72px] h-[72px] rounded-full bg-tg-blue/25 animate-pulse" />
              )}
              <span
                className={clsx(
                  'relative w-10 h-10 rounded-full flex items-center justify-center text-white shadow-lg ring-2 ring-white/90',
                  blocked ? 'bg-amber-500' : 'chat-go-gradient'
                )}
              >
                {blocked ? <MapPinOff className="w-5 h-5" /> : <MapPin className="w-5 h-5" />}
              </span>
              <span
                className={clsx(
                  'w-2 h-2 rounded-full -mt-0.5 relative',
                  blocked ? 'bg-amber-400' : 'bg-tg-blue'
                )}
              />
            </div>

            {/* Bottom-left status chip */}
            {(phase === 'ready' || phase === 'empty') && (
              <div className="pointer-events-none absolute bottom-2.5 left-2.5 z-[5] px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md text-white/95 text-[11px] font-medium">
                {phase === 'ready' ? `${total} nearby` : 'No one nearby'}
              </div>
            )}
            {/* Bottom-right approximate chip */}
            {fix && phase === 'ready' && (
              <div className="pointer-events-none absolute bottom-2.5 right-2.5 z-[5] px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md text-white/90 text-[11px] font-medium">
                Approximate
              </div>
            )}
          </div>

          {/* Privacy strip */}
          <div className="mx-3 mt-2.5 flex items-start gap-2 rounded-2xl bg-tg-surface/70 border border-tg-border/15 px-3 py-2.5 text-[11.5px] leading-snug text-tg-text-secondary">
            <Lock className="w-3.5 h-3.5 mt-0.5 shrink-0 text-tg-blue" />
            <span>
              <b className="font-semibold text-tg-text">Private:</b>{' '}
              {blocked
                ? 'your location is never published — People Nearby only looks around you.'
                : 'your location is not published — Telegram only returns nearby people & groups.'}
            </span>
          </div>

          {/* Filter */}
          {phase === 'ready' && (
            <div
              role="tablist"
              aria-label="Filter nearby"
              className="mx-3 mt-3 flex gap-1 rounded-full bg-tg-surface/80 border border-tg-border/15 p-1"
            >
              {(
                [
                  { id: 'all', label: 'All', n: total },
                  { id: 'people', label: 'People', n: users.length },
                  { id: 'groups', label: 'Groups', n: groups.length },
                ] as Array<{ id: Filter; label: string; n: number }>
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={filter === s.id}
                  onClick={() => setFilter(s.id)}
                  className={clsx(
                    'flex-1 h-8 rounded-full text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors',
                    filter === s.id
                      ? 'chat-go-gradient text-white shadow-sm'
                      : 'text-tg-text-secondary hover:text-tg-text'
                  )}
                >
                  {s.label}
                  <span className="text-[10.5px] font-bold opacity-75 tabular-nums">{s.n}</span>
                </button>
              ))}
            </div>
          )}

          {/* Blocked (GPS off) */}
          {blocked && (
            <>
              <div className="mx-3 mt-3 flex flex-col items-center text-center gap-1.5 rounded-[22px] border border-amber-500/25 bg-gradient-to-b from-amber-500/15 to-amber-500/5 px-4 pt-6 pb-5">
                <div className="w-14 h-14 rounded-full flex items-center justify-center bg-amber-500/15 text-amber-500 mb-1">
                  <MapPinOff className="w-6 h-6" />
                </div>
                <div className="text-[15.5px] font-bold tracking-tight">Location is off</div>
                <p className="text-[12.5px] leading-relaxed text-tg-text-secondary max-w-[260px]">
                  Turn on location to see who and which groups are nearby. People Nearby needs your
                  real GPS position.
                </p>
                <button
                  type="button"
                  onClick={runScan}
                  className="mt-2 inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-500 text-[12.5px] font-bold active:scale-95 transition"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Try again
                </button>
              </div>
              <div className="mx-3 mt-2.5 flex items-start gap-2 rounded-2xl bg-tg-surface/70 border border-tg-border/15 px-3 py-2.5 text-[11.5px] leading-relaxed text-tg-text-secondary">
                <Lock className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-500" />
                <span>
                  <b className="font-semibold text-tg-text">Browser:</b> tap the site lock icon →
                  Location → Allow
                  <br />
                  <b className="font-semibold text-tg-text">iPhone app:</b> Settings → Telegram →
                  Location
                </span>
              </div>
            </>
          )}

          {/* Scanning skeleton */}
          {(phase === 'locating' || phase === 'loading') && (
            <div className="px-4 pt-2" aria-hidden="true">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 py-2">
                  <span className="w-11 h-11 rounded-full bg-tg-surface animate-pulse shrink-0" />
                  <span className="flex-1 flex flex-col gap-1.5">
                    <span className="h-2.5 w-[56%] rounded-md bg-tg-surface animate-pulse" />
                    <span className="h-2 w-[36%] rounded-md bg-tg-surface/80 animate-pulse" />
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Error */}
          {phase === 'error' && (
            <div className="mx-3 mt-3 flex flex-col items-center text-center gap-1.5 rounded-[22px] border border-amber-500/25 bg-gradient-to-b from-amber-500/15 to-amber-500/5 px-4 pt-6 pb-5">
              <div className="w-14 h-14 rounded-full flex items-center justify-center bg-amber-500/15 text-amber-500 mb-1">
                <TriangleAlert className="w-6 h-6" />
              </div>
              <div className="text-[15.5px] font-bold tracking-tight">
                {error?.title ?? 'Couldn’t load nearby people'}
              </div>
              <p className="text-[12.5px] leading-relaxed text-tg-text-secondary max-w-[260px]">
                {error?.sub ?? 'Check your connection and try again.'}
              </p>
              <button
                type="button"
                onClick={runScan}
                className="mt-2 inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-500 text-[12.5px] font-bold active:scale-95 transition"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry
              </button>
            </div>
          )}

          {/* Empty */}
          {phase === 'empty' && (
            <div className="mx-3 mt-3 flex flex-col items-center text-center gap-1.5 rounded-[22px] bg-tg-surface/60 border border-tg-border/15 px-4 pt-6 pb-5">
              <div className="w-14 h-14 rounded-full flex items-center justify-center bg-tg-surface text-tg-text-secondary mb-1">
                <LocateFixed className="w-6 h-6" />
              </div>
              <div className="text-[15.5px] font-bold tracking-tight">No one nearby right now</div>
              <p className="text-[12.5px] leading-relaxed text-tg-text-secondary max-w-[260px]">
                Telegram Nearby found no users or groups around your position. Try again in a bit.
              </p>
              <button
                type="button"
                onClick={runScan}
                className="mt-2 inline-flex items-center gap-1.5 h-9 px-4 rounded-full chat-go-gradient text-white text-[12.5px] font-bold active:scale-95 transition"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Scan again
              </button>
            </div>
          )}

          {/* Results */}
          {phase === 'ready' &&
            (filtered.length === 0 ? (
              <div className="pt-8 pb-3 text-center text-[13px] text-tg-text-hint">
                No {filter === 'people' ? 'people' : 'groups'} nearby
              </div>
            ) : (
              <div className="px-2 pt-1.5 flex flex-col gap-0.5">
                {filtered.map((it) => {
                  if (it.kind === 'user') {
                    const u = it.user;
                    const dist = formatDistance(u.distance);
                    return (
                      <button
                        key={`u_${u.id}`}
                        type="button"
                        onClick={() => setSheet({ kind: 'user', id: u.id })}
                        className="w-full flex items-center gap-3 px-2.5 py-2 rounded-2xl text-left hover:bg-tg-surface active:bg-tg-surface active:scale-[0.99] transition"
                      >
                        <Avatar
                          size="md"
                          letters={u.letters}
                          color={u.color}
                          online={u.online}
                          peerType="user"
                          peerId={u.id}
                          accessHash={u.accessHash}
                          hasPhoto={u.hasPhoto}
                          photoId={u.photoId}
                        />
                        <span className="flex-1 min-w-0 flex flex-col">
                          <span className="text-[15px] font-semibold tracking-tight text-tg-text truncate leading-snug">
                            {u.name}
                          </span>
                          <span className="text-[12px] text-tg-text-hint truncate leading-snug">
                            {userSubtitle(u)}
                          </span>
                        </span>
                        {dist && (
                          <span className="text-[11px] font-semibold text-tg-text-hint tabular-nums shrink-0">
                            {dist}
                          </span>
                        )}
                        <ChevronRight className="w-4 h-4 text-tg-text-hint shrink-0" />
                      </button>
                    );
                  }
                  const g = it.group;
                  const dist = formatDistance(g.distance);
                  return (
                    <button
                      key={`g_${g.id}`}
                      type="button"
                      onClick={() => setSheet({ kind: 'group', id: g.id })}
                      className="w-full flex items-center gap-3 px-2.5 py-2 rounded-2xl text-left hover:bg-tg-surface active:bg-tg-surface active:scale-[0.99] transition"
                    >
                      {g.hasPhoto ? (
                        <Avatar
                          size="md"
                          roundedClass="rounded-2xl"
                          letters={g.letters}
                          color={g.color}
                          peerType="channel"
                          peerId={g.id}
                          accessHash={g.accessHash}
                          hasPhoto
                          photoId={g.photoId}
                        />
                      ) : (
                        <span
                          className="w-11 h-11 rounded-2xl flex items-center justify-center text-white shrink-0"
                          style={{ background: g.color }}
                        >
                          <Users className="w-5 h-5" />
                        </span>
                      )}
                      <span className="flex-1 min-w-0 flex flex-col">
                        <span className="text-[15px] font-semibold tracking-tight text-tg-text truncate leading-snug">
                          {g.title}
                        </span>
                        <span className="text-[12px] text-tg-text-hint truncate leading-snug">
                          {groupSubtitle(g)}
                        </span>
                      </span>
                      {dist && (
                        <span className="text-[11px] font-semibold text-tg-text-hint tabular-nums shrink-0">
                          {dist}
                        </span>
                      )}
                      <ChevronRight className="w-4 h-4 text-tg-text-hint shrink-0" />
                    </button>
                  );
                })}
                <div className="flex items-start gap-1.5 px-3 pt-1 text-[10.5px] leading-relaxed text-tg-text-hint">
                  <Lock className="w-3 h-3 mt-[1px] shrink-0" />
                  <span>
                    Nearby people &amp; groups from Telegram · your location is not published
                  </span>
                </div>
              </div>
            ))}
        </div>
      </div>

      {/* Profile / group sheet */}
      {sheetOpen && (
        <div
          className="fixed inset-0 z-[200] flex items-end justify-center bg-black/60 backdrop-blur-sm animate-fade-in sm:items-center sm:p-4"
          onClick={() => setSheet(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={
              sheetUser ? `Profile of ${sheetUser.name}` : `Group ${sheetGroup?.title ?? ''}`
            }
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md rounded-t-[28px] sm:rounded-[28px] border-t sm:border border-tg-border/20 bg-tg-bg-secondary px-5 pt-2.5 pb-[calc(env(safe-area-inset-bottom)+20px)] sm:pb-5 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setSheet(null)}
              aria-label="Close"
              className="absolute right-4 top-4 w-8 h-8 rounded-full bg-tg-surface border border-tg-border/15 flex items-center justify-center text-tg-text active:scale-95 transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>

            <div className="flex flex-col items-center text-center">
              <span className="w-10 h-1 rounded-full bg-tg-text-hint/35 mb-3" />

              {sheetUser && (
                <>
                  <Avatar
                    size="xl"
                    letters={sheetUser.letters}
                    color={sheetUser.color}
                    peerType="user"
                    peerId={sheetUser.id}
                    accessHash={sheetUser.accessHash}
                    hasPhoto={sheetUser.hasPhoto}
                    photoId={sheetUser.photoId}
                    className="mt-1"
                  />
                  <div className="mt-2.5 text-[19px] font-bold tracking-tight leading-tight">
                    {sheetUser.name}
                  </div>
                  {sheetUser.username && (
                    <div className="text-[13px] font-semibold text-tg-blue">
                      {sheetUser.username}
                    </div>
                  )}
                  {(sheetUser.statusLabel || sheetUser.online) && (
                    <div className="mt-0.5 inline-flex items-center gap-1.5 text-[12px] font-medium text-tg-text-secondary">
                      {sheetUser.online && (
                        <i className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_0_3px_rgba(52,211,153,0.18)]" />
                      )}
                      {sheetUser.statusLabel || 'online'}
                    </div>
                  )}
                  <span className="mt-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-tg-blue/10 border border-tg-blue/20 text-[11px] font-semibold text-tg-blue">
                    <LocateFixed className="w-3 h-3" />
                    Nearby on Telegram
                  </span>
                  <div className="mt-4 w-full flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => openUserChat(sheetUser)}
                      className="w-full h-12 rounded-2xl chat-go-gradient text-white text-[14.5px] font-bold inline-flex items-center justify-center gap-2 active:scale-[0.99] transition"
                    >
                      <MessageCircle className="w-4 h-4" />
                      Message
                    </button>
                    <button
                      type="button"
                      onClick={() => setSheet(null)}
                      className="w-full h-11 rounded-2xl bg-tg-surface border border-tg-border/15 text-tg-text text-sm font-semibold active:scale-[0.99] transition"
                    >
                      Close
                    </button>
                  </div>
                </>
              )}

              {sheetGroup && (
                <>
                  {sheetGroup.hasPhoto ? (
                    <Avatar
                      size="xl"
                      roundedClass="rounded-[24px]"
                      letters={sheetGroup.letters}
                      color={sheetGroup.color}
                      peerType="channel"
                      peerId={sheetGroup.id}
                      accessHash={sheetGroup.accessHash}
                      hasPhoto
                      photoId={sheetGroup.photoId}
                      className="mt-1"
                    />
                  ) : (
                    <span
                      className="mt-1 w-20 h-20 rounded-[24px] flex items-center justify-center text-white"
                      style={{ background: sheetGroup.color }}
                    >
                      <Users className="w-8 h-8" />
                    </span>
                  )}
                  <div className="mt-2.5 text-[19px] font-bold tracking-tight leading-tight">
                    {sheetGroup.title}
                  </div>
                  <div className="text-[13px] font-semibold text-tg-blue">
                    {sheetGroup.members ? `${formatCount(sheetGroup.members)} members · ` : ''}
                    location-based group
                  </div>
                  {(sheetGroup.address || sheetGroup.lat != null) && (
                    <div className="mt-0.5 text-[12.5px] leading-relaxed text-tg-text-secondary">
                      {sheetGroup.address}
                      {sheetGroup.address && sheetGroup.lat != null && <br />}
                      {sheetGroup.lat != null &&
                        sheetGroup.long != null &&
                        `${sheetGroup.lat.toFixed(4)}, ${sheetGroup.long.toFixed(4)}`}
                    </div>
                  )}
                  <span className="mt-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-tg-blue/10 border border-tg-blue/20 text-[11px] font-semibold text-tg-blue">
                    <LocateFixed className="w-3 h-3" />
                    Nearby on Telegram
                  </span>
                  <div className="mt-4 w-full flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => openGroupChat(sheetGroup)}
                      className="w-full h-12 rounded-2xl chat-go-gradient text-white text-[14.5px] font-bold inline-flex items-center justify-center gap-2 active:scale-[0.99] transition"
                    >
                      <Users className="w-4 h-4" />
                      Open Group
                    </button>
                    <button
                      type="button"
                      onClick={() => setSheet(null)}
                      className="w-full h-11 rounded-2xl bg-tg-surface border border-tg-border/15 text-tg-text text-sm font-semibold active:scale-[0.99] transition"
                    >
                      Close
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
