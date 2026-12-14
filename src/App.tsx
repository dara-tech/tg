import { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, Navigate, useParams, useNavigate, useLocation } from 'react-router-dom';
import { Providers } from './app/providers';
import { KeepAliveTabs } from './components/layout/KeepAliveTabs';
import { BottomNav } from './components/layout/BottomNav';
import { SwipeNavigation } from './components/layout/SwipeNavigation';
import { initNotifications, showNativeNotification, setAppBadgeCount } from './services/notification.service';
import { onMTProtoUpdate } from './core/telegram/mtproto.client';
import { useDialogsStore } from './store/dialogs.store';
import { useAuthStore } from './store/auth.store';
import { useUIStore } from './store/ui.store';
import { parseMedia, getMediaPreviewLabel, downloadPeerAvatarUrl, getPeerAvatarSync } from './services/telegram.real';
import { speakText } from './services/tts.service';
import { generateDynamicVoiceAlert } from './services/voiceAlert.service';

import HomePage from './app/page';
import ChatListScreen from './features/chat-list/ChatListScreen';
import AuthScreen from './features/authentication/AuthScreen';
import ConversationScreen from './features/conversations/ConversationScreen';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { RouteAiAssistant } from './components/ai/RouteAiAssistant';
import { DesktopChatSplit } from './components/layout/DesktopChatSplit';
import { DesktopSidebarRail } from './components/layout/DesktopSidebarRail';
import { useIsDesktop } from './hooks/useIsDesktop';
import { pullFromCloud, pushToCloud } from './services/cloudSync.service';
import NchadsContactsScreen from './features/nchads/NchadsContactsScreen';
const PreartScreen = lazy(() => import('./features/preart/PreartScreen'));

import ToolsScreen from './features/tools/ToolsScreen';
import AiScreen from './features/ai/AiScreen';
import CalendarScreen from './features/calendar/CalendarScreen';
import PlannerScreen from './features/planner/PlannerScreen';
import AutoChatScreen from './features/autochat/AutoChatScreen';
import { AutoChatRunner } from './features/autochat/AutoChatRunner';
import SettingsScreen from './features/settings/SettingsScreen';
const ProfileScreen = lazy(() => import('./features/profile/ProfileScreen'));
const QrScannerScreen = lazy(() => import('./features/qr-scanner/QrScannerScreen'));
const SearchScreen = lazy(() => import('./features/search/SearchScreen'));
import ErpScreen from './features/erp/ErpScreen';
import AntigravityRemoteScreen from './features/antigravity/AntigravityRemoteScreen';
import YouTubeScreen from './features/youtube/YouTubeScreen';
import DailymotionScreen from './features/dailymotion/DailymotionScreen';
import StoreScreen from './features/store/StoreScreen';
import MissionsScreen from './features/missions/MissionsScreen';
import TodayScreen from './features/today/TodayScreen';
import VoiceTranscribeScreen from './features/transcribe/VoiceTranscribeScreen';
import PhotographyScreen from './features/photography/PhotographyScreen';
import PhotosScreen from './features/photography/PhotosScreen';
import DriveScreen from './features/drive/DriveScreen';
import MusicScreen from './features/music/MusicScreen';
import HabitSavingScreen from './features/habits/HabitSavingScreen';
import NotesScreen from './features/notes/NotesScreen';
import BookHubScreen from './features/books/BookHubScreen';
import MonthlySpendingScreen from './features/spending/MonthlySpendingScreen';
import { GlobalYouTubePlayer } from './components/youtube/GlobalYouTubePlayer';

function RouteLoadingFallback() {
  return (
    <div className="flex-1 flex items-center justify-center bg-tg-bg select-none">
      <div className="w-8 h-8 rounded-full border-2 border-tg-primary/20 border-t-tg-primary animate-spin" />
    </div>
  );
}

export function getFunnyVoiceAlert(name: string, messageText = '', mediaKind?: string): string {
  return generateDynamicVoiceAlert({ chatTitle: name, messageText, mediaKind });
}

