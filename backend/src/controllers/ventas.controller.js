const asyncHandler = require('../utils/asyncHandler');
const { createHash } = require('node:crypto');
const leerEfectivo = require('../utils/efectivo');
const ApiError = require('../utils/ApiError');
const transaccion = require('../utils/transaccion');
const { rangoFechas } = require('../utils/fechas');
const { Venta, Producto, Turno, Cliente, MovimientoInventario } = require('../models');

const POPULATE = [
  { path: 'cliente', select: 'nombre apellidos' },
  { path: 'usuario', select: 'nombre apellidos' },
  { path: 'turno', select: 'estado' },
];

const esAdmin = (usuario) => usuario.rol === 'administrador';
const esDueno = (venta, usuario) => {
  const id = venta.usuario && venta.usuario._id ? venta.usuario._id : venta.usuario;
  return String(id) === String(usuario._id);
};
const redondear = (n) => Math.round(n * 100) / 100;

const validarNumero = (valor) =>
  (typeof valor === 'number' || (typeof valor === 'string' && valor.trim() !== '')) &&
  Number.isFinite(Number(valor));

const registrar = asyncHandler(async (req, res) => {
  const { cliente, renglones, pagoRecibido, claveCobro, turno: turnoEsperado } = req.body;
  if (claveCobro !== undefined && (typeof claveCobro !== 'string' || !/^[a-f\d]{32}$/.test(claveCobro)))
    throw new ApiError(400, 'La clave de cobro no es válida');
  for (const id of [turnoEsperado, cliente]) {
    if (id != null && (typeof id !== 'string' || !/^[a-f\d]{24}$/i.test(id)))
      throw new ApiError(400, 'El turno o cliente indicado no es válido');
  }
  if (!Array.isArray(renglones) || renglones.length === 0)
    throw new ApiError(400, 'La venta debe tener al menos un producto');
  const pago = leerEfectivo(pagoRecibido);
  if (pago === null)
    throw new ApiError(400, 'El pago recibido debe ser un importe mayor o igual a cero con un máximo de dos decimales');

  const cantidades = new Map();
  const preciosEsperados = new Map();
  for (const r of renglones) {
    if (!r || typeof r.producto !== 'string' || !/^[a-f\d]{24}$/i.test(r.producto))
      throw new ApiError(400, 'Cada renglón debe indicar un producto válido');
    if (!validarNumero(r.cantidad) || !Number.isSafeInteger(Number(r.cantidad)) || Number(r.cantidad) < 1)
      throw new ApiError(400, 'La cantidad de cada producto debe ser un entero mayor a cero');
    const id = r.producto.toLowerCase();
    if (r.precioEsperado !== undefined) {
      if (typeof r.precioEsperado !== 'number' || !Number.isFinite(r.precioEsperado) || r.precioEsperado < 0
        || (preciosEsperados.has(id) && preciosEsperados.get(id) !== r.precioEsperado))
        throw new ApiError(400, 'El precio del renglón no es válido');
      preciosEsperados.set(id, r.precioEsperado);
    }
    const cantidad = (cantidades.get(id) || 0) + Number(r.cantidad);
    if (!Number.isSafeInteger(cantidad)) throw new ApiError(400, 'La cantidad de productos es demasiado grande');
    cantidades.set(id, cantidad);
  }

  const firmaCobro = claveCobro && createHash('sha256').update(JSON.stringify([
    turnoEsperado, cliente || null, pago,
    [...cantidades.keys()].sort().map(id => [id, cantidades.get(id), preciosEsperados.get(id)]),
  ])).digest('hex');
  const buscarCobro = async (session) => {
    const previa = await Venta.findOne({ usuario: req.usuario._id, claveCobro })
      .select('_id +firmaCobro').session(session);
    if (!previa) return null;
    if (previa.firmaCobro !== firmaCobro)
      throw new ApiError(409, 'La clave de cobro ya se utilizó para otro ticket');
    return { ventaId: previa._id, repetida: true };
  };

  const resultado = await transaccion(async (session) => {
    if (claveCobro) {
      const previa = await buscarCobro(session);
      if (previa) return previa;
    }
    const turno = await Turno.findOne({ usuario: req.usuario._id, estado: 'abierto' }).session(session);
    if (!turno) throw new ApiError(409, 'Necesitas un turno abierto para registrar ventas');
    if (turnoEsperado && String(turno._id) !== turnoEsperado.toLowerCase())
      throw new ApiError(409, 'El turno de este ticket ya está cerrado');
    if (cliente && !(await Cliente.exists({ _id: cliente }).session(session)))
      throw new ApiError(400, 'El cliente indicado no existe');

    const detalle = [];
    let total = 0;
    for (const [id, cantidad] of cantidades) {
      const producto = await Producto.findById(id).populate('categoria', 'nombre').session(session);
      if (!producto || !producto.activo)
        throw new ApiError(400, 'Uno de los productos no existe o está inactivo');
      if (producto.existencia < cantidad) {
        throw new ApiError(400, `Existencia insuficiente de "${producto.nombre}": hay ${producto.existencia} y se pidieron ${cantidad}`);
      }
      const precioUnitario = producto.enOferta && producto.precioOferta != null
        ? producto.precioOferta : producto.precioVenta;
      const subtotal = redondear(precioUnitario * cantidad);
      total = redondear(total + subtotal);
      if (!Number.isSafeInteger(Math.round(total * 100)))
        throw new ApiError(400, 'El importe de la venta es demasiado grande');
      detalle.push({
        producto: producto._id,
        nombre: producto.nombre,
        categoria: producto.categoria?._id,
        nombreCategoria: producto.categoria?.nombre,
        cantidad,
        precioUnitario,
        subtotal,
      });
    }
    const preciosActualizados = detalle
      .filter(r => preciosEsperados.has(String(r.producto)) && preciosEsperados.get(String(r.producto)) !== r.precioUnitario)
      .map(r => ({ producto: r.producto, precioUnitario: r.precioUnitario }));
    if (preciosActualizados.length) return { preciosActualizados };
    if (pago < total) throw new ApiError(400, `El pago recibido ($${pago}) es menor que el total ($${total})`);

    const consecutivo = (await Venta.countDocuments().session(session)) + 1;
    const [venta] = await Venta.create([{
      folio: `V-${String(consecutivo).padStart(6, '0')}`,
      ...(claveCobro && { claveCobro, firmaCobro }),
      turno: turno._id,
      usuario: req.usuario._id,
      cliente: cliente || null,
      renglones: detalle,
      total,
      pagoRecibido: pago,
      cambio: redondear(pago - total),
    }], { session });

    for (const d of detalle) {
      const producto = await Producto.findOneAndUpdate(
        { _id: d.producto, activo: true, existencia: { $gte: d.cantidad } },
        { $inc: { existencia: -d.cantidad } },
        { new: true, session }
      );
      if (!producto) throw new ApiError(400, `Existencia insuficiente de "${d.nombre}"`);
      await MovimientoInventario.create([{
        producto: d.producto,
        tipo: 'venta',
        cantidad: d.cantidad,
        existenciaAnterior: producto.existencia + d.cantidad,
        existenciaNueva: producto.existencia,
        motivo: `Venta ${venta.folio}`,
        venta: venta._id,
        usuario: req.usuario._id,
      }], { session });
    }
    turno.totalVendido = redondear(turno.totalVendido + total);
    turno.numeroTickets += 1;
    await turno.save({ session });
    return { ventaId: venta._id };
  }).catch(async (error) => {
    if (claveCobro && error.code === 11000 && error.keyPattern?.claveCobro) {
      const previa = await buscarCobro(null);
      if (previa) return previa;
    }
    throw error;
  });

  if (resultado.preciosActualizados) {
    return res.status(409).json({
      mensaje: 'Cambió el precio de un producto. Revisa el ticket antes de cobrar.',
      preciosActualizados: resultado.preciosActualizados,
    });
  }
  res.status(resultado.repetida ? 200 : 201).json(await Venta.findById(resultado.ventaId).populate(POPULATE));
});

