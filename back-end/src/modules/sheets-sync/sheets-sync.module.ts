import { PrismaModule } from '@database/prisma.module';
import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { SheetsSyncController } from './sheets-sync.controller';
import { SheetsSyncProcessor } from './sheets-sync.processor';
import { SHEETS_SYNC_QUEUE, SheetsSyncService } from './sheets-sync.service';

@Module({
  imports: [
    PrismaModule,
    BullModule.registerQueue({ name: SHEETS_SYNC_QUEUE }),
  ],
  controllers: [SheetsSyncController],
  providers: [SheetsSyncService, SheetsSyncProcessor],
  exports: [SheetsSyncService],
})
export class SheetsSyncModule {}
