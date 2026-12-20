import { Capacitor } from '@capacitor/core';
import { LocalNotifications, type Attachment } from '@capacitor/local-notifications';
import { PushNotifications } from '@capacitor/push-notifications';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Badge } from '@capawesome/capacitor-badge';
import { call } from '@/core/telegram/mtproto.client';
import { isMTProtoConfigured } from './telegram.real';
import { useDialogsStore } from '@/store/dialogs.store';

let initialized = false;
let notificationIdCounter = 1000;

/**
 * Set the red badge count number on the app icon (Home Screen)
 */
export async function setAppBadgeCount(count: number) {
  try {
    const validCount = Math.max(0, Math.floor(count));
    if (validCount <= 0) {
      await Badge.clear();
    } else {
      await Badge.set({ count: validCount });
    }
  } catch (err) {
    console.warn('[Badge] Set app icon badge error:', err);
  }
}

export async function initNotifications(
  onNotificationClick?: (chatId: string) => void,
  onHabitReminderClick?: (habitId: string) => void
) {
  if (initialized) return;
  initialized = true;

  if (!Capacitor.isNativePlatform()) {
    // Web / PWA browser notification fallback
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch {}
    }
    return;
  }

  try {
    // 1. Request Local Notification Permission (shows native iOS prompt with alert, sound, badge)
    const localPerm = await LocalNotifications.checkPermissions();
    if (localPerm.display !== 'granted') {
      await LocalNotifications.requestPermissions();
    }

    // 2. Request Badge Permissions explicitly
    try {
      const badgePerm = await Badge.checkPermissions();
      if (badgePerm.display !== 'granted') {
        await Badge.requestPermissions();
      }
    } catch (bErr) {
      console.warn('[Badge] Permission request notice:', bErr);
    }

    // 3. Request Remote Push Notification Permission
    const pushPerm = await PushNotifications.checkPermissions();
    if (pushPerm.receive !== 'granted') {
      const res = await PushNotifications.requestPermissions();
      if (res.receive === 'granted') {
        await PushNotifications.register();
      }
    } else {
      await PushNotifications.register();
    }

    // 4. Listen to APNs Device Token registration
    PushNotifications.addListener('registration', async (token) => {
      console.log('[Native Push] APNs Device Token:', token.value);
      if (isMTProtoConfigured() && token.value) {
        try {
          await call('account.registerDevice', {
            token_type: 1, // 1 = APNs
            token: token.value,
            app_sandbox: true,
            secret: new Uint8Array([]),
            other_uids: [],
          });
          console.log('[Native Push] Successfully registered APNs token with Telegram MTProto');
        } catch (e) {
          console.warn('[Native Push] MTProto account.registerDevice notice:', e);
        }
      }
    });

    PushNotifications.addListener('registrationError', (error) => {
      console.warn('[Native Push] APNs registration error:', error);
    });

    // 5. Handle notification click on iOS
    LocalNotifications.addListener('localNotificationActionPerformed', (notification) => {
      const extra = notification.notification.extra;
      const chatId = extra?.chatId;
      if (chatId && onNotificationClick) {
        onNotificationClick(chatId);
        return;
      }
      if (extra?.habitReminder && onHabitReminderClick) {
        onHabitReminderClick(typeof extra.habitId === 'string' ? extra.habitId : '');
      }
    });

    PushNotifications.addListener('pushNotificationActionPerformed', (notification) => {
      const chatId = notification.notification.data?.chatId;
      if (chatId && onNotificationClick) {
        onNotificationClick(chatId);
      }
    });
  } catch (err) {
    console.warn('[Native Notifications] Initialization error:', err);
  }
}

/**
 * Generate a rounded initials avatar as a Data URL if no photo URL is available
 */
function generateInitialsAvatarDataUrl(letters: string, bgColor: string): string {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    ctx.fillStyle = bgColor || '#3390EC';
    ctx.beginPath();
    ctx.arc(64, 64, 64, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 52px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((letters || '?').slice(0, 2).toUpperCase(), 64, 67);

    return canvas.toDataURL('image/jpeg', 0.9);
  } catch {
    return '';
  }
}

/**
 * Cache an avatar image to local filesystem so iOS UNNotificationAttachment can attach it
 */
async function cacheAvatarForAttachment(
  avatarUrl?: string,
  letters?: string,
  color?: string,
  key = 'sender'
): Promise<string | null> {
  try {
    let sourceUrl = avatarUrl;
    if (!sourceUrl && (letters || color)) {
      sourceUrl = generateInitialsAvatarDataUrl(letters || '?', color || '#3390EC');
    }

    if (!sourceUrl) return null;

    const filename = `avatar_${key.replace(/[^a-zA-Z0-9_]/g, '')}.jpg`;

    let base64Data = '';
    if (sourceUrl.startsWith('data:image')) {
      base64Data = sourceUrl.split(',')[1] || '';
    } else {
      const resp = await fetch(sourceUrl);
      const blob = await resp.blob();
      base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const res = reader.result as string;
          resolve(res.split(',')[1] || res);
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    }

    if (!base64Data) return null;

    await Filesystem.writeFile({
      path: filename,
      data: base64Data,
      directory: Directory.Cache,
    });

    const uriResult = await Filesystem.getUri({
      path: filename,
      directory: Directory.Cache,
    });

    return uriResult.uri;
  } catch (err) {
    console.warn('[Notification Avatar] Cache failed:', err);
    return null;
  }
}

export async function showNativeNotification(options: {
  title: string;
  body: string;
  chatId?: string;
  id?: number;
  avatarUrl?: string;
  avatarLetters?: string;
  avatarColor?: string;
  badge?: number;
  sound?: string | null;
}) {
  const notifId = options.id || ++notificationIdCounter;

  // Calculate unread badge count from dialogsStore if not explicitly passed
  let badgeCount = options.badge;
  if (badgeCount === undefined) {
    try {
      badgeCount = useDialogsStore.getState().dialogs.reduce(
        (acc, d) => acc + (d.unreadCount > 0 ? d.unreadCount : 0),
        0
      );
    } catch {
      badgeCount = 1;
    }
  }

  if (Capacitor.isNativePlatform()) {
    try {
      const attachments: Attachment[] = [];

      // Populate profile image attachment on iOS
      const fileUri = await cacheAvatarForAttachment(
        options.avatarUrl,
        options.avatarLetters,
        options.avatarColor,
        options.chatId || 'sender'
      );

      if (fileUri) {
        attachments.push({
          id: 'avatar',
          url: fileUri,
        });
      }

      await LocalNotifications.schedule({
        notifications: [
          {
            title: options.title,
            body: options.body,
            id: notifId,
            sound: options.sound === null ? undefined : (options.sound || 'default'),
            attachments: attachments.length > 0 ? attachments : undefined,
            extra: { chatId: options.chatId },
            badge: badgeCount > 0 ? badgeCount : undefined,
          },
        ],
      });

      // Update app icon badge number
      if (badgeCount !== undefined) {
        await setAppBadgeCount(badgeCount);
      }
    } catch (e) {
      console.warn('[Native Notifications] Could not schedule notification:', e);
    }
  } else if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      const iconUrl =
        options.avatarUrl ||
        generateInitialsAvatarDataUrl(options.avatarLetters || '?', options.avatarColor || '#3390EC') ||
        '/icons/icon-192x192.png';

      const notif = new Notification(options.title, {
        body: options.body,
        icon: iconUrl,
      });
      if (options.chatId) {
        notif.onclick = () => {
          window.focus();
          window.location.href = `/chat/${options.chatId}`;
        };
      }
    } catch {}
  }
}
