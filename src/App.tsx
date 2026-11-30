import { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, Navigate, useParams, useNavigate } from 'react-router-dom';
import { Providers } from './app/providers';
import { KeepAliveTabs } from './components/layout/KeepAliveTabs';
import { BottomNav } from './components/layout/BottomNav';
import { SwipeNavigation } from './components/layout/SwipeNavigation';
import { initNotifications, showNativeNotification } from './services/notification.service';
import { onMTProtoUpdate } from './core/telegram/mtproto.client';

import HomePage from './app/page';
import ChatListScreen from './features/chat-list/ChatListScreen';
import AuthScreen from './features/authentication/AuthScreen';
import ConversationScreen from './features/conversations/ConversationScreen';
import { ErrorBoundary } from './components/ui/ErrorBoundary';

const ToolsScreen = lazy(() => import('./features/tools/ToolsScreen'));
const AiScreen = lazy(() => import('./features/ai/AiScreen'));
const CalendarScreen = lazy(() => import('./features/calendar/CalendarScreen'));
const SettingsScreen = lazy(() => import('./features/settings/SettingsScreen'));
const ProfileScreen = lazy(() => import('./features/profile/ProfileScreen'));
const QrScannerScreen = lazy(() => import('./features/qr-scanner/QrScannerScreen'));
const SearchScreen = lazy(() => import('./features/search/SearchScreen'));
const ErpScreen = lazy(() => import('./features/erp/ErpScreen'));
const YouTubeScreen = lazy(() => import('./features/youtube/YouTubeScreen'));
const DailymotionScreen = lazy(() => import('./features/dailymotion/DailymotionScreen'));
const VoiceTranscribeScreen = lazy(() => import('./features/transcribe/VoiceTranscribeScreen'));
const PhotographyScreen = lazy(() => import('./features/photography/PhotographyScreen'));
const DriveScreen = lazy(() => import('./features/drive/DriveScreen'));
const MusicScreen = lazy(() => import('./features/music/MusicScreen'));
import { GlobalYouTubePlayer } from './components/youtube/GlobalYouTubePlayer';

function RouteLoadingFallback() {
  return (
    <div className="flex-1 flex items-center justify-center bg-tg-bg select-none">
      <div className="w-8 h-8 rounded-full border-2 border-tg-primary/20 border-t-tg-primary animate-spin" />
    </div>
  );
}

function ChatRoute() {
  const { id } = useParams<{ id: string }>();
  return (
    <ErrorBoundary fallbackTitle="Chat temporarily unavailable">
      <ConversationScreen key={id} />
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

  useEffect(() => {
    initNotifications((chatId) => {
      navigate(`/chat/${chatId}`);
    });

    const unsub = onMTProtoUpdate((ev) => {
      const updates = ev.updates ?? (ev.update ? [ev.update] : []);
      for (const u of updates as any[]) {
        if ((u._ === 'updateNewMessage' || u._ === 'updateNewChannelMessage') && u.message && !u.message.out) {
          const p = u.message.peer_id;
          const peerKey = p?.user_id ? `u_${p.user_id}` : p?.channel_id ? `c_${p.channel_id}` : p?.chat_id ? `g_${p.chat_id}` : '';

          if (peerKey && !window.location.pathname.includes(peerKey)) {
            const preview = u.message.message || 'Sent an attachment';
            showNativeNotification({
              title: 'New Message',
              body: preview,
              chatId: peerKey,
            });
          }
        }
      }
    });

    return () => unsub();
  }, [navigate]);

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
        <main className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <KeepAliveTabs>
            <Suspense fallback={<RouteLoadingFallback />}>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/auth" element={<AuthScreen />} />
                <Route path="/dialogs" element={<ChatListScreen />} />
                <Route path="/tools" element={<ToolsScreen />} />
                <Route path="/contacts" element={<Navigate to="/tools" replace />} />
                <Route path="/ai" element={<AiScreen />} />
                <Route path="/calendar" element={<CalendarScreen />} />
                <Route path="/calls" element={<Navigate to="/calendar" replace />} />
                <Route path="/settings" element={<SettingsScreen />} />
                <Route path="/chat/:id" element={<ChatRoute />} />
                <Route path="/profile/:id" element={<ProfileRoute />} />
                <Route path="/qr-scan" element={<QrScannerScreen />} />
                <Route path="/search" element={<SearchScreen />} />
                <Route path="/erp" element={<ErpScreen />} />
                <Route path="/bank" element={<Navigate to="/erp" replace />} />
                <Route path="/music" element={<MusicScreen />} />
                <Route path="/drive" element={<DriveScreen />} />
                <Route path="/youtube" element={<YouTubeScreen />} />
                <Route path="/dailymotion" element={<DailymotionScreen />} />
                <Route path="/transcribe" element={<VoiceTranscribeScreen />} />
                <Route path="/camera" element={<PhotographyScreen />} />
                <Route path="/photography" element={<PhotographyScreen />} />
                <Route path="*" element={<Navigate to="/dialogs" replace />} />
              </Routes>
            </Suspense>
          </KeepAliveTabs>
        </main>

        {/* Global floating Picture-in-Picture & background YouTube player */}
        <GlobalYouTubePlayer />

        {/* Global bottom navigation */}
        <BottomNav />

        {/* Global edge swipe back and tab swipe gesture */}
        <SwipeNavigation />
      </div>
    </Providers>
  );
}
