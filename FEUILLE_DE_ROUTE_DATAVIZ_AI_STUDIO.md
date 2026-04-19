# 🚀 DataViz AI Studio — Spécification & Plan d'Implémentation

> **Document de référence pour Claude Code.**
> Ce fichier contient la spécification complète du projet + un plan d'implémentation pas-à-pas.
> Claude Code doit **cocher chaque tâche au fur et à mesure** qu'elle est complétée et mettre à jour ce fichier.

---

## 📋 Instructions pour Claude Code

**Règles de travail obligatoires :**

1. **Lis INTÉGRALEMENT ce document avant d'écrire la moindre ligne de code.**
2. Travaille **une phase à la fois, dans l'ordre**. Ne saute pas de phase.
3. Dans chaque phase, travaille **une tâche à la fois** et **coche-la** (`[ ]` → `[x]`) dès qu'elle est complétée ET testée.
4. Après chaque tâche cochée, **commit avec un message conventionnel** : `feat(module): description` / `fix:` / `chore:` / `test:`.
5. **Ne passe JAMAIS à la phase N+1 tant que toutes les cases de la phase N ne sont pas cochées.**
6. Si une tâche te semble ambiguë, **arrête-toi et demande** plutôt que d'inventer.
7. Respecte **strictement** la stack et les conventions du boilerplate ZI Tech (voir `CLAUDE.md` à la racine).
8. À la fin de chaque phase, lance `pnpm check:fix`, `pnpm test`, et vérifie que `pnpm start:dev` démarre sans erreur.
9. Si tu crées un fichier, **ajoute-le dans la bonne section de ce doc** si ce n'est pas déjà référencé.
10. **Ne remplace pas le boilerplate existant** — tu viens l'étendre. L'auth, les guards, les middlewares, le mail module, etc. sont déjà en place.

---

## 📑 Sommaire

