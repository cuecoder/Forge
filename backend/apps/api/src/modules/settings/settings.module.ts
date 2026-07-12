import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { CryptoService } from '@app/common';
import { ControlDbModule } from '@app/db';
import { LlmModule } from '@app/llm';
import { SettingsController } from './settings.controller';
import { LlmSettingsService } from './settings.service';

/**
 * Platform LLM settings (provider credentials + chat/embedding defaults).
 * Exports {@link LlmSettingsService} so the chat pipeline can consume
 * decrypted credentials and effective defaults.
 */
@Module({
  imports: [JwtModule.register({}), ControlDbModule, LlmModule],
  controllers: [SettingsController],
  providers: [LlmSettingsService, CryptoService],
  exports: [LlmSettingsService],
})
export class SettingsModule {}
