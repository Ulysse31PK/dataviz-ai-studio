import { JwtPayload } from '@common/decorators';
import { PrismaService } from '@database/prisma.service';
import { AnalyticsService } from '@modules/analytics/analytics.service';
import { CustomersService } from '@modules/customers/customers.service';
import { ProductsService } from '@modules/products/products.service';
import { ReportsService } from '@modules/reports/reports.service';
import { TransactionsService } from '@modules/transactions/transactions.service';
import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import Anthropic from '@anthropic-ai/sdk';
import { Prisma } from '@prism';
import { Decimal } from '@prisma/client/runtime/client';
import { ClaudeClient } from './claude.client';
import { estimateCost } from './pricing';
import { buildSystemPrompt, detectPromptInjection } from './prompts/system-prompt.builder';
import { ALL_TOOLS, getToolByName, toAnthropicTools } from './tools/tool.registry';
import { ToolContext } from './tools/tool.types';

@Injectable()
export class AiAgentService {
  private readonly logger = new Logger(AiAgentService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly claude: ClaudeClient,
    private readonly products: ProductsService,
    private readonly customers: CustomersService,
    private readonly transactions: TransactionsService,
    private readonly analytics: AnalyticsService,
    private readonly reports: ReportsService,
  ) {}

  async createConversation(user: JwtPayload, title?: string) {
    return this.prisma.client.conversation.create({
      data: {
        tenantId: user.tenantId,
        userId: user.sub,
        title: title ?? null,
      },
    });
  }

  async listConversations(user: JwtPayload) {
    return this.prisma.client.conversation.findMany({
      where: { tenantId: user.tenantId, userId: user.sub },
      orderBy: { updatedAt: 'desc' },
      take: 50,
      select: { id: true, title: true, createdAt: true, updatedAt: true },
    });
  }

  async getMessages(conversationId: string, user: JwtPayload) {
    const conv = await this.prisma.client.conversation.findFirst({
      where: { id: conversationId, tenantId: user.tenantId, userId: user.sub },
    });
    if (!conv) throw new NotFoundException('Conversation not found');

    return this.prisma.client.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'asc' },
    });
  }

  async sendMessage(
    conversationId: string,
    content: string,
    user: JwtPayload,
  ) {
    // Layer 0 — prompt injection check
    if (detectPromptInjection(content)) {
      throw new BadRequestException('Message contains invalid content');
    }

    const conv = await this.prisma.client.conversation.findFirst({
      where: { id: conversationId, tenantId: user.tenantId, userId: user.sub },
    });
    if (!conv) throw new NotFoundException('Conversation not found');

    // Persist user message
    await this.prisma.client.message.create({
      data: { conversationId, role: 'USER', content },
    });

    // Build history for Claude
    const history = await this.prisma.client.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'asc' },
    });

    const tenant = await this.prisma.client.tenant.findUnique({
      where: { id: user.tenantId },
      include: { subscription: true },
    });

    const systemPrompt = buildSystemPrompt(
      tenant?.name ?? 'Votre entreprise',
      tenant?.industry ?? 'OTHER',
      tenant?.currency ?? 'XOF',
    );

    const messages: Anthropic.MessageParam[] = history
      .filter((m) => m.role === 'USER' || m.role === 'ASSISTANT')
      .map((m) => ({
        role: m.role === 'USER' ? 'user' : 'assistant',
        content: m.content,
      }));

    const toolCtx: ToolContext = {
      tenantId: user.tenantId,
      userId: user.sub,
      conversationId,
      services: {
        products: this.products,
        customers: this.customers,
        transactions: this.transactions,
        analytics: this.analytics,
        reports: this.reports,
      },
    };

    // Agentic loop — continue tant que Claude veut utiliser des tools
    let totalInputTokens = 0;
    let totalOutputTokens = 0;
    let finalResponseText = '';

    const currentMessages = [...messages];

    while (true) {
      const response = await this.claude.createMessage({
        model: this.claude.model,
        max_tokens: this.claude.maxTokens,
        system: systemPrompt,
        messages: currentMessages,
        tools: toAnthropicTools() as Anthropic.Tool[],
      });

      totalInputTokens += response.usage.input_tokens;
      totalOutputTokens += response.usage.output_tokens;

      // Persist assistant message
      const assistantContent = response.content
        .filter((b) => b.type === 'text')
        .map((b) => (b as Anthropic.TextBlock).text)
        .join('\n');

      if (assistantContent) {
        finalResponseText = assistantContent;
        await this.prisma.client.message.create({
          data: {
            conversationId,
            role: 'ASSISTANT',
            content: assistantContent,
            toolCalls: response.content.filter((b) => b.type === 'tool_use') as unknown as Prisma.InputJsonValue,
            inputTokens: response.usage.input_tokens,
            outputTokens: response.usage.output_tokens,
            model: this.claude.model,
          },
        });
      }

      if (response.stop_reason !== 'tool_use') break;

      // Execute tool calls
      const toolUseBlocks = response.content.filter(
        (b): b is Anthropic.ToolUseBlock => b.type === 'tool_use',
      );

      const toolResults: Anthropic.ToolResultBlockParam[] = [];

      for (const toolUse of toolUseBlocks) {
        const tool = getToolByName(toolUse.name);
        let toolOutput: unknown;

        if (!tool) {
          toolOutput = { error: `Unknown tool: ${toolUse.name}` };
        } else {
          try {
            const parsedInput = tool.inputSchema.parse(toolUse.input);
            toolOutput = await tool.handler(parsedInput, toolCtx);
          } catch (err) {
            this.logger.error(`Tool ${toolUse.name} failed: ${String(err)}`);
            toolOutput = { error: String(err) };
          }
        }

        // Persist tool result
        await this.prisma.client.message.create({
          data: {
            conversationId,
            role: 'TOOL',
            content: JSON.stringify(toolOutput),
            toolResults: [{ tool_use_id: toolUse.id, content: JSON.stringify(toolOutput) }],
          },
        });

        toolResults.push({
          type: 'tool_result',
          tool_use_id: toolUse.id,
          content: JSON.stringify(toolOutput),
        });
      }

      // Add assistant + tool_result turn to messages
      currentMessages.push({ role: 'assistant', content: response.content });
      currentMessages.push({ role: 'user', content: toolResults });
    }

    // Track usage
    await this.trackUsage(user.tenantId, tenant?.subscription?.id, totalInputTokens, totalOutputTokens);

    return { response: finalResponseText, inputTokens: totalInputTokens, outputTokens: totalOutputTokens };
  }

  private async trackUsage(
    tenantId: string,
    subscriptionId: string | undefined,
    inputTokens: number,
    outputTokens: number,
  ) {
    if (!subscriptionId) return;

    const period = new Date();
    period.setDate(1);
    period.setHours(0, 0, 0, 0);

    const cost = estimateCost(this.claude.model, inputTokens, outputTokens);

    await this.prisma.client.usageRecord.upsert({
      where: { subscriptionId_period: { subscriptionId, period } },
      create: {
        subscriptionId,
        period,
        inputTokens,
        outputTokens,
        messageCount: 1,
        estimatedCost: new Decimal(cost),
      },
      update: {
        inputTokens: { increment: inputTokens },
        outputTokens: { increment: outputTokens },
        messageCount: { increment: 1 },
        estimatedCost: { increment: new Decimal(cost) },
      },
    });
  }
}
