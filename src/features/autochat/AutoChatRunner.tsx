import { useEffect } from 'react';
import { AUTO_CHAT_TICK_MS, runDueAutoChats } from '@/services/autoChatRunner.service';

export function AutoChatRunner() {
  useEffect(() => {
    let disposed = false;
    const tick = () => {
      if (!disposed) void runDueAutoChats();
    };
    tick();
    const id = setInterval(tick, AUTO_CHAT_TICK_MS);
    return () => {
      disposed = true;
      clearInterval(id);
    };
  }, []);
  return null;
}
