import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsOptional } from 'class-validator';

export class FillCellDto {
  /** Row by row, from 0. */
  @ApiProperty({ example: 4 })
  @IsInt()
  cell!: number;

  /** Which ring to give away for it, by its own id, where the cell takes one. */
  @ApiProperty({ required: false })
  @IsOptional()
  @IsInt()
  jewelryId?: number;
}
