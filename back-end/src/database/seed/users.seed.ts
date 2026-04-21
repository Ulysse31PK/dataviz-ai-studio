import { randomBytes } from 'node:crypto';
import * as bcrypt from 'bcrypt';
import { prisma } from './prisma-client';

const BCRYPT_SALT_ROUNDS = 12;

/** Crée le super admin initial si absent. */
export async function seedUsers(defaultTenantId: string): Promise<void> {
  console.log('  Seeding users...');

  const email = process.env.SEED_ADMIN_EMAIL ?? 'admin@example.com';
  const name = process.env.SEED_ADMIN_NAME ?? 'Super Admin';

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`  ✓ Admin already exists: ${email}`);
    return;
  }

  let password = process.env.SEED_ADMIN_PASSWORD;
  let generated = false;

  if (!password) {
    password = randomBytes(16).toString('hex');
    generated = true;
  }

  const hashedPassword = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

  const superAdminRole = await prisma.role.findUnique({ where: { name: 'super_admin' } });
  if (!superAdminRole) {
    throw new Error('super_admin role not found — run seedRoles() first');
  }

  const user = await prisma.user.create({
    data: {
      tenantId: defaultTenantId,
      name,
      email,
      password: hashedPassword,
      userRoles: { create: { roleId: superAdminRole.id } },
    },
  });

  if (generated) {
    console.warn(`
⚠️  SEED_ADMIN_PASSWORD not set — temporary password generated.
    Email    : ${user.email}
    Password : ${password}
    Change it immediately after first login!
`);
  } else {
    console.log(`  ✓ Admin created: ${user.email} (${user.id})`);
  }
}
