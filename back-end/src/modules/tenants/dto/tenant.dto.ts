import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const IndustryEnum = z.enum([
  'FISHERY',
  'PHARMACY',
  'RESTAURANT',
  'RETAIL',
  'SERVICES',
  'OTHER',
]);

const CreateTenantSchema = z.object({
  slug: z
    .string()
    .min(3)
    .max(50)
    .regex(/^[a-z0-9-]+$/, 'Slug must be lowercase alphanumeric with hyphens'),
  name: z.string().min(2).max(100),
  industry: IndustryEnum,
  currency: z.string().length(3).default('XOF'),
  timezone: z.string().default('Africa/Abidjan'),
  adminEmail: z.string().email(),
  adminName: z.string().min(2).max(100),
  adminPassword: z.string().min(8),
});

const UpdateTenantBrandingSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  logoUrl: z.string().url().optional(),
  primaryColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Must be a hex color like #00c6ff')
    .optional(),
  currency: z.string().length(3).optional(),
  timezone: z.string().optional(),
});

export class CreateTenantDto extends createZodDto(CreateTenantSchema) {}
export class UpdateTenantBrandingDto extends createZodDto(UpdateTenantBrandingSchema) {}
