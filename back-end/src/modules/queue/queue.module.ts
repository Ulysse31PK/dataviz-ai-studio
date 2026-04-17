import { AppConfigService } from '@config/config.service';
import { MailModule } from '@modules/mail/mail.module';
import { BullModule } from '@nestjs/bullmq';
import { forwardRef, Module } from '@nestjs/common';
import { DefaultProcessor } from './processors/default.processor';
import { MailProcessor } from './processors/mail.processor';
import { MailQueueProducer } from './producers/mail-queue.producer';
import { QUEUE_CONFIG, QUEUE_NAMES } from './queue.constants';
import { QueueService } from './queue.service';

@Module({
  imports: [
    BullModule.forRootAsync({
      useFactory: (config: AppConfigService) => ({
        connection: {
          host: config.redis.host,
          port: config.redis.port,
          password: config.redis.password,
          connectTimeout: 30000,
          keepAlive: 5000,
          // Required by BullMQ: blocking commands must not have a retry limit
          maxRetriesPerRequest: null,
          // Skip PING check — lets BullMQ manage its own readiness
          enableReadyCheck: false,
          retryStrategy: (times: number) => {
            if (times > 20) return null;
            return Math.min(times * 300, 10000);
          },
        },
      }),
      inject: [AppConfigService],
    }),
    BullModule.registerQueue(
      {
        name: QUEUE_NAMES.MAIL,
        defaultJobOptions: QUEUE_CONFIG.MAIL.defaultJobOptions,
      },
      {
        name: QUEUE_NAMES.DEFAULT,
        defaultJobOptions: QUEUE_CONFIG.DEFAULT.defaultJobOptions,
      },
    ),
    forwardRef(() => MailModule),
  ],
  providers: [MailQueueProducer, QueueService, MailProcessor, DefaultProcessor],
  exports: [MailQueueProducer, QueueService, BullModule],
})
export class QueueModule {}
