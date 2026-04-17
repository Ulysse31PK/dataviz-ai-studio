import { CACHE_PATTERNS } from '@cache/cache.constants';
import { CacheService } from '@cache/cache.service';
import { GatewayService } from '@modules/gateway/gateway.service';
import { WsEvents } from '@modules/gateway/types/socket.types';
import { MailQueueProducer } from '@modules/queue/producers/mail-queue.producer';
import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

interface UserRegisteredPayload {
  userId: string;
  email: string;
  name: string;
}

interface PasswordResetRequestedPayload {
  userId: string;
  email: string;
  name: string;
  resetLink: string;
}

interface EmailReRegistrationAttemptedPayload {
  email: string;
  name: string;
}

@Injectable()
export class UserEventsListener {
  private readonly logger = new Logger(UserEventsListener.name);

  constructor(
    private readonly mailQueueProducer: MailQueueProducer,
    private readonly gatewayService: GatewayService,
    private readonly cache: CacheService,
  ) {}

  @OnEvent('user.registered')
  async handleUserRegistered(payload: UserRegisteredPayload) {
    this.logger.log(`User registered: ${payload.email}`);
    await this.mailQueueProducer.sendWelcomeEmail({
      email: payload.email,
      name: payload.name,
    });

    await this.cache.delByPattern(CACHE_PATTERNS.USER_LIST);

    this.gatewayService.emitToRole('ADMIN', WsEvents.USER_NEW, {
      userId: payload.userId,
      email: payload.email,
      name: payload.name,
    });
    this.gatewayService.emitToRole('SUPER_ADMIN', WsEvents.USER_NEW, {
      userId: payload.userId,
      email: payload.email,
      name: payload.name,
    });
  }

  @OnEvent('password.reset-requested')
  async handlePasswordResetRequested(payload: PasswordResetRequestedPayload) {
    this.logger.log(`Password reset requested: ${payload.email}`);
    await this.mailQueueProducer.sendPasswordResetEmail({
      userId: payload.userId,
      email: payload.email,
      name: payload.name,
      resetLink: payload.resetLink,
    });
  }

  @OnEvent('user.re-registration-attempted')
  async handleEmailReRegistrationAttempted(payload: EmailReRegistrationAttemptedPayload) {
    this.logger.log(`Re-registration attempted for existing account: ${payload.email}`);
    await this.mailQueueProducer.sendReRegistrationWarningEmail({
      email: payload.email,
      name: payload.name,
    });
  }
}
