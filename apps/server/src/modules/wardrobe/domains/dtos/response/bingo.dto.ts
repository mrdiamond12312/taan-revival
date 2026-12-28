import { ApiProperty } from '@nestjs/swagger';
import type { TBingoReward } from '@taan/game';

export class BingoCardDto {
  /** Its own, as someone may have the same card twice. */
  @ApiProperty()
  id!: number;

  @ApiProperty()
  cardId!: number;

  @ApiProperty()
  reward!: TBingoReward;

  @ApiProperty({ type: [Number] })
  filled!: number[];
}

export class GemDto {
  @ApiProperty()
  itemId!: number;

  @ApiProperty()
  count!: number;
}

export class BingoDto {
  @ApiProperty({ type: [BingoCardDto] })
  cards!: BingoCardDto[];

  @ApiProperty({ type: [GemDto] })
  gems!: GemDto[];
}
