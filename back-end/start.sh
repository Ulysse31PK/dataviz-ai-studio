#!/bin/sh
set -e

echo "Running database migrations..."
npx prisma migrate deploy

if [ "$SEED_ON_START" = "true" ]; then
  echo "Running database seed..."
  node dist/database/seed.js
fi

echo "Starting application..."
exec node dist/main.js
