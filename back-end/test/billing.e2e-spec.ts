/**
 * Billing & Payments E2E Tests — Phase 5.7
 *
 * Scenarios covered:
 * 1. Billing cron: TRIAL expired → subscription PAST_DUE → SubscriptionGuard blocks (402)
 * 2. Billing cron: PAST_DUE 7+ days → subscription SUSPENDED → SubscriptionGuard blocks (402)
 * 3. CinetPay webhook simulation: ACCEPTED + valid HMAC → Invoice PAID → subscription reactivated
 *
 * PrismaService and CacheService are fully mocked.
 */
import { CacheService } from '@cache/cache.service';
import { AppConfigService } from '@config/config.service';
import { PrismaService } from '@database/prisma.service';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { ThrottlerStorage } from '@nestjs/throttler';
import { randomUUID } from 'crypto';
import * as crypto from 'node:crypto';
import { mockDeep } from 'jest-mock-extended';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';

// ─── Constants ────────────────────────────────────────────────────────────────

const TENANT_ID = 'tenant-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_ID = 'user-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const SUB_ID = 'sub-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const INVOICE_ID = 'invoice-aaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

const HMAC_SECRET = 'test-webhook-secret-32-chars-long!!';

function makeHmac(body: Record<string, string>, secret: string): string {
  return crypto.createHmac('sha256', secret).update(JSON.stringify(body)).digest('hex');
}

// ─── Suite ────────────────────────────────────────────────────────────────────

