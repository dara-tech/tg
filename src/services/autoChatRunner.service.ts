import { useAutoChatStore, type AutoChatRepeat, type AutoChatSchedule } from '@/store/autoChat.store';
import { isMTProtoConfigured, sendRealTextMessage } from '@/services/telegram.real';
import { useDialogsStore } from '@/store/dialogs.store';
import { toast } from '@/components/ui/Toast';

let running = false;

const REPEAT_STEP_MS: Record<'2h' | '3h' | '4h' | '6h', number> = {
  '2h': 2 * 3_600_000,
  '3h': 3 * 3_600_000,
  '4h': 4 * 3_600_000,
  '6h': 6 * 3_600_000,
};

/** Next send time for a repeating schedule, always strictly in the future. */
export function nextSendAt(schedule: Pick<AutoChatSchedule, 'repeat' | 'scheduledAt'>, now: number): number | undefined {
  const repeat: AutoChatRepeat = schedule.repeat ?? 'once';
  if (repeat === 'once') return undefined;

  if (repeat === 'daily') {
    const next = new Date(schedule.scheduledAt);
    while (next.getTime() <= now) next.setDate(next.getDate() + 1);
    return next.getTime();
  }

  const step = REPEAT_STEP_MS[repeat];
  let next = schedule.scheduledAt + step;
  if (next <= now) next += Math.ceil((now - next) / step) * step;
  return next;
}

/**
 * Sends every active schedule whose time has arrived, to all of its targets.
 * Failures stop the schedule (no retry) so nobody receives a message twice.
 * Repeating schedules stay active and move to their next slot.
 */
export async function runDueAutoChats(): Promise<number> {
  if (running) return 0;
  const due = useAutoChatStore
    .getState()
    .schedules.filter((s) => s.status === 'active' && s.scheduledAt <= Date.now());
  if (due.length === 0) return 0;

  running = true;
  let delivered = 0;
  try {
    for (const schedule of due) {
      const { updateSchedule } = useAutoChatStore.getState();
      const message = schedule.message.trim();
      const targets = schedule.targets ?? [];

      if (!isMTProtoConfigured()) {
        updateSchedule(schedule.id, {
          status: 'stopped',
          lastError: 'Telegram is not connected. Sign in again, then execute.',
        });
        toast('Auto chat stopped: Telegram is not connected', 'error');
        continue;
      }
      if (!message || targets.length === 0) {
        updateSchedule(schedule.id, {
          status: 'stopped',
          lastError: !message ? 'Message is empty.' : 'No target chats selected.',
        });
        continue;
      }

      const failed: string[] = [];
      let sent = 0;
      for (const target of targets) {
        try {
          await sendRealTextMessage(target.id, message, target.accessHash ?? '0');
          useDialogsStore
            .getState()
            .updateLastMessage(target.id, message, Math.floor(Date.now() / 1000), true);
          sent += 1;
          delivered += 1;
        } catch {
          failed.push(target.title);
        }
      }

      const now = Date.now();
      if (failed.length > 0) {
        updateSchedule(schedule.id, {
          status: 'stopped',
          lastSentAt: sent > 0 ? now : schedule.lastSentAt,
          lastError:
            sent === 0
              ? `Could not send to ${failed.join(', ')}.`
              : `Sent to ${sent}, failed for ${failed.join(', ')}.`,
        });
        toast(`Auto chat stopped — failed for ${failed.join(', ')}`, 'error');
        continue;
      }

      if ((schedule.repeat ?? 'once') === 'once') {
        updateSchedule(schedule.id, { status: 'sent', sentAt: now, lastSentAt: now });
      } else {
        const next = nextSendAt(schedule, now) ?? schedule.scheduledAt;
        updateSchedule(schedule.id, {
          status: 'active',
          lastSentAt: now,
          scheduledAt: next,
        });
      }
      toast(
        sent > 1 ? `Auto chat sent to ${sent} chats` : `Auto chat sent to ${targets[0].title}`,
        'success'
      );
    }
  } finally {
    running = false;
  }
  return delivered;
}

export const AUTO_CHAT_TICK_MS = 15_000;
