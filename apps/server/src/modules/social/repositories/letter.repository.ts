import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MAX_LETTERS } from '@taan/game';
import { Repository } from 'typeorm';

import { LetterEntity } from '@/modules/social/domains/entities/letter.entity';
import { changeAlone, pay } from '@/modules/wardrobe/repositories/helpers/change-user';

@Injectable()
export class LetterRepository {
  constructor(@InjectRepository(LetterEntity) private readonly letters: Repository<LetterEntity>) {}

  list(userId: string): Promise<LetterEntity[]> {
    return this.letters.find({ where: { userId }, order: { id: 'DESC' }, take: MAX_LETTERS });
  }

  /** False when `payerId` has less gold than it costs. */
  send(
    payerId: string,
    price: number,
    letter: Pick<LetterEntity, 'userId' | 'senderName' | 'kind' | 'title' | 'text'>,
  ): Promise<boolean> {
    return changeAlone(this.letters.manager, payerId, async (manager) => {
      if (!(await pay(manager, payerId, { price, isSilver: false }))) return false;
      await manager.insert(LetterEntity, letter);
      return true;
    });
  }

  async markRead(userId: string, id: number): Promise<void> {
    await this.letters.update({ userId, id }, { isRead: true });
  }

  async delete(userId: string, id: number): Promise<void> {
    await this.letters.delete({ userId, id });
  }
}
