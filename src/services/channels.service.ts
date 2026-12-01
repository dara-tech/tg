'use client';
import type { TelegramClient } from '@/core/telegram/client';

export class ChannelsService {
  constructor(private client: TelegramClient) {}

  private toInputChannel(channelId: number | string, accessHash: string | bigint = 0n) {
    return {
      _: 'inputChannel' as const,
      channel_id: Number(channelId),
      access_hash: typeof accessHash === 'bigint' ? accessHash : BigInt(accessHash || '0'),
    };
  }

  private toInputPeerChannel(channelId: number | string, accessHash: string | bigint = 0n) {
    return {
      _: 'inputPeerChannel' as const,
      channel_id: Number(channelId),
      access_hash: typeof accessHash === 'bigint' ? accessHash : BigInt(accessHash || '0'),
    };
  }

  async getChannels(ids: Array<{ id: number | string; accessHash?: string | bigint }>) {
    return this.client.call('channels.getChannels', {
      id: ids.map((c) => this.toInputChannel(c.id, c.accessHash ?? 0n)),
    });
  }

  async getFullChannel(channelId: number | string, accessHash: string | bigint = 0n) {
    return this.client.call('channels.getFullChannel', {
      channel: this.toInputChannel(channelId, accessHash),
    });
  }

  async joinChannel(channelId: number | string, accessHash: string | bigint = 0n) {
    return this.client.call('channels.joinChannel', {
      channel: this.toInputChannel(channelId, accessHash),
    });
  }

  async leaveChannel(channelId: number | string, accessHash: string | bigint = 0n) {
    return this.client.call('channels.leaveChannel', {
      channel: this.toInputChannel(channelId, accessHash),
    });
  }

  async getMessagesViews(
    channelId: number | string,
    accessHash: string | bigint,
    msgIds: number[],
    increment = true
  ) {
    if (!msgIds.length) return null;
    return this.client.call('messages.getMessagesViews', {
      peer: this.toInputPeerChannel(channelId, accessHash),
      id: msgIds,
      increment,
    });
  }
}
