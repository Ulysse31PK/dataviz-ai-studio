import { AppConfigService } from '@config/config.service';
import { Injectable, Logger } from '@nestjs/common';
import { Resend } from 'resend';
import { IMailProvider, MailResult, SendMailOptions } from './mail-provider.interface';

@Injectable()
export class ResendProvider implements IMailProvider {
  private readonly logger = new Logger(ResendProvider.name);
  private readonly client: Resend;
  private readonly from: string;

  constructor(config: AppConfigService) {
    this.client = new Resend(config.mail.resend.apiKey);
    this.from = config.mail.smtp.from;
  }

  async sendMail(options: SendMailOptions): Promise<MailResult> {
    try {
      const { data, error } = await this.client.emails.send({
        from: options.from ?? this.from,
        to: options.to,
        subject: options.subject,
        html: options.html,
      });

      if (error) {
        this.logger.error(`Failed to send email to ${options.to}: ${error.message}`);
        return { success: false, error: error.message };
      }

      this.logger.log(`Email sent to ${options.to} (${data?.id})`);
      return { success: true, messageId: data?.id };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      this.logger.error(`Failed to send email to ${options.to}: ${message}`);
      return { success: false, error: message };
    }
  }
}
