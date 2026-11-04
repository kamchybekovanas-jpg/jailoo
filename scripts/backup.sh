#!/usr/bin/env bash
# Nightly off-platform backup (§16): pg_dump in custom format → S3-compatible bucket, 30-day retention.
# Requires: pg_dump, aws CLI (works with R2: --endpoint-url), env DATABASE_URL, BACKUP_BUCKET, S3_ENDPOINT.
set -euo pipefail
STAMP=$(date -u +%Y-%m-%dT%H%M%SZ)
FILE="/tmp/jailoo-${STAMP}.dump"
pg_dump --format=custom --no-owner --dbname="$DATABASE_URL" --file="$FILE"
aws s3 cp "$FILE" "s3://${BACKUP_BUCKET}/postgres/jailoo-${STAMP}.dump" --endpoint-url "$S3_ENDPOINT"
rm -f "$FILE"
# Retention: delete dumps older than 30 days
CUTOFF=$(date -u -d '30 days ago' +%Y-%m-%d)
aws s3 ls "s3://${BACKUP_BUCKET}/postgres/" --endpoint-url "$S3_ENDPOINT" | while read -r day _ _ name; do
  if [[ "$day" < "$CUTOFF" ]]; then aws s3 rm "s3://${BACKUP_BUCKET}/postgres/${name}" --endpoint-url "$S3_ENDPOINT"; fi
done
echo "backup ok: jailoo-${STAMP}.dump"
