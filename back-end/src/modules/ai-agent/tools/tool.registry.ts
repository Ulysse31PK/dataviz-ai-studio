import { createTransactionTool } from './create-transaction.tool';
import { generateReportTool } from './generate-report.tool';
import { getAnalyticsTool } from './get-analytics.tool';
import { queryTransactionsTool } from './query-transactions.tool';
import { searchCustomerTool } from './search-customer.tool';
import { searchProductTool } from './search-product.tool';
import { ClaudeTool } from './tool.types';

export const ALL_TOOLS: ClaudeTool[] = [
  searchProductTool as ClaudeTool,
  searchCustomerTool as ClaudeTool,
  createTransactionTool as ClaudeTool,
  queryTransactionsTool as ClaudeTool,
  getAnalyticsTool as ClaudeTool,
  generateReportTool as ClaudeTool,
];

export function getToolByName(name: string): ClaudeTool | undefined {
  return ALL_TOOLS.find((t) => t.name === name);
}

export function toAnthropicTools() {
  return ALL_TOOLS.map((tool) => ({
    name: tool.name,
    description: tool.description,
    input_schema: tool.anthropicSchema,
  }));
}
