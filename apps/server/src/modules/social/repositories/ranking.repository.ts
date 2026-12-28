import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { TRankingRow } from '@taan/game';
import { Repository } from 'typeorm';

import { RankingEntity } from '@/modules/social/domains/entities/ranking.entity';
import { UserEntity } from '@/modules/user/domains/entities/user.entity';

@Injectable()
export class RankingRepository {
  constructor(
    @InjectRepository(RankingEntity) private readonly rankings: Repository<RankingEntity>,
  ) {}

  /** Everyone with a character, by experience and then by who was here first. */
  async update(): Promise<void> {
    await this.rankings.query(`
      INSERT INTO rankings (user_id, rank, change, exp, updated_at)
      SELECT now_ranked.id, now_ranked.rank, coalesce(old.rank - now_ranked.rank, 0),
        now_ranked.exp, now()
      FROM (
        SELECT id, exp, row_number() OVER (ORDER BY exp DESC, created_at, id) AS rank
        FROM users WHERE name IS NOT NULL
      ) AS now_ranked
      LEFT JOIN rankings AS old ON old.user_id = now_ranked.id
      ON CONFLICT (user_id) DO UPDATE SET
        rank = excluded.rank, change = excluded.change, exp = excluded.exp,
        updated_at = excluded.updated_at`);
  }

  async findLastUpdate(): Promise<Date | null> {
    const [row] = await this.rankings.find({ order: { updatedAt: 'DESC' }, take: 1 });
    return row?.updatedAt ?? null;
  }

  count(): Promise<number> {
    return this.rankings.count();
  }

  async findRank(userId: string): Promise<number | null> {
    return (await this.rankings.findOneBy({ userId }))?.rank ?? null;
  }

  async findIdByRank(rank: number): Promise<string | undefined> {
    return (await this.rankings.findOneBy({ rank }))?.userId;
  }

  list(skip: number, take: number): Promise<TRankingRow[]> {
    return this.rankings
      .createQueryBuilder('ranking')
      .innerJoin(UserEntity, 'player', 'player.id = ranking.userId')
      .select('ranking.userId', 'id')
      .addSelect('player.name', 'name')
      .addSelect('ranking.rank', 'rank')
      .addSelect('ranking.change', 'change')
      .addSelect('ranking.exp', 'exp')
      .orderBy('ranking.rank')
      .offset(skip)
      .limit(take)
      .getRawMany<TRankingRow>();
  }
}
