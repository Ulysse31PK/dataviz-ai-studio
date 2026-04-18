import { AppConfigService } from '@config/config.service';
import { PrismaService } from '@database/prisma.service';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import * as crypto from 'node:crypto';
import { InvoicePdfProducer } from './invoice-pdf.producer';

export interface CinetPayInitResponse {
  code: string;
  message: string;
  data?: {
    payment_token: string;
    payment_url: string;
  };
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);
  private readonly CINETPAY_API_URL = 'https://api-checkout.cinetpay.com/v2/payment';

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly invoicePdfProducer: InvoicePdfProducer,
  ) {}

  /**
   * Initialise un paiement CinetPay pour une invoice.
   * Returns { paymentUrl } to redirect the client.
   */
  async initPayment(invoiceId: string, tenantId: string): Promise<{ paymentUrl: string; token: string }> {
    const invoice = await this.prisma.client.invoice.findUnique({
      where: { id: invoiceId },
      include: { subscription: { include: { tenant: true } } },
    });

    if (!invoice) throw new NotFoundException('Invoice not found');
    if (invoice.subscription.tenantId !== tenantId) {
      throw new BadRequestException('Invoice does not belong to your tenant');
    }
    if (invoice.status === 'PAID') {
      throw new BadRequestException('Invoice is already paid');
    }

    const { apiKey, siteId, notifyUrl } = this.config.cinetpay;

    const transactionId = `INV-${invoiceId}-${Date.now()}`;
    const amount = Number(invoice.amount);

    const payload = {
      apikey: apiKey,
      site_id: siteId,
      transaction_id: transactionId,
      amount,
      currency: 'XOF',
      alternative_currency: '',
      description: `Abonnement DataViz — ${invoice.subscription.plan}`,
      customer_id: tenantId,
      customer_name: invoice.subscription.tenant?.name ?? '',
      customer_email: '',
      customer_phone_number: '',
      customer_address: 'Abidjan',
      customer_city: 'Abidjan',
      customer_country: 'CI',
      customer_state: 'CI',
      customer_zip_code: '00225',
      notify_url: notifyUrl,
      return_url: `${this.config.frontendUrl}/settings/subscription?payment=success`,
      channels: 'ALL',
      metadata: JSON.stringify({ invoiceId, tenantId }),
      lang: 'fr',
      invoice_data: {},
    };

    const response = await fetch(this.CINETPAY_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const result = (await response.json()) as CinetPayInitResponse;

    if (result.code !== '201' || !result.data) {
      this.logger.error('CinetPay init failed', result);
      throw new BadRequestException(`Payment init failed: ${result.message}`);
    }

    this.logger.log(`Payment initiated for invoice ${invoiceId} — token: ${result.data.payment_token}`);

    return {
      paymentUrl: result.data.payment_url,
      token: result.data.payment_token,
    };
  }

  /**
   * Handles the CinetPay webhook notification (HMAC verified).
   * Updates Invoice.status = PAID and reactivates Subscription.
   */
  async handleWebhook(body: Record<string, string>, signature: string): Promise<void> {
    // Verify HMAC signature
    const { secret } = this.config.cinetpay;
    if (secret) {
      const hash = crypto
        .createHmac('sha256', secret)
        .update(JSON.stringify(body))
        .digest('hex');

      if (hash !== signature) {
        this.logger.warn('CinetPay webhook: invalid signature');
        throw new BadRequestException('Invalid webhook signature');
      }
    }

    const { cpm_trans_status, cpm_custom } = body;

    if (cpm_trans_status !== 'ACCEPTED') {
      this.logger.log(`CinetPay webhook: transaction status ${cpm_trans_status} — skipping`);
      return;
    }

    let metadata: { invoiceId: string; tenantId: string };
    try {
      metadata = JSON.parse(cpm_custom) as { invoiceId: string; tenantId: string };
    } catch {
      throw new BadRequestException('Invalid metadata in webhook');
    }

    const { invoiceId } = metadata;

    const invoice = await this.prisma.client.invoice.findUnique({
      where: { id: invoiceId },
      include: { subscription: true },
    });

    if (!invoice) {
      this.logger.warn(`Webhook: invoice ${invoiceId} not found`);
      return;
    }

    if (invoice.status === 'PAID') {
      this.logger.log(`Webhook: invoice ${invoiceId} already PAID — idempotent skip`);
      return;
    }

    const now = new Date();
    const nextPeriodEnd = new Date(now.getFullYear(), now.getMonth() + 1, now.getDate());

    await this.prisma.client.$transaction([
      this.prisma.client.invoice.update({
        where: { id: invoiceId },
        data: { status: 'PAID', paidAt: now },
      }),
      this.prisma.client.subscription.update({
        where: { id: invoice.subscriptionId },
        data: {
          status: 'ACTIVE',
          currentPeriodEnd: nextPeriodEnd,
        },
      }),
    ]);

    this.logger.log(`Invoice ${invoiceId} marked PAID — subscription reactivated`);

    // Enqueue PDF generation for the paid invoice
    try {
      await this.invoicePdfProducer.enqueue({ invoiceId, tenantId: metadata.tenantId });
    } catch (err) {
      // Non-blocking — PDF generation failure should not fail the webhook response
      this.logger.error(`Failed to enqueue invoice PDF for ${invoiceId}: ${String(err)}`);
    }
  }
}
