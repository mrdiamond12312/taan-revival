import { Column, Entity, PrimaryColumn } from 'typeorm';

/** One row for two people. */
@Entity('friendships')
export class FriendshipEntity {
  /** Who asked. */
  @PrimaryColumn({ type: 'uuid' })
  userId!: string;

  @PrimaryColumn({ type: 'uuid' })
  friendId!: string;

  @Column({ type: 'boolean', default: false })
  isAccepted!: boolean;
}
