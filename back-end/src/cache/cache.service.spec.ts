import { AppConfigService } from '@config/config.service';
import { Test, TestingModule } from '@nestjs/testing';
import { CacheService } from './cache.service';

// Fake Redis instance injectée à la place d'ioredis
const redisMock = {
  on: jest.fn().mockReturnThis(),
  get: jest.fn(),
  set: jest.fn(),
  del: jest.fn(),
  scan: jest.fn(),
  disconnect: jest.fn(),
};

// ioredis est un module ESM default-export — le mock doit exposer { default, __esModule }
jest.mock('ioredis', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => redisMock),
}));

const mockConfig = {
  redis: { host: 'localhost', port: 6379, password: undefined },
} as unknown as AppConfigService;

describe('CacheService', () => {
  let service: CacheService;

  beforeEach(async () => {
    jest.clearAllMocks();

    // Simuler la connexion Redis immédiatement lors du .on('ready')
    redisMock.on.mockImplementation((event: string, cb: () => void) => {
      if (event === 'ready') cb();
      return redisMock;
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CacheService,
        { provide: AppConfigService, useValue: mockConfig },
      ],
    }).compile();

    service = module.get<CacheService>(CacheService);
    await service.initialize();
  });

  afterEach(async () => {
    await service.onModuleDestroy();
  });

  describe('initialize()', () => {
    it('should not re-initialize if already initialized', async () => {
      const { default: RedisMock } = jest.requireMock('ioredis') as { default: jest.Mock };
      const callsBefore = RedisMock.mock.calls.length;
      await service.initialize();
      expect(RedisMock.mock.calls.length).toBe(callsBefore);
    });
  });

  describe('get()', () => {
    it('should return parsed value when key exists', async () => {
      redisMock.get.mockResolvedValue(JSON.stringify({ foo: 'bar' }));
      const result = await service.get<{ foo: string }>('mykey');
      expect(result).toEqual({ foo: 'bar' });
      expect(redisMock.get).toHaveBeenCalledWith('mykey');
    });

    it('should return undefined when key does not exist', async () => {
      redisMock.get.mockResolvedValue(null);
      const result = await service.get('missing');
      expect(result).toBeUndefined();
    });

    it('should return undefined when Redis throws', async () => {
      redisMock.get.mockRejectedValue(new Error('Redis error'));
      const result = await service.get('errkey');
      expect(result).toBeUndefined();
    });

    it('should return undefined when not connected', async () => {
      // Simuler déconnexion
      redisMock.on.mockImplementation((event: string, cb: () => void) => {
        if (event === 'close') cb();
        return redisMock;
      });
      const disconnectedService = new CacheService(mockConfig);
      await disconnectedService.initialize();
      const result = await disconnectedService.get('anykey');
      expect(result).toBeUndefined();
    });
  });

  describe('set()', () => {
    it('should store serialized value with custom TTL', async () => {
      redisMock.set.mockResolvedValue('OK');
      await service.set('mykey', { data: 42 }, 300);
      expect(redisMock.set).toHaveBeenCalledWith('mykey', JSON.stringify({ data: 42 }), 'EX', 300);
    });

    it('should use default TTL when none provided', async () => {
      redisMock.set.mockResolvedValue('OK');
      await service.set('mykey', 'value');
      expect(redisMock.set).toHaveBeenCalledWith('mykey', '"value"', 'EX', 60);
    });

    it('should swallow Redis errors silently', async () => {
      redisMock.set.mockRejectedValue(new Error('Redis down'));
      await expect(service.set('key', 'val')).resolves.toBeUndefined();
    });
  });

  describe('del()', () => {
    it('should call redis.del with the key', async () => {
      redisMock.del.mockResolvedValue(1);
      await service.del('mykey');
      expect(redisMock.del).toHaveBeenCalledWith('mykey');
    });
  });

  describe('delByPattern()', () => {
    it('should scan and delete all matching keys', async () => {
      redisMock.scan
        .mockResolvedValueOnce(['42', ['key:1', 'key:2']])
        .mockResolvedValueOnce(['0', ['key:3']]);
      redisMock.del.mockResolvedValue(2);

      await service.delByPattern('key:*');

      expect(redisMock.scan).toHaveBeenCalledTimes(2);
      expect(redisMock.del).toHaveBeenCalledWith('key:1', 'key:2');
      expect(redisMock.del).toHaveBeenCalledWith('key:3');
    });

    it('should skip del when scan returns no keys', async () => {
      redisMock.scan.mockResolvedValue(['0', []]);
      await service.delByPattern('empty:*');
      expect(redisMock.del).not.toHaveBeenCalled();
    });
  });
});
