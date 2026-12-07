const { spawn } = require('node:child_process');
const path = require('node:path');
const mongoose = require('mongoose');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'clave-exclusiva-para-pruebas-locales-de-la-tienda';

const uri = process.env.MONGODB_TEST_URI
  || 'mongodb://127.0.0.1:27018/abarrotes_pruebas?replicaSet=rs0&directConnection=true';
const direccion = new URL(uri);
if (!['mongodb:', 'mongodb+srv:'].includes(direccion.protocol)
  || decodeURIComponent(direccion.pathname) !== '/abarrotes_pruebas') {
  throw new Error('MONGODB_TEST_URI debe apuntar únicamente a la base abarrotes_pruebas');
}
process.env.MONGODB_URI = uri;

const app = require('../src/app');
const { sembrar } = require('../src/seed');
const modelos = require('../src/models');
let servidor;
let conectado = false;

async function ejecutar(archivo, base) {
  await new Promise((resolve, reject) => {
    const proceso = spawn(process.execPath, [path.join(__dirname, archivo)], {
      cwd: path.resolve(__dirname, '..'),
      env: { ...process.env, API_URL: base },
      stdio: 'inherit',
      timeout: 120000,
    });
    proceso.on('error', reject);
    proceso.on('exit', (codigo, senal) => {
      if (codigo === 0) resolve();
      else reject(new Error(`${archivo} terminó con ${senal || codigo}`));
    });
  });
}

async function main() {
  await mongoose.connect(uri, { autoIndex: false, serverSelectionTimeoutMS: 10000 });
  if (mongoose.connection.name !== 'abarrotes_pruebas') {
    throw new Error('La conexión no corresponde a la base de pruebas');
  }
  conectado = true;
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(modelos).map((modelo) => modelo.createCollection()));
  await Promise.all(Object.values(modelos).map((modelo) => modelo.createIndexes()));
  await sembrar();
  if (await sembrar()) throw new Error('La semilla no debe reemplazar datos existentes');

  servidor = await new Promise((resolve, reject) => {
    const instancia = app.listen(0, '127.0.0.1', () => resolve(instancia));
    instancia.once('error', reject);
  });
  const base = `http://127.0.0.1:${servidor.address().port}`;
  if (process.argv.includes('--navegador')) {
    await ejecutar('../../scripts/prueba-navegador.cjs', base);
  } else {
    await ejecutar('prueba-api.js', base);
    await ejecutar('prueba-concurrencia.js', base);
  }
}

main().catch((err) => {
  console.error('No se completaron las pruebas:', err.message);
  process.exitCode = 1;
}).finally(async () => {
  if (servidor) {
    servidor.closeAllConnections();
    await new Promise((resolve) => servidor.close(resolve));
  }
  if (conectado && mongoose.connection.name === 'abarrotes_pruebas') {
    await mongoose.connection.dropDatabase().catch((err) => {
      console.error('No se pudo limpiar la base de pruebas:', err.message);
      process.exitCode = 1;
    });
  }
  await mongoose.disconnect();
});
