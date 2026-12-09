import { Module } from '@nestjs/common';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

/**
 * Concept Nest : `exports` rend UsersService disponible aux modules qui
 * importent UsersModule (ici AuthModule). Sans ça, il resterait privé.
 */
@Module({
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
