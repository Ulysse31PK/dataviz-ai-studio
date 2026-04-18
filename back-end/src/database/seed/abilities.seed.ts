import { Prisma } from '@prism';
import { prisma } from './prisma-client';

const ABILITIES = [
  {
    name: 'manage:all',
    action: 'manage',
    subject: 'all',
    description: 'Accès total à toutes les ressources',
  },
  // User
  { name: 'create:User', action: 'create', subject: 'User', description: 'Créer un utilisateur' },
  { name: 'read:User', action: 'read', subject: 'User', description: 'Lire tous les utilisateurs' },
  {
    name: 'update:User',
    action: 'update',
    subject: 'User',
    description: 'Modifier tous les utilisateurs',
  },
  {
    name: 'delete:User',
    action: 'delete',
    subject: 'User',
    description: 'Supprimer des utilisateurs',
  },
  // User self-access (conditions résolues à runtime)
  {
    name: 'read:User:self',
    action: 'read',
    subject: 'User',
    conditions: { id: '$user.sub' },
    description: 'Lire son propre profil',
  },
  {
    name: 'update:User:self',
    action: 'update',
    subject: 'User',
    conditions: { id: '$user.sub' },
    description: 'Modifier son propre profil',
  },
  // Role
  { name: 'create:Role', action: 'create', subject: 'Role', description: 'Créer un rôle' },
  { name: 'read:Role', action: 'read', subject: 'Role', description: 'Lire les rôles' },
  {
    name: 'update:Role',
    action: 'update',
    subject: 'Role',
    description: 'Modifier un rôle et ses abilities',
  },
  { name: 'delete:Role', action: 'delete', subject: 'Role', description: 'Supprimer un rôle' },
  // Ability
  {
    name: 'create:Ability',
    action: 'create',
    subject: 'Ability',
    description: 'Créer une ability',
  },
  { name: 'read:Ability', action: 'read', subject: 'Ability', description: 'Lire les abilities' },
  {
    name: 'update:Ability',
    action: 'update',
    subject: 'Ability',
    description: 'Modifier une ability',
  },
  {
    name: 'delete:Ability',
    action: 'delete',
    subject: 'Ability',
    description: 'Supprimer une ability',
  },
  // Tenant
  {
    name: 'manage:Tenant',
    action: 'manage',
    subject: 'Tenant',
    description: 'Gérer tous les tenants (super_admin)',
  },
  {
    name: 'read:Tenant:own',
    action: 'read',
    subject: 'Tenant',
    conditions: { id: '$user.tenantId' },
    description: 'Lire les infos de son propre tenant',
  },
  {
    name: 'update:Tenant:own',
    action: 'update',
    subject: 'Tenant',
    conditions: { id: '$user.tenantId' },
    description: 'Modifier le branding de son propre tenant',
  },
];

/** Upsert toutes les abilities et retourne un map name → id */
export async function seedAbilities(): Promise<Record<string, string>> {
  console.log('  Seeding abilities...');

  const abilityMap: Record<string, string> = {};

  for (const ab of ABILITIES) {
    const record = await prisma.ability.upsert({
      where: { name: ab.name },
      update: { description: ab.description },
      create: {
        name: ab.name,
        action: ab.action,
        subject: ab.subject,
        fields: [],
        conditions: ab.conditions ?? Prisma.JsonNull,
        description: ab.description ?? null,
      },
    });
    abilityMap[ab.name] = record.id;
  }

  console.log(`  ✓ ${ABILITIES.length} abilities`);
  return abilityMap;
}
