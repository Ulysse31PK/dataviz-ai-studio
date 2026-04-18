import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const SubscriptionPlanSchema = z.enum(['TRIAL', 'BASIC', 'PRO', 'ENTERPRISE']);
const SubscriptionStatusSchema = z.enum([
  'TRIAL',
  'ACTIVE',
  'PAST_DUE',
  'SUSPENDED',
  'CANCELLED',
]);

export const UpdateSubscriptionSchema = z.object({
  plan: SubscriptionPlanSchema.optional(),
  status: SubscriptionStatusSchema.optional(),
});

export class UpdateSubscriptionDto extends createZodDto(UpdateSubscriptionSchema) {}
