import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { GOLD_PER_SILVER, RUBY_ID, type TAbility, type TSex } from '@taan/game';
import { In, IsNull, LessThanOrEqual, Repository } from 'typeorm';

import { UserEntity } from '@/modules/user/domains/entities/user.entity';
import { OwnedItemEntity } from '@/modules/wardrobe/domains/entities/owned-item.entity';
import { OwnedJewelryEntity } from '@/modules/wardrobe/domains/entities/owned-jewelry.entity';
import {
  addGems,
  changeAlone,
  pay,
  type TPrice,
} from '@/modules/wardrobe/repositories/helpers/change-user';
import { isUniqueViolation } from '@/shared/database/is-unique-violation';

/** Without `days` it is for good. */
export type TSale = TPrice & { itemId: number; rubies: number; days?: number | undefined };
type TOutcome = 'bought' | 'owned' | 'poor';

const DAY = 86_400_000;
/** The days are added to those that are left. */
const getExpiry = (days: number | undefined, owned: { expiresAt: Date | null } | null) =>
  days === undefined
    ? null
    : new Date(Math.max(Date.now(), owned?.expiresAt?.getTime() ?? 0) + days * DAY);

@Injectable()
export class WardrobeRepository {
  constructor(
    @InjectRepository(OwnedItemEntity) private readonly items: Repository<OwnedItemEntity>,
    @InjectRepository(OwnedJewelryEntity) private readonly jewelry: Repository<OwnedJewelryEntity>,
  ) {}

  /** Takes away what has run out. True when some of it was worn. */
  async removeExpired(userId: string): Promise<boolean> {
    const expired = { userId, expiresAt: LessThanOrEqual(new Date()) };
    const removed = await Promise.all(
      [this.items, this.jewelry].map((table) =>
        table.createQueryBuilder().delete().where(expired).returning('is_worn').execute(),
      ),
    );
    return removed.some(({ raw }) => (raw as { is_worn: boolean }[]).some((o) => o.is_worn));
  }

  list(userId: string): Promise<OwnedItemEntity[]> {
    return this.items.find({ where: { userId }, order: { boughtAt: 'ASC', itemId: 'ASC' } });
  }

  listJewelry(userId: string): Promise<OwnedJewelryEntity[]> {
    return this.jewelry.find({ where: { userId }, order: { id: 'ASC' } });
  }

  /** With the clothes of `outfit` on, and nothing else; `spare` goes into the bag. */
  async createCharacter(
    userId: string,
    character: { name: string; sex: TSex },
    outfit: number[],
    spare: number[],
  ): Promise<'made' | 'taken' | 'exists'> {
    try {
      return await changeAlone(this.items.manager, userId, async (manager) => {
        const made = await manager.update(UserEntity, { id: userId, name: IsNull() }, character);
        if (!made.affected) return 'exists';
        await manager.update(OwnedItemEntity, { userId }, { isWorn: false });
        const items = [...outfit, ...spare].map((itemId) => ({
          userId,
          itemId,
          isWorn: outfit.includes(itemId),
        }));
        await manager.save(OwnedItemEntity, items);
        return 'made';
      });
    } catch (error) {
      if (isUniqueViolation(error)) return 'taken';
      throw error;
    }
  }

  /**
   * For `ownerId`, paid by `userId`, who gets the rubies. What someone has for a while gets more
   * days, and other colors unless it is a gift. What is theirs for good only gets the colors, for
   * the full price.
   */
  async buy(
    userId: string,
    { itemId, rubies, dyes, days, ...price }: TSale & { dyes: number[] },
    ownerId = userId,
  ): Promise<TOutcome> {
    const bought = changeAlone(this.items.manager, userId, async (manager): Promise<TOutcome> => {
      const place = { userId: ownerId, itemId };
      const owned = await manager.findOne(OwnedItemEntity, {
        where: place,
        // Two gifts at once would count the days of one only.
        lock: { mode: 'pessimistic_write' },
      });
      const isRecolored = ownerId === userId && owned?.dyes.join() !== dyes.join();
      if (owned && !owned.expiresAt && (days !== undefined || !isRecolored)) return 'owned';
      if (!(await pay(manager, userId, price))) return 'poor';
      const expiresAt = getExpiry(days, owned);
      const change = { expiresAt, ...(isRecolored && { dyes }) };
      if (owned) await manager.update(OwnedItemEntity, place, change);
      else await manager.insert(OwnedItemEntity, { ...place, dyes, expiresAt });
      if (rubies > 0) await addGems(manager, userId, RUBY_ID, rubies);
      return 'bought';
    });
    return bought.catch((error: unknown) => {
      // Somebody else gave them the same at this moment.
      if (isUniqueViolation(error)) return 'owned';
      throw error;
    });
  }

  exchange(userId: string, silver: number): Promise<boolean> {
    return changeAlone(this.items.manager, userId, async (manager) => {
      const cost = { price: silver * GOLD_PER_SILVER, isSilver: false };
      if (!(await pay(manager, userId, cost))) return false;
      await manager.increment(UserEntity, { id: userId }, 'silver', silver);
      return true;
    });
  }

  /** What the shop sells never differs, so nobody needs it twice: they only get more days. */
  buyJewelry(
    userId: string,
    { itemId, rubies, days, ...price }: TSale,
    abilities: TAbility[],
    ownerId = userId,
  ): Promise<TOutcome> {
    return changeAlone(this.items.manager, userId, async (manager) => {
      const owned = await manager.findOne(OwnedJewelryEntity, {
        where: { userId: ownerId, itemId },
        lock: { mode: 'pessimistic_write' },
      });
      if (owned && !owned.expiresAt) return 'owned';
      if (!(await pay(manager, userId, price))) return 'poor';
      const expiresAt = getExpiry(days, owned);
      if (owned) await manager.update(OwnedJewelryEntity, { id: owned.id }, { expiresAt });
      else
        await manager.insert(OwnedJewelryEntity, { userId: ownerId, itemId, abilities, expiresAt });
      if (rubies > 0) await addGems(manager, userId, RUBY_ID, rubies);
      return 'bought';
    });
  }

  /** Puts an owned item on in place of `replacedIds`, or takes it off. False when it is not owned. */
  wear(userId: string, itemId: number, isWorn: boolean, replacedIds: number[]): Promise<boolean> {
    return changeAlone(this.items.manager, userId, async (manager) => {
      if (!(await manager.existsBy(OwnedItemEntity, { userId, itemId }))) return false;
      if (isWorn) {
        const replaced = { userId, itemId: In(replacedIds), isWorn: true };
        await manager.update(OwnedItemEntity, replaced, { isWorn: false });
      }
      await manager.update(OwnedItemEntity, { userId, itemId }, { isWorn });
      return true;
    });
  }

  /** The same for a piece of jewelry, by its own id. `getSameKind` gives the items it replaces. */
  wearJewelry(
    userId: string,
    id: number,
    isWorn: boolean,
    getSameKind: (itemId: number) => number[],
  ): Promise<boolean> {
    return changeAlone(this.items.manager, userId, async (manager) => {
      const piece = await manager.findOneBy(OwnedJewelryEntity, { userId, id });
      if (!piece) return false;
      if (isWorn) {
        const replaced = { userId, itemId: In(getSameKind(piece.itemId)), isWorn: true };
        await manager.update(OwnedJewelryEntity, replaced, { isWorn: false });
      }
      await manager.update(OwnedJewelryEntity, { userId, id }, { isWorn });
      return true;
    });
  }
}
