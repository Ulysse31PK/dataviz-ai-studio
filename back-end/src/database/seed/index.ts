import { seedAbilities } from './abilities.seed';
import { prisma } from './prisma-client';
import { seedRoles } from './roles.seed';
import { seedUsers } from './users.seed';

async function main() {
  console.log('🌱 Starting seed...');

  const abilityMap = await seedAbilities();
  await seedRoles(abilityMap);
  await seedUsers();

  console.log('✅ Seed complete');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
