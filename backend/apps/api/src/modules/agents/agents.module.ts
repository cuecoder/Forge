import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AgentsController } from './agents.controller';
import { AgentsService } from './agents.service';

@Module({
  imports: [JwtModule.register({})],
  controllers: [AgentsController],
  providers: [AgentsService],
})
export class AgentsModule {}
