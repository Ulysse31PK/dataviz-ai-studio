import { JwtPayload } from '@common/decorators';
import { tenantContext } from '@common/context/tenant.context';
import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';

@Injectable()
export class TenantContextMiddleware implements NestMiddleware {
  use(req: Request, _res: Response, next: NextFunction) {
    const user = req.user as JwtPayload | undefined;
    const tenantId = user?.tenantId;

    if (tenantId) {
      tenantContext.run({ tenantId }, () => next());
    } else {
      next();
    }
  }
}
