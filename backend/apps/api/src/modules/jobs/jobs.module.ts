import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ControlDbModule } from '@app/db';
import { JobsController } from './jobs.controller';
import { JobsService } from './jobs.service';

@Module({
  imports: [JwtModule.register({}), ControlDbModule],
  controllers: [JobsController],
  providers: [JobsService],
})
export class JobsModule {}
