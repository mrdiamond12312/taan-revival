import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

import { HealthDto } from '@/modules/health/domains/dtos/response/health.dto';

@ApiTags('health')
@Controller('health')
export class HealthController {
  @Get()
  getHealth(): HealthDto {
    return { status: 'ok' };
  }
}
