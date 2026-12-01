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

  // ── Forum Topics (Supergroup Topics) ──────────────────────────────────────
  async getForumTopics(
    channelId: number | string,
    accessHash: string | bigint,
    opts: { q?: string; offsetDate?: number; offsetId?: number; offsetTopic?: number; limit?: number } = {}
  ) {
    return this.client.call('channels.getForumTopics', {
      channel: this.toInputChannel(channelId, accessHash),
      q: opts.q ?? '',
      offset_date: opts.offsetDate ?? 0,
      offset_id: opts.offsetId ?? 0,
      offset_topic: opts.offsetTopic ?? 0,
      limit: opts.limit ?? 50,
    });
  }

  async createForumTopic(
    channelId: number | string,
    accessHash: string | bigint,
    title: string,
    iconColor?: number
  ) {
    return this.client.call('channels.createForumTopic', {
      channel: this.toInputChannel(channelId, accessHash),
      title,
      ...(iconColor !== undefined ? { icon_color: iconColor } : {}),
      random_id: BigInt(Date.now()) * 1000n + BigInt(Math.floor(Math.random() * 1000)),
    });
  }

  async editForumTopic(
    channelId: number | string,
    accessHash: string | bigint,
    topicId: number,
    opts: { title?: string; closed?: boolean; hidden?: boolean }
  ) {
    return this.client.call('channels.editForumTopic', {
      channel: this.toInputChannel(channelId, accessHash),
      topic_id: topicId,
      ...opts,
    });
  }

  async getTopicReplies(
    channelId: number | string,
    accessHash: string | bigint,
    topicId: number,
    offsetId = 0,
    limit = 50
  ) {
    return this.client.call('messages.getReplies', {
      peer: this.toInputPeerChannel(channelId, accessHash),
      msg_id: topicId,
      offset_id: offsetId,
      offset_date: 0,
      add_offset: 0,
      limit,
      max_id: 0,
      min_id: 0,
      hash: 0n,
    });
  }
}
