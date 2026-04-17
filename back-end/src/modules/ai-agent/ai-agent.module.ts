import { AppConfigModule } from '@config/config.module';
import { PrismaModule } from '@database/prisma.module';
import { AnalyticsModule } from '@modules/analytics/analytics.module';
import { CustomersModule } from '@modules/customers/customers.module';
import { ProductsModule } from '@modules/products/products.module';
import { ReportsModule } from '@modules/reports/reports.module';
import { TransactionsModule } from '@modules/transactions/transactions.module';
import { Module } from '@nestjs/common';
import { AiAgentController } from './ai-agent.controller';
import { AiAgentService } from './ai-agent.service';
import { ClaudeClient } from './claude.client';
import { UsageLimitGuard } from './guards/usage-limit.guard';

@Module({
  imports: [
    AppConfigModule,
    PrismaModule,
    ProductsModule,
    CustomersModule,
    TransactionsModule,
    AnalyticsModule,
    ReportsModule,
  ],
  controllers: [AiAgentController],
  providers: [AiAgentService, ClaudeClient, UsageLimitGuard],
  exports: [AiAgentService],
})
export class AiAgentModule {}
