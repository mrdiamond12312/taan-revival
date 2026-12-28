import { Body, Controller, ForbiddenException, Get, Header, Headers, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { TOutfit } from '@taan/game';

import { readSessionToken } from '@/modules/auth/helpers/session-cookie';
import { AuthService } from '@/modules/auth/services/auth.service';
import { hasCharacter, UserDto } from '@/modules/user/domains/dtos/response/user.dto';
import { BuyDto } from '@/modules/wardrobe/domains/dtos/request/buy.dto';
import { ExchangeDto } from '@/modules/wardrobe/domains/dtos/request/exchange.dto';
import { GiveDto } from '@/modules/wardrobe/domains/dtos/request/give.dto';
import { WardrobeDto } from '@/modules/wardrobe/domains/dtos/response/wardrobe.dto';
import { WardrobeService } from '@/modules/wardrobe/services/wardrobe.service';

@ApiTags('shop')
@Controller('shop')
export class ShopController {
  constructor(
    private readonly authService: AuthService,
    private readonly wardrobeService: WardrobeService,
  ) {}

  /** Asked for again each time, as a new version of the game may sell other things. */
  @Get()
  @Header('Cache-Control', 'no-cache')
  list(): Promise<TOutfit[]> {
    return this.wardrobeService.listShop();
  }

  @Post('purchases')
  async buy(@Body() order: BuyDto, @Headers('cookie') cookie?: string): Promise<WardrobeDto> {
    const user = await this.authService.getProfile(readSessionToken(cookie));
    return this.wardrobeService.buy(user, order);
  }

  /** Clothes, bracelets and necklaces for another player. Answers with what is left. */
  @Post('gifts')
  async give(@Body() gift: GiveDto, @Headers('cookie') cookie?: string): Promise<UserDto> {
    const user = await this.authService.getProfile(readSessionToken(cookie));
    if (!hasCharacter(user)) throw new ForbiddenException('Make your character first');
    await this.wardrobeService.give(user, gift);
    return this.authService.getProfile(readSessionToken(cookie));
  }

  /** Gold for silver. */
  @Post('silver')
  async exchange(
    @Body() { silver }: ExchangeDto,
    @Headers('cookie') cookie?: string,
  ): Promise<UserDto> {
    const { id } = await this.authService.getProfile(readSessionToken(cookie));
    await this.wardrobeService.exchange(id, silver);
    return this.authService.getProfile(readSessionToken(cookie));
  }

  /** Bracelets and necklaces. */
  @Post('jewelry')
  async buyJewelry(
    @Body() order: BuyDto,
    @Headers('cookie') cookie?: string,
  ): Promise<WardrobeDto> {
    const user = await this.authService.getProfile(readSessionToken(cookie));
    return this.wardrobeService.buyJewelry(user, order);
  }
}
