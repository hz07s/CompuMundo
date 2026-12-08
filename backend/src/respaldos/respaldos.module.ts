import { Module } from '@nestjs/common';
import { RespaldosController } from './respaldos.controller';
import { RespaldosService } from './respaldos.service';

/** Respaldo completo de los datos para el Administrador (ADR-021). */
@Module({
  controllers: [RespaldosController],
  providers: [RespaldosService],
})
export class RespaldosModule {}
