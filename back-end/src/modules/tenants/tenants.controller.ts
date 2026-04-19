import { CurrentUser, JwtPayload, Roles } from '@common/decorators';
import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CreateTenantDto, UpdateTenantBrandingDto } from './dto/tenant.dto';
import { TenantsService } from './tenants.service';

@ApiTags('Tenants')
@ApiBearerAuth()
@Controller('tenants')
export class TenantsController {
  constructor(private readonly tenantsService: TenantsService) {}

  @Roles('super_admin')
  @Post()
  create(@Body() dto: CreateTenantDto) {
    return this.tenantsService.create(dto);
  }

  @Get('me')
  getMyTenant(@CurrentUser() user: JwtPayload) {
    return this.tenantsService.findCurrentTenant(user);
  }

  @Roles('admin', 'super_admin')
  @Patch('me')
  updateMyTenant(
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateTenantBrandingDto,
  ) {
    return this.tenantsService.updateBranding(user.tenantId, dto);
  }

  @Roles('super_admin')
  @Get()
  listTenants(
    @Query('page') page = '1',
    @Query('limit') limit = '20',
  ) {
    return this.tenantsService.list(Number(page), Number(limit));
  }

  /** GET /api/v1/tenants/subscriptions — super_admin: all tenant subscriptions summary */
  @Roles('super_admin')
  @Get('subscriptions')
  listSubscriptions() {
    return this.tenantsService.listSubscriptions();
  }

  /** GET /api/v1/tenants/usage — super_admin: AI usage this month by tenant */
  @Roles('super_admin')
  @Get('usage')
  listUsage() {
    return this.tenantsService.listUsage();
  }

  @Roles('super_admin')
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.tenantsService.findById(id);
  }
}
