# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Global instructions for Claude Code. This monorepo contains:

- `front-end/` — Next.js 16 app (see `front-end/CLAUDE.md` for detailed frontend docs)
- `back-end/` — NestJS API (see `back-end/CLAUDE.md` for detailed backend docs — **written in French**)

---

## Project Structure

```
/
├── front-end/       # Next.js 16.2.3, TypeScript 6, shadcn/ui, Auth.js v5 (beta.30)
└── back-end/        # NestJS 11, Prisma 7, PostgreSQL, Redis, BullMQ
```

---

## Quick Start

```bash
# Backend (requires Docker)
cd back-end
docker compose up -d          # PostgreSQL :5432 + Redis :6379 + MinIO :9000
pnpm start:dev                # NestJS on :4000

# Frontend
cd front-end
pnpm dev                      # Next.js on :3000
```

---

## Backend — NestJS

### Stack

- NestJS 11 + TypeScript 5 strict
- Prisma 7 (PostgreSQL via `@prisma/adapter-pg`)
- Redis (BullMQ queues, throttler storage, WebSocket adapter, JTI blacklist)
- MinIO / AWS S3 (file storage)
- Passport JWT (`JwtAuthGuard` globally applied via `APP_GUARD`)
- `nestjs-zod` + `ZodValidationPipe` (global validation)
- CASL (fine-grained RBAC via `AbilitiesGuard`)
- Biome 2.x, Husky + lint-staged, Jest

### Commands

```bash
pnpm start:dev        # Dev server with watch
pnpm build            # Compile to dist/
pnpm test             # Jest unit tests
pnpm test -- --testPathPattern=auth   # Run a single test file
pnpm test:e2e         # E2E tests (jest-e2e.json)
pnpm check            # Biome lint (read-only)
pnpm check:fix        # Biome lint --fix
pnpm db:generate      # prisma generate
pnpm db:migrate       # prisma migrate dev
pnpm db:seed          # ts-node seed
pnpm db:studio        # Prisma Studio
```

### Path Aliases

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

### Prisma Data Model

Five models: `User`, `Role`, `Ability`, `RoleAbility` (join), `UserRole` (join).

- `User` has soft-delete via `deletedAt`; use `PrismaService.withDeleted()` to include soft-deleted records (returns a cached client instance, not a new pool connection).
- Roles are stored in the `Role` table (not a Prisma enum) and linked via `UserRole`.

### Modules

```
src/modules/
├── auth/        # JWT login/refresh/logout, bcrypt, passport-jwt, 2FA TOTP, password reset
├── users/       # User CRUD, profile, GDPR export/delete
├── roles/       # Role management (CRUD + ability assignment, atomic transactions)
├── abilities/   # CASL ability definitions per role
├── mail/        # SMTP / Resend / AWS SES — driven by MAIL_PROVIDER
├── queue/       # BullMQ processors (welcome, password-reset, re-registration-warning)
├── storage/     # S3/MinIO file uploads (magic bytes validation)
├── gateway/     # Socket.io (Redis adapter) — real-time WebSocket events
└── health/      # @nestjs/terminus health check
```

### API Contract

All endpoints have the global prefix `/api/v1/`.

**Response envelope** (via `TransformResponseInterceptor`):

```ts
// Success
{ success: true, data: T, meta?: Record<string, unknown> }

// Error (GlobalExceptionFilter)
{ success: false, error: { code, message, details, correlationId } }
```

**Auth endpoints** (decorated `@Public()`, rate-limited):

```
POST /api/v1/auth/login              → { accessToken, refreshToken } or { requiresTwoFactor, twoFactorToken }
POST /api/v1/auth/refresh            → { accessToken, refreshToken? }
POST /api/v1/auth/register
POST /api/v1/auth/logout             (requires Bearer token)
POST /api/v1/auth/forgot-password
POST /api/v1/auth/reset-password     (also revokes all active sessions)
POST /api/v1/auth/2fa/authenticate
```

All other routes require `Authorization: Bearer <accessToken>` — `JwtAuthGuard` is a global `APP_GUARD`.

**User object**: `{ id, email, name, roles[] }` — roles are stored in a `Role` table (not a Prisma enum). Default roles: `user`, `admin`, `super_admin`. Loaded via `UserRole` join table.

**Pagination**: `?page=1&limit=10&sortBy=createdAt&sortOrder=desc`

