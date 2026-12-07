const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { parsearFecha, finDeDia, fechaCalendario, rangoFechas } = require('../src/utils/fechas');
const { Venta } = require('../src/models');
const { resumenVentas, productosMasVendidos } = require('../src/controllers/reportes.controller');

const invocar = (controlador, query) => new Promise((resolve, reject) => {
  controlador({ query }, { json: resolve }, reject);
});

test('un día de la tienda conserva sus límites aunque cambie la zona del servidor', () => {
  const modulo = require.resolve('../src/utils/fechas');
  const codigo = `const f = require(${JSON.stringify(modulo)}); console.log(JSON.stringify([
    f.parsearFecha('2026-12-07').toISOString(), f.finDeDia('2026-12-07').toISOString()
  ]));`;
  for (const TZ of ['UTC', 'Asia/Tokyo', 'America/Los_Angeles']) {
    const salida = execFileSync(process.execPath, ['-e', codigo], {
      env: { ...process.env, TZ, ZONA_HORARIA: 'America/Mexico_City' },
      encoding: 'utf8',
    });
    assert.deepEqual(JSON.parse(salida), ['2026-12-07T06:00:00.000Z', '2026-12-08T05:59:59.999Z']);
  }
});

test('rechaza fechas inexistentes, ambiguas y valores repetidos', () => {
  for (const valor of ['2026-02-30', '2026-02-29', '2026-13-01', '2026-00-01', '12/07/2026',
    '2026-12-07T10:30:00', '2026-12-07T24:00:00Z', '2026-02-30T10:00:00Z', ['2026-12-07'], null]) {
    assert.throws(() => parsearFecha(valor), (error) => error.status === 400);
  }
  assert.equal(parsearFecha('2024-02-29T10:00:00-06:00').toISOString(), '2024-02-29T16:00:00.000Z');
  assert.equal(finDeDia('2026-12-07T10:00:00Z').toISOString(), '2026-12-07T10:00:00.000Z');
});

test('el límite final contempla cambios de horario de la zona configurada', () => {
  const modulo = require.resolve('../src/utils/fechas');
  const codigo = `const f = require(${JSON.stringify(modulo)}); console.log(JSON.stringify([
    f.parsearFecha('2026-03-08').toISOString(), f.finDeDia('2026-03-08').toISOString()
  ]));`;
  const salida = execFileSync(process.execPath, ['-e', codigo], {
    env: { ...process.env, ZONA_HORARIA: 'America/New_York' }, encoding: 'utf8',
  });
  assert.deepEqual(JSON.parse(salida), ['2026-03-08T05:00:00.000Z', '2026-03-09T03:59:59.999Z']);
});

test('el rango no acepta una fecha inicial posterior a la final', () => {
  assert.throws(() => rangoFechas('2026-12-08', '2026-12-07'), (error) => error.status === 400);
  assert.equal(fechaCalendario(parsearFecha('2026-12-07')), '2026-12-07');
});

test('los reportes incluyen el día completo y usan 30 días por defecto', async (t) => {
  let filtro;
  t.mock.method(Venta, 'aggregate', async (etapas) => {
    filtro = etapas[0].$match;
    return [{ fecha: '2026-12-07', total: 75.5, tickets: 2 }];
  });
  const datos = await invocar(resumenVentas, { hasta: '2026-12-07' });
  assert.equal(filtro.estado, 'registrada');
  assert.equal(filtro.fecha.$gte.getTime(), parsearFecha('2026-11-08').getTime());
  assert.equal(filtro.fecha.$lte.getTime(), finDeDia('2026-12-07').getTime());
  assert.equal(datos.totalVentas, 75.5);
  assert.equal(datos.numeroTickets, 2);
  assert.equal(datos.ticketPromedio, 37.75);
});

test('un rango inválido y límites inválidos no consultan la base', async (t) => {
  const consulta = t.mock.method(Venta, 'aggregate', async () => []);
  await assert.rejects(invocar(resumenVentas, { desde: '2026-12-08', hasta: '2026-12-07' }),
    (error) => error.status === 400);
  for (const limite of ['0', '-1', '101', '10abc', '2.5', ['3']]) {
    await assert.rejects(invocar(productosMasVendidos, { limite }), (error) => error.status === 400);
  }
  assert.equal(consulta.mock.callCount(), 0);
});
