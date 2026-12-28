import { ApiProperty } from '@nestjs/swagger';
import type { TAbility, TDyes } from '@taan/game';

export class OwnedJewelryDto {
  /** Its own, as someone may have the same ring twice. */
  @ApiProperty()
  id!: number;

  @ApiProperty()
  itemId!: number;

  @ApiProperty()
  abilities!: TAbility[];

  @ApiProperty()
  isWorn!: boolean;

  /** Null for good. */
  @ApiProperty({ nullable: true })
  expiresAt!: Date | null;
}

/** Items by id, the newest last. */
export class WardrobeDto {
  @ApiProperty({ type: [Number] })
  owned!: number[];

  @ApiProperty({ type: [Number] })
  worn!: number[];

  /** Of those whose colors were chosen, by item. */
  @ApiProperty()
  dyes!: TDyes;

  /** When those run out that are not someone's for good, by item. */
  @ApiProperty()
  expires!: Record<number, Date>;

  @ApiProperty({ type: [OwnedJewelryDto] })
  jewelry!: OwnedJewelryDto[];
}
