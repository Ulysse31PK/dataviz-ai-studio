import { AppConfigService } from '@config/config.service';
import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { IMailProvider, MailResult, SendMailOptions } from './mail-provider.interface';

@Injectable()
export class SmtpProvider implements IMailProvider {
  private readonly logger = new Logger(SmtpProvider.name);
  private transporter: nodemailer.Transporter;

  constructor(private readonly config: AppConfigService) {
    const smtpConfig = this.config.mail.smtp;
    this.transporter = nodemailer.createTransport({
      host: smtpConfig.host,
      port: smtpConfig.port,
      secure: smtpConfig.port === 465,
      auth:
        smtpConfig.user && smtpConfig.password
          ? { user: smtpConfig.user, pass: smtpConfig.password }
          : undefined,
    });
  }

  async sendMail(options: SendMailOptions): Promise<MailResult> {
    try {
      const result = await this.transporter.sendMail({
        from: options.from || this.config.mail.smtp.from,
        to: options.to,
        subject: options.subject,
        html: options.html,
      });

      this.logger.log(`Email sent to ${options.to} (${result.messageId})`);
      return { success: true, messageId: result.messageId };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(`Failed to send email to ${options.to}: ${message}`);
      return { success: false, error: message };
    }
  }
}
