import { CurrentUser, JwtPayload, Roles } from '@common/decorators';
import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UpdateSubscriptionDto } from './dto/subscription.dto';
import { SubscriptionsService } from './subscriptions.service';

@ApiTags('Subscriptions')
@ApiBearerAuth()
@Controller('subscriptions')
export class SubscriptionsController {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  /** GET /api/v1/subscriptions/me — current tenant subscription */
  @Get('me')
  getMySubscription(@CurrentUser() user: JwtPayload) {
    return this.subscriptionsService.getMySubscription(user.tenantId);
  }

  /** GET /api/v1/subscriptions/usage — current month usage for current tenant */
  @Get('usage')
  getUsage(@CurrentUser() user: JwtPayload) {
    return this.subscriptionsService.getUsage(user.tenantId);
  }

  /** GET /api/v1/subscriptions — super_admin: all subscriptions */
  @Roles('super_admin')
  @Get()
  listAll(
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.subscriptionsService.getAllSubscriptions(Number(page), Number(limit));
  }

  /** GET /api/v1/subscriptions/usage/all — super_admin: all tenant usage this month */
  @Roles('super_admin')
  @Get('usage/all')
  getAllUsage() {
    return this.subscriptionsService.getAllUsage();
  }

  /** PATCH /api/v1/subscriptions/:tenantId — super_admin: upgrade/downgrade */
  @Roles('super_admin')
  @Patch(':tenantId')
  updateSubscription(
    @Param('tenantId') tenantId: string,
    @Body() dto: UpdateSubscriptionDto,
  ) {
    return this.subscriptionsService.updateSubscription(tenantId, dto);
  }
}
