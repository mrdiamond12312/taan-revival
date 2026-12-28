import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';

const WINDOW = 60_000;
export const ATTEMPTS_PER_WINDOW = 10;

// shortcut: counted per address in this process, use a shared store when there are two servers
@Injectable()
export class LoginLimitGuard implements CanActivate {
  private readonly attempts = new Map<string, number>();
  private windowEndsAt = 0;

  canActivate(context: ExecutionContext): boolean {
    const { ip = '' } = context.switchToHttp().getRequest<Request>();
    if (Date.now() >= this.windowEndsAt) {
      this.attempts.clear();
      this.windowEndsAt = Date.now() + WINDOW;
    }
    const count = (this.attempts.get(ip) ?? 0) + 1;
    this.attempts.set(ip, count);
    if (count > ATTEMPTS_PER_WINDOW) {
      throw new HttpException('Too many attempts, wait a minute', HttpStatus.TOO_MANY_REQUESTS);
    }
    return true;
  }
}
