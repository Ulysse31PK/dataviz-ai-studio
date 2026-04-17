import { Public } from '@common/decorators';
import { AppConfigService } from '@config/config.service';
import { PrismaService } from '@database/prisma.service';
import { GatewayService } from '@modules/gateway/gateway.service';
import { Controller, Get, Headers } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  HealthCheck,
  HealthCheckResult,
  HealthCheckService,
  HealthIndicatorResult,
  PrismaHealthIndicator,
} from '@nestjs/terminus';
import { PrismaClient } from '@prism';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private health: HealthCheckService,
    private prismaHealth: PrismaHealthIndicator,
    private prismaService: PrismaService,
    private gatewayService: GatewayService,
    private config: AppConfigService,
  ) {}

  @Public()
  @Get()
  @HealthCheck()
  @ApiOperation({ summary: 'Health check endpoint' })
  @ApiHeader({
    name: 'x-health-token',
    required: false,
    description: 'Optional token to unlock extended checks (WebSocket status)',
  })
  @ApiResponse({ status: 200, description: 'All checks passed' })
  @ApiResponse({
    status: 503,
    description: 'One or more health checks failed (database unreachable, etc.)',
  })
  async check(@Headers('x-health-token') token?: string): Promise<HealthCheckResult> {
    const isAuthorized = !!this.config.healthToken && token === this.config.healthToken;

    const checks = [
      () =>
        this.prismaHealth.pingCheck(
          'database',
          this.prismaService.client as unknown as PrismaClient,
        ),
    ];

    if (isAuthorized) {
      checks.push(
        async (): Promise<HealthIndicatorResult> => ({
          websocket: { status: this.gatewayService.isConnected() ? 'up' : 'down' },
        }),
      );
    }

    return this.health.check(checks);
  }
}
