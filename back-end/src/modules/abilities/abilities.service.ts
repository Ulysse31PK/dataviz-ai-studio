import { CACHE_KEYS, CACHE_PATTERNS } from '@cache/cache.constants';
import { CacheService } from '@cache/cache.service';
import { PrismaService } from '@database/prisma.service';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prism';
import { AbilityResponse, CreateAbilityDto } from './dto/abilities.dto';

const ABILITY_SELECT = {
  id: true,
  name: true,
  action: true,
  subject: true,
  fields: true,
  conditions: true,
  description: true,
  createdAt: true,
  updatedAt: true,
} as const;

type AbilityRow = {
  id: string;
  name: string;
  action: string;
  subject: string;
  fields: string[];
  conditions: unknown;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
};

function toAbilityResponse(a: AbilityRow): AbilityResponse {
  return {
    id: a.id,
    name: a.name,
    action: a.action,
    subject: a.subject,
    fields: a.fields,
    conditions: a.conditions as Record<string, unknown> | null,
    description: a.description,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  };
}

@Injectable()
export class AbilitiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  async findAll(): Promise<AbilityResponse[]> {
    const cacheKey = CACHE_KEYS.abilities();
    const cached = await this.cache.get<AbilityResponse[]>(cacheKey);
    if (cached) return cached;

    const abilities = await this.prisma.client.ability.findMany({
      select: ABILITY_SELECT,
      orderBy: [{ subject: 'asc' }, { action: 'asc' }],
    });

    const mapped = abilities.map(toAbilityResponse);
    await this.cache.set(cacheKey, mapped, 600);
    return mapped;
  }

  async create(dto: CreateAbilityDto): Promise<AbilityResponse> {
    const existing = await this.prisma.client.ability.findUnique({
      where: { name: dto.name },
    });

    if (existing) {
      throw new ConflictException(`Ability "${dto.name}" already exists`);
    }

    const ability = await this.prisma.client.ability.create({
      data: {
        name: dto.name,
        action: dto.action,
        subject: dto.subject,
        fields: dto.fields ?? [],
        conditions: (dto.conditions != null ? dto.conditions : Prisma.JsonNull) as
          | Prisma.InputJsonValue
          | Prisma.NullableJsonNullValueInput,
        description: dto.description ?? null,
      },
      select: ABILITY_SELECT,
    });

    await this.cache.del(CACHE_KEYS.abilities());
    return toAbilityResponse(ability);
  }

  async remove(id: string): Promise<void> {
    const ability = await this.prisma.client.ability.findUnique({
      where: { id },
      include: { roleAbilities: { include: { role: true } } },
    });

    if (!ability) {
      throw new NotFoundException('Ability not found');
    }

    // Invalider le cache de chaque rôle qui utilisait cette ability
    const roleNames = ability.roleAbilities.map((ra) => ra.role.name);

    await this.prisma.client.ability.delete({ where: { id } });

    await Promise.all([
      this.cache.del(CACHE_KEYS.abilities()),
      ...roleNames.map((name) => this.cache.del(CACHE_KEYS.roleAbilities(name))),
    ]);
  }

  async findOneOrFail(id: string): Promise<AbilityResponse> {
    const ability = await this.prisma.client.ability.findUnique({
      where: { id },
      select: ABILITY_SELECT,
    });

    if (!ability) {
      throw new NotFoundException('Ability not found');
    }

    return toAbilityResponse(ability);
  }

  // Cache invalidation via pattern pour le catalogue global
  async invalidateCache(): Promise<void> {
    await this.cache.del(CACHE_KEYS.abilities());
  }

  // Invalider toutes les abilities en cache pour la gestion de rôles en batch
  async invalidateRoleAbilitiesCache(roleNames: string[]): Promise<void> {
    await Promise.all(roleNames.map((name) => this.cache.del(CACHE_KEYS.roleAbilities(name))));
  }
}
