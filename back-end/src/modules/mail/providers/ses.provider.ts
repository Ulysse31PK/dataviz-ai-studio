import { SESClient, SendEmailCommand, SendEmailCommandOutput } from '@aws-sdk/client-ses';
import { AppConfigService } from '@config/config.service';
import { Injectable, Logger } from '@nestjs/common';
import { IMailProvider, MailResult, SendMailOptions } from './mail-provider.interface';

@Injectable()
export class SesProvider implements IMailProvider {
  private readonly logger = new Logger(SesProvider.name);
  private readonly client: SESClient;
  private readonly from: string;

  constructor(config: AppConfigService) {
    const { region, accessKey, secretKey } = config.mail.ses;
    this.client = new SESClient({
      region,
      credentials: { accessKeyId: accessKey, secretAccessKey: secretKey },
    });
    this.from = config.mail.smtp.from;
  }

  async sendMail(options: SendMailOptions): Promise<MailResult> {
    try {
      const result: SendEmailCommandOutput = await this.client.send(
        new SendEmailCommand({
          Source: options.from ?? this.from,
          Destination: { ToAddresses: [options.to] },
          Message: {
            Subject: { Data: options.subject, Charset: 'UTF-8' },
            Body: { Html: { Data: options.html, Charset: 'UTF-8' } },
          },
        }),
      );

      this.logger.log(`Email sent to ${options.to} (${result.MessageId})`);
      return { success: true, messageId: result.MessageId };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      this.logger.error(`Failed to send email to ${options.to}: ${message}`);
      return { success: false, error: message };
    }
  }
}
