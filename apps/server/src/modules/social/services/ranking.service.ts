import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import { RANKING_ROWS, type TRankingPage, type TRankingQuery } from '@taan/game';

import { getUpdateTimes } from '@/modules/social/helpers/get-update-times';
import { RankingRepository } from '@/modules/social/repositories/ranking.repository';
import { UserService } from '@/modules/user/services/user.service';

@Injectable()
export class RankingService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(RankingService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly rankingRepository: RankingRepository,
    private readonly userService: UserService,
  ) {}

  /** The server may have been off at the time of an update. */
  async onApplicationBootstrap(): Promise<void> {
    const updatedAt = await this.rankingRepository.findLastUpdate();
    if ((updatedAt?.getTime() ?? 0) < getUpdateTimes(Date.now()).last) await this.update();
    this.wait();
  }

  onModuleDestroy(): void {
    clearTimeout(this.timer);
  }

  update(): Promise<void> {
    return this.rankingRepository.update();
  }

  findRank(userId: string): Promise<number | null> {
    return this.rankingRepository.findRank(userId);
  }

  async getPage(userId: string, query: TRankingQuery): Promise<TRankingPage> {
    const foundId = await this.search(query);
    const foundRank = foundId ? await this.rankingRepository.findRank(foundId) : null;
    if (!('page' in query) && !foundRank) throw new WsException('Nobody was found');
    const [count, ownRank] = await Promise.all([
      this.rankingRepository.count(),
      this.rankingRepository.findRank(userId),
    ]);
    const pageCount = Math.max(1, Math.ceil(count / RANKING_ROWS));
    const wanted = 'page' in query ? query.page : Math.floor(((foundRank ?? 1) - 1) / RANKING_ROWS);
    const page = Math.min(wanted, pageCount - 1);
    const rows = await this.rankingRepository.list(page * RANKING_ROWS, RANKING_ROWS);
    return { rows, page, pageCount, ownRank, ...(foundId && { foundId }) };
  }

  private async search(query: TRankingQuery): Promise<string | undefined> {
    if ('name' in query) return (await this.userService.findPlayerByName(query.name))?.id;
    if ('rank' in query) return this.rankingRepository.findIdByRank(query.rank);
    return undefined;
  }

  private wait(): void {
    const now = Date.now();
    this.timer = setTimeout(
      () => {
        this.update()
          .catch((error: unknown) => {
            this.logger.error(error);
          })
          .finally(() => {
            this.wait();
          });
      },
      getUpdateTimes(now).next - now,
    );
  }
}
