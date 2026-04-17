# NestJS Production Boilerplate

Back-end NestJS production-ready avec authentification JWT, RBAC, WebSocket temps réel, queues asynchrones et déploiement Docker.

## Stack

- **NestJS 11** + TypeScript strict
- **Prisma 6** + PostgreSQL 16
- **Zod 4** + nestjs-zod (validation)
- **Passport** + JWT (access + refresh tokens)
- **CASL** (RBAC : `USER`, `ADMIN`, `SUPER_ADMIN`)
- **BullMQ** + Redis (queues asynchrones)
- **ioredis** (cache)
- **Socket.IO** + Redis Adapter (WebSocket)
- **MinIO** S3-compatible (stockage objet)
- **Nodemailer** provider-agnostic (SMTP / Resend / SES)
- **Winston** + AsyncLocalStorage (logging avec correlation ID)
- **Biome** (lint + format)
- **Jest** (tests)
- **Docker** multi-stage + Dokploy

## Prérequis

- **Node.js** >= 20
- **pnpm** >= 9
- **Docker** + Docker Compose

## Installation

```bash
# Cloner et installer les dépendances
cd back-end
pnpm install

# Copier les variables d'environnement
cp .env.example .env

# Lancer les services (PostgreSQL, Redis, MinIO)
docker compose up -d

# Générer le client Prisma
npx prisma generate

# Appliquer les migrations
npx prisma migrate dev

# Seed (crée le SUPER_ADMIN)
pnpm db:seed
```

## Développement

```bash
# Lancer l'app en mode watch
pnpm start:dev

# L'API est disponible sur http://localhost:3000/api/v1
# Swagger (dev uniquement) sur http://localhost:3000/api/docs
```

### Services externes

| Service       | URL              | Identifiants par défaut     |
| ------------- | ---------------- | --------------------------- |
| PostgreSQL    | `localhost:5432` | `postgres` / `postgres`     |
| Redis         | `localhost:6379` | —                           |
| MinIO Console | `localhost:9001` | `minioadmin` / `minioadmin` |
| MinIO API     | `localhost:9000` | —                           |

## Commandes

### App

| Commande           | Description                |
| ------------------ | -------------------------- |
| `pnpm start:dev`   | Mode watch (développement) |
| `pnpm start:debug` | Mode debug + watch         |
| `pnpm build`       | Build production           |
| `pnpm start:prod`  | Lancer le build            |

### Base de données

| Commande                 | Description                     |
| ------------------------ | ------------------------------- |
| `npx prisma generate`    | Générer le client Prisma        |
| `npx prisma migrate dev` | Créer / appliquer une migration |
| `npx prisma studio`      | GUI Prisma (localhost:5555)     |
| `pnpm db:seed`           | Seed la base                    |

### Qualité

| Commande          | Description           |
| ----------------- | --------------------- |
| `pnpm check`      | Lint + format (Biome) |
| `pnpm check:fix`  | Auto-fix Biome        |
| `pnpm test`       | Tests unitaires       |
| `pnpm test:watch` | Tests en mode watch   |
| `pnpm test:cov`   | Tests avec couverture |
| `pnpm test:e2e`   | Tests end-to-end      |

## Structure du projet

```
src/
├── common/                          # Code partagé
│   ├── decorators/                  # @CurrentUser, @Public, @Roles
│   ├── dto/                         # PaginationQueryDto, PaginatedResponse
│   ├── filters/                     # HttpExceptionFilter (format uniforme)
│   ├── guards/                      # JwtAuthGuard (global), RolesGuard
│   ├── interceptors/                # TransformResponse, Logging
│   ├── middleware/                   # CorrelationId (AsyncLocalStorage)
│   ├── pipes/                       # ZodValidationPipe
│   ├── prisma-extensions/           # Soft-delete, Audit
│   └── utils/                       # paginate()
├── config/                          # Validation Zod des env vars
├── database/                        # PrismaService + seed
├── logger/                          # Winston + correlation ID
├── cache/                           # ioredis wrapper
├── modules/
│   ├── auth/                        # JWT, Passport, CASL, events
│   ├── users/                       # CRUD paginé
│   ├── mail/                        # SMTP/Resend/SES + templates + listeners
│   ├── queue/                       # BullMQ processors + producers
│   ├── storage/                     # MinIO S3
│   ├── health/                      # Health checks
│   └── gateway/                     # WebSocket Socket.IO
├── app.module.ts
└── main.ts
```

## API

### Format des réponses

```json
// Succès
{
  "success": true,
  "data": { "..." : "..." },
  "meta": { "total": 50, "page": 1, "limit": 10, "totalPages": 5 }
}

// Erreur
{
  "success": false,
  "error": {
    "code": 404,
    "message": "User not found",
    "correlationId": "a1b2c3d4-..."
  }
}
```

### Endpoints principaux

| Méthode  | Route                   | Description             | Auth   |
| -------- | ----------------------- | ----------------------- | ------ |
| `POST`   | `/api/v1/auth/register` | Inscription             | Non    |
| `POST`   | `/api/v1/auth/login`    | Connexion               | Non    |
| `POST`   | `/api/v1/auth/refresh`  | Refresh token           | Non    |
| `POST`   | `/api/v1/auth/logout`   | Déconnexion             | Oui    |
| `GET`    | `/api/v1/users`         | Liste paginée           | ADMIN+ |
| `GET`    | `/api/v1/users/:id`     | Détail utilisateur      | ADMIN+ |
| `POST`   | `/api/v1/users`         | Créer un utilisateur    | ADMIN+ |
| `PATCH`  | `/api/v1/users/:id`     | Modifier un utilisateur | ADMIN+ |
| `DELETE` | `/api/v1/users/:id`     | Supprimer (soft delete) | ADMIN+ |
| `GET`    | `/api/v1/health`        | Health check            | Non    |

