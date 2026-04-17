import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const CustomerTypeEnum = z.enum(['INDIVIDUAL', 'BUSINESS']);

const CreateCustomerSchema = z.object({
  name: z.string().min(1).max(200),
  phone: z.string().max(30).optional(),
  email: z.string().email().optional(),
  type: CustomerTypeEnum.default('INDIVIDUAL'),
  notes: z.string().max(1000).optional(),
});

const UpdateCustomerSchema = CreateCustomerSchema.partial();

const CustomerFilterSchema = z.object({
  search: z.string().optional(),
  type: CustomerTypeEnum.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export class CreateCustomerDto extends createZodDto(CreateCustomerSchema) {}
export class UpdateCustomerDto extends createZodDto(UpdateCustomerSchema) {}
export class CustomerFilterDto extends createZodDto(CustomerFilterSchema) {}
