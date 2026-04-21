import { AppConfigService } from '@config/config.service';
import { PrismaService } from '@database/prisma.service';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as crypto from 'node:crypto';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { InvoicePdfProducer } from './invoice-pdf.producer';
import { PaymentsService } from './payments.service';

const TENANT_ID = 'tenant-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const INVOICE_ID = 'invoice-aaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const SUB_ID = 'sub-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const HMAC_SECRET = 'test-webhook-secret-32-chars-long!!';

function makeHmac(body: Record<string, string>, secret: string): string {
  return crypto.createHmac('sha256', secret).update(JSON.stringify(body)).digest('hex');
}

const baseInvoice = {
  id: INVOICE_ID,
  subscriptionId: SUB_ID,
  number: 'INV-2026-0001',
  amount: 25000,
  status: 'PENDING',
  paidAt: null,
  createdAt: new Date(),
  subscription: {
    id: SUB_ID,
    tenantId: TENANT_ID,
    plan: 'BASIC',
    tenant: { id: TENANT_ID, name: 'La Maison du Poisson' },
  },
};

describe('PaymentsService', () => {
  let service: PaymentsService;
  let prisma: DeepMockProxy<PrismaService>;
  let config: jest.Mocked<AppConfigService>;
  let invoicePdfProducer: jest.Mocked<InvoicePdfProducer>;

  beforeEach(async () => {
    prisma = mockDeep<PrismaService>();
    config = {
      cinetpay: {
        apiKey: 'test-api-key',
        siteId: 'test-site-id',
        secret: HMAC_SECRET,
        notifyUrl: 'https://api.dataviz.studio/api/v1/webhooks/cinetpay',
      },
      frontendUrl: 'http://localhost:3000',
    } as unknown as jest.Mocked<AppConfigService>;
    invoicePdfProducer = {
      enqueue: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<InvoicePdfProducer>;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentsService,
        { provide: PrismaService, useValue: prisma },
        { provide: AppConfigService, useValue: config },
        { provide: InvoicePdfProducer, useValue: invoicePdfProducer },
      ],
    }).compile();

    service = module.get(PaymentsService);
  });

  // ──────────────────────────────────────────────────────────────────────────
  describe('initPayment', () => {
    beforeEach(() => {
      // Mock fetch globally
      global.fetch = jest.fn().mockResolvedValue({
        json: jest.fn().mockResolvedValue({
          code: '201',
          message: 'CREATED',
          data: {
            payment_token: 'tok_test_123',
            payment_url: 'https://checkout.cinetpay.com/pay/tok_test_123',
          },
        }),
      } as unknown as Response);
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('returns paymentUrl and token for a valid PENDING invoice', async () => {
      prisma.client.invoice.findUnique.mockResolvedValueOnce(baseInvoice as never);

      const result = await service.initPayment(INVOICE_ID, TENANT_ID);

      expect(result.paymentUrl).toBe('https://checkout.cinetpay.com/pay/tok_test_123');
      expect(result.token).toBe('tok_test_123');
    });

    it('throws NotFoundException when invoice not found', async () => {
      prisma.client.invoice.findUnique.mockResolvedValueOnce(null);

      await expect(service.initPayment(INVOICE_ID, TENANT_ID)).rejects.toThrow(NotFoundException);
    });

    it('throws BadRequestException when invoice belongs to another tenant', async () => {
      const wrongTenantInvoice = {
        ...baseInvoice,
        subscription: { ...baseInvoice.subscription, tenantId: 'other-tenant' },
      };
      prisma.client.invoice.findUnique.mockResolvedValueOnce(wrongTenantInvoice as never);

      await expect(service.initPayment(INVOICE_ID, TENANT_ID)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('throws BadRequestException when invoice is already PAID', async () => {
      const paidInvoice = { ...baseInvoice, status: 'PAID' };
      prisma.client.invoice.findUnique.mockResolvedValueOnce(paidInvoice as never);

      await expect(service.initPayment(INVOICE_ID, TENANT_ID)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('throws BadRequestException when CinetPay API returns error', async () => {
      prisma.client.invoice.findUnique.mockResolvedValueOnce(baseInvoice as never);
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        json: jest.fn().mockResolvedValue({
          code: '500',
          message: 'Internal Server Error',
          data: null,
        }),
      });

      await expect(service.initPayment(INVOICE_ID, TENANT_ID)).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  describe('handleWebhook', () => {
    const metadata = JSON.stringify({ invoiceId: INVOICE_ID, tenantId: TENANT_ID });

    const acceptedBody: Record<string, string> = {
      cpm_trans_status: 'ACCEPTED',
      cpm_custom: metadata,
      cpm_trans_id: 'TXN-001',
    };

    it('marks invoice PAID and reactivates subscription on ACCEPTED payment', async () => {
      const signature = makeHmac(acceptedBody, HMAC_SECRET);
      prisma.client.invoice.findUnique.mockResolvedValueOnce({
        ...baseInvoice,
        subscription: { id: SUB_ID, tenantId: TENANT_ID },
      } as never);
      // Mock $transaction
      prisma.client.$transaction.mockImplementationOnce(async (ops: any) => {
        if (Array.isArray(ops)) return Promise.all(ops);
        return ops(prisma.client as never);
      });
      prisma.client.invoice.update.mockResolvedValueOnce({ ...baseInvoice, status: 'PAID' } as never);
      prisma.client.subscription.update.mockResolvedValueOnce({ status: 'ACTIVE' } as never);

      await service.handleWebhook(acceptedBody, signature);

      expect(prisma.client.invoice.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: INVOICE_ID } }),
      );
    });

    it('throws BadRequestException when HMAC signature is invalid', async () => {
      await expect(
        service.handleWebhook(acceptedBody, 'invalid-signature'),
      ).rejects.toThrow(BadRequestException);
    });

    it('skips processing when transaction status is not ACCEPTED', async () => {
      const rejectedBody: Record<string, string> = {
        cpm_trans_status: 'DECLINED',
        cpm_custom: metadata,
      };
      const signature = makeHmac(rejectedBody, HMAC_SECRET);

      await service.handleWebhook(rejectedBody, signature);

      expect(prisma.client.invoice.findUnique).not.toHaveBeenCalled();
    });

    it('skips idempotently when invoice already PAID', async () => {
      const signature = makeHmac(acceptedBody, HMAC_SECRET);
      prisma.client.invoice.findUnique.mockResolvedValueOnce({
        ...baseInvoice,
        status: 'PAID',
        subscription: { id: SUB_ID, tenantId: TENANT_ID },
      } as never);

      await service.handleWebhook(acceptedBody, signature);

      expect(prisma.client.$transaction).not.toHaveBeenCalled();
    });

    it('returns early when invoice not found (no exception)', async () => {
      const signature = makeHmac(acceptedBody, HMAC_SECRET);
      prisma.client.invoice.findUnique.mockResolvedValueOnce(null);

      // Should not throw
      await expect(service.handleWebhook(acceptedBody, signature)).resolves.toBeUndefined();
    });

    it('throws BadRequestException when cpm_custom is invalid JSON', async () => {
      const badBody: Record<string, string> = {
        cpm_trans_status: 'ACCEPTED',
        cpm_custom: 'not-valid-json',
      };
      const signature = makeHmac(badBody, HMAC_SECRET);

      await expect(service.handleWebhook(badBody, signature)).rejects.toThrow(BadRequestException);
    });

    it('enqueues invoice PDF generation after successful payment', async () => {
      const signature = makeHmac(acceptedBody, HMAC_SECRET);
      prisma.client.invoice.findUnique.mockResolvedValueOnce({
        ...baseInvoice,
        subscription: { id: SUB_ID, tenantId: TENANT_ID },
      } as never);
      prisma.client.$transaction.mockImplementationOnce(async (ops: any) => {
        if (Array.isArray(ops)) return Promise.all(ops);
        return ops(prisma.client as never);
      });
      prisma.client.invoice.update.mockResolvedValueOnce({ ...baseInvoice, status: 'PAID' } as never);
      prisma.client.subscription.update.mockResolvedValueOnce({ status: 'ACTIVE' } as never);

      await service.handleWebhook(acceptedBody, signature);

      expect(invoicePdfProducer.enqueue).toHaveBeenCalledWith(
        expect.objectContaining({ invoiceId: INVOICE_ID, tenantId: TENANT_ID }),
      );
    });
  });
});
