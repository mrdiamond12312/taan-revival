import { ApiProperty } from '@nestjs/swagger';
import { MAX_GEMS_BOUGHT } from '@taan/game';
import { IsInt, Max, Min } from 'class-validator';

export class BuyGemsDto {
  @ApiProperty({ example: 906 })
  @IsInt()
  itemId!: number;

  @ApiProperty({ example: 5 })
  @IsInt()
  @Min(1)
  @Max(MAX_GEMS_BOUGHT)
  count!: number;
}
