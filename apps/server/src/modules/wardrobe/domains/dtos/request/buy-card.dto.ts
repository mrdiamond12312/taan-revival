import { ApiProperty } from '@nestjs/swagger';
import { IsInt } from 'class-validator';

export class BuyCardDto {
  @ApiProperty({ example: 7 })
  @IsInt()
  cardId!: number;
}
