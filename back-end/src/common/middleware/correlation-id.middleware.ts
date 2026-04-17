import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';

export interface RequestContext {
  correlationId: string;
  userId?: string;
}

export const requestStore = new AsyncLocalStorage<RequestContext>();

const CORRELATION_ID_HEADER = 'x-correlation-id';

@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    const correlationId = randomUUID();

    res.setHeader(CORRELATION_ID_HEADER, correlationId);

    const context: RequestContext = { correlationId };

    requestStore.run(context, () => {
      next();
    });
  }
}
