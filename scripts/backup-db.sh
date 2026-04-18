#!/bin/bash
# Daily PostgreSQL backup script → uploads to MinIO (bucket: backups)
# Retention: 30 days
# Usage: ./scripts/backup-db.sh
# Schedule: cron 0 2 * * * /path/to/backup-db.sh

set -euo pipefail

TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="backup_${TIMESTAMP}.sql.gz"
BUCKET="backups"
RETENTION_DAYS=30

echo "📦 Starting PostgreSQL backup at ${TIMESTAMP}..."

# Dump and compress
PGPASSWORD="${POSTGRES_PASSWORD:-postgres}" pg_dump \
  -h "${POSTGRES_HOST:-localhost}" \
  -p "${POSTGRES_PORT:-5432}" \
  -U "${POSTGRES_USER:-postgres}" \
  -d "${POSTGRES_DB:-app}" \
  --no-owner \
  --no-acl \
  | gzip > "/tmp/${BACKUP_FILE}"

echo "✅ Dump created: /tmp/${BACKUP_FILE} ($(du -h /tmp/${BACKUP_FILE} | cut -f1))"

# Upload to MinIO via mc (MinIO Client)
mc alias set myminio \
  "${MINIO_ENDPOINT:-http://localhost:9000}" \
  "${MINIO_ACCESS_KEY:-minioadmin}" \
  "${MINIO_SECRET_KEY:-minioadmin}" \
  --api S3v4 \
  > /dev/null 2>&1

mc cp "/tmp/${BACKUP_FILE}" "myminio/${BUCKET}/${BACKUP_FILE}"
echo "☁️  Uploaded to MinIO: ${BUCKET}/${BACKUP_FILE}"

# Cleanup local temp file
rm -f "/tmp/${BACKUP_FILE}"

# Remove backups older than RETENTION_DAYS
echo "🗑️  Removing backups older than ${RETENTION_DAYS} days..."
mc find "myminio/${BUCKET}" --older-than "${RETENTION_DAYS}d" --name "backup_*.sql.gz" | while read -r file; do
  mc rm "$file"
  echo "  Deleted: $file"
done

echo "✅ Backup complete at $(date)"
