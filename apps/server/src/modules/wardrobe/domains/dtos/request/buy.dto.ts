import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsInt, IsOptional, Min } from 'class-validator';

export class BuyDto {
  @ApiProperty({ example: 781 })
  @IsInt()
  itemId!: number;

  /** For how long: one of its `terms`. Without it, for good. */
  @ApiProperty({ required: false, example: 7 })
  @IsOptional()
  @IsInt()
  @Min(1)
  days?: number;

  /** The colors of clothes, one for each they have. Without it they keep their own. */
  @ApiProperty({ type: [Number], required: false, example: [290, 288] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @IsInt({ each: true })
  dyes?: number[];
}
