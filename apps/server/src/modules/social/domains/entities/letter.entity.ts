import type { TLetterKind } from '@taan/game';
import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('letters')
export class LetterEntity {
  @PrimaryGeneratedColumn('identity')
  id!: number;

  /** Who got it. */
  @Column({ type: 'uuid' })
  userId!: string;

  @Column({ type: 'varchar', length: 12 })
  senderName!: string;

  @Column({ type: 'varchar', length: 6 })
  kind!: TLetterKind;

  @Column({ type: 'varchar', length: 20 })
  title!: string;

  @Column({ type: 'varchar', length: 256 })
  text!: string;

  @Column({ type: 'boolean', default: false })
  isRead!: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  sentAt!: Date;
}
