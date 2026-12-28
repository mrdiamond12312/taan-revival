import { Body, Controller, Headers, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

import { readSessionToken } from '@/modules/auth/helpers/session-cookie';
import { AuthService } from '@/modules/auth/services/auth.service';
import { UserDto } from '@/modules/user/domains/dtos/response/user.dto';
import { CreateCharacterDto } from '@/modules/wardrobe/domains/dtos/request/create-character.dto';
import { WardrobeService } from '@/modules/wardrobe/services/wardrobe.service';

@ApiTags('character')
@Controller('character')
export class CharacterController {
  constructor(
    private readonly authService: AuthService,
    private readonly wardrobeService: WardrobeService,
  ) {}

  @Post()
  async create(
    @Body() character: CreateCharacterDto,
    @Headers('cookie') cookie?: string,
  ): Promise<UserDto> {
    const token = readSessionToken(cookie);
    await this.wardrobeService.createCharacter(await this.authService.getProfile(token), character);
    return this.authService.getProfile(token);
  }
}
