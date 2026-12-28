import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

/** What a user bought. An item nobody can own twice. */
@Entity('owned_items')
export class OwnedItemEntity {
  @PrimaryColumn({ type: 'uuid' })
  userId!: string;

  /** From the original's table of items; see `TOutfit`. */
  @PrimaryColumn({ type: 'integer' })
  itemId!: number;

  @Column({ type: 'boolean', default: false })
  isWorn!: boolean;

  /** The colors chosen for it, one for each it has. Empty for its own ones; see `TDye`. */
  @Column({ type: 'integer', array: true, default: [] })
  dyes!: number[];

  /** Null for what was bought for good. */
  @Column({ type: 'timestamptz', nullable: true })
  expiresAt!: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  boughtAt!: Date;
}
