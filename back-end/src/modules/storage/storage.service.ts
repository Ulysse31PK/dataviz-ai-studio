import { randomUUID } from 'node:crypto';
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { AppConfigService } from '@config/config.service';
import { BadRequestException, Injectable, Logger, OnModuleInit } from '@nestjs/common';

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'application/pdf',
  'text/plain',
  'text/csv',
]);

// Magic bytes validators — verifies actual file content regardless of Content-Type header
const MAGIC_BYTES_VALIDATORS = new Map<string, (buf: Buffer) => boolean>([
  ['image/jpeg', (buf) => buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff],
  [
    'image/png',
    (buf) =>
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a,
  ],
  ['image/gif', (buf) => buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38],
  [
    'image/webp',
    (buf) =>
      buf.length >= 12 &&
      buf[0] === 0x52 &&
      buf[1] === 0x49 &&
      buf[2] === 0x46 &&
      buf[3] === 0x46 &&
      buf[8] === 0x57 &&
      buf[9] === 0x45 &&
      buf[10] === 0x42 &&
      buf[11] === 0x50,
  ],
  [
    'application/pdf',
    (buf) => buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46,
  ],
  // Text formats have no magic bytes — validate absence of null bytes (binary indicator)
  ['text/plain', (buf) => !buf.includes(0x00)],
  ['text/csv', (buf) => !buf.includes(0x00)],
]);

@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  private s3Client: S3Client;
  private bucket: string;

  constructor(private readonly config: AppConfigService) {
    const minioConfig = this.config.minio;
    const protocol = minioConfig.useSSL ? 'https' : 'http';

    this.bucket = minioConfig.bucket;
    this.s3Client = new S3Client({
      endpoint: `${protocol}://${minioConfig.endpoint}:${minioConfig.port}`,
      region: 'us-east-1',
      credentials: {
        accessKeyId: minioConfig.accessKey,
        secretAccessKey: minioConfig.secretKey,
      },
      forcePathStyle: true,
    });
  }

  async onModuleInit() {
    try {
      await this.s3Client.send(new HeadBucketCommand({ Bucket: this.bucket }));
      this.logger.log(`Bucket "${this.bucket}" already exists`);
    } catch (error: unknown) {
      const name = error instanceof Error ? error.name : '';
      if (name === 'NotFound' || name === 'NoSuchBucket') {
        try {
          await this.s3Client.send(new CreateBucketCommand({ Bucket: this.bucket }));
          this.logger.log(`Bucket "${this.bucket}" created`);
        } catch (createError) {
          this.logger.warn(`Could not create bucket "${this.bucket}": ${createError}`);
        }
      } else {
        this.logger.warn(
          `Could not reach MinIO (check MINIO_ENDPOINT/MINIO_PORT target the S3 API port, not the console): ${error}`,
        );
      }
    }
  }

  async upload(key: string, body: Buffer, contentType: string): Promise<string> {
    if (!ALLOWED_MIME_TYPES.has(contentType)) {
      throw new BadRequestException(`File type "${contentType}" is not allowed`);
    }

    if (body.length > MAX_FILE_SIZE_BYTES) {
      throw new BadRequestException(
        `File size exceeds the ${MAX_FILE_SIZE_BYTES / 1024 / 1024} MB limit`,
      );
    }

    const validator = MAGIC_BYTES_VALIDATORS.get(contentType);
    if (!validator || !validator(body)) {
      throw new BadRequestException('File content does not match the declared content type');
    }

    // Prefix with UUID to prevent key collisions and overwrite attacks
    const safeKey = `${randomUUID()}/${key}`;

    await this.s3Client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: safeKey,
        Body: body,
        ContentType: contentType,
      }),
    );

    this.logger.log(`File uploaded: ${safeKey}`);
    return safeKey;
  }

  async getObject(key: string) {
    const response = await this.s3Client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );
    return response;
  }

  async delete(key: string): Promise<void> {
    await this.s3Client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );
    this.logger.log(`File deleted: ${key}`);
  }

  /**
   * Génère une pre-signed URL avec expiration (défaut : 15 min).
   * L'URL est temporaire — n'expose pas de données permanentes publiques.
   * Note : vérifier l'ownership côté appelant avant de générer l'URL.
   */
  async getSignedUrl(key: string, expiresInSeconds = 900): Promise<string> {
    const command = new GetObjectCommand({ Bucket: this.bucket, Key: key });
    return getSignedUrl(this.s3Client, command, { expiresIn: expiresInSeconds });
  }
}
