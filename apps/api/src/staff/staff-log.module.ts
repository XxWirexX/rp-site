import { Global, Module } from '@nestjs/common';
import { StaffLogService } from './staff-log.service.js';

/**
 * Concept Nest : un module @Global() n'a besoin d'être importé qu'une fois
 * (dans AppModule) ; ce qu'il exporte devient injectable partout. À réserver
 * aux briques transverses sans dépendances métier (base de données, journal) :
 * abusé, ça cache les dépendances réelles entre modules.
 */
@Global()
@Module({
  providers: [StaffLogService],
  exports: [StaffLogService],
})
export class StaffLogModule {}
