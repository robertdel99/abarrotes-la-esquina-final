const test = require('node:test');
const assert = require('node:assert/strict');
const { MovimientoInventario } = require('../src/models');
const { listarMovimientos, registrarMovimiento } = require('../src/controllers/inventario.controller');

async function ejecutar(controlador, req) {
  let resultado;
  let error;
  await controlador(req, { json: (datos) => { resultado = datos; } }, (err) => { error = err; });
  if (error) throw error;
  return resultado;
}

test('el historial pagina todos los movimientos filtrados y ajusta la última página', async (t) => {
  const filas = [{ motivo: 'Entrega antigua' }];
  let desplazamiento;
  const consulta = {
    sort(orden) { assert.deepEqual(orden, { fecha: -1, _id: -1 }); return this; },
    limit(limite) { assert.equal(limite, 25); return this; },
    populate() { return this; },
    async skip(inicio) { desplazamiento = inicio; return filas; },
  };
  t.mock.method(MovimientoInventario, 'find', (filtro) => {
    assert.deepEqual(filtro, { tipo: 'entrada' });
    return consulta;
  });
  t.mock.method(MovimientoInventario, 'countDocuments', async (filtro) => {
    assert.deepEqual(filtro, { tipo: 'entrada' });
    return 201;
  });
  const resultado = await ejecutar(listarMovimientos, { query: { tipo: 'entrada', limite: '25', pagina: '10' } });
  assert.equal(desplazamiento, 200);
  assert.deepEqual(resultado, { movimientos: filas, total: 201, pagina: 9, paginas: 9 });
});

test('la API rechaza salidas y mermas sin motivo antes de cambiar el inventario', async () => {
  for (const tipo of ['salida', 'merma']) {
    for (const motivo of [undefined, '   ']) {
      await assert.rejects(ejecutar(registrarMovimiento, { body: { producto: 'producto', tipo, cantidad: 1, motivo } }),
        { status: 400, message: /motivo es obligatorio/ });
    }
  }
});
