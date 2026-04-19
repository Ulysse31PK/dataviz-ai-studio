import { CurrentUser, JwtPayload } from '@common/decorators';
import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AnalyticsService } from './analytics.service';

@ApiTags('Analytics')
@ApiBearerAuth()
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('revenue')
  getRevenue(
    @CurrentUser() user: JwtPayload,
    @Query('period') period: 'day' | 'week' | 'month' | 'year' = 'month',
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.analyticsService.getRevenue(
      user.tenantId,
      period,
      from ? new Date(from) : undefined,
      to ? new Date(to) : undefined,
    );
  }

  @Get('top-products')
  getTopProducts(
    @CurrentUser() user: JwtPayload,
    @Query('limit') limit = '10',
  ) {
    return this.analyticsService.getTopProducts(user.tenantId, Number(limit));
  }

  @Get('top-customers')
  getTopCustomers(
    @CurrentUser() user: JwtPayload,
    @Query('limit') limit = '10',
  ) {
    return this.analyticsService.getTopCustomers(user.tenantId, Number(limit));
  }

  @Get('stock-alerts')
  getStockAlerts(@CurrentUser() user: JwtPayload) {
    return this.analyticsService.getStockAlerts(user.tenantId);
  }
}
