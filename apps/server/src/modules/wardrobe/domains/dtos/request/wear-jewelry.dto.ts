import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class WearJewelryDto {
  /** False to take it off. */
  @ApiProperty()
  @IsBoolean()
  isWorn!: boolean;
}
