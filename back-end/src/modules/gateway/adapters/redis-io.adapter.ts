import { AppConfigService } from '@config/config.service';
import { INestApplicationContext, Logger } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import Redis from 'ioredis';
import { ServerOptions } from 'socket.io';

export class RedisIoAdapter extends IoAdapter {
  private readonly logger = new Logger(RedisIoAdapter.name);
  private adapterConstructor: ReturnType<typeof createAdapter> | undefined;
  private pubClient: Redis | undefined;
  private subClient: Redis | undefined;

  constructor(private readonly app: INestApplicationContext) {
    super(app);
  }

  async connectToRedis(): Promise<void> {
    const config = this.app.get(AppConfigService);
    const redisConfig = config.redis;

    const redisOptions = {
      host: redisConfig.host,
      port: redisConfig.port,
      password: redisConfig.password,
      enableOfflineQueue: false,
      connectTimeout: 30000,
      commandTimeout: 5000,
      keepAlive: 5000,
      maxRetriesPerRequest: 3,
      retryStrategy: (times: number) => {
        if (times > 10) return null;
        return Math.min(times * 500, 10000);
      },
    };

    this.pubClient = new Redis(redisOptions);
    this.subClient = this.pubClient.duplicate();

    let pubErrorLogged = false;
    let subErrorLogged = false;

    this.pubClient.on('error', (err: Error) => {
      if (!pubErrorLogged) {
        pubErrorLogged = true;
        this.logger.error(`Redis pub client error: ${err.message}`);
      }
    });
    this.pubClient.on('ready', () => {
      pubErrorLogged = false;
    });

    this.subClient.on('error', (err: Error) => {
      if (!subErrorLogged) {
        subErrorLogged = true;
        this.logger.error(`Redis sub client error: ${err.message}`);
      }
    });
    this.subClient.on('ready', () => {
      subErrorLogged = false;
    });

    try {
      await Promise.all([
        new Promise<void>((resolve, reject) => {
          this.pubClient!.once('ready', resolve);
          this.pubClient!.once('error', reject);
        }),
        new Promise<void>((resolve, reject) => {
          this.subClient!.once('ready', resolve);
          this.subClient!.once('error', reject);
        }),
      ]);

      this.adapterConstructor = createAdapter(this.pubClient, this.subClient);
      this.logger.log('Redis IO adapter connected');
    } catch {
      this.logger.warn(
        'Redis not available — Socket.IO will use in-memory adapter (single-node only)',
      );
      this.pubClient?.disconnect();
      this.subClient?.disconnect();
      this.pubClient = undefined;
      this.subClient = undefined;
    }
  }

  createIOServer(port: number, options?: ServerOptions) {
    const config = this.app.get(AppConfigService);
    const server = super.createIOServer(port, {
      ...options,
      cors: {
        origin: config.allowedOrigins,
        credentials: true,
        methods: ['GET', 'POST'],
      },
    });

    if (this.adapterConstructor) {
      server.adapter(this.adapterConstructor);
    }

    return server;
  }

  async close(): Promise<void> {
    this.pubClient?.disconnect();
    this.subClient?.disconnect();
    this.logger.log('Redis IO adapter closed');
  }
}
