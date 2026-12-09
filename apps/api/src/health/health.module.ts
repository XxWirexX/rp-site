import { Module } from '@nestjs/common';
import { HealthController } from './health.controller.js';
import { HealthService } from './health.service.js';

/** Exemple de module : un contrôleur (les routes) + un service (la logique). */
@Module({
  controllers: [HealthController],
  providers: [HealthService],
})
export class HealthModule {}
