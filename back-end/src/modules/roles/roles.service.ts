import { CACHE_KEYS, CACHE_TTL } from '@cache/cache.constants';
import { CacheService } from '@cache/cache.service';
import { PrismaService } from '@database/prisma.service';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AssignAbilitiesDto, CreateRoleDto, RoleResponse, UpdateRoleDto } from './dto/roles.dto';

export interface CachedAbility {
  action: string;
  subject: string;
  fields: string[];
  conditions: Record<string, unknown> | null;
}

const ROLE_SELECT = {
  id: true,
  name: true,
  label: true,
  description: true,
  isSystem: true,
  createdAt: true,
  updatedAt: true,
  roleAbilities: {
    select: {
      ability: {
        select: {
          id: true,
          name: true,
          action: true,
          subject: true,
          description: true,
        },
      },
    },
  },
} as const;

@Injectable()
export class RolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  async findAll(): Promise<RoleResponse[]> {
    const roles = await this.prisma.client.role.findMany({
      select: ROLE_SELECT,
      orderBy: { createdAt: 'asc' },
    });

    return roles.map(this.toResponse);
  }

  async findOne(id: string): Promise<RoleResponse> {
    const role = await this.prisma.client.role.findUnique({
      where: { id },
      select: ROLE_SELECT,
    });

    if (!role) throw new NotFoundException('Role not found');

    return this.toResponse(role);
  }

  async create(dto: CreateRoleDto): Promise<RoleResponse> {
    const existing = await this.prisma.client.role.findUnique({
      where: { name: dto.name },
    });

    if (existing) throw new ConflictException(`Role "${dto.name}" already exists`);

    const role = await this.prisma.client.role.create({
      data: {
        name: dto.name,
        label: dto.label,
        description: dto.description ?? null,
      },
      select: ROLE_SELECT,
    });

    return this.toResponse(role);
  }

  async update(id: string, dto: UpdateRoleDto): Promise<RoleResponse> {
    const existing = await this.prisma.client.role.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Role not found');

    const role = await this.prisma.client.role.update({
      where: { id },
      data: {
        ...(dto.label !== undefined && { label: dto.label }),
        ...(dto.description !== undefined && { description: dto.description }),
      },
      select: ROLE_SELECT,
    });

    return this.toResponse(role);
  }

  async remove(id: string): Promise<void> {
    const role = await this.prisma.client.role.findUnique({
      where: { id },
      include: { userRoles: true },
    });

    if (!role) throw new NotFoundException('Role not found');

    if (role.isSystem) {
      throw new BadRequestException('System roles cannot be deleted');
    }

    if (role.userRoles.length > 0) {
      throw new BadRequestException(
        `Cannot delete role: ${role.userRoles.length} user(s) are assigned to it`,
      );
    }

    await this.prisma.client.role.delete({ where: { id } });
    await this.cache.del(CACHE_KEYS.roleAbilities(role.name));
  }

  async assignAbilities(id: string, dto: AssignAbilitiesDto): Promise<RoleResponse> {
    const role = await this.prisma.client.role.findUnique({
      where: { id },
      select: { id: true, name: true },
    });

    if (!role) throw new NotFoundException('Role not found');

    // Vérifier que toutes les ability IDs existent
    if (dto.abilityIds.length > 0) {
      const count = await this.prisma.client.ability.count({
        where: { id: { in: dto.abilityIds } },
      });
      if (count !== dto.abilityIds.length) {
        throw new BadRequestException('One or more ability IDs do not exist');
      }
    }

    // M-01 : opération atomique — delete + create dans une transaction pour éviter
    // qu'un crash entre les deux laisse le rôle sans abilities.
    await this.prisma.client.$transaction(async (tx) => {
      await tx.roleAbility.deleteMany({ where: { roleId: id } });

      if (dto.abilityIds.length > 0) {
        await tx.roleAbility.createMany({
          data: dto.abilityIds.map((abilityId) => ({ roleId: id, abilityId })),
        });
      }
    });

    // Invalider le cache des abilities pour ce rôle
    await this.cache.del(CACHE_KEYS.roleAbilities(role.name));

    return this.findOne(id);
  }

  async assignRolesToUser(
    userId: string,
    roleIds: string[],
    callerRoles: string[],
  ): Promise<void> {
    // Vérifier que le user existe
    const user = await this.prisma.client.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    // Vérifier que tous les rôles existent et contrôler la hiérarchie
    if (roleIds.length > 0) {
      const roles = await this.prisma.client.role.findMany({
        where: { id: { in: roleIds } },
        select: { id: true, name: true },
      });

      if (roles.length !== roleIds.length) {
        throw new BadRequestException('One or more role IDs do not exist');
      }

      // Seul un super_admin peut assigner le rôle super_admin
      const isSuperAdminTarget = roles.some((r) => r.name === 'super_admin');
      if (isSuperAdminTarget && !callerRoles.includes('super_admin')) {
        throw new ForbiddenException('Only super_admin can assign the super_admin role');
      }
    }

    // M-01 : opération atomique — delete + create dans une transaction pour éviter
    // qu'un crash entre les deux laisse l'utilisateur sans rôles.
    await this.prisma.client.$transaction(async (tx) => {
      await tx.userRole.deleteMany({ where: { userId } });

      if (roleIds.length > 0) {
        await tx.userRole.createMany({
          data: roleIds.map((roleId) => ({ userId, roleId })),
        });
      }
    });
  }

  async getUserRoles(userId: string): Promise<RoleResponse[]> {
    const user = await this.prisma.client.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const userRoles = await this.prisma.client.userRole.findMany({
      where: { userId },
      select: {
        role: {
          select: ROLE_SELECT,
        },
      },
    });

    return userRoles.map((ur) => this.toResponse(ur.role));
  }

  // Utilisé par CaslAbilityFactory — Redis-first, DB-fallback
  async getAbilitiesForRole(roleName: string): Promise<CachedAbility[]> {
    const role = await this.prisma.client.role.findUnique({
      where: { name: roleName },
      select: {
        roleAbilities: {
          select: {
            ability: {
              select: {
                action: true,
                subject: true,
                fields: true,
                conditions: true,
              },
            },
          },
        },
      },
    });

    if (!role) return [];

    return role.roleAbilities.map((ra) => ({
      action: ra.ability.action,
      subject: ra.ability.subject,
      fields: ra.ability.fields,
      conditions: ra.ability.conditions as Record<string, unknown> | null,
    }));
  }

  private toResponse(role: {
    id: string;
    name: string;
    label: string;
    description: string | null;
    isSystem: boolean;
    createdAt: Date;
    updatedAt: Date;
    roleAbilities: {
      ability: {
        id: string;
        name: string;
        action: string;
        subject: string;
        description: string | null;
      };
    }[];
  }): RoleResponse {
    return {
      id: role.id,
      name: role.name,
      label: role.label,
      description: role.description,
      isSystem: role.isSystem,
      abilities: role.roleAbilities.map((ra) => ra.ability),
      createdAt: role.createdAt.toISOString(),
      updatedAt: role.updatedAt.toISOString(),
    };
  }

  // Utilisé par CaslAbilityFactory pour peupler le cache
  async cacheAbilitiesForRole(roleName: string): Promise<CachedAbility[]> {
    const abilities = await this.getAbilitiesForRole(roleName);
    await this.cache.set(CACHE_KEYS.roleAbilities(roleName), abilities, CACHE_TTL.ROLE_ABILITIES);
    return abilities;
  }
}
