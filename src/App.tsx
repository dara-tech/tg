import { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, Navigate, useParams, useNavigate } from 'react-router-dom';
import { Providers } from './app/providers';
import { KeepAliveTabs } from './components/layout/KeepAliveTabs';
import { BottomNav } from './components/layout/BottomNav';
import { SwipeNavigation } from './components/layout/SwipeNavigation';
import { initNotifications, showNativeNotification, setAppBadgeCount } from './services/notification.service';
import { onMTProtoUpdate } from './core/telegram/mtproto.client';
import { useDialogsStore } from './store/dialogs.store';
import { useUIStore } from './store/ui.store';
import { parseMedia, getMediaPreviewLabel, downloadPeerAvatarUrl, getPeerAvatarSync } from './services/telegram.real';
import { speakText } from './services/tts.service';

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

export function getFunnyVoiceAlert(name: string, messageText?: string): string {
  // Format message snippet: not too long, clean URLs / extra spaces
  let snippet = (messageText || '').replace(/https?:\/\/\S+/g, 'លីង').replace(/\n+/g, ' ').trim();
  // Keep snippet around 45-50 chars: "long abit about massage but not long tomuch"
  if (snippet.length > 50) {
    snippet = snippet.slice(0, 47) + '...';
  }

  if (snippet && snippet !== 'New message' && snippet !== 'Sent an attachment') {
    const funnyAlertsWithMessage = [
      `ចុមប្រូ! ${name} ឆាតមកថា៖ "${snippet}"... មើលតិចទៅក្រែងគេខឹង!`,
      `អីយ៉ា! ${name} ផ្ញើមកថា៖ "${snippet}"... ឆ្លើយគេលឿនទៅប្រូ កុំធ្វើតួ!`,
      `ប្រូៗ! ${name} ឆាតមកទៀតហើយ ថា៖ "${snippet}"... ចង់ដឹងអីទៀតហើយនៀក!`,
      `ហាសហា! ${name} ផ្ញើសារមកថា៖ "${snippet}"... ប្រយ័ត្នគេជេរណាប្រូ ឆាប់តបទៅ!`,
      `នែប្រូឯង! ${name} ឆាតមកថា៖ "${snippet}"... តបគេមួយម៉ាត់ទៅ កុំទុកឱ្យគេចាំយូរពេក!`,
      `ចុម! ដូចជាបន្ទាន់ម៉េះ ${name} ឆាតមកថា៖ "${snippet}"... ឆាប់មើលទៅប្រូ!`,
      `អូហូ! ${name} ផ្ញើសារមកថា៖ "${snippet}"... អានហើយឆ្លើយគេផងប្រូ!`,
      `តិចៗប្រូ! ${name} ឆាតមកថា៖ "${snippet}"... មុខជាមានការអីហើយ!`,
      `អេប្រូ! ${name} ឆាតមកថា៖ "${snippet}"... កុំធ្វើមិនដឹងមិនឮ គេឃើញ online ឥឡូវ!`
    ];
    return funnyAlertsWithMessage[Math.floor(Math.random() * funnyAlertsWithMessage.length)];
  }

  // Fallback if no specific message content
  const funnyAlertsGeneral = [
    `ចុមប្រូ! ${name} ឆាតមកហើយ! មើលតិចទៅក្រែងមានការបន្ទាន់!`,
    `អីយ៉ា! ${name} រកប្រូឯងហើយ! ឆ្លើយគេលឿនទៅ កុំធ្វើតួពេក!`,
    `ប្រូៗ! ${name} ឆាតមកទៀតហើយ! ប្រយ័ត្នគេខឹងណាប្រូ!`,
    `ហាសហា! ${name} ផ្ញើសារមកហើយ! ឆាប់តបគេទៅ ប្រយ័ត្នគេជេរ!`,
    `នែប្រូ! ${name} ឆាតមកហើយ! ឆាប់មើលទៅ កុំទុកឱ្យគេចាំយូរ!`
  ];
  return funnyAlertsGeneral[Math.floor(Math.random() * funnyAlertsGeneral.length)];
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

  // Sync native app icon badge number with total unread messages count
  useEffect(() => {
    let lastCount = -1;
    const syncBadge = () => {
      const dialogs = useDialogsStore.getState().dialogs;
      const total = dialogs.reduce((acc, d) => acc + (d.unreadCount > 0 ? d.unreadCount : 0), 0);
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

    const unsub = onMTProtoUpdate((ev) => {
      const updates = ev.updates ?? (ev.update ? [ev.update] : []);
      const users = (ev as any).users || [];
      const chats = (ev as any).chats || [];

      for (const u of updates as any[]) {
        let peerKey = '';
        let messageText = '';
        let mediaObj: any = null;
        let isOut = false;

        if (u._ === 'updateNewMessage' || u._ === 'updateNewChannelMessage') {
          if (!u.message) continue;
          isOut = Boolean(u.message.out);
          const p = u.message.peer_id;
          peerKey = p?.user_id ? `u_${p.user_id}` : p?.channel_id ? `c_${p.channel_id}` : p?.chat_id ? `g_${p.chat_id}` : '';
          messageText = u.message.message || '';
          mediaObj = u.message.media;
        } else if (u._ === 'updateShortMessage') {
          isOut = Boolean(u.out);
          peerKey = `u_${u.user_id}`;
          messageText = u.message || '';
        } else if (u._ === 'updateShortChatMessage') {
          isOut = Boolean(u.out);
          peerKey = `g_${u.chat_id}`;
          messageText = u.message || '';
        }

        // Ignore messages sent by ourselves
        if (isOut || !peerKey) continue;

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

        // Resolve Content Preview
        let body = messageText.trim();
        if (!body && mediaObj) {
          const parsed = parseMedia(mediaObj);
          body = getMediaPreviewLabel(parsed) || 'Sent an attachment';
        }
        if (!body) {
          body = 'New message';
        }

        // Compute unread count for badge
        const currentUnread = useDialogsStore.getState().dialogs.reduce(
          (acc, d) => acc + (d.unreadCount > 0 ? d.unreadCount : 0),
          0
        );

        showNativeNotification({
          title: chatTitle,
          body,
          chatId: peerKey,
          avatarUrl,
          avatarLetters: dialog?.avatarLetters || chatTitle.charAt(0),
          avatarColor: dialog?.avatarColor || '#3390EC',
          badge: currentUnread + 1,
        });

        // Funny Voice Notification: announce WHO sent the chat in authentic Google Khmer voice!
        const voiceNotifEnabled = useUIStore.getState().voiceNotifications ?? true;
        if (voiceNotifEnabled) {
          const funnySpeech = getFunnyVoiceAlert(chatTitle, body);
          speakText(funnySpeech).catch(() => {});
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
