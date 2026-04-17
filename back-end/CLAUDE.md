# CLAUDE.md — Back-end

NestJS 11 API — référence complète pour Claude Code.

---

## Commands

```bash
pnpm start:dev        # Dev server avec hot-reload (:4000)
pnpm build            # Compile vers dist/
pnpm start:prod       # Lancer dist/main.js
pnpm test             # Jest unit tests
pnpm test:e2e         # E2E tests (jest-e2e.json, supertest)
pnpm test:cov         # Couverture Jest
pnpm check            # Biome lint (lecture seule)
pnpm check:fix        # Biome lint --fix (auto-correction)
pnpm db:generate      # prisma generate (regénère le client)
pnpm db:migrate       # prisma migrate dev
pnpm db:seed          # Seed (admin + rôles de base)
pnpm db:studio        # Prisma Studio
```

Infrastructure locale (Docker) :

```bash
docker compose up -d  # PostgreSQL :5432 + Redis :6379 + MinIO :9000
```

---

## Stack

- **NestJS 11** + TypeScript strict
- **Prisma 7** avec `@prisma/adapter-pg` (driver pg natif, pas de pool interne)
- **PostgreSQL** — base principale
- **Redis** (ioredis) — BullMQ, throttler storage, WebSocket adapter, blacklist JTI
- **MinIO / AWS S3** — stockage fichiers
- **Passport JWT** (`JwtAuthGuard` global via `APP_GUARD`)
- **nestjs-zod** + `ZodValidationPipe` global — validation DTOs
- **CASL** — RBAC fine-grained via `AbilitiesGuard`
- **BullMQ** — queue d'emails asynchrones
- **Socket.io** + adaptateur Redis — WebSocket
- **Biome 2.x** — lint/format (pas d'ESLint/Prettier)
- **Husky + lint-staged** — hook pre-commit

---

## Structure des modules

```
src/
├── app.module.ts            # Module racine
├── main.ts                  # Bootstrap (prefix /api/v1, CORS, Swagger)
├── cache/                   # Redis cache service + controller flush
├── common/
│   ├── decorators/          # @Public, @Roles, @CurrentUser, @CheckAbilities
│   ├── filters/             # GlobalExceptionFilter → enveloppe erreur
│   ├── guards/              # JwtAuthGuard, RolesGuard, AbilitiesGuard
│   ├── interceptors/        # TransformResponseInterceptor, LoggingInterceptor
│   ├── middleware/          # CorrelationIdMiddleware (X-Correlation-Id)
│   ├── pipes/               # ZodValidationPipe (global)
│   └── schemas/             # passwordSchema partagé
├── config/                  # AppConfigModule (Zod env validation)
├── database/                # PrismaModule + soft-delete extension
├── logger/                  # LoggerModule (winston)
└── modules/
    ├── auth/                # Login, register, refresh, logout, 2FA TOTP, password reset
    ├── users/               # CRUD utilisateurs, profil, avatar
    ├── roles/               # Gestion des rôles (CRUD + assignation d'abilities)
    ├── abilities/           # CASL definitions par rôle
    ├── mail/                # SMTP / Resend / AWS SES — piloté par MAIL_PROVIDER
    ├── queue/               # BullMQ processors (ex: envoi mail async)
    ├── storage/             # Upload S3/MinIO, presigned URLs
    ├── gateway/             # Socket.io (Redis adapter)
    └── health/              # @nestjs/terminus — DB + WebSocket
```

---

## API Contract

Prefix global : `/api/v1/`

**Enveloppe de réponse** (`TransformResponseInterceptor`) :

```ts
// Succès
{ success: true, data: T, meta?: Record<string, unknown> }

// Erreur (GlobalExceptionFilter)
{ success: false, error: { code, message, details, correlationId } }
```

**Endpoints auth** (`@Public()`, rate-limited) :

```
POST /api/v1/auth/register           # Inscription (réponse non-discriminante)
POST /api/v1/auth/login              # Login → { accessToken, refreshToken } ou { requiresTwoFactor, twoFactorToken }
POST /api/v1/auth/refresh            # Rotation tokens
POST /api/v1/auth/logout             # Révocation (Bearer requis)
POST /api/v1/auth/forgot-password    # Envoi email de reset
POST /api/v1/auth/reset-password     # Reset avec token + révocation refresh token
POST /api/v1/auth/2fa/authenticate   # Valider code TOTP avec twoFactorToken
```

Toutes les autres routes nécessitent `Authorization: Bearer <accessToken>`.

**Pagination** : `?page=1&limit=10&sortBy=createdAt&sortOrder=desc`

---

## Patterns communs

**Rendre une route publique :**

```ts
@Public()
@Post('login')
```

**Restreindre par rôle :**

```ts
@Roles('admin', 'super_admin')
@Get('admin-only')
```

**Restreindre par ability CASL :**

```ts
@CheckAbilities({ action: 'read', subject: 'Role' })
@Get()
```

**Récupérer l'utilisateur courant :**

```ts
@CurrentUser() user: JwtPayload
// JwtPayload : { sub, email, roles[], jti }
```

**DTO Zod :**

```ts
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const CreateItemSchema = z.object({
  name: z.string().min(1).max(100),
});
export class CreateItemDto extends createZodDto(CreateItemSchema) {}
```

**Throttle sur un endpoint :**

```ts
@Throttle({ default: { limit: 5, ttl: 900000 } })
@Post('sensitive')
```

**Zod v4 — UUID valides dans les tests e2e :**

Les UUIDs utilisés dans les payloads validés par Zod doivent respecter le format strict :
- 3e groupe : version nibble `[1-8]` (ex: `4`)
- 4e groupe : variant nibble commençant par `[89ab]`

```ts
// ✅ Valide
'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
// ❌ Rejeté par Zod v4
'33333333-3333-3333-3333-333333333333'
```

---

## Sécurité — points clés

- **Soft-delete** : tous les `delete` passent par l'extension Prisma `soft-delete`. Les vrais `prisma.delete()` lancent une `Error` (pas de hard-delete accidentel).
- **JTI blacklist** : à la révocation, le `jti` du token est stocké dans Redis sous `jti:revoked:<jti>`. `JwtAuthGuard` vérifie cette clé à chaque requête.
- **2FA token** : signé avec `JWT_TWO_FA_SECRET` (secret séparé des access tokens).
- **Lockout** : `LOGIN_MAX_ATTEMPTS` tentatives échouées verrouillent le compte `LOGIN_LOCKOUT_DURATION` secondes.
- **Reset password** : révoque automatiquement le refresh token existant (`refreshTokenHash: null`) — toutes les sessions actives sont invalidées après changement de MDP.
- **Emails asynchrones** : le `resetLink` complet est construit dans `auth.service` avant d'être envoyé à BullMQ — aucun token brut n'est stocké dans Redis.
- **RBAC atomique** : `assignAbilities()` et `assignRolesToUser()` s'exécutent dans une transaction Prisma (`$transaction`) — pas de perte de droits en cas de crash entre delete et create.
- **Redis namespaces** :
  - `jti:revoked:*` / `jti:2fa_used:*` — sécurité tokens
  - `cache:*` — cache métier (flush safe via `delByPattern('cache:*')`)
  - BullMQ et throttler ont leurs propres préfixes natifs
- **Logout multi-onglets** (frontend) : `BroadcastChannel('auth')` propage le signOut à tous les onglets ouverts dès qu'un 401 est reçu.

---

## PrismaService — `withDeleted()`

`PrismaService.withDeleted()` retourne un client sans le filtre soft-delete, pour lire les enregistrements supprimés. L'instance est créée **une seule fois** au démarrage du module (pas de nouveau pool pg à chaque appel) :

```ts
// Utilisation
const deletedUser = await this.prisma.withDeleted().user.findUnique({ where: { id } });
```

---

## BullMQ — jobs mail

Trois types de jobs dans la queue `mail` :

| Job name | Payload |
|----------|---------|
| `welcome` | `{ email, name, correlationId }` |
| `password-reset` | `{ email, name, resetLink, correlationId }` — `resetLink` pré-construit dans `auth.service` |
| `re-registration-warning` | `{ email, name, correlationId }` |

---

## Path aliases

```
@common/*    → src/common/
@modules/*   → src/modules/
@config/*    → src/config/
@database/*  → src/database/
@logger/*    → src/logger/
@cache/*     → src/cache/
@prism       → src/database/generated/prisma/client
@prism/*     → src/database/generated/prisma/*
```

---

## Variables d'environnement

| Variable | Requis | Description |
|----------|--------|-------------|
| `DATABASE_URL` | oui | URL PostgreSQL |
| `REDIS_HOST` | oui | Host Redis |
| `REDIS_PORT` | oui | Port Redis (défaut 6379) |
| `REDIS_PASSWORD` | non | Mot de passe Redis (**obligatoire en prod** — pas de fallback vide) |
| `JWT_ACCESS_SECRET` | oui | min 64 chars |
| `JWT_ACCESS_EXPIRATION` | oui | ex: `15m` |
| `JWT_REFRESH_SECRET` | oui | min 64 chars |
| `JWT_REFRESH_EXPIRATION` | oui | ex: `7d` |
| `JWT_TWO_FA_SECRET` | oui | min 64 chars — secret séparé pour tokens 2FA pending |
| `MINIO_ENDPOINT` | oui | Host MinIO/S3 |
| `MINIO_ACCESS_KEY` | oui | Clé d'accès |
| `MINIO_SECRET_KEY` | oui | Clé secrète |
| `MINIO_BUCKET` | non | Défaut: `uploads` |
| `MAIL_PROVIDER` | non | `smtp` (défaut) \| `resend` \| `ses` |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASSWORD` / `SMTP_FROM` | si smtp | Config SMTP |
| `RESEND_API_KEY` | si resend | Clé API Resend |
| `AWS_SES_REGION` / `AWS_SES_ACCESS_KEY` / `AWS_SES_SECRET_KEY` | si ses | Config SES |
| `THROTTLE_TTL` | non | Défaut 60000ms |
| `THROTTLE_LIMIT` | non | Défaut 60 req/TTL |
| `LOGIN_MAX_ATTEMPTS` | non | Défaut 5 |
| `LOGIN_LOCKOUT_DURATION` | non | Défaut 900s |
| `ALLOWED_ORIGINS` | non | URLs CORS séparées par virgule |
| `FRONTEND_URL` | non | Défaut `http://localhost:3000` — doit être dans `ALLOWED_ORIGINS` |
| `HEALTH_TOKEN` | non | Token optionnel pour activer les checks étendus (WebSocket) |
| `SEED_ADMIN_EMAIL` | non | Email admin du seed (défaut `admin@example.com`) |

---

## Tests

**Unit tests** (Jest, `src/**/*.spec.ts`) :

```bash
pnpm test
pnpm test:cov
```

**E2E tests** (supertest, `test/*.e2e-spec.ts`) :

```bash
pnpm test:e2e
```

Configuration e2e : `test/jest-e2e.json`. Variables d'env chargées via `test/setup-env.ts`.

**Fichiers de test présents :**

```
src/cache/cache.service.spec.ts
src/modules/mail/listeners/user-events.listener.spec.ts
src/modules/mail/mail.service.spec.ts
src/modules/queue/processors/mail.processor.spec.ts
src/modules/queue/producers/mail-queue.producer.spec.ts
test/auth.e2e-spec.ts
test/rbac.e2e-spec.ts
test/users.e2e-spec.ts
```

**Pattern de mocking recommandé pour les e2e :**
- `PrismaService` → `mockDeep<PrismaService>()` (jest-mock-extended)
- `CacheService` → `mockDeep<CacheService>()`
- `ThrottlerStorage` → `overrideProvider(ThrottlerStorage).useValue({ increment: jest.fn()... })`
  _(indispensable : `overrideGuard(ThrottlerGuard)` ne fonctionne pas pour les APP_GUARD)_

**Pattern de mocking ioredis dans les unit tests :**

```ts
jest.mock('ioredis', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => redisMock),
}));
// Accès au mock : jest.requireMock('ioredis').default
```
