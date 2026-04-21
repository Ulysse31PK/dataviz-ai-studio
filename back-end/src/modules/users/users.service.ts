import { CACHE_KEYS, CACHE_PATTERNS, CACHE_TTL } from '@cache/cache.constants';
import { CacheService } from '@cache/cache.service';
import { BCRYPT_SALT_ROUNDS } from '@common/constants';
import { JwtPayload } from '@common/decorators';
import { createPaginatedResponse, PaginatedResponse } from '@common/dto/paginated-response.dto';
import { PaginationQuery } from '@common/dto/pagination.dto';
import { isAdmin } from '@common/utils/auth.utils';
import { paginate } from '@common/utils/paginate';
import { PrismaService } from '@database/prisma.service';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { CreateUserDto, UpdateUserDto, UserResponse } from './dto/users.dto';

const USER_SELECT = {
  id: true,
  email: true,
  name: true,
  avatar: true,
  createdAt: true,
  updatedAt: true,
  userRoles: {
    select: {
      role: {
        select: { name: true },
      },
    },
  },
} as const;

function toUserResponse(user: {
  id: string;
  email: string;
  name: string;
  avatar: string | null;
  createdAt: Date;
  updatedAt: Date;
  userRoles: { role: { name: string } }[];
}): UserResponse {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatar: user.avatar,
    roles: user.userRoles.map((ur) => ur.role.name),
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  async findAll(query: PaginationQuery): Promise<PaginatedResponse<UserResponse>> {
    const cacheKey = CACHE_KEYS.userList(query.page, query.limit, query.sortBy, query.sortOrder);
    const cached = await this.cache.get<PaginatedResponse<UserResponse>>(cacheKey);
    if (cached) return cached;

    const { skip, take, orderBy } = paginate(query);

    const [users, total] = await Promise.all([
      this.prisma.client.user.findMany({
        skip,
        take,
        orderBy,
        select: USER_SELECT,
      }),
      this.prisma.client.user.count(),
    ]);

    const result = createPaginatedResponse(
      users.map(toUserResponse),
      total,
      query.page,
      query.limit,
    );
    await this.cache.set(cacheKey, result, CACHE_TTL.USER_LIST);
    return result;
  }

  async findOne(id: string, caller?: JwtPayload): Promise<UserResponse> {
    if (caller && !isAdmin(caller.roles) && caller.sub !== id) {
      throw new ForbiddenException('Cannot access another user profile');
    }

    const cacheKey = CACHE_KEYS.user(id);
    const cached = await this.cache.get<UserResponse>(cacheKey);
    if (cached) return cached;

    const user = await this.prisma.client.user.findUnique({
      where: { id },
      select: USER_SELECT,
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const response = toUserResponse(user);
    await this.cache.set(cacheKey, response, CACHE_TTL.USER);
    return response;
  }

  async create(dto: CreateUserDto): Promise<UserResponse> {
    const existing = await this.prisma.client.user.findUnique({
      where: { email: dto.email },
    });

    if (existing) {
      throw new ConflictException('Email already registered');
    }

    const hashedPassword = await bcrypt.hash(dto.password, BCRYPT_SALT_ROUNDS);

    const user = await this.prisma.client.user.create({
      data: {
        email: dto.email,
        password: hashedPassword,
        name: dto.name,
        tenantId: dto.tenantId,
        ...(dto.roleIds &&
          dto.roleIds.length > 0 && {
            userRoles: {
              create: dto.roleIds.map((roleId) => ({ roleId })),
            },
          }),
      },
      select: USER_SELECT,
    });

    await this.cache.delByPattern(CACHE_PATTERNS.USER_LIST);
    return toUserResponse(user);
  }

  async update(id: string, dto: UpdateUserDto, caller: JwtPayload): Promise<UserResponse> {
    if (!isAdmin(caller.roles) && caller.sub !== id) {
      throw new ForbiddenException('Cannot update another user profile');
    }

    await this.findOne(id, caller);

    const user = await this.prisma.client.user.update({
      where: { id },
      data: dto,
      select: USER_SELECT,
    });

    await Promise.all([
      this.cache.del(CACHE_KEYS.user(id)),
      this.cache.delByPattern(CACHE_PATTERNS.USER_LIST),
    ]);

    return toUserResponse(user);
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id);
    await this.prisma.client.user.delete({ where: { id } });

    await Promise.all([
      this.cache.del(CACHE_KEYS.user(id)),
      this.cache.delByPattern(CACHE_PATTERNS.USER_LIST),
    ]);
  }

  // RGPD — Article 20 : droit à la portabilité des données
  async exportMyData(userId: string): Promise<Record<string, unknown>> {
    const user = await this.prisma.client.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        avatar: true,
        createdAt: true,
        updatedAt: true,
        lastLoginAt: true,
        userRoles: {
          select: { role: { select: { name: true } } },
        },
      },
    });

    if (!user) throw new NotFoundException('User not found');

    return {
      exportedAt: new Date().toISOString(),
      profile: {
        id: user.id,
        email: user.email,
        name: user.name,
        avatar: user.avatar,
        roles: user.userRoles.map((ur) => ur.role.name),
        createdAt: user.createdAt.toISOString(),
        updatedAt: user.updatedAt.toISOString(),
        lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
      },
    };
  }

  // RGPD — Article 17 : droit à l'effacement (droit à l'oubli)
  async deleteMyAccount(userId: string): Promise<void> {
    await this.prisma.client.user.delete({ where: { id: userId } });
    await Promise.all([
      this.cache.del(CACHE_KEYS.user(userId)),
      this.cache.delByPattern(CACHE_PATTERNS.USER_LIST),
    ]);
  }
}