### Common Patterns

**Mark a route as public:**

```ts
@Public()
@Post('login')
```

**Restrict by role:**

```ts
@Roles('admin', 'super_admin')
@Get('admin-only')
```

**Restrict by CASL ability:**

```ts
@CheckAbilities({ action: 'read', subject: 'Role' })
@Get()
```

**Get current user in controller:**

```ts
@CurrentUser() user: JwtPayload
// JwtPayload: { sub, email, roles[], jti }
```

**DTO validation** — use `nestjs-zod` classes (extends `createZodDto`):

```ts
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});
export class LoginDto extends createZodDto(LoginSchema) {}
```

**Zod v4 UUID validation** — breaking change vs v3. UUIDs in validated payloads must have:
- 3rd group: version nibble `[1-8]` (e.g. `4`)
- 4th group: variant nibble starting with `[89ab]`

```ts
// ✅ Valid
'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
// ❌ Rejected by Zod v4
'33333333-3333-3333-3333-333333333333'
```

`CorrelationIdMiddleware` automatically attaches `X-Correlation-Id` to every request.

### Security Highlights

- **Reset password** revokes `refreshTokenHash` — all active sessions invalidated.
- **BullMQ mail jobs** receive `resetLink` (pre-built URL), never the raw token.
- **RBAC operations** (`assignAbilities`, `assignRolesToUser`) run in Prisma `$transaction`.
- **`PrismaService.withDeleted()`** returns a single cached instance (not a new pool per call).

### Environment Variables (back-end)

Required in `.env` (see `back-end/CLAUDE.md` for the full list):

```
DATABASE_URL=postgresql://...
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=<required in prod>
JWT_ACCESS_SECRET=<min 64 chars>
JWT_ACCESS_EXPIRATION=15m
JWT_REFRESH_SECRET=<min 64 chars>
JWT_REFRESH_EXPIRATION=7d
JWT_TWO_FA_SECRET=<min 64 chars>
FRONTEND_URL=http://localhost:3000
MINIO_ENDPOINT=...
MINIO_ACCESS_KEY=...
MINIO_SECRET_KEY=...
```

---

## Frontend — Next.js

See **`front-end/CLAUDE.md`** for the full frontend reference.

### Commands

```bash
pnpm dev              # Next.js on :3000 (Turbopack)
pnpm build            # Production build
pnpm typecheck        # tsc --noEmit
pnpm lint             # Biome lint (read-only)
pnpm test             # Vitest
pnpm test -- -t "test name"   # Run a single test by name
```

### Path Aliases

```
@/*    → src/*
```

### Architecture

- App Router, Turbopack, TypeScript 6 strict
- `src/proxy.ts` is the middleware (not `middleware.ts`) — Next.js 16 convention
- All pages under `src/app/[locale]/` (fr/en, default: fr)
- Auth.js v5 (`5.0.0-beta.30`, pinned) with CredentialsProvider → NestJS backend
- API calls go through a Next.js proxy at `/api/proxy/*` which injects the server-side access token
- TanStack Form v1 + TanStack Query v5 + Zustand v5
- shadcn/ui (New York, slate) + Tailwind v4
- Biome 2.x (single quotes, 2 spaces)
- `BroadcastChannel('auth')` for cross-tab logout propagation on 401
- `useApiMutation` reads `data.error.message` from backend error envelope
- `nuqs` for URL-synced state (query params)

### Frontend RBAC

Use the `<Gate>` component to conditionally render UI by role:

```tsx
<Gate allow="ADMIN">...</Gate>
<Gate allowAny={['ADMIN', 'SUPER_ADMIN']}>...</Gate>
```

Roles on the frontend are `USER | ADMIN | SUPER_ADMIN`.

### Environment Variables (front-end)

```
NEXTAUTH_SECRET=...
NEXTAUTH_URL=http://localhost:3000
NEXT_PUBLIC_API_URL=http://localhost:4000
```

---

## Shared Conventions

- **Biome** is the linter/formatter for both packages (no ESLint, no Prettier)
- **pnpm** is the package manager for both packages
- **Zod v4** is used for validation on both sides (`nestjs-zod` backend, standard-schema frontend)
- **Roles**: `user`, `admin`, `super_admin` — stored in DB `Role` table, mirrored in frontend as `USER | ADMIN | SUPER_ADMIN`
- Never commit `.env` / `.env.local` files
