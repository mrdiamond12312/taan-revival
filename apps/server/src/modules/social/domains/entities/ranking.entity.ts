import { Column, Entity, PrimaryColumn } from 'typeorm';

/** Everyone's place as it was at the last update. */
@Entity('rankings')
export class RankingEntity {
  @PrimaryColumn({ type: 'uuid' })
  userId!: string;

  @Column({ type: 'integer' })
  rank!: number;

  @Column({ type: 'integer' })
  change!: number;

  @Column({ type: 'integer' })
  exp!: number;

  @Column({ type: 'timestamptz' })
  updatedAt!: Date;
}
