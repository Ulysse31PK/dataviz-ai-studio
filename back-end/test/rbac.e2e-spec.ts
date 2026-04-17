import { CacheService } from '@cache/cache.service';
import { AppConfigService } from '@config/config.service';
import { PrismaService } from '@database/prisma.service';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { ThrottlerStorage } from '@nestjs/throttler';
import { randomUUID } from 'crypto';
import { mockDeep } from 'jest-mock-extended';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const ROLE_USER = {
  id: '11111111-1111-1111-8111-111111111111',
  name: 'user',
  label: 'User',
  description: null,
  isSystem: true,
  createdAt: new Date(),
  updatedAt: new Date(),
  roleAbilities: [],
};

const ROLE_ADMIN = {
  id: '22222222-2222-2222-8222-222222222222',
  name: 'admin',
  label: 'Admin',
  description: null,
  isSystem: true,
  createdAt: new Date(),
  updatedAt: new Date(),
  roleAbilities: [],
};

const ROLE_SUPER_ADMIN = {
  id: '33333333-3333-3333-8333-333333333333',
  name: 'super_admin',
  label: 'Super Admin',
  description: null,
  isSystem: true,
  createdAt: new Date(),
  updatedAt: new Date(),
  roleAbilities: [],
};

const TARGET_USER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

// ─── Suite ────────────────────────────────────────────────────────────────────

