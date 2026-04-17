import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { QUEUE_CONFIG, QUEUE_NAMES } from '../queue.constants';

@Processor(QUEUE_NAMES.DEFAULT, { concurrency: QUEUE_CONFIG.DEFAULT.concurrency })
export class DefaultProcessor extends WorkerHost {
  private readonly logger = new Logger(DefaultProcessor.name);

  async process(job: Job): Promise<void> {
    const correlationId = job.data?.correlationId || 'unknown';
    this.logger.log(`[${correlationId}] Processing default job: ${job.name} (${job.id})`);

    // Extend with custom job handling as needed
    this.logger.log(`Job ${job.name} completed`);
  }
}
