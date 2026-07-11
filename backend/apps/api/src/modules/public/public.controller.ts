import {
  Body,
  Controller,
  Get,
  HttpException,
  HttpStatus,
  NotFoundException,
  Options,
  Post,
  Req,
  Res,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { Request, Response } from 'express';
import { ChatStreamService } from '@app/agent';
import { initSse, ZodValidationPipe } from '@app/common';
import { tenantSchema } from '@app/db';
import {
  PublicChatRequestSchema,
  WidgetThemeSchema,
  type PublicChatRequest,
  type PublicWidgetConfigResponse,
  type WidgetTheme,
} from '@forge/contracts';
import { LlmSettingsService } from '../settings/settings.service';
import { PublicCorsInterceptor } from './public-cors.interceptor';
import {
  PublicTokenGuard,
  type PublicRequestContext,
  type RequestWithPublicCtx,
} from './public-token.guard';
import { PublicRateLimitService } from './rate-limit.service';

const { conversations } = tenantSchema;

/** Widget visitor ids are opaque client-chosen strings, kept short and tame. */
const VISITOR_ID_MAX_CHARS = 64;
const VISITOR_ID_STRIP_RE = /[^A-Za-z0-9._:@-]/g;

function sanitizeVisitorId(raw: string | string[] | undefined): string | undefined {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== 'string') {
    return undefined;
  }
  const cleaned = value.replace(VISITOR_ID_STRIP_RE, '').slice(0, VISITOR_ID_MAX_CHARS);
  return cleaned.length > 0 ? cleaned : undefined;
}

/** Theme rows are admin-validated jsonb; unparseable values fall back to defaults. */
function parseTheme(theme: Record<string, unknown>): WidgetTheme {
  const parsed = WidgetThemeSchema.safeParse(theme);
  return parsed.success ? parsed.data : WidgetThemeSchema.parse({});
}

/**
 * Public widget surface, addressed by scoped `pub_` tokens instead of JWTs.
 * {@link PublicTokenGuard} authenticates and enforces per-agent origin
 * allowlists; {@link PublicCorsInterceptor} reflects the (already vetted)
 * origin back on actual responses.
 */
@Controller('public')
@UseInterceptors(PublicCorsInterceptor)
export class PublicController {
  constructor(
    private readonly settings: LlmSettingsService,
    private readonly chatStream: ChatStreamService,
    private readonly rateLimit: PublicRateLimitService,
  ) {}

  /**
   * CORS preflight for all public widget routes. Deliberately permissive:
   * the browser sends no Authorization header (and no body) on preflight, so
   * there is no token to scope an allowlist by. The preflight only unlocks
   * the *attempt* — per-agent origin enforcement happens on the actual
   * request inside {@link PublicTokenGuard}, which 403s disallowed origins.
   *
   * Requires the bootstrap CORS layer to pass public preflights through
   * (`preflightContinue`) instead of terminating them; see `main.ts`.
   */
  @Options('*path')
  preflight(@Req() request: Request, @Res() response: Response): void {
    const origin = request.headers.origin;
    if (typeof origin === 'string' && origin.length > 0) {
      response.setHeader('Access-Control-Allow-Origin', origin);
      response.vary('Origin');
    }
    response.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    response.setHeader(
      'Access-Control-Allow-Headers',
      'content-type,authorization,x-forge-visitor',
    );
    response.setHeader('Access-Control-Max-Age', '600');
    response.status(HttpStatus.NO_CONTENT).end();
  }

  @Get('widget/config')
  @UseGuards(PublicTokenGuard)
  getWidgetConfig(@Req() request: RequestWithPublicCtx): PublicWidgetConfigResponse {
    const { agent, widgetConfig } = this.requireCtx(request);
    const theme = parseTheme(widgetConfig.theme);
    return {
      agentName: agent.name,
      title: theme.title ?? null,
      welcomeMessage: theme.welcomeMessage ?? null,
      inputPlaceholder: theme.inputPlaceholder ?? null,
      primaryColor: theme.primaryColor ?? null,
      position: theme.position,
    };
  }

  /**
   * Widget chat turn over SSE. Rate limits and conversation ownership are
   * checked before the SSE headers are flushed so failures still surface as
   * regular JSON error envelopes; everything after `initSse` is reported
   * in-band on the event stream. Tool internals are never exposed to widget
   * clients (`redactToolEvents`); citations still stream.
   */
  @Post('chat')
  @UseGuards(PublicTokenGuard)
  async chat(
    @Body(new ZodValidationPipe(PublicChatRequestSchema)) dto: PublicChatRequest,
    @Req() request: RequestWithPublicCtx,
    @Res() res: Response,
  ): Promise<void> {
    // Wired before any awaited work so a client that disconnects while the
    // request is still being prepared aborts the turn instead of running a
    // full model call against a dead socket. `res` 'close' fires on premature
    // client disconnect (and harmlessly after normal completion). The
    // request's own 'close' fires as soon as its body is consumed
    // (Node >= 15), which would abort every stream immediately.
    const abort = new AbortController();
    res.on('close', () => abort.abort());
    if (res.destroyed || !res.socket || res.socket.destroyed) {
      abort.abort();
    }

    const ctx = this.requireCtx(request);

    const ip = request.ip ?? request.socket?.remoteAddress ?? 'unknown';
    const [ipAllowed, tokenAllowed] = await Promise.all([
      this.rateLimit.allowIp(ip),
      this.rateLimit.allow(ctx.tokenId, ctx.widgetConfig.rateLimitPerMinute),
    ]);
    if (!ipAllowed || !tokenAllowed) {
      throw new HttpException(
        { code: 'RATE_LIMITED', message: 'Too many requests, please slow down' },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (dto.conversationId) {
      await this.assertWidgetConversation(ctx, dto.conversationId);
    }

    const endUserId = sanitizeVisitorId(request.headers['x-forge-visitor']);
    const [credentials, defaults] = await Promise.all([
      this.settings.getCredentials(),
      this.settings.getDefaults(),
    ]);

    initSse(res);

    await this.chatStream.stream({
      db: ctx.db,
      agentRow: ctx.agent,
      conversationId: dto.conversationId,
      message: dto.message,
      source: 'widget',
      endUserId,
      res,
      abortSignal: abort.signal,
      credentials,
      defaults,
      redactToolEvents: true,
    });
  }

  /**
   * A widget client may only resume conversations that belong to the token's
   * agent AND were started from the widget — admin conversations answer 404
   * as if they did not exist.
   */
  private async assertWidgetConversation(
    ctx: PublicRequestContext,
    conversationId: string,
  ): Promise<void> {
    const [row] = await ctx.db
      .select({
        agentId: conversations.agentId,
        source: conversations.source,
      })
      .from(conversations)
      .where(eq(conversations.id, conversationId))
      .limit(1);
    if (!row || row.agentId !== ctx.agent.id || row.source !== 'widget') {
      throw new NotFoundException({
        code: 'CONVERSATION_NOT_FOUND',
        message: 'Conversation not found',
      });
    }
  }

  private requireCtx(request: RequestWithPublicCtx): PublicRequestContext {
    const ctx = request.publicCtx;
    if (!ctx) {
      // Unreachable behind PublicTokenGuard; guards a misconfigured route.
      throw new HttpException(
        { code: 'INTERNAL_ERROR', message: 'Public context missing' },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    return ctx;
  }
}
