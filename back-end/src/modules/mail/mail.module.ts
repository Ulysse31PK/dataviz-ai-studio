import { AppConfigService } from '@config/config.service';
import { QueueModule } from '@modules/queue/queue.module';
import { forwardRef, Module } from '@nestjs/common';
import { UserEventsListener } from './listeners/user-events.listener';
import { MAIL_PROVIDER_TOKEN } from './mail.constants';
import { MailService } from './mail.service';
import { ResendProvider } from './providers/resend.provider';
import { SesProvider } from './providers/ses.provider';
import { SmtpProvider } from './providers/smtp.provider';

@Module({
  imports: [forwardRef(() => QueueModule)],
  providers: [
    {
      provide: MAIL_PROVIDER_TOKEN,
      useFactory: (config: AppConfigService) => {
        switch (config.mail.provider) {
          case 'resend':
            return new ResendProvider(config);
          case 'ses':
            return new SesProvider(config);
          default:
            return new SmtpProvider(config);
        }
      },
      inject: [AppConfigService],
    },
    MailService,
    UserEventsListener,
  ],
  exports: [MailService],
})
export class MailModule {}
