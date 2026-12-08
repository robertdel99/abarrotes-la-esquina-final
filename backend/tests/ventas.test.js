const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { mock } = require('node:test');
const mongoose = require('mongoose');
const { Venta, Producto, Turno, MovimientoInventario } = require('../src/models');
const ventas = require('../src/controllers/ventas.controller');
const turnos = require('../src/controllers/turnos.controller');
const inventario = require('../src/controllers/inventario.controller');
const transaccion = require('../src/utils/transaccion');

const idProducto = '000000000000000000000001';
const idUsuario = '000000000000000000000002';
const idTurno = '000000000000000000000003';
const idVenta = '000000000000000000000004';

const consulta = (dato) => ({
  session() { return this; },
  populate() { return this; },
  then(resolve, reject) { return Promise.resolve(dato).then(resolve, reject); },
});

async function ejecutar(controlador, datos = {}) {
  let respuesta;
  let error;
  let status = 200;
  const res = {
    status(n) { status = n; return this; },
    json(dato) { respuesta = dato; return this; },
  };
  await controlador({
    body: {}, params: {}, query: {}, usuario: { _id: idUsuario, rol: 'cajero' }, ...datos,
  }, res, (e) => { error = e; });
  return { status, respuesta, error };
}

afterEach(() => mock.restoreAll());

test('rechaza pagos y renglones inválidos antes de abrir una transacción', async () => {
  const iniciar = mock.method(mongoose.connection, 'transaction', async () => {
    throw new Error('No se debe consultar la base');
  });
  for (const pagoRecibido of [true, null, '', ' ', {}, [], -1, Infinity, 1e20, 0.999]) {
    const r = await ejecutar(ventas.registrar, {
      body: { pagoRecibido, renglones: [{ producto: idProducto, cantidad: 1 }] },
    });
    assert.equal(r.error.status, 400);
  }
  for (const cantidades of [[-1, 2], [0.5, 0.5], [true], [0], [''], [Number.MAX_SAFE_INTEGER, 1]]) {
    const r = await ejecutar(ventas.registrar, {
      body: { pagoRecibido: 10, renglones: cantidades.map(cantidad => ({ producto: idProducto, cantidad })) },
    });
    assert.equal(r.error.status, 400);
  }
  assert.equal(iniciar.mock.callCount(), 0);
});

test('no redondea silenciosamente las fracciones de centavo en el fondo ni en el corte', async () => {
  const apertura = await ejecutar(turnos.abrir, { body: { fondoInicial: 0.999 } });
  const cierre = await ejecutar(turnos.cerrar, { params: { id: idTurno }, body: { efectivoContado: 20.123 } });
  assert.equal(apertura.error.status, 400);
  assert.equal(cierre.error.status, 400);
});

test('respeta la oferta cero y comparte sesión en venta, stock, movimientos y turno', async () => {
  const session = { id: 'sesion-prueba' };
  mock.method(mongoose.connection, 'transaction', async fn => fn(session));
  const turno = {
    _id: idTurno, totalVendido: 0, numeroTickets: 0,
    async save(options) { assert.equal(options.session, session); },
  };
  mock.method(Turno, 'findOne', () => consulta(turno));
  mock.method(Producto, 'findById', () => consulta({
    _id: idProducto, nombre: 'Oferta', existencia: 5, activo: true,
    enOferta: true, precioOferta: 0, precioVenta: 30,
    categoria: { _id: '000000000000000000000005', nombre: 'Prueba' },
  }));
  mock.method(Venta, 'countDocuments', () => consulta(0));
  let creada;
  mock.method(Venta, 'create', async (documentos, options) => {
    assert.equal(options.session, session);
    creada = { ...documentos[0], _id: idVenta };
    return [creada];
  });
  const descontar = mock.method(Producto, 'findOneAndUpdate', async (filtro, update, options) => {
    assert.equal(options.session, session);
    assert.equal(filtro.existencia.$gte, 3);
    assert.equal(update.$inc.existencia, -3);
    return { existencia: 2 };
  });
  const movimiento = mock.method(MovimientoInventario, 'create', async (documentos, options) => {
    assert.equal(options.session, session);
    assert.equal(documentos[0].existenciaAnterior, 5);
    assert.equal(documentos[0].existenciaNueva, 2);
    return documentos;
  });
  mock.method(Venta, 'findById', () => consulta(creada));
  const r = await ejecutar(ventas.registrar, {
    body: {
      pagoRecibido: 5,
      renglones: [{ producto: idProducto, cantidad: 1 }, { producto: idProducto, cantidad: 2 }],
    },
  });
  assert.ifError(r.error);
  assert.equal(r.status, 201);
  assert.equal(creada.folio, 'V-000001');
  assert.equal(creada.total, 0);
  assert.equal(creada.cambio, 5);
  assert.equal(creada.renglones[0].nombreCategoria, 'Prueba');
  assert.equal(creada.renglones.length, 1);
  assert.equal(turno.numeroTickets, 1);
  assert.equal(descontar.mock.callCount(), 1);
  assert.equal(movimiento.mock.callCount(), 1);
});

