import { CurrentUser, JwtPayload } from '@common/decorators';
import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ReportsService } from './reports.service';

@ApiTags('Reports')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Post('generate')
  generate(
    @CurrentUser() user: JwtPayload,
    @Body('type') type: 'TRANSACTIONS' | 'REVENUE' = 'TRANSACTIONS',
    @Body('filters') filters?: Record<string, unknown>,
  ) {
    return this.reportsService.generateReport(user.tenantId, user.sub, type, filters);
  }

  @Get(':id')
  getStatus(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.reportsService.getReportStatus(id, user.tenantId);
  }
}