describe('RBAC (e2e)', () => {
  let app: INestApplication;
  let prisma: ReturnType<typeof mockDeep<PrismaService>>;
  let cache: ReturnType<typeof mockDeep<CacheService>>;
  let jwtService: JwtService;
  let config: AppConfigService;

  beforeAll(async () => {
    prisma = mockDeep<PrismaService>();
    cache = mockDeep<CacheService>();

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
    cache.set.mockResolvedValue(undefined);
    cache.del.mockResolvedValue(undefined);
  });

  function makeToken(roles: string[], sub = 'caller-uuid'): string {
    return jwtService.sign(
      { sub, email: 'caller@example.com', roles, jti: randomUUID() },
      { secret: config.jwt.accessSecret, expiresIn: '15m' },
    );
  }

  /**
   * Configure cache.get :
   *  - jti:revoked:* → undefined (token non révoqué)
   *  - cache:rbac:role:<roleName>:abilities → abilities fournies
   *  - tout le reste → undefined
   */
  function setupCacheForRoles(abilitiesByRole: Record<string, { action: string; subject: string; fields?: string[]; conditions?: null }[]>) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (cache.get as jest.MockedFunction<any>).mockImplementation((key: string) => {
      if (key.startsWith('jti:')) return Promise.resolve(undefined);
      for (const [roleName, abilities] of Object.entries(abilitiesByRole)) {
        if (key === `cache:rbac:role:${roleName}:abilities`) {
          return Promise.resolve(
            abilities.map((a) => ({ fields: [], conditions: null, ...a })),
          );
        }
      }
      return Promise.resolve(undefined);
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // GET /roles
  // ─────────────────────────────────────────────────────────────────────────

  describe('GET /api/v1/roles', () => {
    it('401 — sans token', () => {
      return request(app.getHttpServer()).get('/api/v1/roles').expect(401);
    });

    it('200 — retourne la liste des rôles', async () => {
      setupCacheForRoles({ admin: [{ action: 'read', subject: 'Role' }] });
      prisma.client.role.findMany.mockResolvedValue([ROLE_USER, ROLE_ADMIN] as never);

      const token = makeToken(['admin']);
      const res = await request(app.getHttpServer())
        .get('/api/v1/roles')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data).toBeInstanceOf(Array);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // POST /roles
  // ─────────────────────────────────────────────────────────────────────────

  describe('POST /api/v1/roles', () => {
    it('400 — body invalide (name manquant)', async () => {
      setupCacheForRoles({ admin: [{ action: 'create', subject: 'Role' }] });
      const token = makeToken(['admin']);

      return request(app.getHttpServer())
        .post('/api/v1/roles')
        .set('Authorization', `Bearer ${token}`)
        .send({ label: 'No Name' })
        .expect(400);
    });

    it('201 — création d\'un rôle custom', async () => {
      setupCacheForRoles({ admin: [{ action: 'create', subject: 'Role' }] });
      prisma.client.role.findUnique.mockResolvedValueOnce(null);
      prisma.client.role.create.mockResolvedValue({
        id: 'new-role-id',
        name: 'moderator',
        label: 'Moderator',
        description: null,
        isSystem: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        roleAbilities: [],
      } as never);

      const token = makeToken(['admin']);
      const res = await request(app.getHttpServer())
        .post('/api/v1/roles')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'moderator', label: 'Moderator' })
        .expect(201);

      expect(res.body.data.name).toBe('moderator');
    });

    it('409 — conflit si le rôle existe déjà', async () => {
      setupCacheForRoles({ admin: [{ action: 'create', subject: 'Role' }] });
      prisma.client.role.findUnique.mockResolvedValueOnce(ROLE_ADMIN as never);

      const token = makeToken(['admin']);
      return request(app.getHttpServer())
        .post('/api/v1/roles')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'admin', label: 'Admin' })
        .expect(409);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // PUT /users/:id/roles — H-04 : protection escalade de privilèges
  // ─────────────────────────────────────────────────────────────────────────

  describe('PUT /api/v1/users/:id/roles — protection escalade de privilèges (H-04)', () => {
    it('403 — un admin ne peut pas assigner le rôle super_admin', async () => {
      setupCacheForRoles({ admin: [{ action: 'update', subject: 'User' }] });
      prisma.client.user.findUnique.mockResolvedValue({ id: TARGET_USER_ID } as never);
      prisma.client.role.findMany.mockResolvedValue([ROLE_SUPER_ADMIN] as never);

      const token = makeToken(['admin'], 'admin-caller-uuid');
      const res = await request(app.getHttpServer())
        .put(`/api/v1/users/${TARGET_USER_ID}/roles`)
        .set('Authorization', `Bearer ${token}`)
        .send({ roleIds: [ROLE_SUPER_ADMIN.id] })
        .expect(403);

      expect(res.body.error.message).toMatch(/super_admin/i);
    });

    it('200 — un super_admin peut assigner le rôle super_admin', async () => {
      setupCacheForRoles({ super_admin: [{ action: 'update', subject: 'User' }] });
      prisma.client.user.findUnique.mockResolvedValue({ id: TARGET_USER_ID } as never);
      prisma.client.role.findMany.mockResolvedValue([ROLE_SUPER_ADMIN] as never);
      prisma.client.userRole.deleteMany.mockResolvedValue({ count: 0 } as never);
      prisma.client.userRole.createMany.mockResolvedValue({ count: 1 } as never);
      prisma.client.userRole.findMany.mockResolvedValue([
        { role: { ...ROLE_SUPER_ADMIN, roleAbilities: [] } },
      ] as never);

      const token = makeToken(['super_admin'], 'super-admin-caller-uuid');
      const res = await request(app.getHttpServer())
        .put(`/api/v1/users/${TARGET_USER_ID}/roles`)
        .set('Authorization', `Bearer ${token}`)
        .send({ roleIds: [ROLE_SUPER_ADMIN.id] })
        .expect(200);

      expect(res.body.success).toBe(true);
    });

    it('200 — un admin peut assigner des rôles non-super_admin', async () => {
      setupCacheForRoles({ admin: [{ action: 'update', subject: 'User' }] });
      prisma.client.user.findUnique.mockResolvedValue({ id: TARGET_USER_ID } as never);
      prisma.client.role.findMany.mockResolvedValue([ROLE_USER] as never);
      prisma.client.userRole.deleteMany.mockResolvedValue({ count: 0 } as never);
      prisma.client.userRole.createMany.mockResolvedValue({ count: 1 } as never);
      prisma.client.userRole.findMany.mockResolvedValue([
        { role: { ...ROLE_USER, roleAbilities: [] } },
      ] as never);

      const token = makeToken(['admin'], 'admin-caller-uuid');
      const res = await request(app.getHttpServer())
        .put(`/api/v1/users/${TARGET_USER_ID}/roles`)
        .set('Authorization', `Bearer ${token}`)
        .send({ roleIds: [ROLE_USER.id] })
        .expect(200);

      expect(res.body.success).toBe(true);
    });

    it('404 — user cible inexistant', async () => {
      setupCacheForRoles({ admin: [{ action: 'update', subject: 'User' }] });
      prisma.client.user.findUnique.mockResolvedValue(null);

      const token = makeToken(['admin']);
      return request(app.getHttpServer())
        .put(`/api/v1/users/${randomUUID()}/roles`)
        .set('Authorization', `Bearer ${token}`)
        .send({ roleIds: [ROLE_USER.id] })
        .expect(404);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // DELETE /roles/:id
  // ─────────────────────────────────────────────────────────────────────────

  describe('DELETE /api/v1/roles/:id', () => {
    it('400 — impossible de supprimer un rôle système', async () => {
      setupCacheForRoles({ admin: [{ action: 'delete', subject: 'Role' }] });
      prisma.client.role.findUnique.mockResolvedValue({
        ...ROLE_ADMIN,
        userRoles: [],
      } as never);

      const token = makeToken(['admin']);
      return request(app.getHttpServer())
        .delete(`/api/v1/roles/${ROLE_ADMIN.id}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(400);
    });

    it('400 — impossible de supprimer un rôle avec des utilisateurs assignés', async () => {
      setupCacheForRoles({ admin: [{ action: 'delete', subject: 'Role' }] });
      prisma.client.role.findUnique.mockResolvedValue({
        id: '44444444-4444-4444-8444-444444444444',
        name: 'moderator',
        isSystem: false,
        userRoles: [{ userId: 'some-user' }],
      } as never);

      const token = makeToken(['admin']);
      return request(app.getHttpServer())
        .delete('/api/v1/roles/44444444-4444-4444-8444-444444444444')
        .set('Authorization', `Bearer ${token}`)
        .expect(400);
    });

    it('204 — suppression réussie d\'un rôle custom sans utilisateurs', async () => {
      setupCacheForRoles({ admin: [{ action: 'delete', subject: 'Role' }] });
      prisma.client.role.findUnique.mockResolvedValue({
        id: '44444444-4444-4444-8444-444444444444',
        name: 'moderator',
        isSystem: false,
        userRoles: [],
      } as never);
      prisma.client.role.delete.mockResolvedValue({} as never);

      const token = makeToken(['admin']);
      return request(app.getHttpServer())
        .delete('/api/v1/roles/44444444-4444-4444-8444-444444444444')
        .set('Authorization', `Bearer ${token}`)
        .expect(204);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  // PUT /roles/:id/abilities
  // ─────────────────────────────────────────────────────────────────────────

  describe('PUT /api/v1/roles/:id/abilities', () => {
    it('200 — assignation d\'abilities à un rôle', async () => {
      setupCacheForRoles({ super_admin: [{ action: 'update', subject: 'Role' }] });

      const abilityId = randomUUID();
      prisma.client.role.findUnique
        .mockResolvedValueOnce({ id: ROLE_ADMIN.id, name: 'admin' } as never)
        .mockResolvedValueOnce({ ...ROLE_ADMIN, roleAbilities: [] } as never);
      prisma.client.ability.count.mockResolvedValue(1 as never);
      prisma.client.roleAbility.deleteMany.mockResolvedValue({ count: 0 } as never);
      prisma.client.roleAbility.createMany.mockResolvedValue({ count: 1 } as never);

      const token = makeToken(['super_admin']);
      const res = await request(app.getHttpServer())
        .put(`/api/v1/roles/${ROLE_ADMIN.id}/abilities`)
        .set('Authorization', `Bearer ${token}`)
        .send({ abilityIds: [abilityId] })
        .expect(200);

      expect(res.body.success).toBe(true);
    });

    it('400 — ability ID inexistant', async () => {
      setupCacheForRoles({ super_admin: [{ action: 'update', subject: 'Role' }] });
      prisma.client.role.findUnique.mockResolvedValueOnce({
        id: ROLE_ADMIN.id,
        name: 'admin',
      } as never);
      prisma.client.ability.count.mockResolvedValue(0 as never);

      const token = makeToken(['super_admin']);
      return request(app.getHttpServer())
        .put(`/api/v1/roles/${ROLE_ADMIN.id}/abilities`)
        .set('Authorization', `Bearer ${token}`)
        .send({ abilityIds: [randomUUID()] })
        .expect(400);
    });
  });
});
