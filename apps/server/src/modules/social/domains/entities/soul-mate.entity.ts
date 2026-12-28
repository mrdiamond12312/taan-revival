import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

/** One row for two people, the lower id first. */
@Entity('soul_mates')
export class SoulMateEntity {
  @PrimaryColumn({ type: 'uuid' })
  userId!: string;

  @PrimaryColumn({ type: 'uuid' })
  mateId!: string;

  @CreateDateColumn({ type: 'timestamptz' })
  since!: Date;

  /** What they got together. */
  @Column({ type: 'integer', default: 0 })
  total!: number;

  /** The same, in the week that began on `weekStart`. */
  @Column({ type: 'integer', default: 0 })
  week!: number;

  @Column({ type: 'date', default: () => "date_trunc('week', now() AT TIME ZONE 'UTC')" })
  weekStart!: string;
}
