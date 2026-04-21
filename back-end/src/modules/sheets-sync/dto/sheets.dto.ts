import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const SyncDirectionSchema = z.enum(['PULL', 'PUSH', 'BIDIRECTIONAL']);

export const SetupSheetsConfigSchema = z.object({
  spreadsheetId: z.string().min(1, 'spreadsheetId requis'),
  syncDirection: SyncDirectionSchema.default('PULL'),
  syncSchedule: z.string().default('*/15 * * * *'),
  mappings: z.record(z.string(), z.unknown()).default({}),
});

export class SetupSheetsConfigDto extends createZodDto(SetupSheetsConfigSchema) {}
