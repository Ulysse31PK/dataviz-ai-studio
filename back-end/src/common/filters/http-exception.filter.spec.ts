import { requestStore } from '@common/middleware/correlation-id.middleware';
import { AppConfigService } from '@config/config.service';
import { ArgumentsHost, HttpException, HttpStatus } from '@nestjs/common';
import { GlobalExceptionFilter } from './http-exception.filter';

const createMockHost = (responseMock: { status: jest.Mock; json: jest.Mock }): ArgumentsHost =>
  ({
    switchToHttp: jest.fn().mockReturnValue({
      getResponse: jest.fn().mockReturnValue(responseMock),
    }),
  }) as unknown as ArgumentsHost;

const createResponseMock = () => {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  return { status, json };
};

describe('GlobalExceptionFilter', () => {
  let filter: GlobalExceptionFilter;
  let configService: jest.Mocked<Pick<AppConfigService, 'isProduction'>>;

  beforeEach(() => {
    jest.spyOn(requestStore, 'getStore').mockReturnValue(undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const createFilter = (isProduction: boolean) => {
    configService = { isProduction } as jest.Mocked<Pick<AppConfigService, 'isProduction'>>;
    return new GlobalExceptionFilter(configService as AppConfigService);
  };

  describe('HttpException handling', () => {
    it('should return correct HTTP status for HttpException', () => {
      filter = createFilter(false);
      const responseMock = createResponseMock();
      const host = createMockHost(responseMock);
      const exception = new HttpException('Not Found', HttpStatus.NOT_FOUND);

      filter.catch(exception, host);

      expect(responseMock.status).toHaveBeenCalledWith(404);
    });

    it('should return { success: false, error: { code, message } } envelope', () => {
      filter = createFilter(false);
      const responseMock = createResponseMock();
      const host = createMockHost(responseMock);
      const exception = new HttpException('Unauthorized', HttpStatus.UNAUTHORIZED);

      filter.catch(exception, host);

      const payload = responseMock.status.mock.results[0].value.json.mock.calls[0][0];
      expect(payload.success).toBe(false);
      expect(payload.error).toBeDefined();
      expect(payload.error.code).toBe('UNAUTHORIZED');
      expect(payload.error.message).toBe('Unauthorized');
    });

    it('should map status 400 to BAD_REQUEST code', () => {
      filter = createFilter(false);
      const responseMock = createResponseMock();
      const host = createMockHost(responseMock);
      const exception = new HttpException('Bad request', HttpStatus.BAD_REQUEST);

      filter.catch(exception, host);

      const payload = responseMock.status.mock.results[0].value.json.mock.calls[0][0];
      expect(payload.error.code).toBe('BAD_REQUEST');
    });

    it('should map status 403 to FORBIDDEN code', () => {
      filter = createFilter(false);
      const responseMock = createResponseMock();
      const host = createMockHost(responseMock);
      const exception = new HttpException('Forbidden', HttpStatus.FORBIDDEN);

      filter.catch(exception, host);

      const payload = responseMock.status.mock.results[0].value.json.mock.calls[0][0];
      expect(payload.error.code).toBe('FORBIDDEN');
    });

    it('should map status 409 to CONFLICT code', () => {
      filter = createFilter(false);
      const responseMock = createResponseMock();
      const host = createMockHost(responseMock);
      const exception = new HttpException('Conflict', HttpStatus.CONFLICT);

      filter.catch(exception, host);

      const payload = responseMock.status.mock.results[0].value.json.mock.calls[0][0];
      expect(payload.error.code).toBe('CONFLICT');
    });

    it('should include correlationId when present in store', () => {
      filter = createFilter(false);
      const correlationId = 'test-correlation-id';
      jest.spyOn(requestStore, 'getStore').mockReturnValue({ correlationId });

      const responseMock = createResponseMock();
      const host = createMockHost(responseMock);
      const exception = new HttpException('Not Found', HttpStatus.NOT_FOUND);

      filter.catch(exception, host);

      const payload = responseMock.status.mock.results[0].value.json.mock.calls[0][0];
      expect(payload.error.correlationId).toBe(correlationId);
    });

    it('should not include correlationId when store returns undefined', () => {
      filter = createFilter(false);
      jest.spyOn(requestStore, 'getStore').mockReturnValue(undefined);

      const responseMock = createResponseMock();
      const host = createMockHost(responseMock);
      const exception = new HttpException('Error', HttpStatus.BAD_REQUEST);

      filter.catch(exception, host);

      const payload = responseMock.status.mock.results[0].value.json.mock.calls[0][0];
      expect(payload.error.correlationId).toBeUndefined();
    });

    it('should include error details in development mode', () => {
      filter = createFilter(false);
      const responseMock = createResponseMock();
      const host = createMockHost(responseMock);
      const exception = new HttpException(
        { message: 'Validation failed', error: 'Bad Request', details: [{ field: 'email' }] },
        HttpStatus.BAD_REQUEST,
      );

      filter.catch(exception, host);

      const payload = responseMock.status.mock.results[0].value.json.mock.calls[0][0];
      expect(payload.error.details).toBeDefined();
    });

    it('should mask Zod details in production mode', () => {
      filter = createFilter(true);
      const responseMock = createResponseMock();
      const host = createMockHost(responseMock);
      const exception = new HttpException(
        { message: 'Validation failed', error: 'Bad Request', details: [{ field: 'email' }] },
        HttpStatus.BAD_REQUEST,
      );

      filter.catch(exception, host);

      const payload = responseMock.status.mock.results[0].value.json.mock.calls[0][0];
      expect(payload.error.details).toBeUndefined();
    });
  });

  describe('Non-HTTP exception handling', () => {
    it('should return 500 for non-HttpException errors', () => {
      filter = createFilter(false);
      const responseMock = createResponseMock();
      const host = createMockHost(responseMock);
      const error = new Error('Something went wrong');

      filter.catch(error, host);

      expect(responseMock.status).toHaveBeenCalledWith(500);
    });

    it('should expose raw error message in development mode', () => {
      filter = createFilter(false);
      const responseMock = createResponseMock();
      const host = createMockHost(responseMock);
      const error = new Error('Raw internal error details');

      filter.catch(error, host);

      const payload = responseMock.status.mock.results[0].value.json.mock.calls[0][0];
      expect(payload.error.message).toBe('Raw internal error details');
    });

    it('should mask raw error message in production mode', () => {
      filter = createFilter(true);
      const responseMock = createResponseMock();
      const host = createMockHost(responseMock);
      const error = new Error('Sensitive internal error');

      filter.catch(error, host);

      const payload = responseMock.status.mock.results[0].value.json.mock.calls[0][0];
      expect(payload.error.message).toBe('Internal server error');
    });

    it('should return INTERNAL_ERROR code for 500 errors', () => {
      filter = createFilter(false);
      const responseMock = createResponseMock();
      const host = createMockHost(responseMock);
      const error = new Error('Some error');

      filter.catch(error, host);

      const payload = responseMock.status.mock.results[0].value.json.mock.calls[0][0];
      expect(payload.error.code).toBe('INTERNAL_ERROR');
    });

    it('should set success to false for errors', () => {
      filter = createFilter(false);
      const responseMock = createResponseMock();
      const host = createMockHost(responseMock);

      filter.catch(new Error('test'), host);

      const payload = responseMock.status.mock.results[0].value.json.mock.calls[0][0];
      expect(payload.success).toBe(false);
    });
  });
});
