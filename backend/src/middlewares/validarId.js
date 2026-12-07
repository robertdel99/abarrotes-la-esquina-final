const ApiError = require('../utils/ApiError');

const validarId = (req, res, next) => {
  const { id } = req.params;
  if (typeof id !== 'string' || !/^[a-f\d]{24}$/i.test(id)) {
    return next(new ApiError(400, 'El identificador debe contener 24 caracteres hexadecimales'));
  }
  next();
};

module.exports = validarId;
