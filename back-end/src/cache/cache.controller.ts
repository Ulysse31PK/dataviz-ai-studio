import { CacheService } from '@cache/cache.service';
import { Roles } from '@common/decorators';
import { Controller, Delete, HttpCode } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

@ApiTags('Cache')
@ApiBearerAuth()
@Controller('cache')
export class CacheController {
  constructor(private readonly cacheService: CacheService) {}

  @Delete('flush')
  @Roles('super_admin', 'admin')
  @HttpCode(200)
  @ApiOperation({ summary: 'Flush all cache entries (ADMIN only)' })
  @ApiResponse({
    status: 200,
    description: 'Cache flushed successfully',
    schema: { example: { flushed: true } },
  })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({
    status: 403,
    description: 'Insufficient permissions (admin or super_admin required)',
  })
  async flush(): Promise<{ flushed: true }> {
    await this.cacheService.reset();
    return { flushed: true };
  }
}
