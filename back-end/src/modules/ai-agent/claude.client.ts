import { AppConfigService } from '@config/config.service';
import { Injectable, Logger } from '@nestjs/common';
import Anthropic from '@anthropic-ai/sdk';

@Injectable()
export class ClaudeClient {
  private readonly client: Anthropic;
  private readonly logger = new Logger(ClaudeClient.name);

  constructor(private readonly config: AppConfigService) {
    this.client = new Anthropic({ apiKey: config.anthropic.apiKey });
  }

  get model(): string {
    return this.config.anthropic.model;
  }

  get maxTokens(): number {
    return this.config.anthropic.maxTokens;
  }

  async createMessage(params: Anthropic.MessageCreateParamsNonStreaming) {
    return this.client.messages.create(params);
  }

  async *streamMessage(params: Anthropic.MessageCreateParamsStreaming) {
    const stream = this.client.messages.stream(params);
    for await (const event of stream) {
      yield event;
    }
    return stream.finalMessage();
  }
}