const listar = asyncHandler(async (req, res) => {
  const { turno, desde, hasta, limite } = req.query;
  const filtro = {};
  if (!esAdmin(req.usuario)) filtro.usuario = req.usuario._id;
  if (turno) filtro.turno = turno;
  if (desde || hasta) filtro.fecha = rangoFechas(desde, hasta);

  const consulta = Venta.find(filtro).sort({ fecha: -1, _id: -1 }).populate(POPULATE);
  if (limite !== undefined) {
    const n = Number(limite);
    if (typeof limite !== 'string' || !/^\d+$/.test(limite) || !Number.isSafeInteger(n) || n < 1)
      throw new ApiError(400, 'El límite debe ser un entero positivo');
    consulta.limit(Math.min(n, 1000));
  }
  res.json(await consulta);
});

const obtener = asyncHandler(async (req, res) => {
  const venta = await Venta.findById(req.params.id).populate(POPULATE);
  if (!venta) throw new ApiError(404, 'Venta no encontrada');
  if (!esAdmin(req.usuario) && !esDueno(venta, req.usuario))
    throw new ApiError(403, 'Sólo puedes ver tus propias ventas');
  res.json(venta);
});

const cancelar = asyncHandler(async (req, res) => {
  const ventaId = await transaccion(async (session) => {
    const venta = await Venta.findById(req.params.id).session(session);
    if (!venta) throw new ApiError(404, 'Venta no encontrada');
    if (!esAdmin(req.usuario) && !esDueno(venta, req.usuario))
      throw new ApiError(403, 'Sólo puedes cancelar ventas de tu propio turno');
    if (venta.estado === 'cancelada') throw new ApiError(409, 'La venta ya está cancelada');

    const turno = await Turno.findById(venta.turno).session(session);
    if (!turno || turno.estado !== 'abierto')
      throw new ApiError(409, 'El turno de esta venta ya está cerrado');

    venta.estado = 'cancelada';
    await venta.save({ session });
    for (const r of venta.renglones) {
      const producto = await Producto.findByIdAndUpdate(
        r.producto, { $inc: { existencia: r.cantidad } }, { new: true, session }
      );
      if (!producto) throw new ApiError(409, 'No se puede devolver un producto que ya no existe');
      await MovimientoInventario.create([{
        producto: producto._id,
        tipo: 'cancelacion',
        cantidad: r.cantidad,
        existenciaAnterior: producto.existencia - r.cantidad,
        existenciaNueva: producto.existencia,
        motivo: `Cancelación de venta ${venta.folio}`,
        venta: venta._id,
        usuario: req.usuario._id,
      }], { session });
    }
    turno.totalVendido = redondear(turno.totalVendido - venta.total);
    turno.numeroTickets = Math.max(0, turno.numeroTickets - 1);
    await turno.save({ session });
    return venta._id;
  });
  res.json(await Venta.findById(ventaId).populate(POPULATE));
});

module.exports = { registrar, listar, obtener, cancelar };
