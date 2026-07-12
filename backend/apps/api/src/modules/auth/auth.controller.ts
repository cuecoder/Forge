import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import {
  CurrentUser,
  JwtAuthGuard,
  ZodValidationPipe,
  type AccessTokenPayload,
} from '@app/common';
import {
  AcceptInviteRequestSchema,
  LoginRequestSchema,
  type AcceptInviteRequest,
  type LoginRequest,
  type LoginResponse,
  type LogoutResponse,
  type MeResponse,
  type RefreshResponse,
} from '@forge/contracts';
import { AuthService } from './auth.service';
import { TokenService } from './token.service';
import { refreshCookieFrom, sessionMetaFrom } from './request-utils';
import { LOGIN_THROTTLE, REFRESH_THROTTLE } from '../throttle/throttle.module';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly tokenService: TokenService,
  ) {}

  @Post('login')
  @Throttle(LOGIN_THROTTLE)
  @HttpCode(HttpStatus.OK)
  async login(
    @Body(new ZodValidationPipe(LoginRequestSchema)) body: LoginRequest,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LoginResponse> {
    const result = await this.authService.login(body, sessionMetaFrom(req));
    this.tokenService.setRefreshCookie(res, result.refreshToken);
    return result.body;
  }

  @Post('refresh')
  @Throttle(REFRESH_THROTTLE)
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<RefreshResponse> {
    const result = await this.authService.refresh(
      refreshCookieFrom(req),
      sessionMetaFrom(req),
    );
    this.tokenService.setRefreshCookie(res, result.refreshToken);
    return result.body;
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LogoutResponse> {
    const body = await this.authService.logout(refreshCookieFrom(req));
    this.tokenService.clearRefreshCookie(res);
    return body;
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async me(@CurrentUser() user: AccessTokenPayload): Promise<MeResponse> {
    return this.authService.me(user.sub);
  }

  @Post('accept-invite')
  @Throttle(LOGIN_THROTTLE)
  @HttpCode(HttpStatus.OK)
  async acceptInvite(
    @Body(new ZodValidationPipe(AcceptInviteRequestSchema))
    body: AcceptInviteRequest,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LoginResponse> {
    const result = await this.authService.acceptInvite(
      body,
      sessionMetaFrom(req),
    );
    this.tokenService.setRefreshCookie(res, result.refreshToken);
    return result.body;
  }
}
