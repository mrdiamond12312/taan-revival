import type { TGuildRole } from '@taan/game';
import { Column, Entity, PrimaryColumn } from 'typeorm';

/** Nobody is in two guilds. */
@Entity('guild_members')
export class GuildMemberEntity {
  @PrimaryColumn({ type: 'uuid' })
  userId!: string;

  @Column({ type: 'integer' })
  guildId!: number;

  @Column({ type: 'varchar', length: 6 })
  role!: TGuildRole;
}
