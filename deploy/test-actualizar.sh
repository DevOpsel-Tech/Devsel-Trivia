#!/usr/bin/env bash
# Simulación de actualizar.sh sin Docker, red ni acceso al NAS.
set -eu
root=$(mktemp -d)
export root
mkdir "$root/app" "$root/s"
cp "$(dirname "$0")/actualizar.sh" "$root/s/"
old=$(printf '%040d' 1)
new=$(printf '%040d' 2)
export new
docker() {
  case "$*" in
    "pull "*) return 0 ;;
    "image inspect "*) echo "$new" ;;
    *'compose.project.working_dir'*) echo "$root/app" ;;
    *'compose.project.config_files'*) echo "$root/app/compose.yml" ;;
    *'compose.project"'*) echo trivia ;;
    *Config.Image*) echo "ghcr.io/devopsel-tech/devsel-trivia-backend:$(cat "$root/running")" ;;
    *"config --images "*) [ ! -f "$root/fixed" ] && echo "ghcr.io/devopsel-tech/devsel-trivia-${*: -1}:$APP_VERSION" ;;
    *pg_isready*) return 0 ;;
    *pg_dump*) echo dump ;;
    *pg_restore*) grep -q dump ;;
    *"up -d --no-deps --no-build --pull never backend frontend") echo "$APP_VERSION" >"$root/running" ;;
    "exec trivia-backend-1 node "*) [ ! -f "$root/sick" ] ;;
    *State.Running*) echo true ;;
    *) echo "Operación inesperada $*" >&2; return 2 ;;
  esac
}
sleep() { :; }
export -f docker sleep
run() { bash "$root/s/actualizar.sh" aplicar >/dev/null 2>&1; }
echo "APP_VERSION=$old" >"$root/app/.env"
echo "$old" >"$root/running"
touch "$root/fixed"
if run; then exit 1; fi
test "$(cat "$root/running")" = "$old"
rm "$root/fixed"
run
test "$(cat "$root/running")" = "$new"
grep -qx "APP_VERSION=$new" "$root/app/.env"
test -n "$(ls "$root/s/backups")"
echo "$old" >"$root/running"
touch "$root/sick"
if run; then exit 1; fi
test -f "$root/s/PAUSA"
if run; then exit 1; fi
echo "OK: composición fija, actualización con copia y pausa tras fallo."