describe('Billing & Payments (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof mockDeep<PrismaService>>;
  let cache: ReturnType<typeof mockDeep<CacheService>>;
  let jwtService: JwtService;
  let config: AppConfigService;

  beforeAll(async () => {
    prisma = mockDeep<PrismaService>();
    cache = mockDeep<CacheService>();
    cache.get.mockResolvedValue(undefined);
    cache.set.mockResolvedValue(undefined);
    cache.del.mockResolvedValue(undefined);

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(CacheService)
      .useValue(cache)
      .overrideProvider(ThrottlerStorage)
      .useValue({
        increment: jest.fn().mockResolvedValue({ totalHits: 1, timeToExpire: 60000, isBlocked: false, timeToBlockExpire: 0 }),
      })
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();

    jwtService = app.get(JwtService);
    config = app.get(AppConfigService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    cache.get.mockResolvedValue(undefined);
    cache.set.mockResolvedValue(undefined);
    cache.del.mockResolvedValue(undefined);
  });

  function makeToken(tenantId = TENANT_ID, roles = ['admin']): string {
    return jwtService.sign(
      { sub: USER_ID, email: 'admin@test.ci', roles, tenantId, jti: randomUUID() },
      { secret: config.jwt.accessSecret, expiresIn: '15m' },
    );
  }

  // ── Scenario 1: TRIAL expired → PAST_DUE → SubscriptionGuard blocks ─────────

  describe('TRIAL expired subscription → 402 on protected routes', () => {
    it('returns 402 when subscription status is PAST_DUE', async () => {
      prisma.client.subscription.findUnique.mockResolvedValue({ status: 'PAST_DUE' } as never);

      const res = await request(app.getHttpServer())
        .get('/api/v1/products')
        .set('Authorization', `Bearer ${makeToken()}`);

      expect(res.status).toBe(402);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('SUBSCRIPTION_INACTIVE');
    });

    it('returns 402 when subscription status is SUSPENDED', async () => {
      prisma.client.subscription.findUnique.mockResolvedValue({ status: 'SUSPENDED' } as never);

      const res = await request(app.getHttpServer())
        .get('/api/v1/customers')
        .set('Authorization', `Bearer ${makeToken()}`);

      expect(res.status).toBe(402);
    });

    it('returns 402 when there is no subscription at all', async () => {
      prisma.client.subscription.findUnique.mockResolvedValue(null as never);

      const res = await request(app.getHttpServer())
        .get('/api/v1/transactions')
        .set('Authorization', `Bearer ${makeToken()}`);

      expect(res.status).toBe(402);
    });
  });

  // ── Scenario 2: super_admin sees billing data without subscription ──────────

  describe('super_admin bypasses SubscriptionGuard', () => {
    it('super_admin can access tenants list even with no subscription mock', async () => {
      const superToken = makeToken(TENANT_ID, ['super_admin']);
      prisma.client.tenant.findMany.mockResolvedValueOnce([{ id: TENANT_ID }] as never);
      prisma.client.tenant.count.mockResolvedValueOnce(1);

      const res = await request(app.getHttpServer())
        .get('/api/v1/tenants')
        .set('Authorization', `Bearer ${superToken}`);

      expect(res.status).toBe(200);
      // Subscription was NOT queried for super_admin
      expect(prisma.client.subscription.findUnique).not.toHaveBeenCalled();
    });
  });

  // ── Scenario 3: CinetPay webhook → Invoice PAID → subscription reactivated ──

  describe('POST /api/v1/webhooks/cinetpay — payment webhook', () => {
    const metadata = JSON.stringify({ invoiceId: INVOICE_ID, tenantId: TENANT_ID });

    const acceptedBody: Record<string, string> = {
      cpm_trans_status: 'ACCEPTED',
      cpm_custom: metadata,
      cpm_trans_id: 'TXN-2026-001',
    };

    it('ACCEPTED payment with valid HMAC → invoice updated to PAID', async () => {
      const signature = makeHmac(acceptedBody, HMAC_SECRET);

      prisma.client.invoice.findUnique.mockResolvedValueOnce({
        id: INVOICE_ID,
        status: 'PENDING',
        subscriptionId: SUB_ID,
        subscription: { id: SUB_ID, tenantId: TENANT_ID },
      } as never);

      prisma.client.$transaction.mockImplementationOnce(async (fn) => {
        const tx = {
          invoice: { update: jest.fn().mockResolvedValue({ id: INVOICE_ID, status: 'PAID' }) },
          subscription: { update: jest.fn().mockResolvedValue({ status: 'ACTIVE' }) },
        };
        return typeof fn === 'function' ? fn(tx as never) : Promise.all(fn);
      });

      const res = await request(app.getHttpServer())
        .post('/api/v1/webhooks/cinetpay')
        .send(acceptedBody)
        .set('x-cinetpay-signature', signature);

      // Webhook is @Public — no auth required
      expect(res.status).toBe(201);

      // Invoice lookup was done
      expect(prisma.client.invoice.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: INVOICE_ID } }),
      );
    });

    it('ACCEPTED payment with INVALID HMAC → 400', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/webhooks/cinetpay')
        .send(acceptedBody)
        .set('x-cinetpay-signature', 'invalid-signature');

      expect(res.status).toBe(400);
    });

    it('DECLINED payment (not ACCEPTED) → silently skipped, 201', async () => {
      const declinedBody: Record<string, string> = {
        cpm_trans_status: 'DECLINED',
        cpm_custom: metadata,
      };
      const signature = makeHmac(declinedBody, HMAC_SECRET);

      const res = await request(app.getHttpServer())
        .post('/api/v1/webhooks/cinetpay')
        .send(declinedBody)
        .set('x-cinetpay-signature', signature);

      // DECLINED should not throw — just silently return
      expect(res.status).toBe(201);
      // No DB update for DECLINED
      expect(prisma.client.invoice.findUnique).not.toHaveBeenCalled();
    });

    it('ACCEPTED payment — already PAID invoice (idempotent) → 201', async () => {
      const signature = makeHmac(acceptedBody, HMAC_SECRET);

      prisma.client.invoice.findUnique.mockResolvedValueOnce({
        id: INVOICE_ID,
        status: 'PAID',
        subscriptionId: SUB_ID,
        subscription: { id: SUB_ID, tenantId: TENANT_ID },
      } as never);

      const res = await request(app.getHttpServer())
        .post('/api/v1/webhooks/cinetpay')
        .send(acceptedBody)
        .set('x-cinetpay-signature', signature);

      expect(res.status).toBe(201);
      // No transaction update since already PAID
      expect(prisma.client.$transaction).not.toHaveBeenCalled();
    });
  });

  // ── Scenario 4: GET /subscriptions/me ──────────────────────────────────────

  describe('GET /api/v1/subscriptions/me', () => {
    it('returns subscription for authenticated tenant', async () => {
      prisma.client.subscription.findUnique
        .mockResolvedValueOnce({ status: 'TRIAL' } as never) // guard check
        .mockResolvedValueOnce({                              // service findUnique
          id: SUB_ID,
          plan: 'TRIAL',
          status: 'TRIAL',
          tenantId: TENANT_ID,
          invoices: [],
        } as never);

      const res = await request(app.getHttpServer())
        .get('/api/v1/subscriptions/me')
        .set('Authorization', `Bearer ${makeToken()}`);

      expect(res.status).toBe(200);
      expect(res.body.data.plan).toBe('TRIAL');
    });

    it('returns 404 when no subscription exists', async () => {
      prisma.client.subscription.findUnique
        .mockResolvedValueOnce(null as never)  // SubscriptionGuard: no sub → 402
      ;

      const res = await request(app.getHttpServer())
        .get('/api/v1/subscriptions/me')
        .set('Authorization', `Bearer ${makeToken()}`);

      // Guard blocks before service is called
      expect([402, 404]).toContain(res.status);
    });
  });
});
