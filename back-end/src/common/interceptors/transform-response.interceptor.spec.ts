import { CallHandler, ExecutionContext } from '@nestjs/common';
import { of } from 'rxjs';
import { TransformResponseInterceptor } from './transform-response.interceptor';

const createMockCallHandler = (data: unknown): CallHandler => ({
  handle: jest.fn().mockReturnValue(of(data)),
});

const mockContext = {} as ExecutionContext;

describe('TransformResponseInterceptor', () => {
  let interceptor: TransformResponseInterceptor<unknown>;

  beforeEach(() => {
    interceptor = new TransformResponseInterceptor();
  });

  describe('intercept()', () => {
    it('should wrap plain data in { success: true, data }', (done) => {
      const data = { id: 1, name: 'Test' };
      const handler = createMockCallHandler(data);

      interceptor.intercept(mockContext, handler).subscribe((result) => {
        expect(result).toEqual({ success: true, data });
        done();
      });
    });

    it('should wrap a string response in { success: true, data }', (done) => {
      const data = 'hello world';
      const handler = createMockCallHandler(data);

      interceptor.intercept(mockContext, handler).subscribe((result) => {
        expect(result).toEqual({ success: true, data });
        done();
      });
    });

    it('should wrap null response in { success: true, data: null }', (done) => {
      const handler = createMockCallHandler(null);

      interceptor.intercept(mockContext, handler).subscribe((result) => {
        expect(result).toEqual({ success: true, data: null });
        done();
      });
    });

    it('should wrap an array response in { success: true, data }', (done) => {
      const data = [1, 2, 3];
      const handler = createMockCallHandler(data);

      interceptor.intercept(mockContext, handler).subscribe((result) => {
        expect(result).toEqual({ success: true, data });
        done();
      });
    });

    it('should extract data and meta when response already has { data, meta } shape', (done) => {
      const innerData = [{ id: 1 }];
      const meta = { total: 10, page: 1 };
      const paginated = { data: innerData, meta };
      const handler = createMockCallHandler(paginated);

      interceptor.intercept(mockContext, handler).subscribe((result) => {
        expect(result).toEqual({ success: true, data: innerData, meta });
        done();
      });
    });

    it('should NOT unwrap when only data key is present (no meta)', (done) => {
      // An object with a `data` key but NO `meta` key should not be unwrapped
      const plainWithDataKey = { data: [1, 2], other: 'value' };
      const handler = createMockCallHandler(plainWithDataKey);

      interceptor.intercept(mockContext, handler).subscribe((result) => {
        // The check requires BOTH `data` AND `meta` to be present
        expect(result).toEqual({ success: true, data: plainWithDataKey });
        done();
      });
    });

    it('should set success to true on all responses', (done) => {
      const handler = createMockCallHandler({ foo: 'bar' });

      interceptor.intercept(mockContext, handler).subscribe((result) => {
        expect(result.success).toBe(true);
        done();
      });
    });
  });
});
