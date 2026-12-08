module.exports = function leerEfectivo(valor) {
  if (typeof valor !== 'number' && (typeof valor !== 'string' || !valor.trim())) return null;
  const monto = Number(valor);
  return Number.isFinite(monto) && monto >= 0 && Number.isSafeInteger(Math.round(monto * 100))
    && monto === Number(monto.toFixed(2)) ? monto : null;
};
