import { Injectable } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import {
  getSoulPrice,
  MAX_SOUL_MATES,
  SOUL_POINTS,
  type TMatchState,
  type TRoom,
  type TSoulBonus,
} from '@taan/game';

import type { SoulMateEntity } from '@/modules/social/domains/entities/soul-mate.entity';
import { Proposals } from '@/modules/social/helpers/proposals';
import { SoulMateRepository } from '@/modules/social/repositories/soul-mate.repository';
import type { TPlayer } from '@/modules/user/domains/dtos/response/user.dto';
import { UserService } from '@/modules/user/services/user.service';

type TMate = Pick<SoulMateEntity, 'since' | 'total' | 'week'> & { player: TPlayer };

/** Monday, in UTC, as the community's public server counts weeks. */
const getWeekStart = (): string => {
  const now = new Date();
  now.setUTCDate(now.getUTCDate() - ((now.getUTCDay() + 6) % 7));
  return now.toISOString().slice(0, 10);
};

/** A refusal is a `WsException` whose message the player sees. */
@Injectable()
export class SoulMateService {
  private readonly proposals = new Proposals();

  constructor(
    private readonly soulMateRepository: SoulMateRepository,
    private readonly userService: UserService,
  ) {}

  async list(userId: string): Promise<{ mates: TMate[]; points: number; bonus: TSoulBonus }> {
    const [rows, [purse]] = await Promise.all([
      this.soulMateRepository.list(userId),
      this.soulMateRepository.findPurses([userId]),
    ]);
    const getMateId = (row: SoulMateEntity) => (row.userId === userId ? row.mateId : row.userId);
    const players = await this.userService.findPlayers(rows.map(getMateId));
    const weekStart = getWeekStart();
    return {
      mates: rows.flatMap((row) => {
        const player = players.find(({ id }) => id === getMateId(row));
        const week = row.weekStart === weekStart ? row.week : 0;
        return player ? { player, since: row.since, total: row.total, week } : [];
      }),
      points: purse?.soulPoints ?? 0,
      bonus: { exp: purse?.hasSoulExp ?? false, gold: purse?.hasSoulGold ?? false },
    };
  }

  async invite(userId: string, mateId: string): Promise<void> {
    if (mateId === userId) throw new WsException('This is you');
    const rows = await this.soulMateRepository.list(userId);
    if (rows.some((row) => row.userId === mateId || row.mateId === mateId)) {
      throw new WsException('You are soul mates already');
    }
    if (rows.length >= MAX_SOUL_MATES) throw new WsException('You have two soul mates already');
    if ((await this.soulMateRepository.list(mateId)).length >= MAX_SOUL_MATES) {
      throw new WsException('They have two soul mates already');
    }
    this.proposals.add(userId, mateId, undefined);
  }

  async answer(userId: string, askedBy: string, isAccepted: boolean): Promise<void> {
    if (!this.proposals.take(askedBy, userId)) throw new WsException('This was too long ago');
    if (!isAccepted) return;
    const outcome = await this.soulMateRepository.add(userId, askedBy);
    if (outcome === 'full') throw new WsException('One of you has two soul mates already');
  }

  remove(userId: string, mateId: string): Promise<void> {
    return this.soulMateRepository.remove(userId, mateId);
  }

  setBonus(userId: string, { exp, gold }: TSoulBonus): Promise<void> {
    return this.soulMateRepository.setBonus(userId, { hasSoulExp: exp, hasSoulGold: gold });
  }

  /** What those in the room want for their points, if they have enough of them. */
  async findBonuses({ mode, players }: TRoom): Promise<Record<string, TSoulBonus>> {
    if (mode === 'mission') return {};
    const people = players.filter(({ botLevel }) => !botLevel);
    const purses = await this.soulMateRepository.findPurses(people.map(({ id }) => id));
    return Object.fromEntries(
      purses.flatMap(({ id, soulPoints, hasSoulExp: exp, hasSoulGold: gold }) => {
        const team = people.find((player) => player.id === id)?.team;
        const size = players.filter((player) => player.team === team).length;
        const price = getSoulPrice(size, { exp, gold });
        return price > 0 && soulPoints >= price ? [[id, { exp, gold }]] : [];
      }),
    );
  }

  /** Returns whose points changed. */
  async settle({ mission, winner, characters, soulBonuses = {} }: TMatchState): Promise<string[]> {
    if (mission) return [];
    const costs = new Map(
      Object.entries(soulBonuses).map(([id, bonus]) => {
        const team = characters.find((character) => character.id === id)?.team;
        const size = characters.filter((character) => character.team === team).length;
        return [id, getSoulPrice(size, bonus)] as const;
      }),
    );
    const teams = ([1, 2] as const).map((team) => ({
      // Only those who saw the end. The ids of bots are nobody's.
      ids: characters.filter((o) => o.team === team && o.ghost !== null).map(({ id }) => id),
      points: winner === team ? SOUL_POINTS.win : SOUL_POINTS.loss,
    }));
    return this.soulMateRepository.settle(teams, costs);
  }
}
