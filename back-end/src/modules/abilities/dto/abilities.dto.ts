import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const ACTION_VALUES = ['create', 'read', 'update', 'delete', 'manage'] as const;

export const createAbilitySchema = z.object({
  name: z.string().min(1).max(100),
  action: z.enum(ACTION_VALUES),
  subject: z.string().min(1).max(100),
  fields: z.array(z.string()).optional().default([]),
  conditions: z.record(z.string(), z.unknown()).optional().nullable(),
  description: z.string().max(500).optional().nullable(),
});

export class CreateAbilityDto extends createZodDto(createAbilitySchema) {}

export const abilityResponseSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  action: z.string(),
  subject: z.string(),
  fields: z.array(z.string()),
  conditions: z.record(z.string(), z.unknown()).nullable(),
  description: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type AbilityResponse = z.infer<typeof abilityResponseSchema>;
