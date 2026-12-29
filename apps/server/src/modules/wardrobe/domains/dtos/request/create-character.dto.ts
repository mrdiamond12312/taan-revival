import { ApiProperty } from '@nestjs/swagger';
import { CHARACTER_NAME, type TSex } from '@taan/game';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayUnique, IsArray, IsIn, IsInt, Matches } from 'class-validator';

export class CreateCharacterDto {
  // Some keyboards send a letter and its accents apart, which would make two of the same name.
  @ApiProperty({ example: 'Hoàng' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.normalize('NFC') : value,
  )
  @Matches(CHARACTER_NAME, { message: 'Use 2 to 12 letters, digits or underscores' })
  name!: string;

  @ApiProperty({ enum: [1, 2] })
  @IsIn([1, 2])
  sex!: TSex;

  /** Of the shop, by id, and one of each type at most, together with `spare`. */
  @ApiProperty({ type: [Number], example: [783] })
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsInt({ each: true })
  outfit!: number[];

  /** Goes into the bag, not worn. */
  @ApiProperty({ type: [Number], required: false, example: [] })
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsInt({ each: true })
  spare: number[] = [];
}