test('administrador tampoco modifica una venta después del corte', async () => {
  mock.method(mongoose.connection, 'transaction', async fn => fn({}));
  const venta = { _id: idVenta, usuario: idUsuario, turno: idTurno, estado: 'registrada' };
  mock.method(Venta, 'findById', () => consulta(venta));
  mock.method(Turno, 'findById', () => consulta({ estado: 'cerrado' }));
  const guardarStock = mock.method(Producto, 'findByIdAndUpdate', async () => {});
  const r = await ejecutar(ventas.cancelar, {
    params: { id: idVenta }, usuario: { _id: idUsuario, rol: 'administrador' },
  });
  assert.equal(r.error.status, 409);
  assert.equal(venta.estado, 'registrada');
  assert.equal(guardarStock.mock.callCount(), 0);
});

test('cancelar resta total del turno y devuelve stock en la misma transacción', async () => {
  const session = {};
  mock.method(mongoose.connection, 'transaction', async fn => fn(session));
  const venta = {
    _id: idVenta, folio: 'V-000001', usuario: idUsuario, turno: idTurno, estado: 'registrada', total: 12.5,
    renglones: [{ producto: idProducto, cantidad: 2 }],
    async save(options) { assert.equal(options.session, session); },
  };
  const turno = {
    estado: 'abierto', totalVendido: 20, numeroTickets: 2,
    async save(options) { assert.equal(options.session, session); },
  };
  mock.method(Venta, 'findById', () => consulta(venta));
  mock.method(Turno, 'findById', () => consulta(turno));
  mock.method(Producto, 'findByIdAndUpdate', async (id, update, options) => {
    assert.equal(options.session, session);
    assert.equal(update.$inc.existencia, 2);
    return { _id: id, existencia: 8 };
  });
  mock.method(MovimientoInventario, 'create', async (documentos, options) => {
    assert.equal(options.session, session);
    assert.equal(documentos[0].existenciaAnterior, 6);
    assert.equal(documentos[0].existenciaNueva, 8);
    return documentos;
  });
  const r = await ejecutar(ventas.cancelar, { params: { id: idVenta } });
  assert.ifError(r.error);
  assert.equal(venta.estado, 'cancelada');
  assert.equal(turno.totalVendido, 7.5);
  assert.equal(turno.numeroTickets, 1);
});

test('el corte calcula el efectivo con el turno leído dentro de la transacción', async () => {
  const session = {};
  mock.method(mongoose.connection, 'transaction', async fn => fn(session));
  const turno = {
    _id: idTurno, usuario: idUsuario, estado: 'abierto', fondoInicial: 100, totalVendido: 32.9,
    async save(options) { assert.equal(options.session, session); },
  };
  mock.method(Turno, 'findById', () => consulta(turno));
  const r = await ejecutar(turnos.cerrar, { params: { id: idTurno }, body: { efectivoContado: 130 } });
  assert.ifError(r.error);
  assert.equal(turno.estado, 'cerrado');
  assert.equal(turno.efectivoEsperado, 132.9);
  assert.equal(turno.diferencia, -2.9);
});

test('inventario rechaza booleanos y cantidades no enteras', async () => {
  for (const cantidad of [true, {}, 0, -1, 1.5, Infinity, ' ']) {
    const r = await ejecutar(inventario.registrarMovimiento, {
      body: { producto: idProducto, tipo: 'entrada', cantidad },
    });
    assert.equal(r.error.status, 400);
  }
});

test('solo reintenta una colisión de folio, no oculta otro error de base de datos', async () => {
  let intentos = 0;
  mock.method(mongoose.connection, 'transaction', async () => {
    if (++intentos < 3) throw Object.assign(new Error('folio repetido'), { code: 11000, keyPattern: { folio: 1 } });
    return 'venta';
  });
  assert.equal(await transaccion(() => {}), 'venta');
  assert.equal(intentos, 3);
  mock.restoreAll();
  const fallo = new Error('sin conexión');
  const sesion = mock.method(mongoose.connection, 'transaction', async () => { throw fallo; });
  await assert.rejects(transaccion(() => {}), error => error === fallo);
  assert.equal(sesion.mock.callCount(), 1);
});

test('la base impide dos turnos abiertos y los modelos rechazan cantidades fraccionarias', () => {
  const indice = Turno.schema.indexes().find(([campos, opciones]) => campos.usuario && opciones.unique);
  assert.deepEqual(indice[1].partialFilterExpression, { estado: 'abierto' });
  const movimiento = new MovimientoInventario({
    producto: idProducto, usuario: idUsuario, tipo: 'entrada', cantidad: 1.5,
    existenciaAnterior: 1, existenciaNueva: 2.5,
  });
  assert.ok(movimiento.validateSync().errors.cantidad);
});
