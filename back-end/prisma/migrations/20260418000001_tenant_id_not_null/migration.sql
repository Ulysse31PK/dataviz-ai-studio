-- Migration: Make User.tenantId NOT NULL
-- Prerequisites: Run seed/backfill first to assign all users a tenantId
-- pnpm db:seed must be run before applying this migration

-- Step 1: Backfill any remaining NULL tenantIds (safety net)
UPDATE "User"
SET "tenantId" = (
  SELECT id FROM "Tenant" WHERE slug = 'default' LIMIT 1
)
WHERE "tenantId" IS NULL
  AND EXISTS (SELECT 1 FROM "Tenant" WHERE slug = 'default');

-- Step 2: Make tenantId NOT NULL
ALTER TABLE "User"
  ALTER COLUMN "tenantId" SET NOT NULL;
