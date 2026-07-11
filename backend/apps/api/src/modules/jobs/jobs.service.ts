import { Injectable, NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { AccessTokenPayload } from '@app/common';
import { ControlDbService, provisioningJobs } from '@app/db';
import type { JobStatusResponse } from '@forge/contracts';

/** Coarse progress per provisioning step; failed jobs report none. */
const STEP_PROGRESS: Record<string, number> = {
  queued: 0,
  creating_database: 20,
  enabling_extension: 40,
  migrating: 60,
  finalizing: 80,
  completed: 100,
};

@Injectable()
export class JobsService {
  constructor(private readonly controlDb: ControlDbService) {}

  async getJob(
    id: string,
    user: AccessTokenPayload,
  ): Promise<JobStatusResponse> {
    const [job] = await this.controlDb.db
      .select()
      .from(provisioningJobs)
      .where(eq(provisioningJobs.id, id))
      .limit(1);

    // 404 (not 403) for cross-tenant reads so job ids are not enumerable.
    if (!job || (job.tenantId !== user.tid && user.role !== 'owner')) {
      throw new NotFoundException({
        code: 'NOT_FOUND',
        message: 'Job not found',
      });
    }

    const response: JobStatusResponse = {
      id: job.id,
      status: job.status,
      error: job.error,
    };
    const progress = STEP_PROGRESS[job.status];
    if (progress !== undefined) {
      response.progress = progress;
    }
    return response;
  }
}
