import { requestStore } from '@common/middleware/correlation-id.middleware';
import { Injectable, LoggerService as NestLoggerService } from '@nestjs/common';
import * as winston from 'winston';

@Injectable()
export class AppLoggerService implements NestLoggerService {
  private readonly logger: winston.Logger;

  constructor() {
    const isProduction = process.env.NODE_ENV === 'production';

    this.logger = winston.createLogger({
      level: isProduction ? 'info' : 'debug',
      defaultMeta: { service: 'app' },
      format: isProduction
        ? winston.format.combine(winston.format.timestamp(), winston.format.json())
        : winston.format.combine(
            winston.format.timestamp({ format: 'HH:mm:ss' }),
            winston.format.colorize(),
            winston.format.printf(
              ({ timestamp, level, message, context, correlationId, ...meta }) => {
                const cid = correlationId ? `[${correlationId}] ` : '';
                const ctx = context ? `[${context}] ` : '';
                const extra = Object.keys(meta).length > 0 ? ` ${JSON.stringify(meta)}` : '';
                return `${timestamp} ${level} ${cid}${ctx}${message}${extra}`;
              },
            ),
          ),
      transports: [new winston.transports.Console()],
    });
  }

  private getCorrelationId(): string | undefined {
    return requestStore.getStore()?.correlationId;
  }

  log(message: string, context?: string) {
    this.logger.info(message, { context, correlationId: this.getCorrelationId() });
  }

  error(message: string, trace?: string, context?: string) {
    this.logger.error(message, { trace, context, correlationId: this.getCorrelationId() });
  }

  warn(message: string, context?: string) {
    this.logger.warn(message, { context, correlationId: this.getCorrelationId() });
  }

  debug(message: string, context?: string) {
    this.logger.debug(message, { context, correlationId: this.getCorrelationId() });
  }

  verbose(message: string, context?: string) {
    this.logger.verbose(message, { context, correlationId: this.getCorrelationId() });
  }
}
