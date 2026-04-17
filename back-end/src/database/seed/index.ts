import { seedAbilities } from './abilities.seed';
import { seedCustomers, seedProducts, seedTransactions } from './business.seed';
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

  // Business data for pilot tenant
  const pilotTenant = await prisma.tenant.findUnique({ where: { slug: 'maison-poisson' } });
  if (pilotTenant) {
    const productIds = await seedProducts(pilotTenant.id);
    const customerIds = await seedCustomers(pilotTenant.id);
    const adminUser = await prisma.user.findFirst({ where: { tenantId: pilotTenant.id } });
    if (adminUser) {
      await seedTransactions(pilotTenant.id, adminUser.id, productIds, customerIds);
    }
  }

  console.log('✅ Seed complete');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
