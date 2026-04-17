import { CheckAbilities } from '@common/decorators/check-abilities.decorator';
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
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AssignAbilitiesDto, CreateRoleDto, UpdateRoleDto } from './dto/roles.dto';
import { RolesService } from './roles.service';

@ApiTags('Roles')
@ApiBearerAuth()
@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  @CheckAbilities({ action: 'read', subject: 'Role' })
  @ApiOperation({ summary: 'List all roles with their abilities' })
  async findAll() {
    return this.rolesService.findAll();
  }

  @Get(':id')
  @CheckAbilities({ action: 'read', subject: 'Role' })
  @ApiOperation({ summary: 'Get a role by ID' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.rolesService.findOne(id);
  }

  @Post()
  @CheckAbilities({ action: 'create', subject: 'Role' })
  @Throttle({ default: { limit: 10, ttl: 600000 } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new custom role' })
  async create(@Body() dto: CreateRoleDto) {
    return this.rolesService.create(dto);
  }

  @Patch(':id')
  @CheckAbilities({ action: 'update', subject: 'Role' })
  @Throttle({ default: { limit: 10, ttl: 600000 } })
  @ApiOperation({ summary: 'Update role label or description' })
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateRoleDto) {
    return this.rolesService.update(id, dto);
  }

  @Delete(':id')
  @CheckAbilities({ action: 'delete', subject: 'Role' })
  @Throttle({ default: { limit: 10, ttl: 600000 } })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a custom role (blocked if system or has users)' })
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.rolesService.remove(id);
  }

  @Put(':id/abilities')
  @CheckAbilities({ action: 'update', subject: 'Role' })
  @Throttle({ default: { limit: 10, ttl: 600000 } })
  @ApiOperation({ summary: 'Replace the ability set of a role' })
  async assignAbilities(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AssignAbilitiesDto) {
    return this.rolesService.assignAbilities(id, dto);
  }
}
