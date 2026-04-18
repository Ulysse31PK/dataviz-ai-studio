import { prisma } from './prisma-client';

const SYSTEM_ROLES = [
  {
    name: 'super_admin',
    label: 'Super Admin',
    description: 'Accès complet au système',
    abilities: ['manage:all'],
  },
  {
    name: 'admin',
    label: 'Admin',
    description: 'Gestion des utilisateurs, des rôles et du tenant',
    abilities: [
      'create:User',
      'read:User',
      'update:User',
      'delete:User',
      'create:Role',
      'read:Role',
      'update:Role',
      'delete:Role',
      'create:Ability',
      'read:Ability',
      'update:Ability',
      'delete:Ability',
      // Tenant management
      'read:Tenant:own',
      'update:Tenant:own',
    ],
  },
  {
    name: 'user',
    label: 'Utilisateur',
    description: 'Accès à son propre profil',
    abilities: ['read:User:self', 'update:User:self'],
  },
];

/** Upsert les rôles système et leurs abilities. */
export async function seedRoles(abilityMap: Record<string, string>): Promise<void> {
  console.log('  Seeding roles...');

  for (const roleDef of SYSTEM_ROLES) {
    const role = await prisma.role.upsert({
      where: { name: roleDef.name },
      update: {},
      create: {
        name: roleDef.name,
        label: roleDef.label,
        isSystem: true,
        description: roleDef.description,
      },
    });

    for (const abilityName of roleDef.abilities) {
      const abilityId = abilityMap[abilityName];
      if (!abilityId) throw new Error(`Ability not found: ${abilityName}`);

      await prisma.roleAbility.upsert({
        where: { roleId_abilityId: { roleId: role.id, abilityId } },
        update: {},
        create: { roleId: role.id, abilityId },
      });
    }
  }

  console.log(`  ✓ ${SYSTEM_ROLES.length} system roles`);
}
