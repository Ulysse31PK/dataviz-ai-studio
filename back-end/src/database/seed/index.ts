import { seedAbilities } from './abilities.seed';
import { prisma } from './prisma-client';
import { seedRoles } from './roles.seed';
import { backfillUserTenants, seedDefaultTenant, seedMaisonPoisson } from './tenant.seed';
import { seedUsers } from './users.seed';

async function main() {
  console.log('🌱 Starting seed...');

  const abilityMap = await seedAbilities();
  await seedRoles(abilityMap);

  // Tenant must exist before users (tenantId FK)
  const defaultTenantId = await seedDefaultTenant();
  await seedUsers();
  await backfillUserTenants(defaultTenantId);
  await seedMaisonPoisson();

  console.log('✅ Seed complete');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
