import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength } from 'class-validator';

import { BuyDto } from '@/modules/wardrobe/domains/dtos/request/buy.dto';

export class GiveDto extends BuyDto {
  /** The name of the player who gets it. */
  @ApiProperty({ example: 'Hoàng' })
  @IsString()
  @MaxLength(12)
  to!: string;
}
