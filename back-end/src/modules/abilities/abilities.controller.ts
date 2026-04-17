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
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AbilitiesService } from './abilities.service';
import { CreateAbilityDto } from './dto/abilities.dto';

@ApiTags('Abilities')
@ApiBearerAuth()
@Controller('abilities')
export class AbilitiesController {
  constructor(private readonly abilitiesService: AbilitiesService) {}

  @Get()
  @CheckAbilities({ action: 'read', subject: 'Ability' })
  @ApiOperation({ summary: 'List all abilities' })
  @ApiResponse({ status: 200, description: 'List of all abilities' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async findAll() {
    return this.abilitiesService.findAll();
  }

  @Post()
  @CheckAbilities({ action: 'create', subject: 'Ability' })
  @Throttle({ default: { limit: 10, ttl: 600000 } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new ability' })
  @ApiResponse({ status: 201, description: 'Ability created successfully' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  @ApiResponse({ status: 409, description: 'Ability already exists' })
  async create(@Body() dto: CreateAbilityDto) {
    return this.abilitiesService.create(dto);
  }

  @Delete(':id')
  @CheckAbilities({ action: 'delete', subject: 'Ability' })
  @Throttle({ default: { limit: 10, ttl: 600000 } })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an ability' })
  @ApiResponse({ status: 204, description: 'Ability deleted successfully' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  @ApiResponse({ status: 404, description: 'Ability not found' })
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.abilitiesService.remove(id);
  }
}
