import { CACHE_KEYS, CACHE_TTL } from '@cache/cache.constants';
import { CacheService } from '@cache/cache.service';
import { AbilityBuilder, PureAbility } from '@casl/ability';
import { createPrismaAbility, PrismaQuery, Subjects } from '@casl/prisma';
import { JwtPayload } from '@common/decorators';
import { CachedAbility, RolesService } from '@modules/roles/roles.service';
import { Injectable } from '@nestjs/common';
import { Ability as AbilityModel, Role as RoleModel, Tenant, User } from '@prism';

type AppSubjects =
  | Subjects<{ User: User; Role: RoleModel; Ability: AbilityModel; Tenant: Tenant }>
  | 'all';
export type AppAbility = PureAbility<[string, AppSubjects], PrismaQuery>;

/**
 * Remplace les templates de conditions par les valeurs réelles du JWT.
 * Ex: { id: "$user.sub" } → { id: "uuid-de-l-utilisateur" }
 */
function resolveConditions(
  conditions: Record<string, unknown>,
  user: JwtPayload,
): Record<string, unknown> {
  const resolved: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(conditions)) {
    if (typeof value === 'string' && value.startsWith('$user.')) {
      const field = value.slice(6) as keyof JwtPayload;
      resolved[key] = user[field];
    } else {
      resolved[key] = value;
    }
  }

  return resolved;
}

@Injectable()
export class CaslAbilityFactory {
  constructor(
    private readonly cache: CacheService,
    private readonly rolesService: RolesService,
  ) {}

  async createForUser(user: JwtPayload): Promise<AppAbility> {
    const { can, build } = new AbilityBuilder<AppAbility>(createPrismaAbility);

    for (const roleName of user.roles) {
      const cacheKey = CACHE_KEYS.roleAbilities(roleName);
      let abilities = await this.cache.get<CachedAbility[]>(cacheKey);

      if (!abilities) {
        abilities = await this.rolesService.getAbilitiesForRole(roleName);
        await this.cache.set(cacheKey, abilities, CACHE_TTL.ROLE_ABILITIES);
      }

      for (const ab of abilities) {
        const conditions = ab.conditions ? resolveConditions(ab.conditions, user) : undefined;

        const subject = ab.subject as Extract<AppSubjects, string>;

        if (ab.fields.length > 0) {
          can(ab.action, subject, ab.fields, conditions as PrismaQuery);
        } else {
          can(ab.action, subject, conditions as PrismaQuery);
        }
      }
    }

    return build();
  }
}
