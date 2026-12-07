const test = require('node:test');
const assert = require('node:assert/strict');
const basePruebas = require('../scripts/entorno-pruebas');

const entorno = {
  NODE_ENV: 'test',
  MONGODB_URI: 'mongodb://127.0.0.1:27018/abarrotes_pruebas?replicaSet=rs0&directConnection=true',
  API_URL: 'http://127.0.0.1:49152',
};

test('las pruebas aceptan la base aislada y un servidor local explícito', () => {
  for (const API_URL of ['http://127.0.0.1:49152', 'http://localhost:49152/', 'http://[::1]:49152']) {
    assert.equal(basePruebas({ ...entorno, API_URL }), new URL(API_URL).origin);
  }
});

test('las pruebas rechazan una base operativa o un entorno que no sea de pruebas', () => {
  for (const NODE_ENV of [undefined, 'production', 'development']) {
    assert.throws(() => basePruebas({ ...entorno, NODE_ENV }), /entorno de pruebas aislado/);
  }
  for (const MONGODB_URI of [undefined, '', 'mongodb://localhost/abarrotes_la_esquina', 'mongodb://localhost/', 'https://localhost/abarrotes_pruebas', 'mongodb://localhost/abarrotes_pruebas_otra']) {
    assert.throws(() => basePruebas({ ...entorno, MONGODB_URI }), /únicamente a la base abarrotes_pruebas/);
  }
});

test('las pruebas no eligen un servidor por defecto ni permiten direcciones externas', () => {
  for (const API_URL of [undefined, '', 'http://example.com:3000', 'http://localhost.example.com:3000', 'file:///tmp/api', 'http://localhost:3000/api', 'http://localhost:3000/?otro=1', 'http://usuario:clave@localhost:3000']) {
    assert.throws(() => basePruebas({ ...entorno, API_URL }), /explícitamente la dirección local/);
  }
});
