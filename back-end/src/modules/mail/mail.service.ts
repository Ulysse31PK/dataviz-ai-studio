import { Inject, Injectable, Logger } from '@nestjs/common';
import { MAIL_PROVIDER_TOKEN } from './mail.constants';
import { IMailProvider, MailResult, SendMailOptions } from './providers/mail-provider.interface';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(@Inject(MAIL_PROVIDER_TOKEN) private readonly provider: IMailProvider) {}

  async sendMail(options: SendMailOptions): Promise<MailResult> {
    this.logger.debug(`Sending email to ${options.to}: ${options.subject}`);
    return this.provider.sendMail(options);
  }
}
