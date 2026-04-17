import { requestStore } from '@common/middleware/correlation-id.middleware';
import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Queue } from 'bullmq';
import { QUEUE_NAMES } from '../queue.constants';

interface WelcomeEmailData {
  email: string;
  name: string;
}

interface PasswordResetEmailData {
  userId: string;
  email: string;
  name: string;
  resetLink: string;
}

interface ReRegistrationWarningEmailData {
  email: string;
  name: string;
}

@Injectable()
export class MailQueueProducer {
  private readonly logger = new Logger(MailQueueProducer.name);

  constructor(@InjectQueue(QUEUE_NAMES.MAIL) private readonly mailQueue: Queue) {}

  async sendWelcomeEmail(data: WelcomeEmailData) {
    const correlationId = requestStore.getStore()?.correlationId;
    this.logger.log(`Enqueuing welcome email for ${data.email}`);
    await this.mailQueue.add('welcome', { ...data, correlationId });
  }

  async sendPasswordResetEmail(data: PasswordResetEmailData) {
    const correlationId = requestStore.getStore()?.correlationId;
    this.logger.log(`Enqueuing password reset email for ${data.email}`);
    await this.mailQueue.add('password-reset', { ...data, correlationId });
  }

  async sendReRegistrationWarningEmail(data: ReRegistrationWarningEmailData) {
    const correlationId = requestStore.getStore()?.correlationId;
    this.logger.log(`Enqueuing re-registration warning email for ${data.email}`);
    await this.mailQueue.add('re-registration-warning', { ...data, correlationId });
  }
}
