import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('guilds')
export class GuildEntity {
  @PrimaryGeneratedColumn('identity')
  id!: number;

  @Column({ type: 'varchar', length: 12 })
  name!: string;

  @Column({ type: 'varchar', length: 100, default: '' })
  notice!: string;

  @Column({ type: 'integer', default: 0 })
  points!: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
