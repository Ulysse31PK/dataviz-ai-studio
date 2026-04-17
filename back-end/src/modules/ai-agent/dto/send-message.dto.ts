import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const SendMessageSchema = z.object({
  content: z.string().min(1).max(4000),
});

const CreateConversationSchema = z.object({
  title: z.string().max(200).optional(),
});

export class SendMessageDto extends createZodDto(SendMessageSchema) {}
export class CreateConversationDto extends createZodDto(CreateConversationSchema) {}
