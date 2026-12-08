const assert = require('node:assert/strict');

const BASE = require('./entorno-pruebas')();
const tokens = {};
let verificaciones = 0;

async function api(metodo, ruta, { body, rol = 'admin' } = {}) {
  const respuesta = await fetch(BASE + ruta, {
    method: metodo,
    headers: {
      'Content-Type': 'application/json',
      ...(tokens[rol] ? { Authorization: `Bearer ${tokens[rol]}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  return { status: respuesta.status, data: respuesta.status === 204 ? null : await respuesta.json() };
}

function comprobar(condicion, nombre, datos) {
  assert.ok(condicion, `${nombre}${datos ? `: ${JSON.stringify(datos)}` : ''}`);
  verificaciones++;
  console.log(`  OK ${nombre}`);
}

const casi = (a, b) => Math.abs(a - b) < 0.001;
const vender = (producto, cantidad = 1, rol = 'cajero') => api('POST', '/api/ventas', {
  rol,
  body: { renglones: [{ producto, cantidad }], pagoRecibido: 100 },
});

async function main() {
  console.log('\nConsistencia, permisos y operaciones simultáneas');
  for (const [rol, correo, contrasena] of [
    ['admin', 'admin@laesquina.com', 'Admin1234'],
    ['cajero', 'cajero@laesquina.com', 'Cajero1234'],
    ['auxiliar', 'auxiliar@laesquina.com', 'Auxiliar1234'],
  ]) {
    const r = await api('POST', '/api/auth/login', { body: { correo, contrasena }, rol: '' });
    comprobar(r.status === 200 && r.data.token, `iniciar sesión de ${rol}`);
    tokens[rol] = r.data.token;
  }

  let r = await api('POST', '/api/categorias', { body: { nombre: 'Pruebas simultáneas' } });
  comprobar(r.status === 201, 'crear categoría', r);
  const categoria = r.data._id;
  r = await api('PUT', `/api/categorias/${categoria}`, { body: { descripcion: 'Artículos de prueba' } });
  comprobar(r.status === 200 && r.data.descripcion === 'Artículos de prueba', 'editar categoría');
  r = await api('POST', '/api/proveedores', { body: { nombre: 'Proveedor de prueba' } });
  comprobar(r.status === 201, 'crear proveedor');
  const proveedor = r.data._id;
  r = await api('PUT', `/api/proveedores/${proveedor}`, { body: { contacto: 'Persona de prueba' } });
  comprobar(r.status === 200 && r.data.contacto === 'Persona de prueba', 'editar proveedor');

  const datos = {
    codigo: 'R-1000', nombre: 'Artículo concurrente', categoria, proveedor,
    precioVenta: 0.1, precioCompra: 0.05, existencia: 10,
  };
  r = await api('POST', '/api/productos', { body: { ...datos, codigo: 'R-INVALIDO', categoria: '000000000000000000000001' } });
  comprobar(r.status === 400 || r.status === 404, 'rechazar categoría inexistente');
  r = await api('POST', '/api/productos', { body: datos });
  comprobar(r.status === 201, 'crear artículo para pruebas', r);
  const producto = r.data._id;
  r = await api('POST', '/api/turnos/abrir', { rol: 'cajero', body: { fondoInicial: 50 } });
  comprobar(r.status === 201, 'abrir turno de pruebas', r);
  const turno = r.data._id;

  const cobro = {
    turno, claveCobro: '123456789abcdef0123456789abcdef0', pagoRecibido: 100,
    renglones: [{ producto, cantidad: 1, precioEsperado: 0.1 }],
  };
  const registrarCobro = body => api('POST', '/api/ventas', { rol: 'cajero', body });
  r = await registrarCobro({ ...cobro, renglones: [{ producto, cantidad: 1, precioEsperado: 0.2 }] });
  comprobar(r.status === 409 && r.data.preciosActualizados[0].precioUnitario === 0.1,
    'un precio modificado requiere revisar el ticket antes de cobrar', r);

  const respuestas = await Promise.all([registrarCobro(cobro), registrarCobro(cobro), vender(producto)]);
  const ventas = respuestas.filter(v => v.status === 201);
  comprobar(ventas.length === 2 && respuestas.slice(0, 2).every(v => [200, 201].includes(v.status))
    && respuestas[0].data.folio === respuestas[1].data.folio,
    'dos peticiones del mismo cobro entregan un solo folio', respuestas);
  comprobar(ventas.every((v) => v.status === 201), 'dos cobros simultáneos se guardan', ventas);
  comprobar(new Set(ventas.map((v) => v.data.folio)).size === 2, 'folios diferentes al cobrar a la vez');
  r = await api('GET', `/api/productos/${producto}`, { rol: 'cajero' });
  comprobar(r.data.existencia === 8, 'los dos cobros descuentan exactamente dos unidades');
  r = await api('GET', '/api/turnos/actual', { rol: 'cajero' });
  comprobar(r.data.numeroTickets === 2 && casi(r.data.totalVendido, 0.2), 'el corte acumula ambos cobros sin perder ninguno', r.data);
  r = await registrarCobro({ ...cobro, pagoRecibido: 200 });
  comprobar(r.status === 409, 'rechazar una clave ya usada con un pago diferente', r);

  const cancelaciones = await Promise.all([
    api('PUT', `/api/ventas/${ventas[0].data._id}/cancelar`, { rol: 'cajero' }),
    api('PUT', `/api/ventas/${ventas[0].data._id}/cancelar`, { rol: 'cajero' }),
  ]);
  comprobar(cancelaciones.map((v) => v.status).sort().join(',') === '200,409', 'cancelar a la vez devuelve existencias sólo una vez', cancelaciones);
  r = await api('GET', `/api/productos/${producto}`, { rol: 'cajero' });
  comprobar(r.data.existencia === 9, 'una cancelación devuelve una unidad');
  r = await api('GET', '/api/turnos/actual', { rol: 'cajero' });
  comprobar(r.data.numeroTickets === 1 && casi(r.data.totalVendido, 0.1), 'una cancelación descuenta un solo ticket');

  const entradas = await Promise.all([1, 2].map(() => api('POST', '/api/inventario/movimientos', {
    rol: 'auxiliar', body: { producto, tipo: 'entrada', cantidad: 2, proveedor, motivo: 'Prueba simultánea' },
  })));
  comprobar(entradas.every((m) => m.status === 201), 'dos entradas simultáneas se registran', entradas);
  comprobar(entradas.map((m) => m.data.existenciaAnterior).sort((a, b) => a - b).join(',') === '9,11'
    && entradas.map((m) => m.data.existenciaNueva).sort((a, b) => a - b).join(',') === '11,13',
  'el historial de inventario conserva cada saldo');
  r = await api('GET', `/api/productos/${producto}`, { rol: 'cajero' });
  comprobar(r.data.existencia === 13, 'las entradas acumulan cuatro unidades');

  for (const cantidades of [[0.5, 0.5], [-1, 2], [true, 1]]) {
    r = await api('POST', '/api/ventas', {
      rol: 'cajero',
      body: { renglones: cantidades.map((cantidad) => ({ producto, cantidad })), pagoRecibido: 100 },
    });
    comprobar(r.status === 400, `rechazar cantidades inválidas antes de agrupar ${JSON.stringify(cantidades)}`);
  }
  r = await api('GET', `/api/productos/${producto}`, { rol: 'cajero' });
  comprobar(r.data.existencia === 13, 'las ventas inválidas no modifican inventario');

  r = await api('POST', '/api/productos', {
    body: { ...datos, codigo: 'R-ULTIMO', nombre: 'Última pieza', existencia: 1 },
  });
  comprobar(r.status === 201, 'crear última pieza');
  const ultimaPieza = r.data._id;
  const simultaneas = await Promise.all([vender(ultimaPieza), vender(ultimaPieza)]);
  comprobar(simultaneas.map((v) => v.status).sort().join(',') === '201,400', 'sólo un cajero puede vender la última pieza', simultaneas);
  r = await api('GET', `/api/productos/${ultimaPieza}`, { rol: 'cajero' });
  comprobar(r.data.existencia === 0, 'la existencia nunca queda negativa');

  r = await api('POST', '/api/productos', {
    body: { ...datos, codigo: 'R-GRATIS', nombre: 'Oferta gratuita', existencia: 1, enOferta: true, precioOferta: 0 },
  });
  comprobar(r.status === 201, 'crear oferta de precio cero');
  r = await vender(r.data._id);
  comprobar(r.status === 201 && r.data.total === 0 && r.data.cambio === 100, 'respetar el precio cero en una oferta', r);

  r = await api('POST', '/api/usuarios', {
    body: { nombre: 'Otro', apellidos: 'Cajero', correo: 'otro@laesquina.com', contrasena: 'Otro12345', rol: 'cajero' },
  });
  comprobar(r.status === 201, 'crear segundo cajero');
  const otro = r.data._id;
  r = await api('POST', '/api/auth/login', { body: { correo: 'otro@laesquina.com', contrasena: 'Otro12345' }, rol: '' });
  comprobar(r.status === 200 && r.data.token, 'iniciar sesión del segundo cajero');
  tokens.otro = r.data.token;
  r = await api('GET', `/api/ventas/${ventas[1].data._id}`, { rol: 'otro' });
  comprobar(r.status === 403, 'otro cajero no puede consultar ventas ajenas');
  r = await api('PUT', `/api/ventas/${ventas[1].data._id}/cancelar`, { rol: 'otro' });
  comprobar(r.status === 403, 'otro cajero no puede cancelar ventas ajenas');
  r = await api('PUT', `/api/turnos/${turno}/cerrar`, { rol: 'otro', body: { efectivoContado: 50 } });
  comprobar(r.status === 403, 'otro cajero no puede cerrar una caja ajena');

  const aperturas = await Promise.all([1, 2].map(() => api('POST', '/api/turnos/abrir', { rol: 'otro', body: { fondoInicial: 10 } })));
  comprobar(aperturas.map((t) => t.status).sort().join(',') === '201,409', 'dos solicitudes no abren dos turnos para la misma cuenta', aperturas);
  const otroTurno = aperturas.find((t) => t.status === 201).data._id;
  for (const cambio of [{ activo: false }, { rol: 'auxiliar' }]) {
    r = await api('PUT', `/api/usuarios/${otro}`, { body: cambio });
    comprobar(r.status === 409, 'una cuenta con caja abierta conserva su acceso', r);
  }
  r = await api('DELETE', `/api/usuarios/${otro}`);
  comprobar(r.status === 409, 'no eliminar una cuenta con caja abierta');

  const cierreYVenta = await Promise.all([
    api('PUT', `/api/turnos/${otroTurno}/cerrar`, { rol: 'otro', body: { efectivoContado: 10 } }),
    vender(producto, 1, 'otro'),
  ]);
  comprobar(cierreYVenta[0].status === 200 && [201, 409].includes(cierreYVenta[1].status),
    'cerrar mientras se cobra termina de forma consistente', cierreYVenta);
  r = await api('GET', `/api/turnos/${otroTurno}`, { rol: 'otro' });
  const totalEsperado = cierreYVenta[1].status === 201 ? 0.1 : 0;
  comprobar(r.data.estado === 'cerrado' && casi(r.data.totalVendido, totalEsperado)
    && casi(r.data.efectivoEsperado, 10 + totalEsperado), 'el corte incluye todas las ventas aceptadas');
  r = await vender(producto, 1, 'otro');
  comprobar(r.status === 409, 'no vender después de cerrar caja');

  r = await api('PUT', `/api/turnos/${turno}/cerrar`, { rol: 'cajero', body: { efectivoContado: 50.2 } });
  comprobar(r.status === 200, 'cerrar turno principal');
  r = await registrarCobro(cobro);
  comprobar(r.status === 200 && r.data._id === respuestas[0].data._id,
    'un reintento recupera el ticket original incluso después del corte', r);
  r = await api('PUT', `/api/ventas/${ventas[1].data._id}/cancelar`);
  comprobar(r.status === 409, 'un administrador tampoco altera ventas de un corte cerrado');

  r = await api('GET', '/api/reportes/ventas-por-categoria');
  const historico = r.data.find((c) => c.categoria === categoria);
  comprobar(historico && historico.total > 0, 'el reporte contiene las ventas de la categoría');
  const otraCategoria = await api('POST', '/api/categorias', { body: { nombre: 'Categoría actual' } });
  r = await api('PUT', `/api/productos/${producto}`, { body: { categoria: otraCategoria.data._id } });
  comprobar(r.status === 200, 'cambiar la categoría actual del producto');
  r = await api('PUT', `/api/categorias/${categoria}`, { body: { nombre: 'Categoría renombrada' } });
  comprobar(r.status === 200, 'renombrar la categoría actual');
  r = await api('GET', '/api/reportes/ventas-por-categoria');
  const despues = r.data.find((c) => c.categoria === categoria);
  comprobar(despues && casi(despues.total, historico.total) && despues.nombre === 'Pruebas simultáneas',
    'el reporte conserva la categoría y el nombre que tenía cada venta', r);
  for (const consulta of ['desde=2026-02-30', 'desde=2026-12-10&hasta=2026-12-01']) {
    r = await api('GET', `/api/reportes/ventas?${consulta}`);
    comprobar(r.status === 400, `rechazar un periodo inválido ${consulta}`);
  }
  r = await api('GET', '/api/reportes/productos-mas-vendidos?limite=1abc');
  comprobar(r.status === 400, 'rechazar límites inválidos en reportes');

  r = await api('POST', '/api/clientes', { body: { nombre: 'Cliente', apellidos: 'Temporal' } });
  comprobar(r.status === 201, 'crear cliente');
  const cliente = r.data._id;
  r = await api('PUT', `/api/clientes/${cliente}`, { body: { nombre: 'Cliente editado' } });
  comprobar(r.status === 200 && r.data.nombre === 'Cliente editado', 'editar cliente');
  r = await api('DELETE', `/api/clientes/${cliente}`);
  comprobar([200, 204].includes(r.status), 'eliminar cliente sin ventas');

  r = await api('POST', '/api/productos', { body: { ...datos, codigo: 'R-BORRAR', existencia: 0 } });
  comprobar(r.status === 201, 'crear producto sin historial');
  const temporal = r.data._id;
  r = await api('DELETE', `/api/productos/${temporal}`);
  comprobar([200, 204].includes(r.status), 'eliminar producto sin historial');
  r = await api('DELETE', `/api/productos/${producto}`);
  comprobar(r.status === 200, 'retirar producto con ventas conservando historial');
  r = await api('GET', `/api/publico/productos/${producto}`, { rol: '' });
  comprobar(r.status === 404, 'el público no ve un producto retirado');

  const categoriaVacia = await api('POST', '/api/categorias', { body: { nombre: 'Categoría temporal' } });
  r = await api('DELETE', `/api/categorias/${categoriaVacia.data._id}`);
  comprobar([200, 204].includes(r.status), 'eliminar categoría sin productos');
  const proveedorVacio = await api('POST', '/api/proveedores', { body: { nombre: 'Proveedor temporal' } });
  r = await api('DELETE', `/api/proveedores/${proveedorVacio.data._id}`);
  comprobar([200, 204].includes(r.status), 'eliminar proveedor sin productos');

  console.log(`\n${verificaciones} verificaciones adicionales pasan`);
}

main().catch((err) => {
  console.error('Falla de integración:', err.message);
  process.exitCode = 1;
});
