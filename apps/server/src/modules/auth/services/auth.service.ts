import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

import { CredentialsDto } from '@/modules/auth/domains/dtos/request/credentials.dto';
import { UserDto } from '@/modules/user/domains/dtos/response/user.dto';
import { UserService } from '@/modules/user/services/user.service';

type TSessionPayload = { sub: string };

@Injectable()
export class AuthService {
  constructor(
    private readonly userService: UserService,
    private readonly jwtService: JwtService,
  ) {}

  /** Signs in, or makes the account when nobody has the name. */
  async login({ userName, password }: CredentialsDto): Promise<UserDto> {
    const user = await this.userService.findOrCreate(userName, password);
    if (!user) throw new UnauthorizedException('Wrong password, or somebody else has this ID');
    return user;
  }

  createToken(user: UserDto): Promise<string> {
    return this.jwtService.signAsync({ sub: user.id } satisfies TSessionPayload);
  }

  /** The user a session token belongs to, or a 401. */
  async getProfile(token: string): Promise<UserDto> {
    const payload = await this.jwtService.verifyAsync<TSessionPayload>(token).catch(() => null);
    const user = payload && (await this.userService.findById(payload.sub));
    if (!user) throw new UnauthorizedException();
    return user;
  }
}
