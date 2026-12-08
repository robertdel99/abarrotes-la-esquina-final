const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { rangoFechas } = require('../utils/fechas');
const transaccion = require('../utils/transaccion');
const { MovimientoInventario, Producto, Proveedor } = require('../models');

const TIPOS_MANUALES = ['entrada', 'salida', 'merma'];

const POPULATE_MOVIMIENTO = [
  { path: 'producto', select: 'codigo nombre' },
  { path: 'usuario', select: 'nombre apellidos' },
  { path: 'proveedor', select: 'nombre' },
];

const listarMovimientos = asyncHandler(async (req, res) => {
  const { producto, tipo, venta, desde, hasta, limite, pagina } = req.query;

  const filtro = {};
  if (producto) filtro.producto = producto;
  if (venta) filtro.venta = venta;
  if (tipo) {
    if (!MovimientoInventario.TIPOS.includes(tipo)) throw new ApiError(400, 'Tipo de movimiento no válido');
    filtro.tipo = tipo;
  }
  if (desde || hasta) filtro.fecha = rangoFechas(desde, hasta);
  let maximo = 200;
  if (limite !== undefined) {
    const n = Number(limite);
    if (typeof limite !== 'string' || !/^\d+$/.test(limite) || !Number.isSafeInteger(n) || n < 1)
      throw new ApiError(400, 'El límite debe ser un entero positivo');
    maximo = Math.min(n, 1000);
  }

  const consulta = MovimientoInventario.find(filtro)
    .sort({ fecha: -1, _id: -1 })
    .limit(maximo)
    .populate(POPULATE_MOVIMIENTO);
  if (pagina === undefined) return res.json(await consulta);

  const solicitada = Number(pagina);
  if (typeof pagina !== 'string' || !/^\d+$/.test(pagina) || !Number.isSafeInteger(solicitada) || solicitada < 1)
    throw new ApiError(400, 'La página debe ser un entero positivo');
  const total = await MovimientoInventario.countDocuments(filtro);
  const paginas = Math.max(1, Math.ceil(total / maximo));
  const actual = Math.min(solicitada, paginas);
  const movimientos = await consulta.skip((actual - 1) * maximo);
  res.json({ movimientos, pagina: actual, paginas, total });
});

const registrarMovimiento = asyncHandler(async (req, res) => {
  const { producto: productoId, tipo, cantidad, motivo, proveedor } = req.body;
  if (!productoId) throw new ApiError(400, 'El producto es obligatorio');
  if (!TIPOS_MANUALES.includes(tipo))
    throw new ApiError(400, 'El tipo debe ser entrada, salida o merma');
  const unidades = Number(cantidad);
  if ((typeof cantidad !== 'number' && typeof cantidad !== 'string') || !Number.isSafeInteger(unidades) || unidades <= 0)
    throw new ApiError(400, 'La cantidad debe ser un número entero mayor que cero');
  if (motivo != null && (typeof motivo !== 'string' || motivo.trim().length > 200))
    throw new ApiError(400, 'El motivo debe ser texto de hasta 200 caracteres');
  if (tipo !== 'entrada' && !motivo?.trim())
    throw new ApiError(400, 'El motivo es obligatorio para salidas y mermas');

  const movimientoId = await transaccion(async (session) => {
    const producto = await Producto.findById(productoId).session(session);
    if (!producto) throw new ApiError(404, 'Producto no encontrado');
    if (!producto.activo) throw new ApiError(409, 'El producto está inactivo');
    let proveedorId = null;
    if (tipo === 'entrada' && proveedor) {
      if (!(await Proveedor.exists({ _id: proveedor, activo: true }).session(session)))
        throw new ApiError(404, 'Proveedor no encontrado o inactivo');
      proveedorId = proveedor;
    }
    const delta = tipo === 'entrada' ? unidades : -unidades;
    if (!Number.isSafeInteger(producto.existencia + delta))
      throw new ApiError(400, 'La existencia resultante es demasiado grande');
    if (producto.existencia + delta < 0)
      throw new ApiError(400, `Existencia insuficiente de "${producto.nombre}": hay ${producto.existencia} y se quieren retirar ${unidades}`);

    const actualizado = await Producto.findOneAndUpdate(
      { _id: producto._id, ...(delta < 0 && { existencia: { $gte: unidades } }) },
      { $inc: { existencia: delta } },
      { new: true, session }
    );
    if (!actualizado) throw new ApiError(400, `Existencia insuficiente de "${producto.nombre}"`);
    const [movimiento] = await MovimientoInventario.create([{
      producto: producto._id,
      tipo,
      cantidad: unidades,
      existenciaAnterior: actualizado.existencia - delta,
      existenciaNueva: actualizado.existencia,
      motivo,
      proveedor: proveedorId,
      usuario: req.usuario._id,
    }], { session });
    return movimiento._id;
  });
  res.status(201).json(await MovimientoInventario.findById(movimientoId).populate(POPULATE_MOVIMIENTO));
});

const listarBajos = asyncHandler(async (req, res) => {
  const productos = await Producto.find({
    activo: true,
    $expr: { $lte: ['$existencia', '$existenciaMinima'] },
  })
    .populate('categoria', 'nombre')
    .populate('proveedor', 'nombre')
    .sort({ existencia: 1, nombre: 1 });
  res.json(productos);
});

module.exports = { listarMovimientos, registrarMovimiento, listarBajos };
