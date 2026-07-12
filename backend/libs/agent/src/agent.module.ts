import { Module } from '@nestjs/common';
import { CryptoService } from '@app/common';
import { RagModule } from '@app/rag';
import { ToolEngineModule } from '@app/tools';
import { AgentFactoryService } from './agent-factory.service';
import { ChatStreamService } from './chat-stream.service';

/**
 * Agent runtime: builds executable agents (model + tools + retrieval) from
 * tenant rows and streams chat turns over SSE. `ProviderRegistryService`
 * comes from the global `LlmModule`.
 */
@Module({
  imports: [RagModule, ToolEngineModule],
  providers: [AgentFactoryService, ChatStreamService, CryptoService],
  exports: [AgentFactoryService, ChatStreamService],
})
export class AgentModule {}
