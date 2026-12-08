#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
if [[ ${1:-} != --local ]]; then
  exec docker compose down
fi
datos="$PWD/.local/datos-mongo"
pid=$(cat "$datos/mongod.lock" 2>/dev/null || true)
if [[ "$pid" =~ ^[0-9]+$ ]] && ps -p "$pid" -o args= | grep -Fq -- "--dbpath $datos"; then
  kill -TERM "$pid"
  for ((i = 0; i < 60; i++)); do
    if ! kill -0 "$pid" 2>/dev/null; then exit 0; fi
    sleep 0.5
  done
  echo 'MongoDB aún está cerrando. Consulta .local/datos-mongo/mongo.log.' >&2
  exit 1
fi
