import type { TAbility } from '@taan/game';
import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

/** A ring, a bracelet or a necklace. Two of the same differ in what was drawn for them. */
@Entity('owned_jewelry')
export class OwnedJewelryEntity {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'uuid' })
  userId!: string;

  /** From the original's table of items; see `TJewelry`. */
  @Column({ type: 'integer' })
  itemId!: number;

  @Column({ type: 'jsonb' })
  abilities!: TAbility[];

  @Column({ type: 'boolean', default: false })
  isWorn!: boolean;

  /** Null for what was bought for good, or won. */
  @Column({ type: 'timestamptz', nullable: true })
  expiresAt!: Date | null;
}
