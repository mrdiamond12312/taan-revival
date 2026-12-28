import { randomInt } from 'node:crypto';

import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import {
  CARD_TIME,
  drawCard,
  improveCard,
  RESULT_CARDS,
  TMatchState,
  TResultCard,
  TResultCards,
  TReward,
} from '@taan/game';
import { Subject } from 'rxjs';

import { MatchRepository, TProgress } from '@/modules/match/repositories/match.repository';

/** `offers` has those without a card yet, and what theirs will pay. */
type TOpenCards = {
  offers: Map<string, TReward & { name: string }>;
  cards: TResultCard[];
  endsAt: number;
  timer: NodeJS.Timeout;
};

/** The cards after the matches, in memory, by the id of their room. */
@Injectable()
export class ResultCardService implements OnModuleDestroy {
  readonly updates = new Subject<TResultCards & { roomId: string }>();
  readonly payments = new Subject<TProgress[]>();

  private readonly logger = new Logger(ResultCardService.name);
  private readonly rooms = new Map<string, TOpenCards>();

  constructor(private readonly matchRepository: MatchRepository) {}

  onModuleDestroy(): void {
    for (const { timer } of this.rooms.values()) clearTimeout(timer);
  }

  /** `pay` is what the match paid each player who may pick, without any bonus; `playback` is how long its end is shown. */
  open(
    roomId: string,
    pay: Map<string, TReward>,
    { characters }: TMatchState,
    playback: number,
  ): void {
    if (pay.size === 0) return;
    const byId = new Map(characters.map((character) => [character.id, character]));
    const offers = new Map(
      [...pay].map(([id, reward]) => [
        id,
        {
          name: byId.get(id)?.name ?? '',
          ...improveCard(drawCard(reward, Math.random), byId.get(id)?.abilities),
        },
      ]),
    );
    const wait = playback + CARD_TIME;
    const timer = setTimeout(() => {
      this.close(roomId);
    }, wait);
    this.rooms.set(roomId, { offers, cards: [], endsAt: Date.now() + wait, timer });
    this.announce(roomId);
  }

  async pick(roomId: string, playerId: string, card: number): Promise<void> {
    const open = this.rooms.get(roomId);
    const offer = open?.offers.get(playerId);
    if (!open || !offer) throw new WsException('You have no card to pick');
    if (open.cards.some((taken) => taken.card === card)) {
      throw new WsException('Someone has this card');
    }
    // Before the payment, so that a second pick at the same time finds nothing.
    open.offers.delete(playerId);
    open.cards.push({ card, playerId, ...offer });
    this.announce(roomId);
    try {
      this.payments.next(await this.matchRepository.pay(playerId, offer));
    } catch (error) {
      open.offers.set(playerId, offer);
      open.cards = open.cards.filter((taken) => taken.playerId !== playerId);
      this.announce(roomId);
      throw error;
    }
  }

  /** Whoever leaves without a card gets none. */
  leave(roomId: string, playerId: string): void {
    this.rooms.get(roomId)?.offers.delete(playerId);
  }

  /** Gives those without a card one of the rest. */
  close(roomId: string): void {
    const open = this.rooms.get(roomId);
    if (!open) return;
    clearTimeout(open.timer);
    for (const playerId of [...open.offers.keys()]) {
      const free = Array.from({ length: RESULT_CARDS }, (_, card) => card).filter(
        (card) => !open.cards.some((taken) => taken.card === card),
      );
      this.pick(roomId, playerId, free[randomInt(free.length)] ?? 0).catch((error: unknown) => {
        this.logger.error(`The card of ${playerId} was not paid`, error);
      });
    }
    this.rooms.delete(roomId);
  }

  private announce(roomId: string): void {
    const open = this.rooms.get(roomId);
    if (!open) return;
    const { cards, endsAt } = open;
    this.updates.next({ roomId, cards, endsIn: Math.max(0, endsAt - Date.now()) });
  }
}
