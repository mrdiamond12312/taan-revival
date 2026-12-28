import {
  Body,
  Controller,
  Delete,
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
import { BuyCardDto } from '@/modules/wardrobe/domains/dtos/request/buy-card.dto';
import { BuyGemsDto } from '@/modules/wardrobe/domains/dtos/request/buy-gems.dto';
import { FillCellDto } from '@/modules/wardrobe/domains/dtos/request/fill-cell.dto';
import { BingoDto } from '@/modules/wardrobe/domains/dtos/response/bingo.dto';
import { BingoService } from '@/modules/wardrobe/services/bingo.service';

@ApiTags('bingo')
@Controller('bingo')
export class BingoController {
  constructor(
    private readonly authService: AuthService,
    private readonly bingoService: BingoService,
  ) {}

  @Get()
  async get(@Headers('cookie') cookie?: string): Promise<BingoDto> {
    const { id } = await this.authService.getProfile(readSessionToken(cookie));
    return this.bingoService.get(id);
  }

  @Post('cards')
  async buyCard(
    @Body() { cardId }: BuyCardDto,
    @Headers('cookie') cookie?: string,
  ): Promise<BingoDto> {
    const user = await this.authService.getProfile(readSessionToken(cookie));
    return this.bingoService.buyCard(user, cardId);
  }

  @Post('gems')
  async buyGems(
    @Body() { itemId, count }: BuyGemsDto,
    @Headers('cookie') cookie?: string,
  ): Promise<BingoDto> {
    const user = await this.authService.getProfile(readSessionToken(cookie));
    return this.bingoService.buyGems(user, itemId, count);
  }

  @Delete('cards/:id')
  async deleteCard(
    @Param('id', ParseIntPipe) cardId: number,
    @Headers('cookie') cookie?: string,
  ): Promise<BingoDto> {
    const { id } = await this.authService.getProfile(readSessionToken(cookie));
    return this.bingoService.deleteCard(id, cardId);
  }

  @Post('cards/:id/cells')
  @HttpCode(HttpStatus.OK)
  async fill(
    @Param('id', ParseIntPipe) cardId: number,
    @Body() { cell, jewelryId }: FillCellDto,
    @Headers('cookie') cookie?: string,
  ): Promise<BingoDto> {
    const { id } = await this.authService.getProfile(readSessionToken(cookie));
    return this.bingoService.fill(id, cardId, cell, jewelryId);
  }

  @Post('cards/:id/reward')
  @HttpCode(HttpStatus.OK)
  async claim(
    @Param('id', ParseIntPipe) cardId: number,
    @Headers('cookie') cookie?: string,
  ): Promise<BingoDto> {
    const { id } = await this.authService.getProfile(readSessionToken(cookie));
    return this.bingoService.claim(id, cardId);
  }
}
