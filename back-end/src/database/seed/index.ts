import { seedAbilities } from './abilities.seed';
import { seedCustomers, seedProducts, seedTransactions } from './business.seed';
import { prisma } from './prisma-client';
import { seedRoles } from './roles.seed';
import { backfillUserTenants, seedDefaultTenant, seedMaisonPoisson } from './tenant.seed';
import { seedUsers } from './users.seed';

async function seedTestConversation(tenantId: string, userId: string) {
  const existing = await prisma.conversation.findFirst({ where: { tenantId } });
  if (existing) {
    console.log('  ✓ Test conversation already exists');
    return;
  }
  const conv = await prisma.conversation.create({
    data: {
      tenantId,
      userId,
      title: 'Conversation de test',
    },
  });
  await prisma.message.create({
    data: {
      conversationId: conv.id,
      role: 'USER',
      content: 'Quel est mon chiffre d\'affaires du mois ?',
    },
  });
  await prisma.message.create({
    data: {
      conversationId: conv.id,
      role: 'ASSISTANT',
      content: 'Je consulte vos données... Votre CA du mois s\'élève à 875 000 XOF sur 32 transactions.',
    },
  });
  console.log('  ✓ Test conversation seeded');
}

async function main() {
  console.log('🌱 Starting seed...');

  const abilityMap = await seedAbilities();
  await seedRoles(abilityMap);

  // Tenant must exist before users (tenantId FK)
  const defaultTenantId = await seedDefaultTenant();
  await seedUsers(defaultTenantId);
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
      await seedTestConversation(pilotTenant.id, adminUser.id);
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
