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
import type { Request, Response } from 'express';
import { ZodValidationPipe } from '@app/common';
import {
  SetupRequestSchema,
  type SetupRequest,
  type SetupResponse,
  type SetupStatusResponse,
} from '@forge/contracts';
import { TokenService } from '../auth/token.service';
import { sessionMetaFrom } from '../auth/request-utils';
import { SetupGuard } from './setup.guard';
import { SetupService } from './setup.service';

@Controller('setup')
export class SetupController {
  constructor(
    private readonly setupService: SetupService,
    private readonly tokenService: TokenService,
  ) {}

  @Get('status')
  async status(): Promise<SetupStatusResponse> {
    return this.setupService.status();
  }

  @Post()
  @UseGuards(SetupGuard)
  @HttpCode(HttpStatus.CREATED)
  async runSetup(
    @Body(new ZodValidationPipe(SetupRequestSchema)) body: SetupRequest,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SetupResponse> {
    const result = await this.setupService.runSetup(body, sessionMetaFrom(req));
    this.tokenService.setRefreshCookie(res, result.refreshToken);
    return result.body;
  }
}
