import { ApiProperty } from '@nestjs/swagger';
import type { TSex } from '@taan/game';

export class UserDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  /** What they log in with: never shown to others. */
  @ApiProperty({ example: 'player_1' })
  userName!: string;

  /** What others see. Null until they make their character, as is `sex`. */
  @ApiProperty({ type: String, nullable: true, example: 'Hoàng' })
  name!: string | null;

  @ApiProperty({ type: Number, enum: [1, 2], nullable: true })
  sex!: TSex | null;

  @ApiProperty()
  exp!: number;

  @ApiProperty()
  gold!: number;

  @ApiProperty()
  silver!: number;
}

/** Someone who may play. */
export type TPlayer = UserDto & { name: string; sex: TSex };

export const hasCharacter = (user: UserDto): user is TPlayer =>
  user.name !== null && user.sex !== null;
