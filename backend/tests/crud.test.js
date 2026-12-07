const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { Producto, Categoria, Proveedor, Usuario, Turno, Cliente, Venta, MovimientoInventario } = require('../src/models');
const productos = require('../src/controllers/productos.controller');
const usuarios = require('../src/controllers/usuarios.controller');
const clientes = require('../src/controllers/clientes.controller');
const proveedores = require('../src/controllers/proveedores.controller');
const auth = require('../src/controllers/auth.controller');

const id = () => new mongoose.Types.ObjectId();
const admin = { _id: id(), rol: 'administrador' };
const datosProducto = () => ({
  codigo: 'P-1', nombre: 'Arroz', categoria: String(id()), proveedor: String(id()),
  precioVenta: 25, precioCompra: 15, existencia: 10, existenciaMinima: 2,
});

const ejecutar = async (controlador, req) => {
  let error;
  let salida;
  const res = {
    status(codigo) { this.codigo = codigo; return this; },
    json(datos) { salida = { codigo: this.codigo || 200, datos }; },
  };
  await controlador({ body: {}, params: {}, query: {}, usuario: admin, ...req }, res, (err) => { error = err; });
  if (error) throw error;
  return salida;
};

test('el producto rechaza existencias fraccionarias y precios que no se pueden cobrar en centavos', () => {
  for (const cambio of [{ existencia: 1.5 }, { existenciaMinima: 2.5 }, { precioVenta: Infinity }, { precioCompra: Infinity }, { precioOferta: Infinity }, { precioVenta: 1.005 }, { precioCompra: 0.501 }, { precioOferta: 0.999 }]) {
    const producto = new Producto({ ...datosProducto(), ...cambio });
    assert.ok(producto.validateSync());
  }
  assert.equal(new Producto({ ...datosProducto(), precioVenta: 0.29, precioCompra: 0.1 }).validateSync(), undefined);
});

test('la api rechaza cantidades y precios vacíos o booleanos antes de guardar', async () => {
  for (const cambio of [{ precioVenta: '' }, { precioCompra: null }, { existencia: true }, { existenciaMinima: 2.5 }, { enOferta: 'false' }]) {
    await assert.rejects(ejecutar(productos.crear, { body: { ...datosProducto(), ...cambio } }), { status: 400 });
  }
});

test('no permite crear ni editar precios con fracciones de centavo', async (t) => {
  const original = new Producto(datosProducto());
  t.mock.method(Producto, 'findById', async () => original);
  const crear = t.mock.method(Producto, 'create', async () => { throw new Error('No debe guardar'); });
  const actualizar = t.mock.method(Producto, 'findByIdAndUpdate', async () => { throw new Error('No debe guardar'); });
  for (const cambio of [{ precioVenta: 1.005 }, { precioCompra: '0.501' }, { enOferta: true, precioOferta: 0.999 }]) {
    const error = { status: 400, message: /como máximo dos decimales/ };
    await assert.rejects(ejecutar(productos.crear, { body: { ...datosProducto(), ...cambio } }), error);
    await assert.rejects(ejecutar(productos.actualizar, { params: { id: String(original._id) }, body: cambio }), error);
  }
  assert.equal(crear.mock.callCount(), 0);
  assert.equal(actualizar.mock.callCount(), 0);
});

test('no guarda productos con categoría o proveedor inexistentes', async (t) => {
  const crear = t.mock.method(Producto, 'create', async () => { throw new Error('No debe guardar'); });
  const categoria = t.mock.method(Categoria, 'exists', async () => null);
  await assert.rejects(ejecutar(productos.crear, { body: datosProducto() }), /categoría no existe/);
  categoria.mock.mockImplementation(async () => ({ _id: id() }));
  t.mock.method(Proveedor, 'exists', async () => null);
  await assert.rejects(ejecutar(productos.crear, { body: datosProducto() }), /proveedor no existe/);
  assert.equal(crear.mock.callCount(), 0);
});

