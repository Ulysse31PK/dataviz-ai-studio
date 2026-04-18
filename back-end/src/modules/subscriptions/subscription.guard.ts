import { IS_PUBLIC_KEY, JwtPayload } from '@common/decorators';
import { PrismaService } from '@database/prisma.service';
import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

/** Routes decorated with @Public() bypass the subscription check */
@Injectable()
export class SubscriptionGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    // Skip for public routes
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (isPublic) return true;

    const req = ctx.switchToHttp().getRequest();
    const user = req.user as JwtPayload | undefined;

    // Not authenticated yet (JwtAuthGuard will handle it)
    if (!user) return true;

    // Super-admin bypass
    if (user.roles.includes('super_admin')) return true;

    // No tenantId means the user predates multi-tenancy — let through
    if (!user.tenantId) return true;

    const subscription = await this.prisma.client.subscription.findUnique({
      where: { tenantId: user.tenantId },
    });

    if (!subscription || !['TRIAL', 'ACTIVE'].includes(subscription.status)) {
      throw new HttpException(
        {
          success: false,
          error: {
            code: 'SUBSCRIPTION_INACTIVE',
            message:
              'Votre abonnement est suspendu. Contactez le support ou renouvelez votre abonnement.',
          },
        },
        HttpStatus.PAYMENT_REQUIRED,
      );
    }

    return true;
  }
}
