import * as bcrypt from 'bcrypt';
import { prisma } from './prisma-client';

const BCRYPT_SALT_ROUNDS = 12;
const TRIAL_DAYS = 15;

/** Seed le tenant pilote "La Maison du Poisson" avec subscription TRIAL. */
export async function seedDefaultTenant(): Promise<string> {
  console.log('  Seeding default tenant...');

  const existing = await prisma.tenant.findUnique({ where: { slug: 'default' } });
  if (existing) {
    console.log(`  ✓ Default tenant already exists: ${existing.id}`);
    return existing.id;
  }

  const tenant = await prisma.tenant.create({
    data: {
      slug: 'default',
      name: 'Default Tenant',
      industry: 'OTHER',
      currency: 'XOF',
      timezone: 'Africa/Abidjan',
    },
  });

  console.log(`  ✓ Default tenant created: ${tenant.id}`);
  return tenant.id;
}

/** Seed le tenant pilote "La Maison du Poisson". */
export async function seedMaisonPoisson(): Promise<void> {
  console.log('  Seeding tenant "La Maison du Poisson"...');

  const existing = await prisma.tenant.findUnique({ where: { slug: 'maison-poisson' } });
  if (existing) {
    console.log('  ✓ Tenant "maison-poisson" already exists');
    return;
  }

  const adminRole = await prisma.role.findUnique({ where: { name: 'admin' } });
  const userRole = await prisma.role.findUnique({ where: { name: 'user' } });

  const adminEmail = process.env.SEED_PILOT_ADMIN_EMAIL ?? 'admin@maison-poisson.ci';
  const adminPassword = process.env.SEED_PILOT_ADMIN_PASSWORD ?? 'Admin1234!';
  const hashedPassword = await bcrypt.hash(adminPassword, BCRYPT_SALT_ROUNDS);

  const now = new Date();
  const trialEnd = new Date(now.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000);

  await prisma.$transaction(async (tx) => {
    const tenant = await tx.tenant.create({
      data: {
        slug: 'maison-poisson',
        name: 'La Maison du Poisson',
        industry: 'FISHERY',
        currency: 'XOF',
        timezone: 'Africa/Abidjan',
        primaryColor: '#00c6ff',
      },
    });

    await tx.user.create({
      data: {
        tenantId: tenant.id,
        email: adminEmail,
        password: hashedPassword,
        name: 'Admin Poisson',
        userRoles: {
          create: [
            ...(adminRole ? [{ roleId: adminRole.id }] : []),
            ...(userRole ? [{ roleId: userRole.id }] : []),
          ],
        },
      },
    });

    await tx.subscription.create({
      data: {
        tenantId: tenant.id,
        plan: 'TRIAL',
        status: 'TRIAL',
        trialEndsAt: trialEnd,
        currentPeriodStart: now,
        currentPeriodEnd: trialEnd,
        monthlyPrice: 0,
        currency: 'XOF',
      },
    });

    console.log(`  ✓ Tenant "maison-poisson" created (admin: ${adminEmail})`);
  });
}

/** Backfill: assigne le tenant par défaut aux users sans tenantId. */
export async function backfillUserTenants(defaultTenantId: string): Promise<void> {
  const result = await prisma.user.updateMany({
    where: { tenantId: null },
    data: { tenantId: defaultTenantId },
  });

  if (result.count > 0) {
    console.log(`  ✓ Backfilled ${result.count} user(s) with default tenantId`);
  }
}
