import { CheckAbilities, CurrentUser, JwtPayload, Roles } from '@common/decorators';
import { PaginationQueryDto } from '@common/dto/pagination.dto';
import { RolesService } from '@modules/roles/roles.service';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AssignUserRolesDto, CreateUserDto, UpdateUserDto } from './dto/users.dto';
import { UsersService } from './users.service';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly rolesService: RolesService,
  ) {}

  @Get()
  @Roles('admin', 'super_admin')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({ summary: 'Get all users (paginated)' })
  async findAll(@Query() query: PaginationQueryDto) {
    return this.usersService.findAll(query);
  }

  // RGPD — Article 20 : droit à la portabilité
  // Déclaré AVANT @Get(':id') pour éviter que ParseUUIDPipe ne capture "me/export"
  @Get('me/export')
  @ApiOperation({ summary: 'Export all personal data (GDPR Art. 20)' })
  async exportMyData(@CurrentUser() caller: JwtPayload) {
    return this.usersService.exportMyData(caller.sub);
  }

  // RGPD — Article 17 : droit à l'effacement
  // Déclaré AVANT @Delete(':id') pour éviter que ParseUUIDPipe ne capture "me"
  @Delete('me')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete own account and all personal data (GDPR Art. 17)' })
  async deleteMyAccount(@CurrentUser() caller: JwtPayload) {
    return this.usersService.deleteMyAccount(caller.sub);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get user by ID' })
  async findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() caller: JwtPayload) {
    return this.usersService.findOne(id, caller);
  }

  @Post()
  @Roles('admin', 'super_admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new user' })
  async create(@Body() dto: CreateUserDto) {
    return this.usersService.create(dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a user' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() caller: JwtPayload,
  ) {
    return this.usersService.update(id, dto, caller);
  }

  @Delete(':id')
  @Roles('admin', 'super_admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a user (admin only)' })
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.usersService.remove(id);
  }

  @Get(':id/roles')
  @CheckAbilities({ action: 'read', subject: 'User' })
  @ApiOperation({ summary: 'Get roles assigned to a user' })
  async getUserRoles(@Param('id', ParseUUIDPipe) id: string) {
    return this.rolesService.getUserRoles(id);
  }

  @Put(':id/roles')
  @CheckAbilities({ action: 'update', subject: 'User' })
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Replace roles assigned to a user' })
  async assignRoles(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignUserRolesDto,
    @CurrentUser() caller: JwtPayload,
  ) {
    await this.rolesService.assignRolesToUser(id, dto.roleIds, caller.roles);
    return this.rolesService.getUserRoles(id);
  }
}
