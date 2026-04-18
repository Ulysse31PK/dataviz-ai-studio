import { GatewayService } from './gateway.service';
import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

/**
 * Bridges NestJS EventEmitter2 domain events → Socket.io tenant rooms.
 * Clients connect to room `tenant:{tenantId}` and receive real-time pushes.
 */
@Injectable()
export class GatewayEventsListener {
  private readonly logger = new Logger(GatewayEventsListener.name);

  constructor(private readonly gatewayService: GatewayService) {}

  @OnEvent('product.low_stock')
  handleLowStock(payload: { tenantId: string; product: { id: string; name: string; stock: unknown } }) {
    this.gatewayService.emitToRoom(`tenant:${payload.tenantId}`, 'product.low_stock', {
      productId: payload.product.id,
      productName: payload.product.name,
      stock: payload.product.stock,
    });
    this.logger.debug(`Pushed product.low_stock for tenant ${payload.tenantId}`);
  }

  @OnEvent('transaction.created')
  handleTransactionCreated(payload: { tenantId: string; transaction: { id: string; reference: string; type: string; totalAmount: unknown } }) {
    this.gatewayService.emitToRoom(`tenant:${payload.tenantId}`, 'transaction.created', {
      transactionId: payload.transaction.id,
      reference: payload.transaction.reference,
      type: payload.transaction.type,
      totalAmount: payload.transaction.totalAmount,
    });
    this.logger.debug(`Pushed transaction.created for tenant ${payload.tenantId}`);
  }
}
