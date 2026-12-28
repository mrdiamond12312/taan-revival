import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MAX_SOUL_MATES } from '@taan/game';
import { EntityManager, In, Repository } from 'typeorm';

import { SoulMateEntity } from '@/modules/social/domains/entities/soul-mate.entity';
import { UserEntity } from '@/modules/user/domains/entities/user.entity';

export type TSoulPurse = Pick<UserEntity, 'id' | 'soulPoints' | 'hasSoulExp' | 'hasSoulGold'>;

const THIS_WEEK = "date_trunc('week', now() AT TIME ZONE 'UTC')::date";

const sortPair = (one: string, other: string): { userId: string; mateId: string } =>
  one < other ? { userId: one, mateId: other } : { userId: other, mateId: one };

const listOf = (manager: EntityManager, userId: string): Promise<SoulMateEntity[]> =>
  manager.find(SoulMateEntity, {
    where: [{ userId }, { mateId: userId }],
    order: { since: 'ASC' },
  });

@Injectable()
export class SoulMateRepository {
  constructor(
    @InjectRepository(SoulMateEntity) private readonly mates: Repository<SoulMateEntity>,
  ) {}

  list(userId: string): Promise<SoulMateEntity[]> {
    return listOf(this.mates.manager, userId);
  }

  findPurses(userIds: string[]): Promise<TSoulPurse[]> {
    return this.mates.manager.find(UserEntity, {
      select: { id: true, soulPoints: true, hasSoulExp: true, hasSoulGold: true },
      where: { id: In(userIds) },
    });
  }

  async setBonus(userId: string, bonus: { hasSoulExp: boolean; hasSoulGold: boolean }) {
    await this.mates.manager.update(UserEntity, { id: userId }, bonus);
  }

  /** `full` when one of them has as many as they can. */
  add(one: string, other: string): Promise<'added' | 'known' | 'full'> {
    return this.mates.manager.transaction(async (manager) => {
      // Always in the same order, so that two of these never wait for each other.
      await manager.find(UserEntity, {
        select: { id: true },
        where: { id: In([one, other]) },
        order: { id: 'ASC' },
        lock: { mode: 'pessimistic_write' },
      });
      const pair = sortPair(one, other);
      if (await manager.existsBy(SoulMateEntity, pair)) return 'known';
      const counts = [await listOf(manager, one), await listOf(manager, other)];
      if (counts.some(({ length }) => length >= MAX_SOUL_MATES)) return 'full';
      await manager.insert(SoulMateEntity, pair);
      return 'added';
    });
  }

  async remove(one: string, other: string): Promise<void> {
    await this.mates.delete(sortPair(one, other));
  }

  /**
   * After a match: gives points to every pair of soul mates in `teams`, and takes what those who used
   * their points owe. All of it, or nothing. Returns whose points changed.
   */
  settle(
    teams: { ids: string[]; points: number }[],
    costs: Map<string, number>,
  ): Promise<string[]> {
    return this.mates.manager.transaction(async (manager) => {
      const changed = new Set(costs.keys());
      // Always in the same order, as above.
      const ids = [...new Set([...teams.flatMap((team) => team.ids), ...costs.keys()])];
      await manager.find(UserEntity, {
        select: { id: true },
        where: { id: In(ids) },
        order: { id: 'ASC' },
        lock: { mode: 'pessimistic_write' },
      });
      for (const [id, cost] of costs) {
        await manager.update(
          UserEntity,
          { id },
          {
            soulPoints: () => `greatest(0, soul_points - ${Math.trunc(cost)})`,
          },
        );
      }
      for (const { ids: team, points } of teams) {
        const pairs = await manager.findBy(SoulMateEntity, { userId: In(team), mateId: In(team) });
        for (const { userId, mateId } of pairs) {
          const added = Math.trunc(points);
          await manager.update(
            SoulMateEntity,
            { userId, mateId },
            {
              total: () => `total + ${added}`,
              week: () => `CASE WHEN week_start = ${THIS_WEEK} THEN week ELSE 0 END + ${added}`,
              weekStart: () => THIS_WEEK,
            },
          );
          await manager.increment(UserEntity, { id: In([userId, mateId]) }, 'soulPoints', added);
          changed.add(userId).add(mateId);
        }
      }
      return [...changed];
    });
  }
}
