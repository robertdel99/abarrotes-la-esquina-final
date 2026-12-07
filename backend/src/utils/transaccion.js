const mongoose = require('mongoose');

const transaccion = async (operacion) => {
  for (let intento = 0; ; intento += 1) {
    try {
      return await mongoose.connection.transaction(operacion);
    } catch (error) {
      if (error.code !== 11000 || !error.keyPattern?.folio || intento >= 4) throw error;
    }
  }
};

module.exports = transaccion;
