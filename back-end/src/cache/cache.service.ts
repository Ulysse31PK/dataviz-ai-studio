import { AppConfigService } from '@config/config.service';
import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { CACHE_PATTERNS } from './cache.constants';

@Injectable()
export class CacheService implements OnModuleDestroy {
  private readonly logger = new Logger(CacheService.name);
  private redis!: Redis;
  private initialized = false;
  private connected = false;
  private errorLogged = false;
  private readonly defaultTtl = 60;

  constructor(private readonly config: AppConfigService) {}

  async initialize(): Promise<void> {
    if (this.initialized) return;

    this.redis = new Redis({
      host: this.config.redis.host,
      port: this.config.redis.port,
      password: this.config.redis.password || undefined,
      keepAlive: 5000,
      connectTimeout: 30000,
      commandTimeout: 5000,
      maxRetriesPerRequest: 3,
      retryStrategy: (times: number) => {
        if (times > 20) return null;
        return Math.min(times * 300, 10000);
      },
    });

    this.redis.on('ready', () => {
      this.connected = true;
      this.errorLogged = false;
      this.logger.log('Redis cache ready');
    });

    this.redis.on('close', () => {
      this.connected = false;
    });

    this.redis.on('reconnecting', () => {
      this.logger.warn('Redis cache reconnecting...');
    });

    this.redis.on('error', (err: Error) => {
      this.connected = false;
      if (!this.errorLogged) {
        this.errorLogged = true;
        this.logger.error(`Redis cache error: ${err.message}`);
      }
    });

    this.initialized = true;
    this.logger.log('Redis cache initialized');
  }

  private ensureInitialized() {
    if (!this.initialized) {
      throw new Error('CacheService not initialized. Call initialize() first.');
    }
  }

  async get<T>(key: string): Promise<T | undefined> {
    this.ensureInitialized();
    if (!this.connected) return undefined;
    try {
      const value = await this.redis.get(key);
      if (value === null) return undefined;
      return JSON.parse(value) as T;
    } catch {
      return undefined;
    }
  }

  async set<T>(key: string, value: T, ttl?: number): Promise<void> {
    this.ensureInitialized();
    if (!this.connected) return;
    try {
      const serialized = JSON.stringify(value);
      if (ttl) {
        await this.redis.set(key, serialized, 'EX', ttl);
      } else {
        await this.redis.set(key, serialized, 'EX', this.defaultTtl);
      }
    } catch {
      // Cache miss acceptable — non-fatal
    }
  }

  async del(key: string): Promise<void> {
    this.ensureInitialized();
    if (!this.connected) return;
    await this.redis.del(key);
  }

  async delByPattern(pattern: string): Promise<void> {
    this.ensureInitialized();
    if (!this.connected) return;
    let cursor = '0';

    do {
      const [nextCursor, keys] = await this.redis.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
      cursor = nextCursor;

      if (keys.length > 0) {
        await this.redis.del(...keys);
      }
    } while (cursor !== '0');
  }

  async reset(): Promise<void> {
    this.ensureInitialized();
    await this.delByPattern(CACHE_PATTERNS.ALL);
  }

  getClient(): Redis {
    this.ensureInitialized();
    return this.redis;
  }

  async onModuleDestroy() {
    if (this.initialized) {
      this.redis.disconnect();
      this.logger.log('Redis cache connection closed');
    }
  }
}
