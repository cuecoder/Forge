import {
  Body,
  Controller,
  NotFoundException,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { Response } from 'express';
import { ChatStreamService } from '@app/agent';
import {
  CurrentUser,
  initSse,
  JwtAuthGuard,
  ZodValidationPipe,
  type AccessTokenPayload,
} from '@app/common';
import {
  TenantConnectionManager,
  tenantContext,
  tenantSchema,
} from '@app/db';
import { ChatRequestSchema, type ChatRequest } from '@forge/contracts';
import { LlmSettingsService } from '../settings/settings.service';

const { agents } = tenantSchema;

/**
 * Admin chat endpoint. Validation and agent lookup happen before the SSE
 * headers are flushed so failures still surface as regular JSON errors;
 * everything after `initSse` is reported in-band on the event stream.
 */
@Controller('chat')
@UseGuards(JwtAuthGuard)
export class ChatController {
  constructor(
    private readonly tenants: TenantConnectionManager,
    private readonly settings: LlmSettingsService,
    private readonly chatStream: ChatStreamService,
  ) {}

  @Post()
  async chat(
    @Body(new ZodValidationPipe(ChatRequestSchema)) dto: ChatRequest,
    @CurrentUser() user: AccessTokenPayload,
    @Res() res: Response,
  ): Promise<void> {
    const { tenantId } = tenantContext.require();
    const db = await this.tenants.get(tenantId);

    const [agentRow] = await db
      .select()
      .from(agents)
      .where(eq(agents.id, dto.agentId))
      .limit(1);
    if (!agentRow) {
      throw new NotFoundException({
        code: 'AGENT_NOT_FOUND',
        message: 'Agent does not exist',
      });
    }

    const [credentials, defaults] = await Promise.all([
      this.settings.getCredentials(),
      this.settings.getDefaults(),
    ]);

    initSse(res);
    const abort = new AbortController();
    // `res` 'close' fires on premature client disconnect (and harmlessly after
    // normal completion). The request's own 'close' fires as soon as its body
    // is consumed (Node >= 15), which would abort every stream immediately.
    res.on('close', () => abort.abort());

    await this.chatStream.stream({
      db,
      agentRow,
      conversationId: dto.conversationId,
      message: dto.message,
      source: 'admin',
      userId: user.sub,
      res,
      abortSignal: abort.signal,
      credentials,
      defaults,
    });
  }
}
