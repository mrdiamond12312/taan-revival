import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { type TAbility, type TBingoReward } from '@taan/game';
import { EntityManager, Repository } from 'typeorm';

import { BingoCardEntity } from '@/modules/wardrobe/domains/entities/bingo-card.entity';
import { OwnedGemEntity } from '@/modules/wardrobe/domains/entities/owned-gem.entity';
import { OwnedItemEntity } from '@/modules/wardrobe/domains/entities/owned-item.entity';
import { OwnedJewelryEntity } from '@/modules/wardrobe/domains/entities/owned-jewelry.entity';
import {
  addGems,
  changeAlone,
  pay,
  type TPrice,
} from '@/modules/wardrobe/repositories/helpers/change-user';

/** What a cell takes: a gem, or this ring of the user's. */
export type TFilling = { kind: 'gem' | 'ring'; itemId: number; jewelryId?: number };
/** What a reward is, with what was drawn for jewelry. */
export type TPrize = { kind: 'gem' | 'outfit' } | { kind: 'jewelry'; abilities: TAbility[] };

@Injectable()
export class BingoRepository {
  constructor(
    @InjectRepository(BingoCardEntity) private readonly cards: Repository<BingoCardEntity>,
    @InjectRepository(OwnedGemEntity) private readonly gems: Repository<OwnedGemEntity>,
  ) {}

  listCards(userId: string): Promise<BingoCardEntity[]> {
    return this.cards.find({ where: { userId }, order: { id: 'ASC' } });
  }

  listGems(userId: string): Promise<OwnedGemEntity[]> {
    return this.gems.find({ where: { userId }, order: { itemId: 'ASC' } });
  }

  buyCard(
    userId: string,
    card: { cardId: number; reward: TBingoReward },
    price: TPrice,
    limit: number,
  ): Promise<'bought' | 'full' | 'poor'> {
    return changeAlone(this.cards.manager, userId, async (manager) => {
      if ((await manager.countBy(BingoCardEntity, { userId })) >= limit) return 'full';
      if (!(await pay(manager, userId, price))) return 'poor';
      await manager.insert(BingoCardEntity, { ...card, userId });
      return 'bought';
    });
  }

  buyGems(userId: string, itemId: number, count: number, price: TPrice): Promise<boolean> {
    return changeAlone(this.cards.manager, userId, async (manager) => {
      if (!(await pay(manager, userId, price))) return false;
      await addGems(manager, userId, itemId, count);
      return true;
    });
  }

  async deleteCard(userId: string, id: number): Promise<boolean> {
    return Boolean((await this.cards.delete({ userId, id })).affected);
  }

  /** `getFilling` is asked for the card as it is once nobody else changes it, and may throw. */
  fill(
    userId: string,
    id: number,
    cell: number,
    getFilling: (card: BingoCardEntity) => TFilling,
  ): Promise<'filled' | 'missing'> {
    return this.changeCard(userId, id, async (manager, card) => {
      if (!(await this.take(manager, userId, getFilling(card)))) return 'missing';
      await manager.update(BingoCardEntity, { id }, { filled: [...card.filled, cell] });
      return 'filled';
    });
  }

  /** Hands over what a card gives, and takes the card. `getPrize` is as `getFilling` in `fill`. */
  claim(
    userId: string,
    id: number,
    getPrize: (card: BingoCardEntity) => TPrize,
  ): Promise<'given' | 'owned' | 'missing'> {
    return this.changeCard(userId, id, async (manager, card) => {
      const prize = getPrize(card);
      const { itemId, count } = card.reward;
      if (prize.kind === 'gem') await addGems(manager, userId, itemId, count);
      if (prize.kind === 'jewelry') {
        const { abilities } = prize;
        await manager.insert(OwnedJewelryEntity, { userId, itemId, abilities });
      }
      if (prize.kind === 'outfit') {
        const owned = await manager.findOneBy(OwnedItemEntity, { userId, itemId });
        if (owned && !owned.expiresAt) return 'owned';
        // What someone has for a while becomes theirs for good.
        if (owned) await manager.update(OwnedItemEntity, { userId, itemId }, { expiresAt: null });
        else await manager.insert(OwnedItemEntity, { userId, itemId });
      }
      await manager.delete(BingoCardEntity, { id });
      return 'given';
    });
  }

  private async take(
    manager: EntityManager,
    userId: string,
    { kind, itemId, jewelryId }: TFilling,
  ): Promise<boolean> {
    if (kind === 'ring') {
      if (jewelryId === undefined) return false;
      // One that is worn has to be taken off first.
      const ring = { id: jewelryId, userId, itemId, isWorn: false };
      return Boolean((await manager.delete(OwnedJewelryEntity, ring)).affected);
    }
    const gem = await manager.findOneBy(OwnedGemEntity, { userId, itemId });
    if (!gem || gem.count < 1) return false;
    await manager.decrement(OwnedGemEntity, { userId, itemId }, 'count', 1);
    return true;
  }

  private changeCard<T>(
    userId: string,
    id: number,
    change: (manager: EntityManager, card: BingoCardEntity) => Promise<T>,
  ): Promise<T | 'missing'> {
    return changeAlone(this.cards.manager, userId, async (manager) => {
      const card = await manager.findOneBy(BingoCardEntity, { userId, id });
      return card ? change(manager, card) : 'missing';
    });
  }
}
