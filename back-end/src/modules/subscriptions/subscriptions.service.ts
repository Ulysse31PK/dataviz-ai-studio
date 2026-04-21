import { PrismaService } from '@database/prisma.service';
import { MailQueueProducer } from '@modules/queue/producers/mail-queue.producer';
import {
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { SubscriptionStatus } from '@prism';
import { UpdateSubscriptionDto } from './dto/subscription.dto';

@Injectable()
export class SubscriptionsService {
  private readonly logger = new Logger(SubscriptionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailQueue: MailQueueProducer,
  ) {}

  async getMySubscription(tenantId: string) {
    const sub = await this.prisma.client.subscription.findUnique({
      where: { tenantId },
      include: {
        invoices: {
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
      },
    });
    if (!sub) throw new NotFoundException('No subscription found for this tenant');
    return sub;
  }

  async getUsage(tenantId: string) {
    const now = new Date();
    const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const sub = await this.prisma.client.subscription.findUnique({
      where: { tenantId },
    });
    if (!sub) throw new NotFoundException('No subscription found for this tenant');

    const usage = await this.prisma.client.usageRecord.findFirst({
      where: { subscriptionId: sub.id, period: monthKey },
    });

    const limits: Record<string, number> = {
      TRIAL: 100,
      BASIC: 1000,
      PRO: 5000,
      ENTERPRISE: Number.MAX_SAFE_INTEGER,
    };

    return {
      month: monthKey,
      plan: sub.plan,
      messageCount: usage?.messageCount ?? 0,
      limit: limits[sub.plan] ?? 100,
    };
  }

  async updateSubscription(tenantId: string, dto: UpdateSubscriptionDto) {
    const sub = await this.prisma.client.subscription.findUnique({
      where: { tenantId },
    });
    if (!sub) throw new NotFoundException('Subscription not found');

    return this.prisma.client.subscription.update({
      where: { id: sub.id },
      data: {
        ...(dto.plan && { plan: dto.plan }),
        ...(dto.status && { status: dto.status as SubscriptionStatus }),
      },
    });
  }

  async getAllSubscriptions(page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const [subscriptions, total] = await Promise.all([
      this.prisma.client.subscription.findMany({
        skip,
        take: limit,
        include: { tenant: { select: { id: true, name: true, slug: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.client.subscription.count(),
    ]);

    return {
      subscriptions: subscriptions.map((s) => ({
        id: s.id,
        tenantName: s.tenant?.name ?? '—',
        plan: s.plan,
        status: s.status,
        currentPeriodEnd: s.currentPeriodEnd,
        trialEndsAt: s.trialEndsAt,
      })),
      total,
      page,
      limit,
    };
  }

  async getAllUsage() {
    const now = new Date();
    const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const records = await this.prisma.client.usageRecord.findMany({
      where: { period: monthKey },
      include: {
        subscription: {
          include: { tenant: { select: { name: true } } },
        },
      },
      orderBy: { messageCount: 'desc' },
    });

    return records.map((r) => ({
      tenantId: r.subscription.tenantId,
      tenantName: r.subscription.tenant?.name ?? '—',
      plan: r.subscription.plan,
      month: r.period,
      messageCount: r.messageCount,
    }));
  }

  /**
   * Daily billing cron — runs at 02:00 every night.
   * 1. Subscriptions expiring in 3 days → send reminder email
   * 2. Subscriptions past currentPeriodEnd → mark PAST_DUE
   * 3. Subscriptions PAST_DUE for 7+ days → SUSPENDED
   */
  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async runBillingCron() {
    this.logger.log('Running daily billing cron...');
    const now = new Date();

    // Threshold dates
    const in3Days = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
    const minus7Days = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    // Subscriptions PAST_DUE for 7+ days → SUSPENDED
    await this.prisma.client.subscription.updateMany({
      where: {
        status: 'PAST_DUE',
        currentPeriodEnd: { lt: minus7Days },
      },
      data: { status: 'SUSPENDED' },
    });
    this.logger.log('Suspended overdue subscriptions');

    // Subscriptions whose period has ended → PAST_DUE
    await this.prisma.client.subscription.updateMany({
      where: {
        status: 'ACTIVE',
        currentPeriodEnd: { lt: now },
      },
      data: { status: 'PAST_DUE' },
    });
    this.logger.log('Marked expired active subscriptions as PAST_DUE');

    // TRIAL subscriptions whose trial period ended → PAST_DUE
    await this.prisma.client.subscription.updateMany({
      where: {
        status: 'TRIAL',
        trialEndsAt: { lt: now },
      },
      data: { status: 'PAST_DUE' },
    });
    this.logger.log('Expired trials marked as PAST_DUE');

    // Subscriptions expiring in 3 days → send reminder email to all tenant admins
    const expiringSoon = await this.prisma.client.subscription.findMany({
      where: {
        status: 'ACTIVE',
        currentPeriodEnd: { gte: now, lte: in3Days },
      },
      include: {
        tenant: {
          include: {
            users: {
              where: {
                userRoles: {
                  some: {
                    role: { name: { in: ['admin', 'super_admin'] } },
                  },
                },
              },
              take: 3,
            },
          },
        },
      },
    });
    this.logger.log(`${expiringSoon.length} subscription(s) expiring within 3 days`);

    for (const sub of expiringSoon) {
      const expiryDate = sub.currentPeriodEnd.toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      });

      for (const user of sub.tenant?.users ?? []) {
        try {
          await this.mailQueue.sendSubscriptionExpiryReminderEmail({
            email: user.email,
            name: user.name,
            tenantName: sub.tenant?.name ?? '',
            plan: sub.plan,
            expiryDate,
            renewUrl: `${process.env['FRONTEND_URL'] ?? 'http://localhost:3000'}/settings/subscription`,
          });
        } catch (err) {
          this.logger.error(`Failed to enqueue reminder for ${user.email}: ${String(err)}`);
        }
      }
    }

    this.logger.log('Billing cron completed');
  }
}
