import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { CryptoService } from '@app/common';
import { ToolEngineModule } from '@app/tools';
import { ToolsController } from './tools.controller';
import { ToolsService } from './tools.service';

@Module({
  imports: [JwtModule.register({}), ToolEngineModule],
  controllers: [ToolsController],
  providers: [ToolsService, CryptoService],
})
export class ToolsModule {}
