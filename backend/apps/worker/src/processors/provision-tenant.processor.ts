import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { PinoLogger } from 'nestjs-pino';
import { ProvisionTenantPayloadSchema, QUEUE_PROVISION_TENANT } from '@app/common';
import { ProvisionerService } from '../services/provisioner.service';

/**
 * Consumes the provision-tenant queue. Concurrency is 1: provisioning is
 * rare, and serializing it keeps admin-connection pressure predictable.
 */
@Processor(QUEUE_PROVISION_TENANT, { concurrency: 1 })
export class ProvisionTenantProcessor extends WorkerHost {
  constructor(
    private readonly provisioner: ProvisionerService,
    private readonly logger: PinoLogger,
  ) {
    super();
    this.logger.setContext(ProvisionTenantProcessor.name);
  }

  async process(job: Job): Promise<void> {
    const { tenantId } = ProvisionTenantPayloadSchema.parse(job.data);
    this.logger.info(
      { queueJobId: job.id, tenantId, attempt: job.attemptsMade + 1 },
      'provisioning tenant',
    );
    try {
      await this.provisioner.provision(tenantId);
      this.logger.info({ queueJobId: job.id, tenantId }, 'tenant provisioned');
    } catch (error) {
      this.logger.error(
        { queueJobId: job.id, tenantId, err: error },
        'tenant provisioning failed',
      );
      throw error;
    }
  }
}
