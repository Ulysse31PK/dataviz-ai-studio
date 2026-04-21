import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const TransactionItemSchema = z.object({
  productId: z.string().min(1),
  quantity: z.coerce.number().positive(),
  unitPrice: z.coerce.number().positive(),
});

const CreateTransactionSchema = z.object({
  type: z.enum(['SALE', 'PURCHASE', 'REFUND']),
  customerId: z.string().optional(),
  items: z.array(TransactionItemSchema).min(1),
  paymentMethod: z.string().max(50).optional(),
  occurredAt: z.string().datetime({ offset: true }).optional(),
  conversationId: z.string().optional(),
});

const TransactionFilterSchema = z.object({
  type: z.enum(['SALE', 'PURCHASE', 'REFUND']).optional(),
  status: z.enum(['DRAFT', 'CONFIRMED', 'CANCELLED']).optional(),
  customerId: z.string().optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export class CreateTransactionDto extends createZodDto(CreateTransactionSchema) {}
export class TransactionFilterDto extends createZodDto(TransactionFilterSchema) {}
