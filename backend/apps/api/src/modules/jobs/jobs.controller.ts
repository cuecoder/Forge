import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import {
  CurrentUser,
  JwtAuthGuard,
  ZodValidationPipe,
  type AccessTokenPayload,
} from '@app/common';
import { zUuid, type JobStatusResponse } from '@forge/contracts';
import { JobsService } from './jobs.service';

@Controller('jobs')
@UseGuards(JwtAuthGuard)
export class JobsController {
  constructor(private readonly jobsService: JobsService) {}

  @Get(':id')
  getJob(
    @Param('id', new ZodValidationPipe(zUuid)) id: string,
    @CurrentUser() user: AccessTokenPayload,
  ): Promise<JobStatusResponse> {
    return this.jobsService.getJob(id, user);
  }
}
