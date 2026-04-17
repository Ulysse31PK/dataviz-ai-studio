import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class JoinRoomPayload {
  @ApiProperty({ description: 'Room name (alphanumeric, _:. -)' })
  room!: string;
}

export class LeaveRoomPayload {
  @ApiProperty({ description: 'Room name (alphanumeric, _:. -)' })
  room!: string;
}

export class PingPayload {}

export class PongPayload {
  @ApiProperty({ description: 'Server timestamp in ms' })
  timestamp!: number;
}

export class NotificationPayload {
  @ApiProperty({ description: 'Notification type identifier' })
  type!: string;

  @ApiProperty({ description: 'Human-readable message' })
  message!: string;

  @ApiPropertyOptional({
    description: 'Optional extra data',
    type: 'object',
    additionalProperties: true,
  })
  data?: Record<string, unknown>;
}

export class UserNewPayload {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'email' })
  email!: string;

  @ApiProperty({ enum: ['USER', 'ADMIN', 'SUPER_ADMIN'] })
  role!: string;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}

export class UserUpdatedPayload {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiPropertyOptional({ format: 'email' })
  email?: string;

  @ApiPropertyOptional({ enum: ['USER', 'ADMIN', 'SUPER_ADMIN'] })
  role?: string;

  @ApiPropertyOptional({ format: 'date-time' })
  updatedAt?: string;
}

export class UserDeletedPayload {
  @ApiProperty({ format: 'uuid' })
  id!: string;
}

export class CommodityTickerPayload {
  @ApiProperty()
  symbol!: string;

  @ApiProperty()
  price!: number;

  @ApiPropertyOptional()
  change?: number;

  @ApiPropertyOptional()
  changePercent?: number;

  @ApiProperty({ format: 'date-time' })
  timestamp!: string;
}

export class CommodityChartUpdatedPayload {
  @ApiProperty()
  symbol!: string;

  @ApiProperty({ enum: ['1m', '5m', '15m', '1h', '1d'] })
  interval!: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt!: string;
}
