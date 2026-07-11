import { Global, Module } from '@nestjs/common';
import { EnvModule } from '@app/common';
import { ProviderRegistryService } from './provider-registry.service';

@Global()
@Module({
  imports: [EnvModule],
  providers: [ProviderRegistryService],
  exports: [ProviderRegistryService],
})
export class LlmModule {}
