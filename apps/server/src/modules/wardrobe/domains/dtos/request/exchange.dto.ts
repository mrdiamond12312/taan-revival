import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Max, Min } from 'class-validator';

export class ExchangeDto {
  /** How much of it to get. */
  @ApiProperty({ example: 80 })
  @IsInt()
  @Min(1)
  // What it costs has to fit into the column of the gold.
  @Max(100_000_000)
  silver!: number;
}
