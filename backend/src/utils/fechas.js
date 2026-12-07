const ApiError = require('./ApiError');

const SOLO_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const FECHA_ISO = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;
const ZONA_HORARIA = process.env.ZONA_HORARIA || 'America/Mexico_City';
const formato = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA_HORARIA,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

const partes = (fecha) => Object.fromEntries(formato.formatToParts(fecha)
  .map((p) => [p.type, p.type === 'year' ? p.value.padStart(4, '0') : p.value]));

const fechaCalendario = (fecha = new Date()) => {
  const p = partes(fecha);
  return `${p.year}-${p.month}-${p.day}`;
};

const moverFecha = (texto, dias) => {
  const fecha = new Date(`${texto}T00:00:00.000Z`);
  fecha.setUTCDate(fecha.getUTCDate() + dias);
  return fecha.toISOString().slice(0, 10);
};

const inicioDeDia = (texto) => {
  const objetivo = Date.parse(`${texto}T00:00:00.000Z`);
  let instante = objetivo;
  for (let intento = 0; intento < 4; intento++) {
    const p = partes(new Date(instante));
    const enZona = Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}.000Z`);
    const diferencia = objetivo - enZona;
    if (diferencia === 0) return new Date(instante);
    instante += diferencia;
    if (!Number.isFinite(instante)) break;
  }
  throw new ApiError(400, 'La fecha no existe en la zona horaria de la tienda');
};

const parsearFecha = (texto, nombre = 'fecha') => {
  const invalida = () => new ApiError(400, `La fecha "${nombre}" no es válida`);
  if (typeof texto !== 'string' || (!SOLO_FECHA.test(texto) && !FECHA_ISO.test(texto))) throw invalida();
  const calendario = texto.slice(0, 10);
  const fecha = new Date(`${calendario}T00:00:00.000Z`);
  if (calendario.startsWith('0000') || Number.isNaN(fecha.getTime())
    || fecha.toISOString().slice(0, 10) !== calendario) throw invalida();
  if (SOLO_FECHA.test(texto)) return inicioDeDia(texto);
  const instante = new Date(texto);
  if (Number.isNaN(instante.getTime())) throw invalida();
  return instante;
};

const finDeDia = (texto, nombre = 'hasta') => {
  const fecha = parsearFecha(texto, nombre);
  return SOLO_FECHA.test(texto) ? new Date(inicioDeDia(moverFecha(texto, 1)).getTime() - 1) : fecha;
};

const rangoFechas = (desde, hasta) => {
  const rango = {};
  if (desde !== undefined && desde !== '') rango.$gte = parsearFecha(desde, 'desde');
  if (hasta !== undefined && hasta !== '') rango.$lte = finDeDia(hasta, 'hasta');
  if (rango.$gte && rango.$lte && rango.$gte > rango.$lte)
    throw new ApiError(400, 'La fecha "desde" no puede ser posterior a "hasta"');
  return rango;
};

module.exports = { SOLO_FECHA, ZONA_HORARIA, fechaCalendario, moverFecha, parsearFecha, finDeDia, rangoFechas };
