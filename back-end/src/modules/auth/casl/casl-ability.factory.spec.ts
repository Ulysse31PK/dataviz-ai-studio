import { CACHE_KEYS, CACHE_TTL } from '@cache/cache.constants';
import { CacheService } from '@cache/cache.service';
import { JwtPayload } from '@common/decorators';
import { RolesService } from '@modules/roles/roles.service';
import { Test, TestingModule } from '@nestjs/testing';
import { DeepMockProxy, mockDeep } from 'jest-mock-extended';
import { CaslAbilityFactory } from './casl-ability.factory';

const MOCK_USER: JwtPayload = {
  sub: 'user-uuid',
  email: 'user@example.com',
  roles: ['content_editor'],
  tenantId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
};

const MOCK_ADMIN: JwtPayload = {
  sub: 'admin-uuid',
  email: 'admin@example.com',
  roles: ['admin', 'content_editor'],
  tenantId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
};

describe('CaslAbilityFactory', () => {
  let factory: CaslAbilityFactory;
  let cache: DeepMockProxy<CacheService>;
  let rolesService: DeepMockProxy<RolesService>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CaslAbilityFactory,
        { provide: CacheService, useValue: mockDeep<CacheService>() },
        { provide: RolesService, useValue: mockDeep<RolesService>() },
      ],
    }).compile();

    factory = module.get<CaslAbilityFactory>(CaslAbilityFactory);
    cache = module.get(CacheService) as DeepMockProxy<CacheService>;
    rolesService = module.get(RolesService) as DeepMockProxy<RolesService>;
  });

  describe('createForUser()', () => {
    it('should return an empty ability when user has no roles', async () => {
      const userWithNoRoles: JwtPayload = { ...MOCK_USER, roles: [] };

      const ability = await factory.createForUser(userWithNoRoles);

      expect(ability.rules).toHaveLength(0);
    });

    it('should load abilities from cache when available', async () => {
      const cachedAbilities = [{ action: 'read', subject: 'User', fields: [], conditions: null }];
      cache.get.mockResolvedValue(cachedAbilities);

      const ability = await factory.createForUser(MOCK_USER);

      expect(cache.get).toHaveBeenCalledWith(CACHE_KEYS.roleAbilities('content_editor'));
      expect(rolesService.getAbilitiesForRole).not.toHaveBeenCalled();
      expect(ability.rules).toHaveLength(1);
    });

    it('should fetch from DB and populate the cache on cache miss', async () => {
      const dbAbilities = [
        { action: 'read', subject: 'User', fields: [], conditions: null },
        { action: 'update', subject: 'User', fields: ['name', 'avatar'], conditions: null },
      ];
      cache.get.mockResolvedValue(null);
      rolesService.getAbilitiesForRole.mockResolvedValue(dbAbilities);
      cache.set.mockResolvedValue(undefined);

      const ability = await factory.createForUser(MOCK_USER);

      expect(rolesService.getAbilitiesForRole).toHaveBeenCalledWith('content_editor');
      expect(cache.set).toHaveBeenCalledWith(
        CACHE_KEYS.roleAbilities('content_editor'),
        dbAbilities,
        CACHE_TTL.ROLE_ABILITIES,
      );
      expect(ability.rules).toHaveLength(2);
    });

    it('should resolve $user.sub template in conditions', async () => {
      const abilitiesWithTemplate = [
        {
          action: 'update',
          subject: 'User',
          fields: [],
          conditions: { id: '$user.sub' },
        },
      ];
      cache.get.mockResolvedValue(abilitiesWithTemplate);

      const ability = await factory.createForUser(MOCK_USER);

      // The rule should have been built with the resolved condition
      const rule = ability.rules[0];
      expect(rule.conditions).toEqual({ id: MOCK_USER.sub });
    });

    it('should resolve $user.email template in conditions', async () => {
      const abilitiesWithEmailTemplate = [
        {
          action: 'read',
          subject: 'User',
          fields: [],
          conditions: { email: '$user.email' },
        },
      ];
      cache.get.mockResolvedValue(abilitiesWithEmailTemplate);

      const ability = await factory.createForUser(MOCK_USER);

      const rule = ability.rules[0];
      expect(rule.conditions).toEqual({ email: MOCK_USER.email });
    });

    it('should merge abilities from all roles when user has multiple roles', async () => {
      const adminAbilities = [{ action: 'manage', subject: 'all', fields: [], conditions: null }];
      const editorAbilities = [{ action: 'read', subject: 'User', fields: [], conditions: null }];

      cache.get.mockResolvedValueOnce(adminAbilities).mockResolvedValueOnce(editorAbilities);

      const ability = await factory.createForUser(MOCK_ADMIN);

      expect(cache.get).toHaveBeenCalledTimes(2);
      expect(ability.rules).toHaveLength(2);
    });

    it('should include fields constraint when ability has fields defined', async () => {
      const abilitiesWithFields = [
        {
          action: 'read',
          subject: 'User',
          fields: ['name', 'email'],
          conditions: null,
        },
      ];
      cache.get.mockResolvedValue(abilitiesWithFields);

      const ability = await factory.createForUser(MOCK_USER);

      const rule = ability.rules[0];
      expect(rule.fields).toEqual(['name', 'email']);
    });

    it('should not include fields constraint when ability has an empty fields array', async () => {
      const abilitiesWithoutFields = [
        {
          action: 'read',
          subject: 'User',
          fields: [],
          conditions: null,
        },
      ];
      cache.get.mockResolvedValue(abilitiesWithoutFields);

      const ability = await factory.createForUser(MOCK_USER);

      const rule = ability.rules[0];
      expect(rule.fields).toBeUndefined();
    });
  });
});