function ChatRoute() {
  const { id } = useParams<{ id: string }>();
  return (
    <ErrorBoundary fallbackTitle="Chat temporarily unavailable">
      <Suspense fallback={<RouteLoadingFallback />}>
        <DesktopChatSplit mode="chat">
          <ConversationScreen key={id} />
        </DesktopChatSplit>
      </Suspense>
    </ErrorBoundary>
  );
}

function ProfileRoute() {
  const { id } = useParams<{ id: string }>();
  return (
    <Suspense fallback={<RouteLoadingFallback />}>
      <ProfileScreen key={id} />
    </Suspense>
  );
}

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const isAuthorized = useAuthStore((s) => s.isAuthorized);
  const isDesktop = useIsDesktop();

  // A revoked Telegram session must land on sign-in, not a stale cached chat list.
  useEffect(() => {
    const onSessionTerminated = () => {
      useAuthStore.getState().reset();
      useDialogsStore.getState().clearAll();
    };
    window.addEventListener('tg-session-terminated', onSessionTerminated);
    return () => window.removeEventListener('tg-session-terminated', onSessionTerminated);
  }, []);

  useEffect(() => {
    if (isAuthorized) return;
    const p = location.pathname;
    const needsTelegram =
      p === '/' ||
      p === '/dialogs' ||
      p.startsWith('/chat/') ||
      p.startsWith('/profile/') ||
      p === '/search';
    if (needsTelegram) navigate('/auth', { replace: true });
  }, [isAuthorized, location.pathname, navigate]);

  // Sync native app icon badge number with total unread messages count (excluding muted chats)
  useEffect(() => {
    let lastCount = -1;
    const syncBadge = () => {
      const dialogs = useDialogsStore.getState().dialogs;
      const total = dialogs.reduce((acc, d) => acc + (!d.isMuted && d.unreadCount > 0 ? d.unreadCount : 0), 0);
      if (total !== lastCount) {
        lastCount = total;
        setAppBadgeCount(total);
      }
    };

    syncBadge();
    const unsubBadge = useDialogsStore.subscribe(syncBadge);
    return () => unsubBadge();
  }, []);

  useEffect(() => {
    initNotifications((chatId) => {
      navigate(`/chat/${chatId}`);
    });

    const processedMessageIds = new Set<string>();
    const lastChatVoiceAlertTime = new Map<string, number>();
    let lastGlobalVoiceAlertTime = 0;

    const unsub = onMTProtoUpdate((ev) => {
      const updates = ev.updates ?? (ev.update ? [ev.update] : []);
      const users = (ev as any).users || [];
      const chats = (ev as any).chats || [];

      for (const u of updates as any[]) {
        let peerKey = '';
        let messageText = '';
        let mediaObj: any = null;
        let isOut = false;
        let messageId: number | undefined;

        if (u._ === 'updateNewMessage' || u._ === 'updateNewChannelMessage') {
          if (!u.message) continue;
          messageId = u.message.id;
          isOut = Boolean(u.message.out);
          const p = u.message.peer_id;
          peerKey = p?.user_id ? `u_${p.user_id}` : p?.channel_id ? `c_${p.channel_id}` : p?.chat_id ? `g_${p.chat_id}` : '';
          messageText = u.message.message || '';
          mediaObj = u.message.media;
        } else if (u._ === 'updateShortMessage') {
          messageId = u.id;
          isOut = Boolean(u.out);
          peerKey = `u_${u.user_id}`;
          messageText = u.message || '';
        } else if (u._ === 'updateShortChatMessage') {
          messageId = u.id;
          isOut = Boolean(u.out);
          peerKey = `g_${u.chat_id}`;
          messageText = u.message || '';
        }

        // Ignore messages sent by ourselves
        if (isOut || !peerKey) continue;

        // Deduplicate updates to prevent multiple triggers for the same message
        if (messageId !== undefined) {
          const dedupeKey = `${peerKey}_${messageId}`;
          if (processedMessageIds.has(dedupeKey)) {
            continue;
          }
          processedMessageIds.add(dedupeKey);
          if (processedMessageIds.size > 500) {
            const first = processedMessageIds.values().next().value;
            if (first) processedMessageIds.delete(first);
          }
        }

        // Don't show notification if user is currently inside that specific chat screen
        if (window.location.pathname.includes(peerKey)) continue;

        // Resolve Chat & Sender info
        const dialog = useDialogsStore.getState().dialogs.find((d) => d.id === peerKey);
        let chatTitle = dialog?.title;
        let avatarUrl: string | undefined;

        if (dialog?.hasPhoto && dialog.photoId) {
          avatarUrl = getPeerAvatarSync(dialog.peerType, dialog.peerId, dialog.accessHash, dialog.photoId) || undefined;
          if (!avatarUrl) {
            downloadPeerAvatarUrl(dialog.peerType, dialog.peerId, dialog.accessHash, dialog.photoId, false, peerKey, dialog.dcId).catch(() => {});
          }
        }

        if (!chatTitle) {
          if (peerKey.startsWith('u_')) {
            const uid = peerKey.replace('u_', '');
            const foundUser = users.find((x: any) => String(x.id) === String(uid));
            if (foundUser) {
              chatTitle = `${foundUser.first_name || ''} ${foundUser.last_name || ''}`.trim() || foundUser.username;
            }
          } else {
            const cid = peerKey.replace(/^[cg]_/, '');
            const foundChat = chats.find((x: any) => String(x.id) === String(cid));
            if (foundChat?.title) {
              chatTitle = foundChat.title;
            }
          }
        }

        if (!chatTitle) {
          chatTitle = 'Telegram';
        }

        // Resolve Content Preview & Media Type
        let body = messageText.trim();
        let parsedMediaKind: string | undefined;
        if (mediaObj) {
          const parsed = parseMedia(mediaObj);
          parsedMediaKind = parsed?.kind;
          if (!body) {
            body = getMediaPreviewLabel(parsed) || 'Sent an attachment';
          }
        }
        if (!body) {
          body = 'New message';
        }

        const isMuted = Boolean(dialog?.isMuted);

        // If chat is muted, never speak voice alerts or play notification chimes
        const uiState = useUIStore.getState();
        const soundEnabled = (uiState.notifySound ?? true) && !isMuted;
        const voiceNotifEnabled = (uiState.voiceNotifications ?? true) && !isMuted;

        // Compute unread count for badge (excluding muted chats)
        const currentUnread = useDialogsStore.getState().dialogs.reduce(
          (acc, d) => acc + (!d.isMuted && d.unreadCount > 0 ? d.unreadCount : 0),
          0
        );

        // Smart & Dynamic Voice Notification (only for non-muted chats)
        if (voiceNotifEnabled) {
          const now = Date.now();
          const lastChatAlert = lastChatVoiceAlertTime.get(peerKey) || 0;
          // Only voice announce if:
          // 1. Not announced for this chat within last 5 seconds
          // 2. Not announced globally within last 2.2 seconds (prevents overlapping speech)
          if (now - lastChatAlert > 5000 && now - lastGlobalVoiceAlertTime > 2200) {
            lastChatVoiceAlertTime.set(peerKey, now);
            lastGlobalVoiceAlertTime = now;
            const funnySpeech = generateDynamicVoiceAlert({
              chatTitle,
              messageText: messageText.trim(),
              mediaKind: parsedMediaKind,
              isGroup: peerKey.startsWith('c_') || peerKey.startsWith('g_') || dialog?.peerType === 'chat' || dialog?.peerType === 'channel',
            });
            speakText(funnySpeech).catch(() => {});
          }
        }

        showNativeNotification({
          title: chatTitle,
          body,
          chatId: peerKey,
          avatarUrl,
          avatarLetters: dialog?.avatarLetters || chatTitle.charAt(0),
          avatarColor: dialog?.avatarColor || '#3390EC',
          badge: isMuted ? currentUnread : currentUnread + 1,
          sound: soundEnabled && !voiceNotifEnabled ? 'default' : null,
        });
      }
    });

    return () => unsub();
  }, [navigate]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void pullFromCloud().then((res) => {
        if (res.restored) {
          window.location.reload();
        } else {
          void pushToCloud();
        }
      });
    }, 3000);

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        void pushToCloud();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        setTimeout(() => {
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 280);
      }
    };
    document.addEventListener('focusin', onFocusIn);

    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('focusin', onFocusIn);
    };
  }, []);

  return (
    <Providers>
      <div
        id="app"
        className="flex flex-col w-full min-h-0 overflow-hidden bg-tg-bg"
        style={{
          height: 'var(--app-height, 100dvh)',
        }}
      >
        {/* Main application content */}
        <div className="flex-1 min-h-0 flex flex-row overflow-hidden">
          <DesktopSidebarRail />
          {isDesktop && isAuthorized && location.pathname !== '/auth' && location.pathname !== '/qr-scan' && (
            <div className="flex md:w-[400px] lg:w-[440px] shrink-0 border-r border-tg-border/15 flex-col min-h-0 overflow-hidden">
              <ChatListScreen />
            </div>
          )}
          <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          <KeepAliveTabs>
            <Suspense fallback={<RouteLoadingFallback />}>
              <Routes>
                <Route path="/" element={<DesktopChatSplit mode="list" />} />
                <Route path="/auth" element={<AuthScreen />} />
                <Route path="/dialogs" element={<DesktopChatSplit mode="list" />} />
                <Route path="/tools" element={<ToolsScreen />} />
                <Route path="/contacts" element={<Navigate to="/tools" replace />} />
                <Route path="/ai" element={<AiScreen />} />
                <Route path="/calendar" element={<CalendarScreen />} />
                <Route path="/planner" element={<PlannerScreen />} />
                <Route path="/autochat" element={<AutoChatScreen />} />
                <Route path="/calls" element={<Navigate to="/calendar" replace />} />
                <Route path="/settings" element={<SettingsScreen />} />
                <Route path="/chat/:id" element={<ChatRoute />} />
                <Route path="/profile/:id" element={<ProfileRoute />} />
                <Route path="/qr-scan" element={<QrScannerScreen />} />
                <Route path="/search" element={<SearchScreen />} />
                <Route path="/erp" element={<ErpScreen />} />
                <Route path="/antigravity" element={<AntigravityRemoteScreen />} />
                <Route path="/bank" element={<Navigate to="/erp" replace />} />
                <Route path="/music" element={<MusicScreen />} />
                <Route path="/drive" element={<DriveScreen />} />
                <Route path="/habits" element={<HabitSavingScreen />} />
                <Route path="/notes" element={<NotesScreen />} />
                <Route path="/books" element={<BookHubScreen />} />
                <Route path="/spending" element={<MonthlySpendingScreen />} />
                <Route path="/youtube" element={<YouTubeScreen />} />
                <Route path="/dailymotion" element={<DailymotionScreen />} />
                <Route path="/store" element={<StoreScreen />} />
                <Route path="/missions" element={<MissionsScreen />} />
                <Route path="/today" element={<TodayScreen />} />
                <Route path="/transcribe" element={<VoiceTranscribeScreen />} />
                <Route path="/camera" element={<PhotographyScreen />} />
                <Route path="/photography" element={<PhotographyScreen />} />
                <Route path="/photos" element={<PhotosScreen />} />
                <Route path="/ask-ai" element={<RouteAiAssistant />} />
                <Route path="/nchads-contacts" element={<NchadsContactsScreen />} />
                <Route path="/preart" element={<PreartScreen />} />
                <Route path="*" element={<Navigate to="/dialogs" replace />} />
              </Routes>
            </Suspense>
          </KeepAliveTabs>
          </main>
        </div>

        {/* Global floating Picture-in-Picture & background YouTube player */}
        <GlobalYouTubePlayer />

        {/* Sends due AI-scheduled messages while the app is open */}
        <AutoChatRunner />

        {/* Global bottom navigation (mobile only; desktop uses DesktopSidebarRail) */}
        <div className="md:hidden">
          <BottomNav />
        </div>

        {/* Global edge swipe back and tab swipe gesture */}
        <SwipeNavigation />
      </div>
    </Providers>
  );
}
