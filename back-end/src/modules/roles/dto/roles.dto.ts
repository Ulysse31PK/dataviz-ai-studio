import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const createRoleSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(50)
    .regex(/^[a-z][a-z0-9_]*$/, 'Le nom doit être en snake_case minuscule (ex: content_editor)'),
  label: z.string().min(1).max(100),
  description: z.string().max(500).optional().nullable(),
});

export class CreateRoleDto extends createZodDto(createRoleSchema) {}

export const updateRoleSchema = z.object({
  label: z.string().min(1).max(100).optional(),
  description: z.string().max(500).optional().nullable(),
});

export class UpdateRoleDto extends createZodDto(updateRoleSchema) {}

export const assignAbilitiesSchema = z.object({
  abilityIds: z.array(z.string().uuid()).min(0),
});

export class AssignAbilitiesDto extends createZodDto(assignAbilitiesSchema) {}

export const roleResponseSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  label: z.string(),
  description: z.string().nullable(),
  isSystem: z.boolean(),
  abilities: z.array(
    z.object({
      id: z.string().uuid(),
      name: z.string(),
      action: z.string(),
      subject: z.string(),
      description: z.string().nullable(),
    }),
  ),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type RoleResponse = z.infer<typeof roleResponseSchema>;
