import { Column, Entity, PrimaryColumn } from 'typeorm';

/** How many of a gem someone has, to fill bingo cards with. */
@Entity('owned_gems')
export class OwnedGemEntity {
  @PrimaryColumn({ type: 'uuid' })
  userId!: string;

  @PrimaryColumn({ type: 'integer' })
  itemId!: number;

  @Column({ type: 'integer' })
  count!: number;
}
