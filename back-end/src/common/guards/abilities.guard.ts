import { AbilityRequirement, CHECK_ABILITIES_KEY, JwtPayload } from '@common/decorators';
import { CaslAbilityFactory } from '@modules/auth/casl/casl-ability.factory';
import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

@Injectable()
export class AbilitiesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly caslAbilityFactory: CaslAbilityFactory,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requirements = this.reflector.getAllAndOverride<AbilityRequirement[]>(
      CHECK_ABILITIES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requirements || requirements.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user as JwtPayload;

    const ability = await this.caslAbilityFactory.createForUser(user);

    return requirements.every((req) =>
      ability.can(req.action, req.subject as Parameters<typeof ability.can>[1]),
    );
  }
}
