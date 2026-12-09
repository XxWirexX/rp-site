import { Controller, Get } from '@nestjs/common';
import type { HealthResponse } from '@kataru/shared';
import { Public } from '../auth/public.decorator.js';
import { HealthService } from './health.service.js';

@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  /** GET /api/health */
  @Get()
  check(): Promise<HealthResponse> {
    return this.health.check();
  }
}
