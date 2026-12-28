import { Injectable } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';

/** Nobody may send others more messages or requests than `count` within `period` milliseconds. */
export const CHAT_LIMIT = { count: 5, period: 5000 };

@Injectable()
export class ChatLimitService {
  /** When each user sent their last messages. By user, so that a new connection does not help. */
  private readonly times = new Map<string, number[]>();

  check(userId: string): void {
    const now = Date.now();
    const times = (this.times.get(userId) ?? []).filter((at) => now - at < CHAT_LIMIT.period);
    if (times.length >= CHAT_LIMIT.count) throw new WsException('Not so fast');
    this.times.set(userId, [...times, now]);
  }
}
