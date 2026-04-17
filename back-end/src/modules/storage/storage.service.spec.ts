import { AppConfigService } from '@config/config.service';
import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { mockDeep } from 'jest-mock-extended';
import { StorageService } from './storage.service';

// ─── AWS SDK mocks ───────────────────────────────────────────────────────────

const mockSend = jest.fn();

jest.mock('@aws-sdk/client-s3', () => {
  return {
    S3Client: jest.fn().mockImplementation(() => ({ send: mockSend })),
    HeadBucketCommand: jest.fn().mockImplementation((input) => ({ input, _tag: 'HeadBucket' })),
    CreateBucketCommand: jest.fn().mockImplementation((input) => ({ input, _tag: 'CreateBucket' })),
    PutObjectCommand: jest.fn().mockImplementation((input) => ({ input, _tag: 'PutObject' })),
    DeleteObjectCommand: jest.fn().mockImplementation((input) => ({ input, _tag: 'DeleteObject' })),
    GetObjectCommand: jest.fn().mockImplementation((input) => ({ input, _tag: 'GetObject' })),
  };
});

jest.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: jest.fn().mockResolvedValue('https://minio.example.com/signed-url'),
}));

// ─── Helpers — valid magic-byte buffers ──────────────────────────────────────

function makeJpegBuffer(): Buffer {
  const buf = Buffer.alloc(16);
  buf[0] = 0xff;
  buf[1] = 0xd8;
  buf[2] = 0xff;
  return buf;
}

function makePngBuffer(): Buffer {
  const buf = Buffer.alloc(16);
  buf[0] = 0x89;
  buf[1] = 0x50; // P
  buf[2] = 0x4e; // N
  buf[3] = 0x47; // G
  buf[4] = 0x0d;
  buf[5] = 0x0a;
  buf[6] = 0x1a;
  buf[7] = 0x0a;
  return buf;
}

function makePdfBuffer(): Buffer {
  // %PDF
  return Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);
}

function makePlainTextBuffer(content = 'hello world'): Buffer {
  return Buffer.from(content, 'utf-8');
}

// ─── Config mock ─────────────────────────────────────────────────────────────

const mockMinioConfig = {
  minio: {
    endpoint: 'localhost',
    port: 9000,
    accessKey: 'minioadmin',
    secretKey: 'minioadmin',
    bucket: 'test-bucket',
    useSSL: false,
  },
};

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('StorageService', () => {
  let service: StorageService;

  beforeEach(async () => {
    mockSend.mockReset();
    // onModuleInit calls HeadBucketCommand — resolve it silently
    mockSend.mockResolvedValue({});

    const module: TestingModule = await Test.createTestingModule({
      providers: [StorageService, { provide: AppConfigService, useValue: mockMinioConfig }],
    }).compile();

    service = module.get<StorageService>(StorageService);
    // Trigger lifecycle hook so the service is fully initialised
    await service.onModuleInit();
  });

  describe('upload()', () => {
    it('should reject if content-type is not allowed', async () => {
      const buf = Buffer.from('some data');

      await expect(service.upload('file.exe', buf, 'application/octet-stream')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should reject if file size exceeds 10 MB', async () => {
      // 10 MB + 1 byte
      const oversizedBuf = Buffer.alloc(10 * 1024 * 1024 + 1);
      // Make first bytes look like JPEG so mime-type check passes
      oversizedBuf[0] = 0xff;
      oversizedBuf[1] = 0xd8;
      oversizedBuf[2] = 0xff;

      await expect(service.upload('large.jpg', oversizedBuf, 'image/jpeg')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should reject if magic bytes do not match the declared content-type', async () => {
      // Buffer filled with zeros — does not match JPEG magic bytes
      const fakeBuf = Buffer.alloc(16, 0x00);

      await expect(service.upload('fake.jpg', fakeBuf, 'image/jpeg')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should reject a JPEG buffer declared as PNG (cross-type mismatch)', async () => {
      const jpegBuf = makeJpegBuffer();

      await expect(service.upload('tricked.png', jpegBuf, 'image/png')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should upload successfully and return a UUID-prefixed key for JPEG', async () => {
      mockSend.mockResolvedValue({});
      const buf = makeJpegBuffer();

      const result = await service.upload('photo.jpg', buf, 'image/jpeg');

      // Key must be "<uuid>/photo.jpg"
      expect(result).toMatch(/^[0-9a-f-]{36}\/photo\.jpg$/);
      expect(mockSend).toHaveBeenCalledWith(expect.objectContaining({ _tag: 'PutObject' }));
    });

    it('should upload successfully and return a UUID-prefixed key for PNG', async () => {
      mockSend.mockResolvedValue({});
      const buf = makePngBuffer();

      const result = await service.upload('image.png', buf, 'image/png');

      expect(result).toMatch(/^[0-9a-f-]{36}\/image\.png$/);
    });

    it('should upload successfully for a valid PDF buffer', async () => {
      mockSend.mockResolvedValue({});
      const buf = makePdfBuffer();

      const result = await service.upload('doc.pdf', buf, 'application/pdf');

      expect(result).toMatch(/^[0-9a-f-]{36}\/doc\.pdf$/);
    });

    it('should upload successfully for a plain text buffer', async () => {
      mockSend.mockResolvedValue({});
      const buf = makePlainTextBuffer('name,value\nhello,world');

      const result = await service.upload('data.csv', buf, 'text/csv');

      expect(result).toMatch(/^[0-9a-f-]{36}\/data\.csv$/);
    });
  });

  describe('delete()', () => {
    it('should call DeleteObjectCommand with the correct key', async () => {
      mockSend.mockResolvedValue({});

      await service.delete('some/object/key.jpg');

      expect(mockSend).toHaveBeenCalledWith(expect.objectContaining({ _tag: 'DeleteObject' }));
    });

    it('should propagate S3 errors on delete failure', async () => {
      mockSend.mockRejectedValue(new Error('S3 error'));

      await expect(service.delete('missing-key.jpg')).rejects.toThrow('S3 error');
    });
  });

  describe('getSignedUrl()', () => {
    it('should call getSignedUrl with GetObjectCommand and return the URL', async () => {
      const { getSignedUrl: mockedGetSignedUrl } = jest.requireMock(
        '@aws-sdk/s3-request-presigner',
      );

      const url = await service.getSignedUrl('uploads/photo.jpg');

      expect(url).toBe('https://minio.example.com/signed-url');
      expect(mockedGetSignedUrl).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ _tag: 'GetObject' }),
        expect.objectContaining({ expiresIn: 900 }),
      );
    });

    it('should pass a custom expiry to getSignedUrl', async () => {
      const { getSignedUrl: mockedGetSignedUrl } = jest.requireMock(
        '@aws-sdk/s3-request-presigner',
      );

      await service.getSignedUrl('uploads/doc.pdf', 3600);

      expect(mockedGetSignedUrl).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ _tag: 'GetObject' }),
        expect.objectContaining({ expiresIn: 3600 }),
      );
    });
  });
});
