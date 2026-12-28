import { Injectable } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import { MAX_FRIENDS } from '@taan/game';

import { FriendRepository } from '@/modules/friend/repositories/friend.repository';
import type { TPlayer } from '@/modules/user/domains/dtos/response/user.dto';
import { UserService } from '@/modules/user/services/user.service';

/** A refusal is a `WsException` whose message the player sees. */
@Injectable()
export class FriendService {
  constructor(
    private readonly friendRepository: FriendRepository,
    private readonly userService: UserService,
  ) {}

  /** `requests` are from those who wait for this user's answer. */
  async list(userId: string): Promise<{ friends: TPlayer[]; requests: TPlayer[] }> {
    const rows = await this.friendRepository.list(userId);
    const friendIds = rows
      .filter(({ isAccepted }) => isAccepted)
      .map((row) => (row.userId === userId ? row.friendId : row.userId));
    const requestIds = rows
      .filter((row) => !row.isAccepted && row.friendId === userId)
      .map((row) => row.userId);
    const [friends, requests] = await Promise.all([
      this.userService.findPlayers(friendIds),
      this.userService.findPlayers(requestIds),
    ]);
    return { friends, requests };
  }

  /** Every two of these users who are friends. */
  async findPairs(userIds: string[]): Promise<[string, string][]> {
    const rows = await this.friendRepository.listAmong(userIds);
    return rows.map(({ userId, friendId }) => [userId, friendId]);
  }

  /** Accepts when the other one asked first. */
  async add(
    userId: string,
    name: string,
  ): Promise<{ friendId: string; outcome: 'asked' | 'accepted' }> {
    const friend = await this.userService.findPlayerByName(name);
    if (!friend) throw new WsException('Nobody has this name');
    const { id: friendId } = friend;
    if (friendId === userId) throw new WsException('This is you');

    const rows = await this.friendRepository.list(userId);
    const known = rows.find((row) => row.userId === friendId || row.friendId === friendId);
    if (known?.isAccepted) throw new WsException('You are friends already');
    if (known?.userId === userId) throw new WsException('You have asked them already');
    // Requests from others do not count, or strangers could fill the list.
    const own = rows.filter((row) => row.isAccepted || row.userId === userId);
    if (own.length >= MAX_FRIENDS) throw new WsException('Your list of friends is full');

    const isDone = known
      ? await this.friendRepository.accept(userId, friendId)
      : await this.friendRepository.ask(userId, friendId);
    if (!isDone) throw new WsException('Something just changed, try again');
    return { friendId, outcome: known ? 'accepted' : 'asked' };
  }

  /** Also refuses a request. */
  remove(userId: string, friendId: string): Promise<void> {
    return this.friendRepository.remove(userId, friendId);
  }
}
