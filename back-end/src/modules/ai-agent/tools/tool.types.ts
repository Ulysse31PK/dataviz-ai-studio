import { AnalyticsService } from '@modules/analytics/analytics.service';
import { CustomersService } from '@modules/customers/customers.service';
import { ProductsService } from '@modules/products/products.service';
import { ReportsService } from '@modules/reports/reports.service';
import { TransactionsService } from '@modules/transactions/transactions.service';
import { z } from 'zod';

export interface ToolContext {
  tenantId: string;
  userId: string;
  conversationId: string;
  services: {
    products: ProductsService;
    customers: CustomersService;
    transactions: TransactionsService;
    analytics: AnalyticsService;
    reports: ReportsService;
  };
}

export interface ClaudeTool<TInput = unknown, TOutput = unknown> {
  name: string;
  description: string;
  inputSchema: z.ZodSchema<TInput>;
  anthropicSchema: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
  handler: (input: TInput, ctx: ToolContext) => Promise<TOutput>;
}
