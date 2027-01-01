#!/bin/sh
# Se ejecuta en el QNAP. Actualiza solo backend y frontend de Trivia a la versión publicada.
# Uso: sh actualizar.sh ver | aplicar [stable|<commit de 40 caracteres>]
set -eu
umask 077
export PATH="/share/CACHEDEV2_DATA/.qpkg/container-station/bin:$PATH"
cd "$(dirname "$0")"
here=$PWD
[ ! -d "$here/docker" ] || export DOCKER_CONFIG="$here/docker"
base=ghcr.io/devopsel-tech/devsel-trivia
mode=${1:-ver}
tag=${2:-stable}
die() { echo "Trivia: $*" >&2; exit 1; }
case $mode in ver|aplicar) ;; *) die "Usa ver o aplicar";; esac
sha() { [ "${#1}" = 40 ] && printf '%s\n' "$1" | grep -Eq '^[0-9a-f]{40}$'; }
[ "$tag" = stable ] || sha "$tag" || die "Revisión inválida"
[ ! -f PAUSA ] || [ "$mode" = ver ] || die "Actualización pausada (revisa y borra PAUSA)"

marker="$base-release:$tag"
docker pull -q "$marker" >/dev/null
new=$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$marker")
sha "$new" || die "Revisión publicada no válida"

# Dónde está de verdad la composición: lo dicen las etiquetas del contenedor en marcha.
label() { docker inspect -f "{{index .Config.Labels \"$1\"}}" trivia-backend-1; }
[ "$(label com.docker.compose.project)" = trivia ] || die "Contenedor inesperado"
dir=$(label com.docker.compose.project.working_dir)
files=$(label com.docker.compose.project.config_files)
old=$(docker inspect -f '{{.Config.Image}}' trivia-backend-1)
old=${old##*:}
printf 'En marcha %s\nPublicada %s\nComposición %s\n' "$old" "$new" "$files"
[ "$mode" != ver ] || exit 0
[ "$old" != "$new" ] || { echo "Sin cambios"; exit 0; }

mkdir .actualizando || die "Hay otra ejecución o un bloqueo pendiente"
trap 'rmdir "$here/.actualizando"' EXIT
trap 'exit 1' HUP INT TERM

dc() (
  cd "$dir"
  COMPOSE_FILE=$(printf '%s' "$files" | tr , :)
  export COMPOSE_FILE
  docker compose -p trivia "$@"
)
# La composición debe tomar la versión de APP_VERSION; si no, no se toca nada.
for name in backend frontend; do
  APP_VERSION=$new dc config --images "$name" | grep -Fxq "$base-$name:$new" ||
    die "La composición no usa APP_VERSION para $name"
done
docker exec trivia-postgres-1 sh -c 'pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB"' >/dev/null || die "PostgreSQL no responde"
for name in backend frontend; do docker pull -q "$base-$name:$new" >/dev/null; done

mkdir -p backups
dump="backups/$(date +%Y%m%d-%H%M%S)-$new.dump"
docker exec trivia-postgres-1 sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' >"$dump.tmp"
docker exec -i trivia-postgres-1 pg_restore --list <"$dump.tmp" >/dev/null
mv "$dump.tmp" "$dump"

# Si algo falla desde aquí, queda PAUSA y no se reintenta solo.
printf '%s %s %s\n' "$new" "$old" "$dump" >PAUSA
APP_VERSION=$new dc up -d --no-deps --no-build --pull never backend frontend
ok=
i=0
while [ "$i" -lt 60 ]; do
  if docker exec trivia-backend-1 node -e "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>/dev/null &&
     [ "$(docker inspect -f '{{.State.Running}}' trivia-frontend-1)" = true ]; then ok=1; break; fi
  i=$((i+1))
  sleep 3
done
[ -n "$ok" ] || die "La versión $new no responde. Anterior: $old. Copia: $dump"
# Guardar la versión para que un "compose up" manual no vuelva a la anterior.
env="$dir/.env"
if [ -f "$env" ] && grep -q '^APP_VERSION=' "$env"; then
  sed -i "s/^APP_VERSION=.*/APP_VERSION=$new/" "$env"
else
  printf '\nAPP_VERSION=%s\n' "$new" >>"$env"
fi
mv PAUSA ultima-actualizacion
echo "Actualizado $new"
