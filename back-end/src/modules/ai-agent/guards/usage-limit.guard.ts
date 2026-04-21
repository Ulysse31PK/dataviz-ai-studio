import { JwtPayload } from '@common/decorators';
import { PrismaService } from '@database/prisma.service';
import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';

const PLAN_LIMITS: Record<string, number> = {
  TRIAL: 100,
  BASIC: 1000,
  PRO: 5000,
  ENTERPRISE: Infinity,
};

@Injectable()
export class UsageLimitGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const user = req.user as JwtPayload;

    if (user.roles.includes('super_admin')) return true;

    const subscription = await this.prisma.client.subscription.findUnique({
      where: { tenantId: user.tenantId },
    });

    if (!subscription) return true;

    const limit = PLAN_LIMITS[subscription.plan] ?? 100;
    if (limit === Infinity) return true;

    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const usage = await this.prisma.client.usageRecord.findUnique({
      where: {
        subscriptionId_period: {
          subscriptionId: subscription.id,
          period: startOfMonth,
        },
      },
    });

    if (usage && usage.messageCount >= limit) {
      throw new HttpException(
        `Monthly message limit reached (${limit} messages). Upgrade your plan to continue.`,
        HttpStatus.PAYMENT_REQUIRED,
      );
    }

    return true;
  }
}
