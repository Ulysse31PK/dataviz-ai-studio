import { CacheService } from '@cache/cache.service';
import { AppConfigService } from '@config/config.service';
import { PrismaService } from '@database/prisma.service';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { ThrottlerStorage } from '@nestjs/throttler';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';
import { mockDeep } from 'jest-mock-extended';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const VALID_PASSWORD = 'ValidPass123!';
const VALID_PASSWORD_HASH = bcrypt.hashSync(VALID_PASSWORD, 10);

const TEST_USER = {
  id: 'user-uuid-1',
  email: 'test@example.com',
  password: VALID_PASSWORD_HASH,
  name: 'Test User',
  avatar: null,
  loginAttempts: 0,
  lockedUntil: null,
  lastLoginAt: null,
  refreshTokenHash: null,
  resetTokenHash: null,
  resetTokenExpiresAt: null,
  twoFactorEnabled: false,
  twoFactorSecret: null,
  twoFactorBackupCodes: [],
  deletedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  createdBy: null,
  updatedBy: null,
};

// ─── Suite ────────────────────────────────────────────────────────────────────

describe('AuthController (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof mockDeep<PrismaService>>;
  let cache: ReturnType<typeof mockDeep<CacheService>>;
  let jwtService: JwtService;
  let config: AppConfigService;

  beforeAll(async () => {
    prisma = mockDeep<PrismaService>();
    cache = mockDeep<CacheService>();

    // cache.get doit retourner undefined par défaut (token non révoqué)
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
      // Remplacer le storage throttler par un mock qui ne bloque jamais
      // (les endpoints auth ont des @Throttle très stricts : 3/h pour register)
      .overrideProvider(ThrottlerStorage)
      .useValue({
        increment: jest.fn().mockResolvedValue({
          totalHits: 1,
          timeToExpire: 60000,
          isBlocked: false,
          timeToBlockExpire: 0,
        }),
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

  // Helper : génère un access token valide pour les routes protégées
  function makeAccessToken(
    overrides: Partial<{ sub: string; email: string; roles: string[]; jti: string }> = {},
  ): string {
    return jwtService.sign(
      {
        sub: TEST_USER.id,
        email: TEST_USER.email,
        roles: ['user'],
        jti: randomUUID(),
        ...overrides,
      },
      { secret: config.jwt.accessSecret, expiresIn: '15m' },
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  // POST /auth/register
  // ─────────────────────────────────────────────────────────────────────────

  describe('POST /api/v1/auth/register', () => {
    it('400 — body invalide (email malformé)', () => {
      return request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ email: 'invalid', password: VALID_PASSWORD, name: 'Test' })
        .expect(400);
    });

    it('400 — mot de passe trop faible', () => {
      return request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ email: 'test@example.com', password: 'weak', name: 'Test' })
        .expect(400);
    });

    it("201 — inscription réussie d'un nouvel utilisateur", async () => {
      prisma.client.user.findUnique.mockResolvedValue(null);
      prisma.client.role.findUnique.mockResolvedValue({ id: 'role-id', name: 'user' } as never);
      prisma.client.user.create.mockResolvedValue(TEST_USER as never);

      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ email: 'new@example.com', password: VALID_PASSWORD, name: 'New User' })
        .expect(201);

      expect(res.body.success).toBe(true);
      expect(res.body.data.message).toBe('Registration received. You can now log in.');
    });

    it("201 — réponse non-discriminante si l'email est déjà enregistré", async () => {
      prisma.client.user.findUnique.mockResolvedValue(TEST_USER as never);

      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ email: TEST_USER.email, password: VALID_PASSWORD, name: 'Test User' })
        .expect(201);

      // Même réponse que pour un nouvel utilisateur — pas d'énumération d'emails
      expect(res.body.data.message).toBe('Registration received. You can now log in.');
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // POST /auth/login
  // ─────────────────────────────────────────────────────────────────────────

  describe('POST /api/v1/auth/login', () => {
    it('400 — body invalide', () => {
      return request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'invalid' })
        .expect(400);
    });

    it('401 — email inconnu', async () => {
      prisma.client.user.findUnique.mockResolvedValue(null);

      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'unknown@example.com', password: VALID_PASSWORD })
        .expect(401);

      expect(res.body.success).toBe(false);
    });

    it('401 — mot de passe incorrect', async () => {
      prisma.client.user.findUnique.mockResolvedValue(TEST_USER as never);
      prisma.client.user.update.mockResolvedValue({ ...TEST_USER, loginAttempts: 1 } as never);

      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: TEST_USER.email, password: 'WrongPass123!' })
        .expect(401);
    });

    it('403 — compte verrouillé', async () => {
      const lockedUser = {
        ...TEST_USER,
        lockedUntil: new Date(Date.now() + 900_000), // verrouillé pour 15 min
      };
      prisma.client.user.findUnique.mockResolvedValue(lockedUser as never);

      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: TEST_USER.email, password: VALID_PASSWORD })
        .expect(403);

      expect(res.body.error.message).toMatch(/locked/i);
    });

    it('403 — compte admin sans 2FA configuré', async () => {
      prisma.client.user.findUnique.mockResolvedValue(TEST_USER as never);
      prisma.client.user.update.mockResolvedValue(TEST_USER as never);
      prisma.client.userRole.findMany.mockResolvedValue([{ role: { name: 'admin' } }] as never);

      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: TEST_USER.email, password: VALID_PASSWORD })
        .expect(403);

      expect(res.body.error.message).toMatch(/2FA is required/i);
    });

    it('200 — login réussi, retourne accessToken + refreshToken', async () => {
      prisma.client.user.findUnique.mockResolvedValue(TEST_USER as never);
      prisma.client.user.update.mockResolvedValue(TEST_USER as never);
      prisma.client.userRole.findMany.mockResolvedValue([{ role: { name: 'user' } }] as never);

      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: TEST_USER.email, password: VALID_PASSWORD })
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.accessToken).toBeDefined();
      expect(res.body.data.refreshToken).toBeDefined();
    });

    it('200 — retourne requiresTwoFactor=true si 2FA activé', async () => {
      const twoFaUser = { ...TEST_USER, twoFactorEnabled: true, twoFactorSecret: 'TOTP_SECRET' };
      prisma.client.user.findUnique.mockResolvedValue(twoFaUser as never);
      prisma.client.user.update.mockResolvedValue(twoFaUser as never);
      prisma.client.userRole.findMany.mockResolvedValue([{ role: { name: 'user' } }] as never);

      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: TEST_USER.email, password: VALID_PASSWORD })
        .expect(200);

      expect(res.body.data.requiresTwoFactor).toBe(true);
      expect(res.body.data.twoFactorToken).toBeDefined();
      // Pas de vrais tokens à ce stade
      expect(res.body.data.accessToken).toBeUndefined();
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // Account lockout — verrouillage progressif
  // ─────────────────────────────────────────────────────────────────────────

  describe('Account lockout', () => {
    it('verrouille le compte après le nombre maximum de tentatives', async () => {
      const maxAttempts = config.security.loginMaxAttempts; // 5 par défaut
      const almostLockedUser = {
        ...TEST_USER,
        loginAttempts: maxAttempts - 1,
      };
      prisma.client.user.findUnique.mockResolvedValue(almostLockedUser as never);
      prisma.client.user.update.mockResolvedValue({
        ...almostLockedUser,
        loginAttempts: maxAttempts,
        lockedUntil: new Date(Date.now() + 900_000),
      } as never);

      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: TEST_USER.email, password: 'WrongPass123!' })
        .expect(403);

      expect(res.body.error.message).toMatch(/locked/i);
    });

    it('réinitialise les tentatives après un login réussi', async () => {
      const lockedAttemptUser = { ...TEST_USER, loginAttempts: 3 };
      prisma.client.user.findUnique.mockResolvedValue(lockedAttemptUser as never);
      prisma.client.user.update.mockResolvedValue({
        ...TEST_USER,
        loginAttempts: 0,
        lockedUntil: null,
      } as never);
      prisma.client.userRole.findMany.mockResolvedValue([{ role: { name: 'user' } }] as never);

      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: TEST_USER.email, password: VALID_PASSWORD })
        .expect(200);

      expect(res.body.data.accessToken).toBeDefined();
      // Vérifie que update a été appelé pour reset les tentatives
      expect(prisma.client.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ loginAttempts: 0, lockedUntil: null }),
        }),
      );
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // POST /auth/refresh
  // ─────────────────────────────────────────────────────────────────────────

  describe('POST /api/v1/auth/refresh', () => {
    it('400 — body vide', () => {
      return request(app.getHttpServer()).post('/api/v1/auth/refresh').send({}).expect(400);
    });

    it('401 — refresh token invalide (signature incorrecte)', async () => {
      return request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: 'invalid.token.here' })
        .expect(401);
    });

    it('200 — refresh réussi, retourne de nouveaux tokens', async () => {
      const refreshToken = jwtService.sign(
        { sub: TEST_USER.id, email: TEST_USER.email, roles: ['user'], jti: randomUUID() },
        { secret: config.jwt.refreshSecret, expiresIn: '7d' },
      );
      const storedHash = bcrypt.hashSync(refreshToken, 10);

      prisma.client.userRole.findMany.mockResolvedValue([{ role: { name: 'user' } }] as never);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (prisma.client.$transaction as any).mockImplementation(
        async (fn: (tx: unknown) => Promise<unknown>) => {
          const tx = {
            user: {
              findUnique: jest.fn().mockResolvedValue({ refreshTokenHash: storedHash }),
              update: jest.fn().mockResolvedValue(TEST_USER),
            },
          };
          return fn(tx);
        },
      );

      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .send({ refreshToken })
        .expect(200);

      expect(res.body.data.accessToken).toBeDefined();
      expect(res.body.data.refreshToken).toBeDefined();
    });

    it('401 — token reuse detection : refresh token déjà consommé', async () => {
      const refreshToken = jwtService.sign(
        { sub: TEST_USER.id, email: TEST_USER.email, roles: ['user'], jti: randomUUID() },
        { secret: config.jwt.refreshSecret, expiresIn: '7d' },
      );

      prisma.client.userRole.findMany.mockResolvedValue([{ role: { name: 'user' } }] as never);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (prisma.client.$transaction as any).mockImplementation(
        async (fn: (tx: unknown) => Promise<unknown>) => {
          const tx = {
            user: {
              findUnique: jest.fn().mockResolvedValue({ refreshTokenHash: 'different-hash' }),
              update: jest.fn().mockResolvedValue(TEST_USER),
            },
          };
          return fn(tx);
        },
      );

      await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .send({ refreshToken })
        .expect(401);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // POST /auth/logout
  // ─────────────────────────────────────────────────────────────────────────

  describe('POST /api/v1/auth/logout', () => {
    it("401 — sans token d'authentification", () => {
      return request(app.getHttpServer()).post('/api/v1/auth/logout').expect(401);
    });

    it('200 — logout réussi, invalide le refreshToken en base', async () => {
      prisma.client.user.update.mockResolvedValue(TEST_USER as never);
      const token = makeAccessToken();

      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/logout')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(res.body.data.message).toBe('Logged out successfully');
      expect(prisma.client.user.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { refreshTokenHash: null } }),
      );
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // GET /auth/me
  // ─────────────────────────────────────────────────────────────────────────

  describe('GET /api/v1/auth/me', () => {
    it("401 — sans token d'authentification", () => {
      return request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);
    });

    it("200 — retourne le profil de l'utilisateur courant", async () => {
      prisma.client.user.findUnique.mockResolvedValue({
        ...TEST_USER,
        userRoles: [{ role: { name: 'user' } }],
      } as never);

      const token = makeAccessToken();
      const res = await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(res.body.data.email).toBe(TEST_USER.email);
      expect(res.body.data.id).toBe(TEST_USER.id);
      expect(res.body.data.roles).toContain('user');
    });

    it('401 — token révoqué (JTI dans la blacklist cache)', async () => {
      cache.get.mockResolvedValue(true); // JTI révoqué

      const token = makeAccessToken();
      await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(401);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // POST /auth/2fa/authenticate
  // ─────────────────────────────────────────────────────────────────────────

  describe('POST /api/v1/auth/2fa/authenticate', () => {
    it('400 — body invalide (twoFactorToken manquant)', () => {
      return request(app.getHttpServer())
        .post('/api/v1/auth/2fa/authenticate')
        .send({ code: '123456' })
        .expect(400);
    });

    it('400 — code TOTP trop court', () => {
      return request(app.getHttpServer())
        .post('/api/v1/auth/2fa/authenticate')
        .send({ twoFactorToken: 'some.token.here', code: '123' })
        .expect(400);
    });

    it('401 — token 2FA invalide (signature incorrecte)', async () => {
      return request(app.getHttpServer())
        .post('/api/v1/auth/2fa/authenticate')
        .send({ twoFactorToken: 'invalid.2fa.token', code: '123456' })
        .expect(401);
    });
  });
});
