import { useAutoChatStore } from '@/store/autoChat.store';
import { isMTProtoConfigured, sendRealTextMessage } from '@/services/telegram.real';
import { useDialogsStore } from '@/store/dialogs.store';
import { toast } from '@/components/ui/Toast';

let running = false;

/**
 * Sends every active schedule whose time has arrived.
 * Failed sends are stopped (not retried) to avoid double-sending a message
 * that the server may already have accepted.
 */
export async function runDueAutoChats(): Promise<number> {
  if (running) return 0;
  const due = useAutoChatStore
    .getState()
    .schedules.filter((s) => s.status === 'active' && s.scheduledAt <= Date.now());
  if (due.length === 0) return 0;

  running = true;
  let sent = 0;
  try {
    for (const schedule of due) {
      const { updateSchedule } = useAutoChatStore.getState();
      try {
        if (!isMTProtoConfigured()) {
          throw new Error('Telegram is not connected. Sign in again, then execute.');
        }
        const message = schedule.message.trim();
        if (!message) throw new Error('Message is empty.');
        await sendRealTextMessage(schedule.target.id, message, schedule.target.accessHash ?? '0');
        updateSchedule(schedule.id, { status: 'sent', sentAt: Date.now(), lastError: undefined });
        useDialogsStore
          .getState()
          .updateLastMessage(schedule.target.id, message, Math.floor(Date.now() / 1000), true);
        toast(`Auto chat sent to ${schedule.target.title}`, 'success');
        sent += 1;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        updateSchedule(schedule.id, { status: 'stopped', lastError: message });
        toast(`Auto chat to ${schedule.target.title} failed`, 'error');
      }
    }
  } finally {
    running = false;
  }
  return sent;
}

export const AUTO_CHAT_TICK_MS = 15_000;