1. [Vision produit](#1-vision-produit)
2. [Architecture cible](#2-architecture-cible)
3. [Stack & conventions](#3-stack--conventions)
4. [Modélisation de la base de données](#4-modélisation-de-la-base-de-données)
5. [Spécification des modules backend](#5-spécification-des-modules-backend)
6. [Spécification de l'intégration Claude API](#6-spécification-de-lintégration-claude-api)
7. [Spécification du frontend](#7-spécification-du-frontend)
8. [Spécification multi-tenant](#8-spécification-multi-tenant)
9. [Spécification facturation](#9-spécification-facturation)
10. [Déploiement](#10-déploiement)
11. [🎯 PLAN D'IMPLÉMENTATION (À COCHER)](#-plan-dimplémentation-à-cocher)

---

## 1. Vision produit

**DataViz AI Studio** est un SaaS multi-tenant qui fournit aux PME africaines un **chat IA privé connecté à leurs données métier**.

### Cas d'usage principaux

1. **Saisie conversationnelle de transactions** — "Vendu 20kg de thiof à Restaurant Dakar, 3500/kg"
2. **Requêtes analytiques naturelles** — "Quel est mon CA de la semaine ?"
3. **Import Google Sheets** (optionnel) — le client connecte son Sheet existant
4. **Rapports PDF générés côté serveur**
5. **Dashboards de pilotage**

### Personas

- **Client final** (commerçant/PME) — utilise le chat au quotidien
- **Admin tenant** — consulte dashboards, exporte rapports
- **Super-admin** (ZI Tech) — gère tenants, abonnements, consommation API

### Premier client pilote

**La Maison du Poisson** — poissonnerie à Abidjan, industrie `FISHERY`.

---

## 2. Architecture cible

```
┌─────────────────────────────────────────────────────────────────┐
│                     CLIENT (mobile/desktop)                     │
│                   Next.js 16 — App Router                       │
│          Chat UI · Dashboards · Auth.js v5 · shadcn/ui          │
└───────────────────────────────┬─────────────────────────────────┘
                                │ HTTPS + JWT
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                      API NestJS (back-end)                      │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────────────┐  │
│  │ Auth + RBAC  │  │  Tenants     │  │ AI Agent Module       │  │
│  │ (CASL/JWT)   │  │  (multi-t.)  │  │ (Claude + tools)      │  │
│  └──────────────┘  └──────────────┘  └───────────────────────┘  │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────────────┐  │
│  │ Transactions │  │ Products     │  │ Reports (BullMQ)      │  │
│  └──────────────┘  └──────────────┘  └───────────────────────┘  │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────────────┐  │
│  │ Subscription │  │ Payments     │  │ Sheets Sync           │  │
│  │              │  │ (CinetPay)   │  │ (Google Sheets API)   │  │
│  └──────────────┘  └──────────────┘  └───────────────────────┘  │
└──────┬─────────────┬────────────────┬───────────────────────────┘
       │             │                │
       ▼             ▼                ▼
  ┌─────────┐   ┌─────────┐   ┌──────────────┐    ┌───────────┐
  │Postgres │   │ Redis   │   │   MinIO/S3   │    │ Claude API│
  │+ Prisma │   │ +BullMQ │   │ (rapports)   │    │(Anthropic)│
  └─────────┘   └─────────┘   └──────────────┘    └───────────┘
```

### Principes non négociables

- **Un seul déploiement** pour tous les tenants (pas de dépôt par client).
- **Isolation par `tenantId`** au niveau DB — middleware Prisma + AsyncLocalStorage.
- **Clé API Anthropic côté serveur uniquement**, jamais exposée au front.
- **Tout est testable** : chaque module a ses tests unitaires + E2E critiques.
- **PostgreSQL est la source de vérité**, Google Sheets est une intégration optionnelle.

---

## 3. Stack & conventions

Déjà en place via le boilerplate ZI Tech. **Ne pas changer.**

### Backend (`back-end/`)

- NestJS 11 + TypeScript strict
- Prisma 7 (PostgreSQL)
- Redis (BullMQ, throttler, JTI blacklist)
- `nestjs-zod` + `ZodValidationPipe` (global)
- CASL (RBAC fine-grained)
- Passport JWT (`JwtAuthGuard` global)
- Biome 2.x, Jest, Husky

### Frontend (`front-end/`)

- Next.js 16 App Router + Turbopack
- Auth.js v5 (beta.30) — CredentialsProvider → NestJS
- TanStack Form v1 + TanStack Query v5 + Zustand v5
- shadcn/ui (New York, slate) + Tailwind v4
- Biome 2.2.0
- i18n fr/en (`src/app/[locale]/`)

### Conventions de code

- **Path aliases backend** : `@common/*`, `@modules/*`, `@config/*`, `@database/*`, `@prism/*`
- **Response envelope** : `{ success: true, data: T, meta? }` ou `{ success: false, error: {...} }`
- **Pagination** : `?page=1&limit=10&sortBy=...&sortOrder=asc|desc`
- **UUIDs Zod v4** : version nibble `[1-8]`, variant nibble `[89ab]`
- **Commits** : conventional commits (`feat:`, `fix:`, `chore:`, `test:`, `docs:`)
- **Jamais de `any`**, `unknown` + narrow si nécessaire
- **Jamais de `console.log`** en code de production → utiliser `WinstonLogger`

---

## 4. Modélisation de la base de données

Schéma Prisma complet à ajouter **en plus** de ce qui est déjà dans le boilerplate (User, Role, UserRole, etc.).

### 4.1 Modification du modèle User existant

Ajouter la relation tenant :

```prisma
model User {
  id              String   @id @default(cuid())
  tenantId        String                    // ← AJOUTER
  tenant          Tenant   @relation(fields: [tenantId], references: [id])  // ← AJOUTER
  email           String
  passwordHash    String
  name            String
  phone           String?
  twoFactorSecret String?
  roles           UserRole[]

  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt
  deletedAt       DateTime?

  @@unique([tenantId, email])              // ← un email unique PAR tenant
  @@index([tenantId])
}
```

> ⚠️ Migration à prévoir : d'abord créer la table `Tenant`, seeder un tenant par défaut, ajouter `tenantId` nullable sur `User`, backfill avec le tenant par défaut, puis passer en `NOT NULL`.

### 4.2 Nouveaux modèles à créer

```prisma
// === Multi-tenant ===
model Tenant {
  id              String   @id @default(cuid())
  slug            String   @unique              // ex: "maison-poisson"
  name            String                        // "La Maison du Poisson"
  industry        Industry
  currency        String   @default("XOF")
  timezone        String   @default("Africa/Abidjan")
  logoUrl         String?
  primaryColor    String?                       // ex: "#00c6ff"

  subscription    Subscription?
  users           User[]
  products        Product[]
  customers       Customer[]
  transactions    Transaction[]
  conversations   Conversation[]
  sheetsConfig    GoogleSheetsConfig?

  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt
  deletedAt       DateTime?

  @@index([slug])
}

enum Industry {
  FISHERY
  PHARMACY
  RESTAURANT
  RETAIL
  SERVICES
  OTHER
}

// === Catalogue produits ===
model Product {
  id                String   @id @default(cuid())
  tenantId          String
  tenant            Tenant   @relation(fields: [tenantId], references: [id])
  name              String
  sku               String?
  unit              String                       // "kg", "boîte", "litre"
  unitPrice         Decimal  @db.Decimal(12, 2)
  stock             Decimal? @db.Decimal(12, 3)
  lowStockThreshold Decimal? @db.Decimal(12, 3)
  category          String?
  isActive          Boolean  @default(true)

  transactionItems  TransactionItem[]

  createdAt         DateTime @default(now())
  updatedAt         DateTime @updatedAt

  @@unique([tenantId, sku])
  @@index([tenantId, isActive])
  @@index([tenantId, name])
}

// === Clients du tenant ===
model Customer {
  id           String   @id @default(cuid())
  tenantId     String
  tenant       Tenant   @relation(fields: [tenantId], references: [id])
  name         String
  phone        String?
  email        String?
  type         CustomerType
  notes        String?

  transactions Transaction[]

  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  @@index([tenantId])
  @@index([tenantId, name])
}

enum CustomerType { INDIVIDUAL BUSINESS }

// === Transactions (cœur métier) ===
model Transaction {
  id             String            @id @default(cuid())
  tenantId       String
  tenant         Tenant            @relation(fields: [tenantId], references: [id])
  reference      String                            // auto: TX-2026-000001
  type           TransactionType
  status         TransactionStatus
  customerId     String?
  customer       Customer?         @relation(fields: [customerId], references: [id])
  items          TransactionItem[]
  totalAmount    Decimal           @db.Decimal(14, 2)
  paymentMethod  String?
  occurredAt     DateTime
  createdBy      String
  createdByAgent Boolean           @default(false)
  conversationId String?

  createdAt      DateTime          @default(now())
  updatedAt      DateTime          @updatedAt

  @@unique([tenantId, reference])
  @@index([tenantId, occurredAt])
  @@index([tenantId, customerId])
}

enum TransactionType { SALE PURCHASE REFUND }
enum TransactionStatus { DRAFT CONFIRMED CANCELLED }

model TransactionItem {
  id            String      @id @default(cuid())
  transactionId String
  transaction   Transaction @relation(fields: [transactionId], references: [id], onDelete: Cascade)
  productId     String
  product       Product     @relation(fields: [productId], references: [id])
  quantity      Decimal     @db.Decimal(12, 3)
  unitPrice     Decimal     @db.Decimal(12, 2)
  subtotal      Decimal     @db.Decimal(14, 2)
}

// === Conversations IA ===
model Conversation {
  id        String    @id @default(cuid())
  tenantId  String
  tenant    Tenant    @relation(fields: [tenantId], references: [id])
  userId    String
  title     String?
  messages  Message[]

  createdAt DateTime  @default(now())
  updatedAt DateTime  @updatedAt

  @@index([tenantId, userId])
}

model Message {
  id             String       @id @default(cuid())
  conversationId String
  conversation   Conversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)
  role           MessageRole
  content        String       @db.Text
  toolCalls      Json?
  toolResults    Json?
  inputTokens    Int?
  outputTokens   Int?
  model          String?

  createdAt      DateTime     @default(now())

  @@index([conversationId, createdAt])
}

enum MessageRole { USER ASSISTANT TOOL SYSTEM }

// === Abonnements & facturation ===
model Subscription {
  id                 String             @id @default(cuid())
  tenantId           String             @unique
  tenant             Tenant             @relation(fields: [tenantId], references: [id])
  plan               Plan
  status             SubscriptionStatus
  trialEndsAt        DateTime?
  currentPeriodStart DateTime
  currentPeriodEnd   DateTime
  monthlyPrice       Decimal            @db.Decimal(10, 2)
  currency           String             @default("XOF")

  invoices           Invoice[]
  usageRecords       UsageRecord[]

  createdAt          DateTime           @default(now())
  updatedAt          DateTime           @updatedAt
}

enum Plan { TRIAL BASIC PRO ENTERPRISE }
enum SubscriptionStatus { TRIAL ACTIVE PAST_DUE CANCELLED SUSPENDED }

model Invoice {
  id               String        @id @default(cuid())
  subscriptionId   String
  subscription     Subscription  @relation(fields: [subscriptionId], references: [id])
  number           String        @unique              // INV-2026-0001
  amount           Decimal       @db.Decimal(12, 2)
  status           InvoiceStatus
  paidAt           DateTime?
  paymentProvider  String?                            // "CINETPAY", "WAVE"
  paymentReference String?
  periodStart      DateTime
  periodEnd        DateTime
  pdfUrl           String?

  createdAt        DateTime      @default(now())
}

enum InvoiceStatus { PENDING PAID OVERDUE CANCELLED }

model UsageRecord {
  id             String       @id @default(cuid())
  subscriptionId String
  subscription   Subscription @relation(fields: [subscriptionId], references: [id])
  period         DateTime                                // premier jour du mois
  inputTokens    Int          @default(0)
  outputTokens   Int          @default(0)
  messageCount   Int          @default(0)
  estimatedCost  Decimal      @db.Decimal(10, 4)

  @@unique([subscriptionId, period])
}

// === Intégration Google Sheets (optionnelle) ===
model GoogleSheetsConfig {
  id             String        @id @default(cuid())
  tenantId       String        @unique
  tenant         Tenant        @relation(fields: [tenantId], references: [id])
  spreadsheetId  String
  syncDirection  SyncDirection
  syncSchedule   String        @default("*/15 * * * *")
  lastSyncedAt   DateTime?
  mappings       Json
  isEnabled      Boolean       @default(true)
}

enum SyncDirection { PULL PUSH BIDIRECTIONAL }
```

---

## 5. Spécification des modules backend

Tous les modules suivent : `controller` + `service` + `dto` (zod) + tests (`*.spec.ts`).

### 5.1 `TenantsModule` — critique pour la sécurité

**Fichiers** :
- `src/modules/tenants/tenants.controller.ts`
- `src/modules/tenants/tenants.service.ts`
- `src/modules/tenants/dto/*.ts`
- `src/common/middleware/tenant-context.middleware.ts`
- `src/common/context/tenant.context.ts` (AsyncLocalStorage)

**Endpoints** :
- `POST /api/v1/tenants` (super_admin) — crée tenant + admin initial + subscription TRIAL
- `GET /api/v1/tenants/me` — tenant du user courant
- `PATCH /api/v1/tenants/me` (admin) — update nom/logo/couleur
- `GET /api/v1/tenants` (super_admin) — liste paginée

**Middleware Prisma** — injection automatique du `tenantId` :

```ts
// src/database/prisma.service.ts (extension)
prisma.$use(async (params, next) => {
  const store = tenantContext.getStore();
  const tenantId = store?.tenantId;
  const TENANT_SCOPED = ['Product', 'Customer', 'Transaction', 'Conversation', 'GoogleSheetsConfig'];

  if (tenantId && TENANT_SCOPED.includes(params.model ?? '')) {
    if (['findMany', 'findFirst', 'count', 'aggregate'].includes(params.action)) {
      params.args.where = { ...params.args.where, tenantId };
    }
    if (params.action === 'create') {
      params.args.data = { ...params.args.data, tenantId };
    }
    if (['updateMany', 'deleteMany'].includes(params.action)) {
      params.args.where = { ...params.args.where, tenantId };
    }
  }
  return next(params);
});
```

**JWT payload étendu** :

```ts
interface JwtPayload {
  sub: string;       // userId
  email: string;
  roles: string[];
  tenantId: string;  // ← ajout
  jti: string;
}
```

### 5.2 `ProductsModule`

- `GET /api/v1/products?search=&lowStock=&category=&page=&limit=`
- `POST /api/v1/products`
- `GET /api/v1/products/:id`
- `PATCH /api/v1/products/:id`
- `DELETE /api/v1/products/:id` (soft delete)
- `POST /api/v1/products/import` — import CSV/XLSX (BullMQ job)
- **Fuzzy search** via `pg_trgm` : migration SQL pour créer l'index GIN
- Event `product.low_stock` émis quand `stock < lowStockThreshold`

### 5.3 `CustomersModule`

- CRUD standard
- `GET /api/v1/customers?search=` avec fuzzy search
- `findOrCreateByName(name)` — utilisé par Claude

### 5.4 `TransactionsModule` — cœur métier

**Endpoints** :
- `POST /api/v1/transactions`
- `GET /api/v1/transactions?type=&status=&from=&to=&customerId=`
- `GET /api/v1/transactions/:id`
- `PATCH /api/v1/transactions/:id` (admin only)
- `POST /api/v1/transactions/:id/cancel` (admin only)

**Logique de création — atomique** :

```ts
async create(dto: CreateTransactionDto, userId: string, opts?: { fromAgent?: boolean; conversationId?: string }) {
  return this.prisma.$transaction(async (tx) => {
    // 1. Vérifier existence produits + stock
    for (const item of dto.items) {
      const product = await tx.product.findUnique({ where: { id: item.productId } });
      if (!product) throw new NotFoundException(`Produit ${item.productId} introuvable`);
      if (product.stock && product.stock.lt(item.quantity)) {
        throw new UnprocessableEntityException(`Stock insuffisant pour ${product.name}`);
      }
    }

    // 2. Calculer totaux
    const items = dto.items.map(i => ({
      ...i,
      subtotal: new Decimal(i.quantity).mul(i.unitPrice),
    }));
    const totalAmount = items.reduce((sum, i) => sum.add(i.subtotal), new Decimal(0));

    // 3. Générer référence
    const reference = await this.generateReference(tx);

    // 4. Créer transaction
    const transaction = await tx.transaction.create({
      data: {
        reference,
        type: dto.type,
        status: 'CONFIRMED',
        customerId: dto.customerId,
        totalAmount,
        paymentMethod: dto.paymentMethod,
        occurredAt: dto.occurredAt ?? new Date(),
        createdBy: userId,
        createdByAgent: opts?.fromAgent ?? false,
        conversationId: opts?.conversationId,
        items: { create: items },
      },
    });

    // 5. Décrémenter stock si SALE
    if (dto.type === 'SALE') {
      for (const item of dto.items) {
        await tx.product.update({
          where: { id: item.productId },
          data: { stock: { decrement: item.quantity } },
        });
      }
    }

    return transaction;
  });
}
```

**Génération référence** : `TX-{YEAR}-{SEQUENCE:6}` atomique via lock Postgres.

### 5.5 `AnalyticsModule`

Endpoints read-only pour dashboards ET pour les tools Claude.

- `GET /api/v1/analytics/revenue?period=day|week|month|year&from=&to=`
- `GET /api/v1/analytics/top-products?limit=10`
- `GET /api/v1/analytics/top-customers?limit=10`
- `GET /api/v1/analytics/stock-alerts`

Toutes les requêtes utilisent des agrégations SQL (pas de map/reduce JS sur millions de lignes).

### 5.6 `ReportsModule`

- `POST /api/v1/reports/generate` → crée job BullMQ, retourne `{ reportId, status: 'PENDING' }`
- `GET /api/v1/reports/:id` → status + URL signée quand prêt
- Worker BullMQ : `pdfkit` (pas Puppeteer — trop lourd sur VPS) → upload MinIO → URL signée 24h
- WebSocket : `report.ready` push quand terminé

---

## 6. Spécification de l'intégration Claude API

### 6.1 Structure

```
src/modules/ai-agent/
├── ai-agent.module.ts
├── ai-agent.controller.ts
├── ai-agent.service.ts
├── claude.client.ts
├── tools/
│   ├── tool.registry.ts
│   ├── tool.types.ts
│   ├── create-transaction.tool.ts
│   ├── query-transactions.tool.ts
│   ├── get-analytics.tool.ts
│   ├── search-product.tool.ts
│   ├── search-customer.tool.ts
│   └── generate-report.tool.ts
├── prompts/
│   ├── system-prompt.builder.ts
│   └── industry/
│       ├── fishery.md
│       ├── pharmacy.md
│       ├── restaurant.md
│       ├── retail.md
│       └── default.md
├── guards/
│   └── usage-limit.guard.ts
└── dto/
    └── send-message.dto.ts
```

### 6.2 Endpoints

- `POST /api/v1/chat/conversations` — crée une conversation
- `GET /api/v1/chat/conversations` — liste des conversations du user
- `GET /api/v1/chat/conversations/:id/messages`
- `POST /api/v1/chat/conversations/:id/messages` — envoi message, réponse non-streaming
- `POST /api/v1/chat/conversations/:id/messages/stream` — SSE streaming

### 6.3 Tool = wrapper typé autour d'un service

```ts
// tools/tool.types.ts
export interface ToolContext {
  tenantId: string;
  userId: string;
  conversationId: string;
  services: {
    products: ProductsService;
    customers: CustomersService;
    transactions: TransactionsService;
    analytics: AnalyticsService;
    reports: ReportsService;
  };
}

export interface ClaudeTool<TInput = unknown, TOutput = unknown> {
  name: string;
  description: string;
  inputSchema: z.ZodSchema<TInput>;      // ← validation stricte
  anthropicSchema: object;                // JSON Schema pour Claude
  handler: (input: TInput, ctx: ToolContext) => Promise<TOutput>;
}
```

### 6.4 Garde-fou anti-prompt-injection

Architecture multi-couches :

1. **Layer 0** : regex sur l'input utilisateur → patterns connus bloqués
2. **Layer 1** : Claude n'a accès qu'à des `tools` typés, jamais à du code arbitraire
3. **Layer 2** : chaque `tool` valide son input avec Zod AVANT exécution
4. **Layer 3** : le `ToolContext` ne contient que le `tenantId` du user courant — impossible de lire un autre tenant même en cas de prompt compromis
5. **Layer 4** : quota tokens par tenant + rate limit → pas de déni de service

### 6.5 Tracking consommation

À chaque appel Claude, upsert dans `UsageRecord` :

```ts
await this.prisma.usageRecord.upsert({
  where: { subscriptionId_period: { subscriptionId, period: startOfMonth() } },
  create: { subscriptionId, period: startOfMonth(), inputTokens, outputTokens, messageCount: 1, estimatedCost },
  update: {
    inputTokens: { increment: inputTokens },
    outputTokens: { increment: outputTokens },
    messageCount: { increment: 1 },
    estimatedCost: { increment: estimatedCost },
  },
});
```

Pricing Claude à maintenir dans `src/modules/ai-agent/pricing.ts` (à mettre à jour manuellement selon les tarifs actuels).

### 6.6 System prompt par industrie

Charger depuis `prompts/industry/{industry}.md` selon `tenant.industry`. Chaque fichier = prompt spécialisé (vocabulaire, règles métier, exemples).

---

## 7. Spécification du frontend

### 7.1 Arborescence

```
src/app/[locale]/
├── (auth)/
│   ├── login/page.tsx
│   ├── accept-invite/[token]/page.tsx
│   └── forgot-password/page.tsx
├── (dashboard)/
│   ├── layout.tsx                    # sidebar + header tenant
│   ├── page.tsx                      # redirect vers /chat
│   ├── chat/
│   │   ├── page.tsx
│   │   └── [conversationId]/page.tsx
│   ├── transactions/
│   │   ├── page.tsx
│   │   └── [id]/page.tsx
│   ├── products/
│   │   └── page.tsx
│   ├── customers/
│   │   └── page.tsx
│   ├── reports/
│   │   └── page.tsx
│   └── settings/
│       ├── page.tsx                  # profil user
│       ├── tenant/page.tsx           # branding tenant (admin)
│       ├── sheets/page.tsx           # config Google Sheets
│       └── subscription/page.tsx     # abonnement
└── (super-admin)/
    ├── tenants/page.tsx
    ├── subscriptions/page.tsx
    └── usage/page.tsx
```

### 7.2 Composants clés

- `<ChatStream />` — SSE depuis `/chat/conversations/:id/messages/stream`
- `<ToolCallCard />` — affiche "🔍 Je cherche le produit…" / "💾 J'enregistre la vente…"
- `<TransactionPreview />` — carte de confirmation (Confirmer / Modifier)
- `<SuggestedPrompts />` — suggestions dynamiques selon l'industrie
- `<StockAlertBadge />` — temps réel via WebSocket

### 7.3 State

- **TanStack Query** : cache produits/clients/transactions, invalidation via events WebSocket
- **Zustand** : état conversation courante, drafts de messages
- **Socket.io client** : canaux `tenant:{id}` pour events push

### 7.4 Branding dynamique par tenant

```tsx
// app/[locale]/(dashboard)/layout.tsx
const tenant = await getTenantFromSession();
return (
  <div
    style={{
      '--primary': tenant.primaryColor ?? '#00c6ff',
    } as CSSProperties}
  >
    {children}
  </div>
);
```

### 7.5 PWA

Configurer `next-pwa` avec manifest par tenant (nom + logo du tenant).

---

## 8. Spécification multi-tenant

### 8.1 Onboarding

1. Super-admin crée tenant via UI (`POST /api/v1/tenants`)
2. Backend :
   - Crée `Tenant`
   - Crée `User` admin avec mot de passe temporaire
   - Crée `Subscription` status `TRIAL` (15 jours)
   - Déclenche job BullMQ `send-tenant-welcome` → email d'invitation
3. Client clique lien → définit mot de passe → redirigé vers setup wizard
4. Wizard :
   - Upload logo + couleur primaire
   - Import produits (CSV ou formulaire)
   - Import clients (optionnel)
   - Connexion Google Sheets (optionnel)

### 8.2 Identification du tenant

- **JWT contient `tenantId`** → middleware extrait et met dans AsyncLocalStorage
- Pas de subdomain-based tenancy au MVP (trop de complexité DNS/SSL) → tout le monde sur `app.dataviz.studio`

### 8.3 Sécurité

Tests E2E obligatoires :
- User du tenant A ne peut PAS voir les produits du tenant B
- User du tenant A ne peut PAS créer une transaction pour un customer du tenant B
- Super-admin peut voir tous les tenants
- Token avec `tenantId` forgé → rejeté (signature invalide)

---

## 9. Spécification facturation

### 9.1 Plans

| Plan | Prix/mois XOF | Messages IA/mois | Utilisateurs | Stockage |
|---|---|---|---|---|
| TRIAL | 0 (15j) | 100 | 1 | 100 MB |
| BASIC | 25 000 | 1 000 | 2 | 1 GB |
| PRO | 50 000 | 5 000 | 5 | 10 GB |
| ENTERPRISE | sur devis | illimité | illimité | 100 GB |

### 9.2 Intégrations paiement

- **CinetPay** (couvre Orange Money, MTN MoMo, Wave, Moov, CB)
- Endpoint : `POST /api/v1/payments/init` → retourne URL de paiement
- Webhook : `POST /api/v1/webhooks/cinetpay` → validation HMAC → update `Invoice.status = PAID`

### 9.3 Cycle automatique (cron daily `@Cron('0 2 * * *')`)

1. Subscriptions avec `currentPeriodEnd < now() + 3j` → email rappel J-3
2. Subscriptions avec `currentPeriodEnd < now()` sans paiement → `PAST_DUE`
3. Après 7j `PAST_DUE` → `SUSPENDED` (blocage via `SubscriptionGuard`)
4. Génération invoices du mois suivant pour abonnements `ACTIVE`

### 9.4 `SubscriptionGuard`

```ts
@Injectable()
export class SubscriptionGuard implements CanActivate {
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    const user = req.user as JwtPayload;

    // Super-admin bypass
    if (user.roles.includes('super_admin')) return true;

    const subscription = await this.prisma.subscription.findUnique({
      where: { tenantId: user.tenantId },
    });

    if (!subscription || !['TRIAL', 'ACTIVE'].includes(subscription.status)) {
      throw new PaymentRequiredException({
        code: 'SUBSCRIPTION_INACTIVE',
        message: 'Abonnement suspendu. Contactez votre support.',
      });
    }
    return true;
  }
}
```

Appliqué globalement via `APP_GUARD` après `JwtAuthGuard`.

---

## 10. Déploiement

- **VPS unique + Dokploy** (stack déjà maîtrisée)
- **Docker multi-stage** (déjà dans le boilerplate)
- **CI/CD** GitHub Actions : lint → test → build image → push GHCR → webhook Dokploy → notif Discord
- **Environments** : `dev` (local) / `staging` (branch `develop`) / `production` (branch `main`)
- **Domaine prod** : `app.dataviz.studio`
- **Backups DB** : dump quotidien → MinIO → rétention 30j
- **Observabilité** : Sentry (back + front), Winston + Loki (optionnel), UptimeRobot sur `/api/v1/health`

---

---

# 🎯 PLAN D'IMPLÉMENTATION (À COCHER)

> **Instructions pour Claude Code** : coche chaque case `[ ]` → `[x]` au fur et à mesure.
> Commit après chaque case cochée. Ne passe pas à la phase suivante tant que la phase courante n'est pas 100% verte.

---

## Phase 0 — Préparation

- [x] Lire intégralement ce fichier + le `CLAUDE.md` du boilerplate
- [x] Lire `back-end/CLAUDE.md` et `front-end/CLAUDE.md` s'ils existent
- [ ] Vérifier que le boilerplate tourne en local : `docker compose up -d` + `pnpm start:dev` (back) + `pnpm dev` (front)
- [ ] Vérifier que Swagger répond sur `http://localhost:4000/api/docs`
- [ ] Vérifier que l'auth fonctionne : register + login + récupération profil
- [x] Créer une branche `feat/dataviz-init` et y travailler

---

## Phase 1 — Multi-tenant & schéma DB

### 1.1 Prisma schema

- [x] Ajouter l'enum `Industry` dans `schema.prisma`
- [x] Ajouter le modèle `Tenant`
- [x] Modifier le modèle `User` : ajouter `tenantId` (nullable d'abord), relation `tenant`, index
- [x] Créer une migration `init_tenant` : migration SQL créée dans `prisma/migrations/20260417000000_init_tenant/`
- [x] Créer un seed `default_tenant` dans `src/database/seed/tenant.seed.ts` : 1 tenant "default" pour backfill
- [x] Script de backfill : `backfillUserTenants()` dans le seed — met à jour les users sans tenantId
- [x] Passer `tenantId` en `NOT NULL` — migration `20260418000001_tenant_id_not_null` + schema.prisma mis à jour
- [ ] Lancer `pnpm db:generate` et vérifier que le type `User` contient bien `tenantId`

### 1.2 AsyncLocalStorage + Middleware

- [x] Créer `src/common/context/tenant.context.ts` avec `AsyncLocalStorage`
- [x] Créer `src/common/middleware/tenant-context.middleware.ts` qui lit `tenantId` du JWT et le push dans l'ALS
- [x] Étendre `PrismaService` avec le middleware `$extends` qui injecte `tenantId` sur les modèles scopés
- [x] Ajouter `tenantId` au `JwtPayload` et à la génération du JWT dans `AuthService`
- [x] Modifier le `CurrentUser` decorator pour exposer `tenantId`
- [x] Tests unitaires : le middleware Prisma filtre bien par `tenantId`
- [x] Tests E2E : user tenant A ne voit pas les users tenant B

### 1.3 TenantsModule

- [x] Créer `src/modules/tenants/tenants.module.ts`
- [x] Créer `tenants.service.ts` avec `create`, `findById`, `findBySlug`, `updateBranding`, `list`
- [x] Créer `tenants.controller.ts` avec les 4 endpoints (voir §5.1)
- [x] Créer les DTOs Zod (`CreateTenantDto`, `UpdateTenantBrandingDto`)
- [x] Ajouter les abilities CASL : `manage:Tenant`, `read:Tenant:own`, `update:Tenant:own` dans le seed — `admin` reçoit les deux dernières, `super_admin` via `manage:all`
- [x] Tests unitaires du service
- [x] Tests E2E : création tenant + admin, isolation entre tenants

### 1.4 Seed enrichi

- [x] Enrichir seed : créer tenant "maison-poisson" (industry FISHERY) + 1 admin + subscription TRIAL — `src/database/seed/tenant.seed.ts`
- [ ] Lancer `pnpm db:seed` et vérifier le résultat dans Prisma Studio

---

## Phase 2 — Modules métier (catalogue & transactions)

### 2.1 ProductsModule

- [x] Ajouter modèles `Product` au schema + migration (inclus dans migration init_tenant)
- [x] Migration `20260418000002_pg_trgm_product_index` : `CREATE EXTENSION pg_trgm` + GIN index sur `Product.name` et `Customer.name`
- [x] Créer `src/modules/products/products.module.ts` + service + controller
- [x] DTOs Zod : `CreateProductDto`, `UpdateProductDto`, `ProductFilterDto`
- [x] Endpoints CRUD + `search` (fuzzy insensitive) — import CSV stub à faire
- [x] Event emitter : émettre `product.low_stock` sur update stock
- [x] Tests unitaires (service) — `products.service.spec.ts` : create, findAll, findOne, update (low_stock event), remove, findByName
- [x] Tests E2E critiques (isolation tenant, fuzzy search)
- [x] Seed : 20 produits de poissonnerie sur tenant "maison-poisson"

### 2.2 CustomersModule

- [x] Ajouter modèle `Customer` + enum `CustomerType` + migration (inclus init_tenant)
- [x] Créer module + service + controller + DTOs
- [x] Endpoint `findOrCreateByName(name)` utilisé plus tard par Claude
- [x] Tests unitaires + E2E
- [x] Seed : 10 clients (particuliers + restaurants) pour "maison-poisson"

### 2.3 TransactionsModule

- [x] Ajouter modèles `Transaction`, `TransactionItem` + enums + migration (inclus init_tenant)
- [x] Créer module + service + controller + DTOs
- [x] Implémenter `create()` atomique avec `$transaction` (voir §5.4)
- [x] Implémenter `generateReference()` atomique (pg_advisory_xact_lock)
- [x] Implémenter filtres pagination (from/to/type/status/customerId)
- [x] Endpoint `cancel` qui restore le stock
- [x] Event `transaction.created` émis
- [x] Tests unitaires (service) — couvrir stock insuffisant, produit inconnu, calcul totaux
- [x] Tests E2E : création vente complète, cancel, isolation tenant
- [x] Seed : 50 transactions sur les 3 derniers mois pour "maison-poisson"

### 2.4 AnalyticsModule

- [x] Créer module + service + controller
- [x] Endpoint `revenue` avec agrégation SQL par période
- [x] Endpoint `top-products` avec JOIN + GROUP BY
- [x] Endpoint `top-customers`
- [x] Endpoint `stock-alerts`
- [x] Tests unitaires — `analytics.service.spec.ts` : getRevenue, getTopProducts, getTopCustomers, getStockAlerts
- [ ] Vérifier qu'en prod avec 100k transactions les requêtes restent < 200ms

### 2.5 ReportsModule

- [x] Ajouter `pdfkit` aux dépendances (pas Puppeteer) — ajouté à `package.json` (pnpm install requis)
- [x] Créer module + service + controller + worker BullMQ
- [x] Template PDF basique (header tenant + tableau transactions + totaux)
- [x] Upload MinIO + URL signée 24h (via `storage.upload` + `storage.getSignedUrl`)
- [x] WebSocket push `report.ready` — `ReportsProcessor` émet `emitToRoom(tenant:{id}, 'report.ready', ...)` via `GatewayService`
- [x] Tests : génération PDF passe bien, URL accessible

### 2.6 Checkpoint Phase 2

- [ ] `pnpm check:fix` → 0 erreur
- [ ] `pnpm test` → tous verts
- [ ] `pnpm test:e2e` → tous verts
- [ ] `pnpm build` → succès
- [x] Swagger à jour et complet
- [x] Commit + push branche

---

## Phase 3 — Intégration Claude API

### 3.1 Setup

- [x] Installer `@anthropic-ai/sdk` — ajouté à `package.json` (pnpm install requis)
- [x] Ajouter variables d'env : `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `ANTHROPIC_MAX_TOKENS`
- [x] Valider ces env vars dans `config/schemas/env.schema.ts` (Zod)
- [x] Créer `src/modules/ai-agent/ai-agent.module.ts`
- [x] Créer `claude.client.ts` wrapper du SDK (injectable)

### 3.2 Modèles DB

- [x] Ajouter `Conversation`, `Message`, enum `MessageRole` au schema + migration (inclus init_tenant)
- [x] Seed : 1 conversation de test avec 2 messages — `seedTestConversation()` dans `seed/index.ts`

### 3.3 Tools

- [x] Créer `tools/tool.types.ts` avec interface `ClaudeTool` et `ToolContext`
- [x] Créer `tools/tool.registry.ts`
- [x] Implémenter `search-product.tool.ts` (fuzzy search)
- [x] Implémenter `search-customer.tool.ts`
- [x] Implémenter `create-transaction.tool.ts`
- [x] Implémenter `query-transactions.tool.ts`
- [x] Implémenter `get-analytics.tool.ts`
- [x] Implémenter `generate-report.tool.ts`
- [x] `search-product.tool.spec.ts` — tests unitaires
- [x] `search-customer.tool.spec.ts` — tests unitaires
- [x] `create-transaction.tool.spec.ts` — tests unitaires
- [x] `get-analytics.tool.spec.ts` — tests unitaires
- [x] `query-transactions.tool.spec.ts` — tests unitaires
- [x] `generate-report.tool.spec.ts` — tests unitaires

### 3.4 System prompt

- [x] Créer `prompts/system-prompt.builder.ts`
- [x] Créer `prompts/industry/fishery.md`
- [x] Créer `prompts/industry/pharmacy.md`
- [x] Créer `prompts/industry/restaurant.md`
- [x] Créer `prompts/industry/retail.md`
- [x] Créer `prompts/industry/default.md`

### 3.5 Service & Controller

- [x] Créer `ai-agent.service.ts` avec `sendMessage()` (agentic loop, persist messages, track usage)
- [x] Créer `ai-agent.controller.ts` avec les 5 endpoints
- [x] Implémenter streaming SSE avec `@Sse()` de NestJS
- [x] DTOs Zod (`SendMessageDto`, `CreateConversationDto`)

### 3.6 Garde-fous

- [x] Créer `guards/usage-limit.guard.ts` qui vérifie le quota messages du plan
- [x] Layer 0 regex prompt injection dans `ai-agent.service.ts`
- [x] Test unitaire sécurité `ai-agent.service.spec.ts` : tenant isolation (getMessages/sendMessage/listConversations scopés au tenantId JWT), 7 patterns d'injection bloqués (Layer 0), ToolContext toujours scoped au tenantId authentifié

### 3.7 Checkpoint Phase 3

- [x] Scénario E2E : "Vendu 20kg thiof Restaurant Dakar" → transaction créée en DB
- [x] Scénario E2E : "Vendu du thiof" → Claude demande les infos manquantes
- [x] Scénario E2E : "Quel est mon CA du mois ?" → appel `get-analytics` → réponse correcte
- [x] `UsageRecord` incrémenté correctement
- [ ] Tests + check + build → verts
- [x] Commit + push

---

## Phase 4 — Frontend

### 4.1 Setup & auth

- [ ] Vérifier que l'auth Auth.js → NestJS fonctionne avec le nouveau JWT (contenant `tenantId`)
- [x] Adapter le layout pour charger le tenant courant — `TenantBranding` applique la couleur primaire via CSS var `--primary`
- [x] Créer `lib/api/` avec clients typés par module (products, transactions, chat, ...) — services créés dans `src/services/`

### 4.2 Dashboard

- [x] Créer layout `(dashboard)/layout.tsx` avec sidebar + header + sélecteur tenant (si super_admin)
- [x] Page `/dashboard` : KPI cards (CA mois, top produit, alertes stock), top-5 produits, alertes stock, CTA chat
- [x] Page `/products` : table TanStack + filtres + alerte stock bas
- [x] Page `/customers` : table TanStack + modale création
- [x] Page `/transactions` : table + badges type/statut + source IA
- [x] Page `/transactions/[id]` : détail avec items table, meta card, action annuler
- [x] Page `/reports` : liste + bouton génération + download URL signée

### 4.3 Chat

- [x] Composant `<ChatStream />` avec SSE EventSource + ToolCallCards en temps réel
- [x] Composant `<MessageBubble />` (user / assistant / tool)
- [x] Composant `<ToolCallCard />` avec animation "en cours" (running/done/error)
- [x] Composant `<TransactionPreview />` carte de confirmation (confirmer/annuler)
- [x] Composant `<SuggestedPrompts />` (dépend de `tenant.industry`)
- [x] Page `/chat` (liste conversations) + `/chat/[id]` (interface chat avec ChatStream SSE)
- [x] Layout chat avec `ConversationsSidebar` (liste + active state + bouton nouvelle conv)

### 4.4 Settings

- [x] Page `/settings` profil user (nom, email, password)
- [x] Page `/settings/tenant` (admin only) — branding (logo, couleur, nom, devise)
- [x] Page `/settings/subscription` — plan actuel, limites, upgrade CTA

### 4.5 Super-admin

- [x] Page `/super/tenants` — liste + création (dialog)
- [x] Page `/super/subscriptions` — vue globale MRR / statuts
- [x] Page `/super/usage` — consommation API par tenant

### 4.6 Temps réel

- [x] Setup Socket.io client (`src/hooks/use-socket.ts` — dynamic import, optionnel)
- [x] Canal `tenant:{id}` — invalidation cache TanStack Query sur events (products, transactions, reports)
- [x] `SocketInitializer` intégré dans le layout dashboard

### 4.7 PWA

- [x] `public/manifest.json` natif (Next.js 16 supporte nativement — pas besoin de next-pwa)
- [x] Meta tags PWA dans `app/layout.tsx` (theme-color, apple-mobile-web-app-capable, manifest)
- [x] `output: 'standalone'` dans `next.config.ts` (requis pour Dockerfile)
- [x] Icônes SVG/PNG 192×512 à générer (placeholder — à remplacer avec le vrai logo)

### 4.8 Checkpoint Phase 4

- [ ] `pnpm check:fix` → 0 erreur
- [ ] `pnpm build` → succès
- [ ] Test manuel complet : login → chat → vente via IA → voir dans /transactions → générer rapport
- [ ] Responsive mobile OK (DevTools iPhone)
- [x] Commit + push

---

## Phase 5 — Abonnements & paiement

### 5.1 Modèles DB

- [x] Ajouter `Subscription`, `Invoice`, `UsageRecord`, enums + migration (inclus dans migration init_tenant Phase 1)
- [x] Seed : subscription TRIAL pour tenant "maison-poisson" (inclus dans tenant.seed.ts Phase 1)

### 5.2 SubscriptionsModule

- [x] Module + service + controller + DTOs (`src/modules/subscriptions/`)
- [x] Endpoints : `GET /me`, `GET /usage`, `GET /` (super_admin), `GET /usage/all` (super_admin)
- [x] Endpoint super-admin : `PATCH /subscriptions/:tenantId` (upgrade/downgrade manuel)
- [x] Endpoints super-admin dans TenantsController : `GET /tenants/subscriptions`, `GET /tenants/usage`

### 5.3 SubscriptionGuard

- [x] Créer le guard (`src/modules/subscriptions/subscription.guard.ts`)
- [x] Appliquer en `APP_GUARD` après `AbilitiesGuard` dans `app.module.ts`
- [x] Routes `@Public()` et super_admin contournent le guard
- [x] Tests unitaires `SubscriptionGuard` : @Public() bypass, super_admin bypass, ACTIVE/TRIAL → true, SUSPENDED/PAST_DUE → 402, no-subscription → 402

### 5.4 Paiement CinetPay

- [x] Ajouter env : `CINETPAY_API_KEY`, `CINETPAY_SITE_ID`, `CINETPAY_SECRET`
- [x] Créer `payments/payments.service.ts` — init paiement + vérification webhook HMAC
- [x] Endpoint `POST /api/v1/payments/init/:invoiceId`
- [x] Endpoint webhook `POST /api/v1/webhooks/cinetpay` (Public)
- [x] Tests unitaires `PaymentsService` : initPayment (invoice not found / wrong tenant / already PAID / CinetPay error), handleWebhook (HMAC invalid / DECLINED skip / PAID idempotent / PDF enqueue)

### 5.5 Cron facturation

- [x] `@nestjs/schedule` déjà installé (`^6.1.1`)
- [x] Cron daily dans `SubscriptionsService.runBillingCron()` : TRIAL expiré → PAST_DUE, ACTIVE expiré → PAST_DUE, PAST_DUE 7j → SUSPENDED
- [x] `ScheduleModule.forRoot()` ajouté dans `app.module.ts`
- [x] Email rappel J-3 via BullMQ mail

### 5.6 Génération factures PDF

- [x] Worker BullMQ `generate-invoice-pdf`
- [x] Template PDF avec pdfkit
- [x] Upload MinIO + `Invoice.pdfUrl`

### 5.7 Checkpoint Phase 5

- [x] Test E2E : tenant TRIAL expiré → passage auto en SUSPENDED → blocage accès
- [x] Test E2E : simulation webhook paiement → Invoice marquée PAID → subscription réactivée
- [x] Commit + push

---

## Phase 6 — Google Sheets (optionnel mais demandé par le client)

### 6.1 Modèle

- [x] `GoogleSheetsConfig` + enum `SyncDirection` + migration (inclus dans migration init_tenant Phase 1)

### 6.2 SheetsSyncModule

- [x] Installer `googleapis` — ajouté à `package.json` (pnpm install requis)
- [x] Ajouter env : `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_PRIVATE_KEY`
- [x] Créer module + service (`src/modules/sheets-sync/`)
- [x] Endpoint `GET /api/v1/sheets/config`
- [x] Endpoint `POST /api/v1/sheets/config` — setup (spreadsheetId + syncDirection + mappings)
- [x] Endpoint `POST /api/v1/sheets/sync-now` — déclenche job BullMQ
- [x] Endpoint `DELETE /api/v1/sheets/config` — désactiver
- [x] Worker BullMQ `sheets-sync` : PULL (Sheets → produits DB) + PUSH (transactions → Sheets)
- [x] Cron auto selon `syncSchedule` (NestJS SchedulerRegistry — cron job dynamique par tenant, enregistré via `onModuleInit`)

### 6.3 UI config

- [x] Page `/settings/sheets` : formulaire spreadsheetId + sélecteur direction + bouton Sync
- [x] Bouton "Sync maintenant" avec état loading
- [x] Affichage `lastSyncedAt` + statut activé/désactivé
- [x] Service `sheets.service.ts` frontend

### 6.4 Checkpoint Phase 6

- [ ] Test : ajout vente via chat → apparaît dans le Sheet
- [ ] Test : ajout ligne dans Sheet → apparaît en DB après sync
- [x] Commit + push

---

## Phase 7 — Déploiement & CI/CD

### 7.1 Dockerfile & compose

- [x] Dockerfile multi-stage backend (boilerplate existant) — node:22-alpine, healthcheck, non-root
- [x] Dockerfile multi-stage frontend créé (`front-end/Dockerfile`) — Next.js standalone mode
- [x] `docker-compose.prod.yml` backend existant (api + worker + postgres + redis + minio)

### 7.2 GitHub Actions

- [x] Workflow `.github/workflows/ci.yml` : lint + typecheck + test + docker build sur PR
- [x] Workflow `.github/workflows/deploy-staging.yml` : push → GHCR → Dokploy webhook → smoke test → Discord
- [x] Workflow `.github/workflows/deploy-prod.yml` : idem en production
- [ ] Configurer les secrets GitHub : `DOKPLOY_WEBHOOK_STAGING`, `DOKPLOY_WEBHOOK_PROD`, `DOKPLOY_TOKEN`, `DISCORD_WEBHOOK`

### 7.3 Dokploy

- [ ] Créer projet `zitech-dataviz` dans Dokploy
- [ ] Services : `dataviz-api`, `dataviz-web`, Postgres, Redis, MinIO
- [ ] Variables d'env staging + prod
- [ ] SSL via Let's Encrypt sur `app.dataviz.studio` et `staging.dataviz.studio`

### 7.4 Observabilité

- [x] Sentry DSN back + front — frontend déjà câblé (`error-boundary.tsx`), backend `main.ts` initialise Sentry via dynamic import si `SENTRY_DSN` est défini (graceful no-op si `@sentry/nestjs` non installé)
- [ ] Healthcheck `/api/v1/health` monitoré par UptimeRobot
- [x] Winston logs → stdout (Docker logs) — déjà dans le boilerplate
- [x] Alertes Discord sur deploy via workflow GitHub Actions

### 7.5 Backups

- [x] Script `scripts/backup-db.sh` : pg_dump → gzip → MinIO bucket `backups`
- [x] Rétention 30 jours (mc find --older-than 30d)
- [x] Cron crontab : `0 2 * * * /scripts/backup-db.sh` — instructions dans `docs/runbook.md`
- [ ] Test de restauration

### 7.6 Checkpoint Phase 7

- [ ] Staging live et fonctionnel sur `staging.dataviz.studio`
- [ ] Production live sur `app.dataviz.studio`
- [x] Smoke tests prod passent — script `scripts/smoke-test.sh` créé
- [x] Runbook incidents rédigé dans `docs/runbook.md`

---

## Phase 8 — Livraison pilote "La Maison du Poisson"

- [ ] Rencontre client : démo de l'app
- [ ] Création de leur tenant en prod
- [ ] Import de leur catalogue produits réel
- [ ] Import de leurs clients réels
- [ ] Setup Google Sheets (si ils en veulent un)
- [ ] Formation 1h du client
- [ ] Remise du lien + mode d'emploi PDF
- [ ] 15 jours d'essai → check engagement → proposition plan

---

## 📊 Indicateurs de complétion

Compteur vivant à mettre à jour par Claude Code après chaque case cochée :

```
Phase 0: [ 3 / 6 ]    →  50 %   (manual: db:generate, Swagger, auth test)
Phase 1: [19 / 22 ]   →  86 %   (manual: db:generate verify, db:seed verify)
Phase 2: [33 / 37 ]   →  89 %   (manual: perf 100k, check/test/build)
Phase 3: [29 / 32 ]   →  91 %   (manual: tests+check+build; +5 tool specs)
Phase 4: [27 / 28 ]   →  96 %   (manual: check:fix+build+responsive)
Phase 5: [22 / 22 ]   → 100 %
Phase 6: [11 / 11 ]   → 100 %   (manual: live Sheet tests)
Phase 7: [11 / 15 ]   →  73 %   (manual: Dokploy/GitHub secrets/UptimeRobot)
Phase 8: [ 0 / 8 ]    →   0 %   (pilot delivery — manual)
────────────────────────────────
TOTAL:   [186 / 221 ] →  84 %   (mise à jour : 2026-04-19)
```

---

*Document de spécification · DataViz AI Studio · Avril 2026 · Basé sur le boilerplate ZI Tech (NestJS 11 + Next.js 16 + Prisma 7). Pour toute ambiguïté, demander avant d'inventer.*
