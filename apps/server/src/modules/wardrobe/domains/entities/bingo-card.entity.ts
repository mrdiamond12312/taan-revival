import type { TBingoReward } from '@taan/game';
import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

/** A bingo card that someone has not finished. */
@Entity('bingo_cards')
export class BingoCardEntity {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'uuid' })
  userId!: string;

  /** See `TBingoCard`. */
  @Column({ type: 'integer' })
  cardId!: number;

  /** Drawn when the card was bought. */
  @Column({ type: 'jsonb' })
  reward!: TBingoReward;

  /** The cells that something was put into, by their index. */
  @Column({ type: 'integer', array: true, default: [] })
  filled!: number[];
}
