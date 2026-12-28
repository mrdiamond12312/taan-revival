import { Injectable } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import { canWriteTo, POSTAGE, type TLetter, type TNewLetter } from '@taan/game';

import { LetterRepository } from '@/modules/social/repositories/letter.repository';
import type { TPlayer } from '@/modules/user/domains/dtos/response/user.dto';
import { UserService } from '@/modules/user/services/user.service';

/** A refusal is a `WsException` whose message the player sees. */
@Injectable()
export class MailService {
  constructor(
    private readonly letterRepository: LetterRepository,
    private readonly userService: UserService,
  ) {}

  async list(userId: string): Promise<TLetter[]> {
    const letters = await this.letterRepository.list(userId);
    return letters.map(({ id, senderName, kind, title, text, sentAt, isRead }) => ({
      id,
      from: senderName,
      kind,
      title,
      text,
      sentAt: sentAt.toISOString(),
      isRead,
    }));
  }

  /** Returns who gets it. */
  async send(sender: TPlayer, { to, kind, title, text }: TNewLetter): Promise<string> {
    const receiver = await this.userService.findPlayerByName(to);
    if (!receiver) throw new WsException('Nobody has this name');
    if (receiver.id === sender.id) throw new WsException('This is you');
    if (!canWriteTo(kind, sender.sex, receiver.sex)) {
      throw new WsException('Love letters are only for the other sex');
    }
    const letter = { userId: receiver.id, senderName: sender.name, kind, title, text };
    if (!(await this.letterRepository.send(sender.id, POSTAGE[kind], letter))) {
      throw new WsException('Not enough gold');
    }
    return receiver.id;
  }

  markRead(userId: string, id: number): Promise<void> {
    return this.letterRepository.markRead(userId, id);
  }

  delete(userId: string, id: number): Promise<void> {
    return this.letterRepository.delete(userId, id);
  }
}
