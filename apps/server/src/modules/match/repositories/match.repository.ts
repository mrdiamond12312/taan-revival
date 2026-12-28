import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MAX_EXP, TMedalCounts, TReward } from '@taan/game';
import { Repository } from 'typeorm';

import { MatchEntity } from '@/modules/match/domains/entities/match.entity';
import { UserEntity } from '@/modules/user/domains/entities/user.entity';

export type TPay = TReward & { medals?: TMedalCounts };
export type TProgress = Pick<UserEntity, 'id' | 'exp' | 'gold'>;

@Injectable()
export class MatchRepository {
  constructor(@InjectRepository(MatchEntity) private readonly matches: Repository<MatchEntity>) {}

  /** Saves a match and pays for it, both or neither. Returns what everyone paid has now. */
  create(match: Omit<MatchEntity, 'id'>, rewards: Map<string, TPay>): Promise<TProgress[]> {
    return this.matches.manager.transaction(async (manager) => {
      await manager.insert(MatchEntity, match);
      const paid: TProgress[] = [];
      for (const [id, reward] of rewards) paid.push(...(await this.pay(id, reward, manager)));
      return paid;
    });
  }

  /** Returns what the user has now, or nothing when they no longer exist. */
  async pay(
    id: string,
    { exp, gold, medals }: TPay,
    manager = this.matches.manager,
  ): Promise<TProgress[]> {
    // Added by the database, so that nothing paid at the same time is lost.
    const updated = await manager
      .createQueryBuilder()
      .update(UserEntity)
      .set({
        exp: () => `GREATEST(0, LEAST(exp + :exp, ${MAX_EXP}))`,
        gold: () => 'gold + :gold',
        ...(medals && {
          medalsDamage: () => 'medals_damage + :damage',
          medalsKills: () => 'medals_kills + :kills',
          medalsAssists: () => 'medals_assists + :assists',
        }),
      })
      .where({ id })
      .setParameters({ exp, gold, ...medals })
      .returning(['id', 'exp', 'gold'])
      .execute();
    return updated.raw as TProgress[];
  }
}
