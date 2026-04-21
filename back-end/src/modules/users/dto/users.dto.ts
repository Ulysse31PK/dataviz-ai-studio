import { passwordSchema } from '@common/schemas/password.schema';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const createUserSchema = z.object({
  email: z.string().email(),
  password: passwordSchema,
  name: z.string().min(1).max(100),
  tenantId: z.string().uuid(),
  roleIds: z.array(z.string().uuid()).optional().default([]),
});

export class CreateUserDto extends createZodDto(createUserSchema) {}

export const updateUserSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  avatar: z.string().url().optional().nullable(),
});

export class UpdateUserDto extends createZodDto(updateUserSchema) {}

export const assignUserRolesSchema = z.object({
  roleIds: z.array(z.string().uuid()).min(0),
});

export class AssignUserRolesDto extends createZodDto(assignUserRolesSchema) {}

export const userResponseSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  name: z.string(),
  avatar: z.string().nullable(),
  roles: z.array(z.string()),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type UserResponse = z.infer<typeof userResponseSchema>;
