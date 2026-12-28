import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsInt } from 'class-validator';

export class WearDto {
  @ApiProperty({ example: 781 })
  @IsInt()
  itemId!: number;

  /** False to take it off. */
  @ApiProperty()
  @IsBoolean()
  isWorn!: boolean;
}
