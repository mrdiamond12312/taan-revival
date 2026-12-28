import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { CookieOptions, Response } from 'express';

import { SESSION_DURATION } from '@/modules/auth/auth.constants';
import { CredentialsDto } from '@/modules/auth/domains/dtos/request/credentials.dto';
import { LoginLimitGuard } from '@/modules/auth/guards/login-limit.guard';
import { readSessionToken, SESSION_COOKIE } from '@/modules/auth/helpers/session-cookie';
import { AuthService } from '@/modules/auth/services/auth.service';
import { UserDto } from '@/modules/user/domains/dtos/response/user.dto';
import { ApiConfigService } from '@/shared/services/api-config.service';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  private readonly cookieOptions: CookieOptions;

  constructor(
    private readonly authService: AuthService,
    config: ApiConfigService,
  ) {
    this.cookieOptions = { httpOnly: true, sameSite: 'lax', secure: config.isProduction };
  }

  /** A name that nobody has yet gets an account. */
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @UseGuards(LoginLimitGuard)
  async login(
    @Body() credentials: CredentialsDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<UserDto> {
    return this.startSession(await this.authService.login(credentials), response);
  }

  // shortcut: a copied token stays valid until it expires, keep sessions in a table to revoke them
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  logout(@Res({ passthrough: true }) response: Response): void {
    response.clearCookie(SESSION_COOKIE, this.cookieOptions);
  }

  @Get('profile')
  getProfile(@Headers('cookie') cookie?: string): Promise<UserDto> {
    return this.authService.getProfile(readSessionToken(cookie));
  }

  private async startSession(user: UserDto, response: Response): Promise<UserDto> {
    response.cookie(SESSION_COOKIE, await this.authService.createToken(user), {
      ...this.cookieOptions,
      maxAge: SESSION_DURATION,
    });
    return user;
  }
}
