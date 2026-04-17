# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
pnpm dev          # Start dev server with Turbopack
pnpm build        # Production build
pnpm typecheck    # tsc --noEmit
pnpm lint         # Biome check (read-only)
pnpm lint:fix     # Biome check --write (auto-fix)
pnpm format       # Biome format --write
```

Husky + lint-staged runs `biome check --write` on staged `{ts,tsx,js,jsx,json,css}` files at commit time.

Tests use **Vitest** + Testing Library. 8 test files in `src/__tests__/`:

```bash
pnpm test        # Watch mode
pnpm test:run    # Single run (CI)
```

## Environment Variables

Required in `.env.local`:

```
NEXTAUTH_SECRET=<min 64 chars>
NEXTAUTH_URL=http://localhost:3000
NEXT_PUBLIC_API_URL=http://localhost:4000
```

Optional: `SENTRY_DSN`, `SENTRY_AUTH_TOKEN`, `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`.

All env vars are validated at startup via `@t3-oss/env-nextjs` in `src/env.ts`. The build fails if required vars are missing.

To start the backend: `docker compose up -d` (PostgreSQL + Redis + MinIO), then `pnpm start:dev` in `../back-end/`.

## Backend API Contract

The backend (NestJS at `localhost:4000`) uses the global prefix `/api/v1/`. All responses are wrapped:

```ts
// Success
{ success: true, data: T, meta?: { total, page, limit, lastPage } }

// Error
{ success: false, error: { code, message, details, correlationId } }
```

Auth endpoints (all `@Public()`, rate-limited):
- `POST /api/v1/auth/login` → `{ accessToken, refreshToken, user: { id, email, name, role } }`
- `POST /api/v1/auth/refresh` → `{ accessToken, refreshToken? }`
- `POST /api/v1/auth/register`
- `POST /api/v1/auth/logout` (requires Bearer token)

All other endpoints require `Authorization: Bearer <accessToken>`. On 401, the Axios client in `src/lib/api.ts` auto-calls `signOut` and broadcasts a `logout` message via `BroadcastChannel('auth')` to sign out all open tabs simultaneously.

User roles: `USER`, `ADMIN`, `SUPER_ADMIN`.

Pagination: all list endpoints accept `?page=1&limit=10&sortBy=createdAt&sortOrder=desc`.

## Architecture

### Next.js 16 specifics

**Middleware is `src/proxy.ts`** — Next.js 16 renamed the convention from `middleware.ts`. Do not create a `middleware.ts`.

The proxy composes Auth.js session checking with next-intl locale routing. It uses two auth configs:
- `src/lib/auth.config.ts` — Edge-safe (no Node.js APIs), used by `proxy.ts`
- `src/lib/auth.ts` — Full Node.js config, used by `src/app/api/auth/[...nextauth]/route.ts`

### Routing & i18n

All pages live under `src/app/[locale]/` — the locale segment is always `fr` or `en` (default: `fr`). Use `useRouter` and `Link` from `@/i18n/navigation` (not `next/navigation`) for locale-aware navigation. Translation files are at `src/messages/fr.json` and `src/messages/en.json`.

### Layout hierarchy

```
src/app/layout.tsx                       ← Minimal root: <html lang="fr" suppressHydrationWarning><body>
src/app/[locale]/layout.tsx              ← Sets lang={locale}, wraps in NextIntlClientProvider + Providers + AppErrorBoundary
src/app/[locale]/(auth)/                 ← Login page (no sidebar)
src/app/[locale]/(dashboard)/layout.tsx  ← Sidebar + Header shell
```

`AppErrorBoundary` (`src/components/common/error-boundary.tsx`) must be `'use client'` — function props cannot be passed from Server Components.

### Auth flow

Auth.js v5 (`next-auth@5.0.0-beta.30`, pinned — no `^`) with `CredentialsProvider`:

1. Login page calls `signIn('credentials', { redirect: false })`.
2. `authorize()` in `src/lib/auth.ts` calls `POST /api/v1/auth/login`.
3. Tokens and user are stored in the JWT via the `jwt` callback.
4. The `session` callback exposes `session.accessToken` and `session.user` (with `role`).
5. Access tokens auto-refresh via `POST /api/v1/auth/refresh`; on failure, `session.error = 'RefreshTokenExpired'`.
6. The Axios client (`src/lib/api.ts`) injects `Authorization: Bearer <accessToken>` and auto-signs out on 401.
7. On 401, `authBroadcastChannel.postMessage({ type: 'logout' })` force-signs out all other open tabs.

### API Proxy

`src/app/api/proxy/[...path]/route.ts` forwards all API calls server-side (token injection happens here, not client-side). Handles 204 No Content responses without calling `response.json()`.

### Forms

Use **TanStack Form v1** with Zod validation via standard-schema:

```tsx
const form = useForm({
  defaultValues: { field: '' },
  validators: { onSubmit: ZodSchema },
  onSubmit: async ({ value }) => { ... },
});

