import { ApiProperty } from '@nestjs/swagger';
import { IsByteLength, IsString, Matches, MinLength } from 'class-validator';

export class CredentialsDto {
  @ApiProperty({ example: 'player_1' })
  @Matches(/^\w{3,16}$/, { message: 'userName must be 3-16 letters, digits or underscores' })
  userName!: string;

  // Bytes, not characters: bcrypt ignores whatever follows the 72nd byte.
  @ApiProperty({ minLength: 8, maxLength: 72 })
  @IsString()
  @MinLength(8)
  @IsByteLength(8, 72)
  password!: string;
}
