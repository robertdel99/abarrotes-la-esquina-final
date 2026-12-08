#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
if [[ ${1:-} != --local ]]; then
  exec docker compose up -d --wait
fi

binario="$PWD/.local/mongodb/bin/mongod"
if [[ ! -x "$binario" ]]; then
  binario=$(command -v mongod) || { echo 'Instala MongoDB Community o utiliza Docker Compose.' >&2; exit 1; }
fi
if [[ ! -d backend/node_modules/mongoose ]]; then
  echo 'Primero ejecuta npm run preparar.' >&2
  exit 1
fi

datos="$PWD/.local/datos-mongo"
mkdir -p "$datos"
pid=$(cat "$datos/mongod.lock" 2>/dev/null || true)
if [[ ! "$pid" =~ ^[0-9]+$ ]] || ! ps -p "$pid" -o args= | grep -Fq -- "--dbpath $datos"; then
  "$binario" --fork --dbpath "$datos" --bind_ip 127.0.0.1 --port 27018 \
    --replSet rs0 --logappend --logpath "$datos/mongo.log"
fi

node <<'NODE'
const { MongoClient } = require('./backend/node_modules/mongoose').mongo;
const { setTimeout: esperar } = require('node:timers/promises');
const cliente = new MongoClient('mongodb://127.0.0.1:27018/?directConnection=true', {
  serverSelectionTimeoutMS: 5000
});
async function prepararReplica() {
  await cliente.connect();
  const admin = cliente.db('admin');
  const estado = await admin.command({ hello: 1 });
  if (!estado.setName) {
    try {
      await admin.command({ replSetInitiate: { _id: 'rs0', members: [{ _id: 0, host: '127.0.0.1:27018' }] } });
    } catch (error) {
      if (error.codeName !== 'AlreadyInitialized') throw error;
    }
  }
  for (let i = 0; i < 60; i++) {
    if ((await admin.command({ hello: 1 })).isWritablePrimary) return;
    await esperar(500);
  }
  throw new Error('MongoDB no eligió un primario a tiempo.');
}
prepararReplica().then(() => console.log('MongoDB local listo en el puerto 27018.'))
  .catch((error) => { console.error(error.message); process.exitCode = 1; })
  .finally(() => cliente.close());
NODE
