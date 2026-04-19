import { CurrentUser, JwtPayload, Roles } from '@common/decorators';
import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CreateTransactionDto, TransactionFilterDto } from './dto/transaction.dto';
import { TransactionsService } from './transactions.service';

@ApiTags('Transactions')
@ApiBearerAuth()
@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Post()
  create(@Body() dto: CreateTransactionDto, @CurrentUser() user: JwtPayload) {
    return this.transactionsService.create(dto, user);
  }

  @Get()
  findAll(@Query() filter: TransactionFilterDto, @CurrentUser() user: JwtPayload) {
    return this.transactionsService.findAll(filter, user.tenantId);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.transactionsService.findOne(id, user.tenantId);
  }

  @Roles('admin', 'super_admin')
  @Post(':id/cancel')
  cancel(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.transactionsService.cancel(id, user.tenantId);
  }
}
