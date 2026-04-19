import { CurrentUser, JwtPayload } from '@common/decorators';
import { Body, Controller, Delete, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { SetupSheetsConfigDto } from './dto/sheets.dto';
import { SheetsSyncService } from './sheets-sync.service';

@ApiTags('Google Sheets')
@ApiBearerAuth()
@Controller('sheets')
export class SheetsSyncController {
  constructor(private readonly sheetsSyncService: SheetsSyncService) {}

  /** GET /api/v1/sheets/config — get current tenant's sheets config */
  @Get('config')
  getConfig(@CurrentUser() user: JwtPayload) {
    return this.sheetsSyncService.getConfig(user.tenantId);
  }

  /** POST /api/v1/sheets/config — create or update sheets config */
  @Post('config')
  setupConfig(@CurrentUser() user: JwtPayload, @Body() dto: SetupSheetsConfigDto) {
    return this.sheetsSyncService.setupConfig(user.tenantId, dto);
  }

  /** POST /api/v1/sheets/sync-now — trigger immediate sync */
  @Post('sync-now')
  syncNow(@CurrentUser() user: JwtPayload) {
    return this.sheetsSyncService.triggerSync(user.tenantId);
  }

  /** DELETE /api/v1/sheets/config — disable the config */
  @Delete('config')
  disableConfig(@CurrentUser() user: JwtPayload) {
    return this.sheetsSyncService.disableConfig(user.tenantId);
  }
}
