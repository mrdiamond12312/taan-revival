import type { TSex } from '@taan/game';
import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('users')
export class UserEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 16 })
  userName!: string;

  /** Of the character; null until it is made, as is `sex`. */
  @Column({ type: 'varchar', length: 12, nullable: true })
  name!: string | null;

  @Column({ type: 'smallint', nullable: true })
  sex!: TSex | null;

  @Column({ type: 'varchar', length: 60 })
  passwordHash!: string;

  @Column({ type: 'integer', default: 0 })
  exp!: number;

  @Column({ type: 'integer', default: 0 })
  gold!: number;

  @Column({ type: 'integer', default: 0 })
  silver!: number;

  /** Won so far, one column for each of `MEDALS`. */
  @Column({ type: 'integer', default: 0 })
  medalsDamage!: number;

  @Column({ type: 'integer', default: 0 })
  medalsKills!: number;

  @Column({ type: 'integer', default: 0 })
  medalsAssists!: number;

  @Column({ type: 'integer', default: 0 })
  soulPoints!: number;

  /** What to use soul points for. */
  @Column({ type: 'boolean', default: false })
  hasSoulExp!: boolean;

  @Column({ type: 'boolean', default: false })
  hasSoulGold!: boolean;

  /** Null for whoever never left one. */
  @Column({ type: 'timestamptz', nullable: true })
  leftGuildAt!: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
