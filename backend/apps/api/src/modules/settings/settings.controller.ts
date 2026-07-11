import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import {
  LlmSettings,
  LlmTestRequest,
  LlmTestRequestSchema,
  LlmTestResponse,
  UpdateLlmSettingsRequest,
  UpdateLlmSettingsRequestSchema,
} from '@forge/contracts';
import {
  JwtAuthGuard,
  Roles,
  RolesGuard,
  ZodValidationPipe,
} from '@app/common';
import { LlmSettingsService } from './settings.service';

@Controller('settings/llm')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SettingsController {
  constructor(private readonly llmSettings: LlmSettingsService) {}

  @Get()
  @Roles('owner', 'admin')
  getLlmSettings(): Promise<LlmSettings> {
    return this.llmSettings.getSettings();
  }

  @Put()
  @Roles('owner')
  updateLlmSettings(
    @Body(new ZodValidationPipe(UpdateLlmSettingsRequestSchema))
    body: UpdateLlmSettingsRequest,
  ): Promise<LlmSettings> {
    return this.llmSettings.updateSettings(body);
  }

  /** Connection test; provider failures answer 200 with `{ ok: false }`. */
  @Post('test')
  @Roles('owner')
  @HttpCode(HttpStatus.OK)
  testProvider(
    @Body(new ZodValidationPipe(LlmTestRequestSchema)) body: LlmTestRequest,
  ): Promise<LlmTestResponse> {
    return this.llmSettings.testProvider(body.provider);
  }
}
