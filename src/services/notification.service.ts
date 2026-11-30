import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { PushNotifications } from '@capacitor/push-notifications';
import { call } from '@/core/telegram/mtproto.client';
import { isMTProtoConfigured } from './telegram.real';

let initialized = false;
let notificationIdCounter = 1000;

export async function initNotifications(onNotificationClick?: (chatId: string) => void) {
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
    // 1. Request Local Notification Permission (shows native iOS prompt)
    const localPerm = await LocalNotifications.checkPermissions();
    if (localPerm.display !== 'granted') {
      await LocalNotifications.requestPermissions();
    }

    // 2. Request Remote Push Notification Permission
    const pushPerm = await PushNotifications.checkPermissions();
    if (pushPerm.receive !== 'granted') {
      const res = await PushNotifications.requestPermissions();
      if (res.receive === 'granted') {
        await PushNotifications.register();
      }
    } else {
      await PushNotifications.register();
    }

    // 3. Listen to APNs Device Token registration
    PushNotifications.addListener('registration', async (token) => {
      console.log('[Native Push] APNs Device Token:', token.value);
      if (isMTProtoConfigured() && token.value) {
        try {
          // Register APNs token with Telegram server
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

    // 4. Handle notification click on iOS
    LocalNotifications.addListener('localNotificationActionPerformed', (notification) => {
      const chatId = notification.notification.extra?.chatId;
      if (chatId && onNotificationClick) {
        onNotificationClick(chatId);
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

export async function showNativeNotification(options: {
  title: string;
  body: string;
  chatId?: string;
  id?: number;
}) {
  const notifId = options.id || ++notificationIdCounter;

  if (Capacitor.isNativePlatform()) {
    try {
      await LocalNotifications.schedule({
        notifications: [
          {
            title: options.title,
            body: options.body,
            id: notifId,
            sound: 'default',
            extra: { chatId: options.chatId },
          },
        ],
      });
    } catch (e) {
      console.warn('[Native Notifications] Could not schedule notification:', e);
    }
  } else if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      const notif = new Notification(options.title, {
        body: options.body,
        icon: '/icons/icon-192x192.png',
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
