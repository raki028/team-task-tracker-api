#!/bin/sh
set -e

# Wait for database to be ready then run migrations
echo "Running prisma migrate deploy..."
if [ -n "$DATABASE_URL" ]; then
  npx prisma migrate deploy || true
fi

exec "$@"