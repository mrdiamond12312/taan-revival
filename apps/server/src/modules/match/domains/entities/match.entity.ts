import type { TMatchPlayer, TMode } from '@taan/game';
import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('matches')
export class MatchEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 10 })
  mode!: TMode;

  @Column({ type: 'varchar', length: 64 })
  mapId!: string;

  /** The winning team's number, or `draw`. */
  @Column({ type: 'varchar', length: 4 })
  winner!: string;

  /** Everyone who started the match. */
  @Column({ type: 'jsonb' })
  players!: TMatchPlayer[];

  @Column({ type: 'timestamptz' })
  startedAt!: Date;

  @Column({ type: 'timestamptz' })
  endedAt!: Date;
}
