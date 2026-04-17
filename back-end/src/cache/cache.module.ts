import { Global, Module, OnModuleInit } from '@nestjs/common';
import { CacheController } from './cache.controller';
import { CacheService } from './cache.service';

@Global()
@Module({
  controllers: [CacheController],
  providers: [CacheService],
  exports: [CacheService],
})
export class AppCacheModule implements OnModuleInit {
  constructor(private readonly cacheService: CacheService) {}

  async onModuleInit() {
    await this.cacheService.initialize();
  }
}
