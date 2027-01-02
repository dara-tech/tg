import { lazy } from 'react';

export const ToolsScreen = lazy(() => import('@/features/tools/ToolsScreen'));
export const AiScreen = lazy(() => import('@/features/ai/AiScreen'));
export const CalendarScreen = lazy(() => import('@/features/calendar/CalendarScreen'));
export const MeetingsScreen = lazy(() => import('@/features/meetings/MeetingsScreen'));
export const SettingsScreen = lazy(() => import('@/features/settings/SettingsScreen'));
export const ConversationScreen = lazy(() => import('@/features/conversations/ConversationScreen'));
export const NewGroupScreen = lazy(() => import('@/features/chat-list/NewGroupScreen'));
export const PlannerScreen = lazy(() => import('@/features/planner/PlannerScreen'));
export const AutoChatScreen = lazy(() => import('@/features/autochat/AutoChatScreen'));
export const ErpScreen = lazy(() => import('@/features/erp/ErpScreen'));
export const AntigravityRemoteScreen = lazy(() => import('@/features/antigravity/AntigravityRemoteScreen'));
export const YouTubeScreen = lazy(() => import('@/features/youtube/YouTubeScreen'));
export const DailymotionScreen = lazy(() => import('@/features/dailymotion/DailymotionScreen'));
export const StoreScreen = lazy(() => import('@/features/store/StoreScreen'));
export const MissionsScreen = lazy(() => import('@/features/missions/MissionsScreen'));
export const TodayScreen = lazy(() => import('@/features/today/TodayScreen'));
export const VoiceTranscribeScreen = lazy(() => import('@/features/transcribe/VoiceTranscribeScreen'));
export const PhotographyScreen = lazy(() => import('@/features/photography/PhotographyScreen'));
export const PhotosScreen = lazy(() => import('@/features/photography/PhotosScreen'));
export const DriveScreen = lazy(() => import('@/features/drive/DriveScreen'));
export const MusicScreen = lazy(() => import('@/features/music/MusicScreen'));
export const NearbyScreen = lazy(() => import('@/features/nearby/NearbyScreen'));
export const HabitSavingScreen = lazy(() => import('@/features/habits/HabitSavingScreen'));
export const FitnessScreen = lazy(() => import('@/features/fitness/FitnessScreen'));
export const NotesScreen = lazy(() => import('@/features/notes/NotesScreen'));
export const BookHubScreen = lazy(() => import('@/features/books/BookHubScreen'));
export const MonthlySpendingScreen = lazy(() => import('@/features/spending/MonthlySpendingScreen'));
export const NchadsContactsScreen = lazy(() => import('@/features/nchads/NchadsContactsScreen'));
export const TimesheetScreen = lazy(() => import('@/features/timesheet/TimesheetScreen'));
export const PreartScreen = lazy(() => import('@/features/preart/PreartScreen'));
export const ProfileScreen = lazy(() => import('@/features/profile/ProfileScreen'));
export const QrScannerScreen = lazy(() => import('@/features/qr-scanner/QrScannerScreen'));
export const SearchScreen = lazy(() => import('@/features/search/SearchScreen'));
export const RouteAiAssistant = lazy(() =>
  import('@/components/ai/RouteAiAssistant').then((m) => ({ default: m.RouteAiAssistant }))
);

const PREFETCH_LOADERS: Array<() => Promise<unknown>> = [
  () => import('@/features/tools/ToolsScreen'),
  () => import('@/features/ai/AiScreen'),
  () => import('@/features/calendar/CalendarScreen'),
  () => import('@/features/meetings/MeetingsScreen'),
  () => import('@/features/settings/SettingsScreen'),
  () => import('@/features/conversations/ConversationScreen'),
  () => import('@/features/photography/PhotographyScreen'),
  () => import('@/features/photography/PhotosScreen'),
  () => import('@/features/notes/NotesScreen'),
  () => import('@/features/music/MusicScreen'),
  () => import('@/features/drive/DriveScreen'),
  () => import('@/features/profile/ProfileScreen'),
  () => import('@/features/search/SearchScreen'),
];

type IdleWindow = Window & {
  requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
};

function scheduleIdle(fn: () => void, timeout: number): void {
  const w = window as IdleWindow;
  if (w.requestIdleCallback) w.requestIdleCallback(fn, { timeout });
  else setTimeout(fn, Math.min(timeout, 600));
}

/** Warm the most-used route chunks after first paint so navigation feels native. */
export function prefetchRouteChunks(): void {
  if (typeof window === 'undefined') return;
  let index = 0;
  const run = () => {
    if (index >= PREFETCH_LOADERS.length) return;
    const loader = PREFETCH_LOADERS[index++];
    loader()
      .catch(() => {})
      .finally(() => scheduleIdle(run, 1500));
  };
  const start = () => scheduleIdle(run, 2500);
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
}
