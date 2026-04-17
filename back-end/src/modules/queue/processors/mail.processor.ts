import { MailService } from '@modules/mail/mail.service';
import { reRegistrationWarningTemplate } from '@modules/mail/templates/re-registration-warning.template';
import { resetPasswordTemplate } from '@modules/mail/templates/reset-password.template';
import { welcomeTemplate } from '@modules/mail/templates/welcome.template';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { QUEUE_CONFIG, QUEUE_NAMES } from '../queue.constants';

@Processor(QUEUE_NAMES.MAIL, { concurrency: QUEUE_CONFIG.MAIL.concurrency })
export class MailProcessor extends WorkerHost {
  private readonly logger = new Logger(MailProcessor.name);

  constructor(private readonly mailService: MailService) {
    super();
  }

  async process(job: Job): Promise<void> {
    const correlationId = job.data.correlationId || 'unknown';
    this.logger.log(`[${correlationId}] Processing mail job: ${job.name} (${job.id})`);

    switch (job.name) {
      case 'welcome':
        await this.handleWelcomeEmail(job);
        break;
      case 'password-reset':
        await this.handlePasswordResetEmail(job);
        break;
      case 're-registration-warning':
        await this.handleReRegistrationWarningEmail(job);
        break;
      default:
        this.logger.warn(`Unknown mail job type: ${job.name}`);
    }
  }

  private async handleWelcomeEmail(job: Job) {
    const { email, name } = job.data;
    await this.mailService.sendMail({
      to: email,
      subject: 'Welcome to App!',
      html: welcomeTemplate(name),
    });
  }

  private async handlePasswordResetEmail(job: Job) {
    // M-01 : le resetLink est construit en amont dans auth.service — pas de token brut en clair dans Redis.
    const { email, name, resetLink } = job.data;
    await this.mailService.sendMail({
      to: email,
      subject: 'Password Reset Request',
      html: resetPasswordTemplate(name, resetLink),
    });
  }

  private async handleReRegistrationWarningEmail(job: Job) {
    const { email, name } = job.data;
    await this.mailService.sendMail({
      to: email,
      subject: 'Account Already Exists',
      html: reRegistrationWarningTemplate(name),
    });
  }
}
