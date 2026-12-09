import { Controller, Get } from '@nestjs/common';
import type { HealthResponse } from '@kataru/shared';
import { HealthService } from './health.service.js';

@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  /** GET /api/health */
  @Get()
  check(): Promise<HealthResponse> {
    return this.health.check();
  }
}
