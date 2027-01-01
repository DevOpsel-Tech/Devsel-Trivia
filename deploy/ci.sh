#!/usr/bin/env bash
# Arranca las imágenes recién construidas contra un PostgreSQL desechable.
# Uso: bash deploy/ci.sh <imagen-backend> <imagen-frontend>
set -euo pipefail
back=$1
front=$2
cleanup() { docker rm -f ci-db ci-back ci-front >/dev/null 2>&1 || true; docker network rm ci-trivia >/dev/null 2>&1 || true; }
trap cleanup EXIT
cleanup
docker network create ci-trivia >/dev/null
docker run -d --name ci-db --network ci-trivia -e POSTGRES_USER=ci -e POSTGRES_PASSWORD=ci -e POSTGRES_DB=ci postgres:16 >/dev/null
for i in $(seq 60); do docker exec ci-db pg_isready -h 127.0.0.1 -U ci -d ci >/dev/null 2>&1 && break; sleep 2; done
docker run -d --name ci-back --network ci-trivia \
  -e DATABASE_URL=postgresql://ci:ci@ci-db:5432/ci \
  -e JWT_SECRET=ci-only-not-a-production-secret-1234567890 \
  -e FRONTEND_ORIGIN=http://localhost \
  "$back" sh -c "npm run db:migrate:deploy && exec node dist/server.js" >/dev/null
docker run -d --name ci-front "$front" >/dev/null
for i in $(seq 60); do
  if docker exec ci-back node -e "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>/dev/null &&
     docker exec ci-front wget -q -O /dev/null http://127.0.0.1/; then
    echo "OK: migraciones aplicadas, API y web responden."
    exit 0
  fi
  sleep 2
done
docker logs --tail 60 ci-back
docker logs --tail 20 ci-front
exit 1
