import { CurrentUser, JwtPayload } from '@common/decorators';
import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Sse,
  MessageEvent,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Observable, from, mergeMap } from 'rxjs';
import { AiAgentService } from './ai-agent.service';
import { CreateConversationDto, SendMessageDto } from './dto/send-message.dto';
import { UsageLimitGuard } from './guards/usage-limit.guard';

@ApiTags('Chat')
@ApiBearerAuth()
@Controller('chat')
export class AiAgentController {
  constructor(private readonly aiAgentService: AiAgentService) {}

  @Post('conversations')
  createConversation(
    @Body() dto: CreateConversationDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.aiAgentService.createConversation(user, dto.title);
  }

  @Get('conversations')
  listConversations(@CurrentUser() user: JwtPayload) {
    return this.aiAgentService.listConversations(user);
  }

  @Get('conversations/:id/messages')
  getMessages(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.aiAgentService.getMessages(id, user);
  }

  @UseGuards(UsageLimitGuard)
  @Post('conversations/:id/messages')
  sendMessage(
    @Param('id') id: string,
    @Body() dto: SendMessageDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.aiAgentService.sendMessage(id, dto.content, user);
  }

  @UseGuards(UsageLimitGuard)
  @Sse('conversations/:id/messages/stream')
  streamMessage(
    @Param('id') id: string,
    @Body() dto: SendMessageDto,
    @CurrentUser() user: JwtPayload,
  ): Observable<MessageEvent> {
    return from(this.aiAgentService.sendMessage(id, dto.content, user)).pipe(
      mergeMap((result) => [
        {
          data: JSON.stringify({ type: 'message', content: result.response }),
          type: 'message',
        } as MessageEvent,
        {
          data: JSON.stringify({
            type: 'usage',
            inputTokens: result.inputTokens,
            outputTokens: result.outputTokens,
          }),
          type: 'usage',
        } as MessageEvent,
      ]),
    );
  }
}
