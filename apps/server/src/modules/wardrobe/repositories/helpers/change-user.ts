import { EntityManager } from 'typeorm';

import { UserEntity } from '@/modules/user/domains/entities/user.entity';
import { OwnedGemEntity } from '@/modules/wardrobe/domains/entities/owned-gem.entity';

/** One change at a time for each user: a second one waits for the first. All of it happens, or nothing. */
export const changeAlone = <T>(
  manager: EntityManager,
  userId: string,
  change: (manager: EntityManager) => Promise<T>,
): Promise<T> =>
  manager.transaction(async (transaction) => {
    await transaction.findOneOrFail(UserEntity, {
      select: { id: true },
      where: { id: userId },
      lock: { mode: 'pessimistic_write' },
    });
    return change(transaction);
  });

/** What is asked for something. */
export type TPrice = { price: number; isSilver: boolean };

/** False, without taking anything, for someone who has less. */
export const pay = async (
  manager: EntityManager,
  userId: string,
  { price, isSilver }: TPrice,
): Promise<boolean> => {
  const purse = isSilver ? 'silver' : 'gold';
  const paid = await manager
    .createQueryBuilder()
    .update(UserEntity)
    .set({ [purse]: () => `${purse} - :price` })
    .where(`id = :userId AND ${purse} >= :price`, { userId, price })
    .execute();
  return Boolean(paid.affected);
};

/** Only inside `changeAlone`. */
export const addGems = async (
  manager: EntityManager,
  userId: string,
  itemId: number,
  count: number,
): Promise<void> => {
  const known = await manager.findOneBy(OwnedGemEntity, { userId, itemId });
  await manager.save(OwnedGemEntity, { userId, itemId, count: (known?.count ?? 0) + count });
};
