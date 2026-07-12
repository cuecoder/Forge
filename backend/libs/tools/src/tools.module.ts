import { Module } from '@nestjs/common';
import { EnvModule } from '@app/common';
import { ToolExecutorService } from './http-executor.service';
import { ToolCompilerService } from './tool-compiler.service';

/** Dynamic API-tool engine: HTTP execution + AI SDK tool compilation. */
@Module({
  imports: [EnvModule],
  providers: [ToolExecutorService, ToolCompilerService],
  exports: [ToolExecutorService, ToolCompilerService],
})
export class ToolEngineModule {}
