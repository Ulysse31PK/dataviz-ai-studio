import { requestStore } from '@common/middleware/correlation-id.middleware';
import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { JobsOptions, Queue } from 'bullmq';
import { QUEUE_NAMES } from './queue.constants';

@Injectable()
export class QueueService {
  private readonly logger = new Logger(QueueService.name);

  constructor(@InjectQueue(QUEUE_NAMES.DEFAULT) private readonly defaultQueue: Queue) {}

  async addJob(name: string, data: Record<string, unknown>, options?: JobsOptions) {
    const correlationId = requestStore.getStore()?.correlationId;
    this.logger.log(`Enqueuing job: ${name}`);
    return this.defaultQueue.add(name, { ...data, correlationId }, options);
  }
}
