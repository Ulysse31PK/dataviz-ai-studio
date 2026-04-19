import { CurrentUser, JwtPayload, Public } from '@common/decorators';
import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  Param,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PaymentsService } from './payments.service';

@ApiTags('Payments')
@Controller()
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  /**
   * POST /api/v1/payments/init/:invoiceId
   * Initiates a CinetPay payment for an invoice.
   * Returns { paymentUrl } to redirect the user.
   */
  @Post('payments/init/:invoiceId')
  initPayment(
    @Param('invoiceId') invoiceId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.paymentsService.initPayment(invoiceId, user.tenantId);
  }

  /**
   * POST /api/v1/webhooks/cinetpay
   * Public endpoint — verified by HMAC signature.
   * Called by CinetPay servers after payment completion.
   */
  @Public()
  @Post('webhooks/cinetpay')
  handleCinetPayWebhook(
    @Body() body: Record<string, string>,
    @Headers('x-cinetpay-signature') signature: string,
  ) {
    if (!body || typeof body !== 'object') {
      throw new BadRequestException('Invalid webhook body');
    }
    return this.paymentsService.handleWebhook(body, signature ?? '');
  }
}
