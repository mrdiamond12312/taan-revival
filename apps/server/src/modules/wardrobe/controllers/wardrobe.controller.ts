import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

import { readSessionToken } from '@/modules/auth/helpers/session-cookie';
import { AuthService } from '@/modules/auth/services/auth.service';
import { WearJewelryDto } from '@/modules/wardrobe/domains/dtos/request/wear-jewelry.dto';
import { WearDto } from '@/modules/wardrobe/domains/dtos/request/wear.dto';
import { WardrobeDto } from '@/modules/wardrobe/domains/dtos/response/wardrobe.dto';
import { WardrobeService } from '@/modules/wardrobe/services/wardrobe.service';

@ApiTags('wardrobe')
@Controller('wardrobe')
export class WardrobeController {
  constructor(
    private readonly authService: AuthService,
    private readonly wardrobeService: WardrobeService,
  ) {}

  @Get()
  async get(@Headers('cookie') cookie?: string): Promise<WardrobeDto> {
    const { id } = await this.authService.getProfile(readSessionToken(cookie));
    return this.wardrobeService.getWardrobe(id);
  }

  @Post('wear')
  @HttpCode(HttpStatus.OK)
  async wear(
    @Body() { itemId, isWorn }: WearDto,
    @Headers('cookie') cookie?: string,
  ): Promise<WardrobeDto> {
    const user = await this.authService.getProfile(readSessionToken(cookie));
    return this.wardrobeService.wear(user, itemId, isWorn);
  }

  /** By the id of the piece, as someone may have the same ring twice. */
  @Post('jewelry/:id/wear')
  @HttpCode(HttpStatus.OK)
  async wearJewelry(
    @Param('id', ParseIntPipe) jewelryId: number,
    @Body() { isWorn }: WearJewelryDto,
    @Headers('cookie') cookie?: string,
  ): Promise<WardrobeDto> {
    const { id } = await this.authService.getProfile(readSessionToken(cookie));
    return this.wardrobeService.wearJewelry(id, jewelryId, isWorn);
  }
}
