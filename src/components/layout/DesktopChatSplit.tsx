'use client';

import { MessageCircle } from 'lucide-react';
import ChatListScreen from '@/features/chat-list/ChatListScreen';

interface DesktopChatSplitProps {
  mode: 'list' | 'chat';
  children?: React.ReactNode;
}

export function DesktopChatSplit({ mode, children }: DesktopChatSplitProps) {
  if (mode === 'list') {
    return (
      <div className="flex-1 min-h-0 flex w-full overflow-hidden">
        <div className="w-full md:w-80 lg:w-[360px] shrink-0 md:border-r md:border-tg-border/15 flex flex-col min-h-0 overflow-hidden">
          <ChatListScreen />
        </div>
        <div className="hidden md:flex flex-1 min-w-0 flex-col items-center justify-center bg-tg-bg text-center p-6">
          <div className="w-16 h-16 rounded-full bg-tg-surface border border-tg-border/20 flex items-center justify-center mb-3">
            <MessageCircle className="w-7 h-7 text-tg-blue" />
          </div>
          <p className="text-sm font-semibold text-tg-text">Select a chat to start messaging</p>
          <p className="text-xs text-tg-text-secondary mt-1">
            Your conversations stay open side-by-side on tablet and laptop
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex w-full overflow-hidden">
      <div className="hidden md:flex md:w-80 lg:w-[360px] shrink-0 border-r border-tg-border/15 flex-col min-h-0 overflow-hidden">
        <ChatListScreen />
      </div>
      <div className="flex-1 min-w-0 flex flex-col min-h-0 overflow-hidden">
        {children}
      </div>
    </div>
  );
}