// Use JSX children syntax — NOT the children prop (Biome noChildrenProp rule):
<form.Field name="field">
  {(field) => <FormFieldWrapper field={field} label="Label" type="text" />}
</form.Field>

<form.Subscribe selector={(state) => state.isSubmitting}>
  {(isSubmitting) => <FormSubmit isLoading={isSubmitting}>Submit</FormSubmit>}
</form.Subscribe>
```

`FormFieldWrapper` (`src/components/common/form/form-field.tsx`) wraps the shadcn `field.tsx` primitives. The `field` prop type is `AnyFieldApi` (non-generic — no type parameters).

### Data fetching

- **Client mutations**: use `useApiMutation` from `src/hooks/use-api-mutation.ts` — handles toast feedback and query invalidation automatically.

```ts
const mutation = useApiMutation({
  mutationFn: (data) => apiClient.post('/endpoint', data),
  successMessage: 'Sauvegardé',
  errorMessage: 'Échec',          // optionnel — sinon extrait de data.error.message
  invalidateKeys: [['my-query']], // optionnel — invalide les queries TanStack après succès
  onSuccess: (data, variables, context) => { ... }, // optionnel — appelé après le toast
  onError: (error, variables, context) => { ... },  // optionnel — appelé après le toast
});
```

**Extraction des erreurs API** : `getApiErrorMessage` lit `data.error.message` en priorité (format enveloppe backend), puis `data.message` en fallback.

- **Client queries**: `useQuery` from `@tanstack/react-query` + `apiClient` (Axios) from `src/lib/api.ts`. Toujours gérer `isError` pour afficher un message à l'utilisateur.

### DataTable

`DataTable` (`src/components/common/data-table/data-table.tsx`) uses TanStack Table v8 + shadcn Table UI. TanStack Virtual activates automatically above 100 rows (`VIRTUAL_THRESHOLD`). Pass `columns: ColumnDef<TData, TValue>[]` and `data: TData[]`. Optional: `searchKey` and `searchPlaceholder` for toolbar filtering.

### RBAC

```tsx
<Gate allow="ADMIN">Admin-only</Gate>
<Gate allowAny={['ADMIN', 'SUPER_ADMIN']} fallback={<p>Access denied</p>}>...</Gate>
```

Use `allow` (single role) and `allowAny` (array). **Never use `role=`** — it conflicts with Biome's ARIA rules.

### State management

- **Zustand** (`src/stores/`): `useUIStore` for sidebar state and theme (persisted to localStorage via `devtools` + `persist` middleware).
- **nuqs**: for URL-synced state (search params).

## Linting & Code Style

- Biome 2.2.0: single quotes, 2-space indentation.
- `src/components/ui/**` has relaxed rules (a11y and `noDoubleEquals` disabled) — these are generated shadcn files.
- Do not name custom component props `role` — use semantically distinct names like `allow` to avoid Biome ARIA conflicts.

## Adding shadcn components

```bash
pnpm dlx shadcn@latest add <component>
```

Components land in `src/components/ui/` and are auto-excluded from strict Biome a11y rules via `biome.json` overrides.

## Path aliases

`@/*` maps to `./src/*`. Backend uses its own aliases: `@common/*`, `@modules/*`, `@config/*`, `@database/*`.

## Tests

Test files in `src/__tests__/`:

```
auth-callbacks.test.ts        # Auth.js JWT/session callbacks
gate.test.tsx                 # <Gate> RBAC component
login-page.test.tsx           # Login form integration
proxy-middleware.test.ts      # proxy.ts middleware routing
proxy-route.test.ts           # /api/proxy route handler (incl. 204 handling)
2fa-pending-route.test.ts     # 2FA pending session guard
use-permissions.test.ts       # usePermissions hook
use-api-mutation.test.ts      # useApiMutation hook (toasts, invalidation, callbacks, error extraction)
```