test('acepta precio de oferta cero y conserva los números normalizados', async (t) => {
  t.mock.method(Categoria, 'exists', async () => ({ _id: id() }));
  t.mock.method(Proveedor, 'exists', async () => ({ _id: id() }));
  let recibido;
  t.mock.method(Producto, 'create', async (datos) => {
    recibido = datos;
    return { ...datos, populate: async () => {} };
  });
  const resultado = await ejecutar(productos.crear, {
    body: { ...datosProducto(), precioVenta: '25', enOferta: true, precioOferta: 0 },
  });
  assert.equal(resultado.codigo, 201);
  assert.equal(recibido.precioVenta, 25);
  assert.equal(recibido.precioOferta, 0);
});

test('el auxiliar no puede cambiar la oferta ni la existencia al editar', async (t) => {
  const original = new Producto(datosProducto());
  t.mock.method(Producto, 'findById', async () => original);
  let cambio;
  t.mock.method(Producto, 'findByIdAndUpdate', (productoId, datos) => {
    cambio = datos;
    return { populate: async () => original };
  });
  await ejecutar(productos.actualizar, {
    usuario: { _id: id(), rol: 'auxiliar' }, params: { id: String(original._id) },
    body: { nombre: 'Arroz nuevo', existencia: 1000, enOferta: true, precioOferta: 1, activo: false },
  });
  assert.deepEqual(cambio, { nombre: 'Arroz nuevo' });
});

test('no desactiva, elimina ni cambia de rol a un usuario con turno abierto', async (t) => {
  let guardados = 0;
  const usuario = { _id: id(), rol: 'cajero', activo: true, save: async () => { guardados++; } };
  t.mock.method(Usuario, 'findById', async () => usuario);
  t.mock.method(Turno, 'exists', async () => ({ _id: id() }));
  for (const body of [{ activo: false }, { rol: 'auxiliar' }]) {
    await assert.rejects(ejecutar(usuarios.actualizar, { params: { id: String(usuario._id) }, body }), { status: 409 });
  }
  await assert.rejects(ejecutar(usuarios.eliminar, { params: { id: String(usuario._id) } }), { status: 409 });
  assert.equal(guardados, 0);
});

test('conserva a los clientes que aparecen en ventas', async (t) => {
  t.mock.method(Venta, 'exists', async () => ({ _id: id() }));
  const eliminar = t.mock.method(Cliente, 'findByIdAndDelete', async () => null);
  await assert.rejects(ejecutar(clientes.eliminar, { params: { id: String(id()) } }), { status: 409 });
  assert.equal(eliminar.mock.callCount(), 0);
});

test('la baja del proveedor conserva su historial de movimientos', async (t) => {
  let guardado = false;
  const proveedor = { _id: id(), activo: true, save: async () => { guardado = true; } };
  t.mock.method(Proveedor, 'findById', async () => proveedor);
  t.mock.method(Producto, 'countDocuments', async () => 0);
  t.mock.method(MovimientoInventario, 'exists', async () => ({ _id: id() }));
  await ejecutar(proveedores.eliminar, { params: { id: String(proveedor._id) } });
  assert.equal(proveedor.activo, false);
  assert.equal(guardado, true);
});

test('el cambio de contraseña exige una contraseña actual de texto', async (t) => {
  let comparaciones = 0;
  t.mock.method(Usuario, 'findById', () => ({ select: async () => ({
    activo: true, compararContrasena: async () => { comparaciones++; return true; },
  }) }));
  await assert.rejects(ejecutar(auth.actualizarPerfil, { body: { contrasena: 'NuevaClave123', contrasenaActual: 123 } }), { status: 400 });
  assert.equal(comparaciones, 0);
});

test('el modelo rechaza correos inválidos opcionales y contraseñas vacías o truncadas', () => {
  assert.ok(new Cliente({ nombre: 'Ana', correo: 'sin-arroba' }).validateSync());
  assert.ok(new Proveedor({ nombre: 'Proveedor', correo: 'sin-arroba' }).validateSync());
  for (const contrasena of ['        ', 'á'.repeat(37)]) {
    assert.ok(new Usuario({ nombre: 'Ana', apellidos: 'Pérez', correo: 'ana@example.com', contrasena }).validateSync());
  }
  assert.equal(new Cliente({ nombre: 'Ana' }).validateSync(), undefined);
});
