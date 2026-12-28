import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import type { Response } from 'express';
import { map, Observable } from 'rxjs';

import { MetaResponseDto, ResponseDto } from '@/common/dtos/response.dto';

@Injectable()
export class SerializerInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    // Global interceptors also see socket messages, whose replies have a shape of their own.
    if (context.getType() !== 'http') return next.handle();

    const { statusCode } = context.switchToHttp().getResponse<Response>();
    return next
      .handle()
      .pipe(map((data: unknown) => new ResponseDto(data, new MetaResponseDto(statusCode))));
  }
}
