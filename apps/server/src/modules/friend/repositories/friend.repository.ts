import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';

import { FriendshipEntity } from '@/modules/friend/domains/entities/friendship.entity';
import { isUniqueViolation } from '@/shared/database/is-unique-violation';

@Injectable()
export class FriendRepository {
  constructor(
    @InjectRepository(FriendshipEntity) private readonly friendships: Repository<FriendshipEntity>,
  ) {}

  /** Requests from and to this user too. */
  list(userId: string): Promise<FriendshipEntity[]> {
    return this.friendships.find({ where: [{ userId }, { friendId: userId }] });
  }

  /** Friends among these users, without requests. */
  listAmong(userIds: string[]): Promise<FriendshipEntity[]> {
    const ids = In(userIds);
    return this.friendships.find({ where: { userId: ids, friendId: ids, isAccepted: true } });
  }

  /** False when one of the two asked in the meantime. */
  async ask(userId: string, friendId: string): Promise<boolean> {
    try {
      await this.friendships.insert({ userId, friendId });
      return true;
    } catch (error) {
      if (isUniqueViolation(error)) return false;
      throw error;
    }
  }

  /** False when the request is gone. */
  async accept(userId: string, askedBy: string): Promise<boolean> {
    const request = { userId: askedBy, friendId: userId };
    return Boolean((await this.friendships.update(request, { isAccepted: true })).affected);
  }

  async remove(userId: string, friendId: string): Promise<void> {
    await this.friendships.delete({ userId, friendId });
    await this.friendships.delete({ userId: friendId, friendId: userId });
  }
}