### Rate limiting

- **Global** : 60 requêtes / minute
- **Login** : 5 / minute
- **Register** : 3 / minute

## WebSocket

Connexion Socket.IO avec authentification JWT au handshake :

```typescript
import { io } from "socket.io-client";

const socket = io("http://localhost:3000", {
  auth: { token: "eyJhbGciOi..." },
});

// Rejoindre une room
socket.emit("room:join", { room: "my-room" });

// Écouter les notifications
socket.on("notification", (data) => {
  console.log(data);
});

// Ping / Pong
socket.emit("ping");
socket.on("pong", (data) => {
  console.log("Server time:", data.timestamp);
});
```

### Events

| Event           | Direction        | Description            |
| --------------- | ---------------- | ---------------------- |
| `notification`  | Server -> Client | Notification générique |
| `user:new`      | Server -> Client | Nouvel utilisateur     |
| `user:updated`  | Server -> Client | Utilisateur modifié    |
| `user:deleted`  | Server -> Client | Utilisateur supprimé   |
| `room:join`     | Client -> Server | Rejoindre une room     |
| `room:leave`    | Client -> Server | Quitter une room       |
| `ping` / `pong` | Bidirectionnel   | Keepalive              |

Chaque client rejoint automatiquement les rooms `user:{userId}` et `role:{role}` à la connexion.

## Authentification

### Flux JWT

1. **Register/Login** -> Retourne `accessToken` (courte durée) + `refreshToken` (longue durée)
2. **Requêtes API** -> Header `Authorization: Bearer <accessToken>`
3. **Expiration** -> `POST /auth/refresh` avec le `refreshToken`
4. **Logout** -> Invalide le refresh token en base

### Rôles (CASL)

| Rôle          | Permissions                        |
| ------------- | ---------------------------------- |
| `USER`        | Lire et modifier son propre profil |
| `ADMIN`       | CRUD sur tous les utilisateurs     |
| `SUPER_ADMIN` | Accès total                        |

## Variables d'environnement

Copier `.env.example` et adapter les valeurs. Toutes les variables sont validées au démarrage via Zod. L'app **crash immédiatement** si une variable requise est manquante ou invalide.

| Groupe   | Variables                                                                                    |
| -------- | -------------------------------------------------------------------------------------------- |
| App      | `NODE_ENV`, `PORT`, `CORS_ORIGIN`                                                            |
| Database | `DATABASE_URL`                                                                               |
| Redis    | `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD`                                                 |
| JWT      | `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ACCESS_EXPIRATION`, `JWT_REFRESH_EXPIRATION` |
| Mail     | `MAIL_PROVIDER`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`         |
| MinIO    | `MINIO_ENDPOINT`, `MINIO_PORT`, `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY`, `MINIO_BUCKET`       |
| Throttle | `THROTTLE_TTL`, `THROTTLE_LIMIT`                                                             |
| Seed     | `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_ADMIN_NAME`                                 |

## Docker

### Build et lancement en production

```bash
# Build l'image
docker build -t app .

# Stack production locale
docker compose -f docker-compose.prod.yml up -d
```

### Architecture Docker

- **Build multi-stage** : deps -> build -> production (node:20-alpine)
- **User non-root** dans le container
- **Healthcheck** intégré sur `/api/v1/health`
- **Graceful shutdown** sur `SIGTERM` (Prisma, Redis, WebSocket, BullMQ)
- **start.sh** : `prisma migrate deploy` puis `exec node dist/main.js`

### Services (docker-compose.prod.yml)

| Service    | Description                                     |
| ---------- | ----------------------------------------------- |
| `api`      | Application NestJS (port 3000)                  |
| `worker`   | Worker BullMQ (même image, commande différente) |
| `postgres` | PostgreSQL 16                                   |
| `redis`    | Redis 7                                         |
| `minio`    | MinIO S3                                        |

## Patterns clés

- **Soft delete** : Aucune suppression en dur. Extension Prisma intercepte `delete()` -> `update({ deletedAt })`. Accès aux supprimés via `prisma.withDeleted()`.
- **Correlation ID** : UUID propagé automatiquement dans les logs, jobs BullMQ, audit Prisma et réponses d'erreur via `AsyncLocalStorage`.
- **Events** : Les modules communiquent via `EventEmitter`, pas par injection croisée. Ex: `auth` émet `user.registered`, `mail` écoute et enqueue un email.
- **Mail asynchrone** : Tous les emails passent par BullMQ, jamais d'envoi synchrone.
- **Pagination** : Tout endpoint de listing utilise `PaginationQueryDto` + `PaginatedResponse<T>`.

## Tests

```bash
pnpm test              # 17 tests (auth: 6, gateway: 11)
pnpm test:watch        # Mode watch
pnpm test:cov          # Avec couverture
pnpm test:e2e          # End-to-end
```

Convention : les fichiers `*.spec.ts` sont co-localisés avec le fichier testé. Prisma est mocké via `jest-mock-extended`.

## Licence

UNLICENSED

<!-- Last login: Fri Feb 13 16:07:23 2026 from 192.168.13.10 -->
<!-- lsof -ti :3000 | xargs kill -9 2>/dev/null && echo "killed" || echo "nothing running on 3000" -->

<!--
{
  "email": "admin@example.com",
  "password": "Admin123!"
}
 -->
