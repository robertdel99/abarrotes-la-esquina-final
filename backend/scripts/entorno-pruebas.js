const basePruebas = (entorno = process.env) => {
  if (entorno.NODE_ENV !== 'test') {
    throw new Error('Ejecuta npm run prueba para usar el entorno de pruebas aislado');
  }

  let mongo;
  try {
    mongo = new URL(entorno.MONGODB_URI);
    if (!['mongodb:', 'mongodb+srv:'].includes(mongo.protocol)
      || decodeURIComponent(mongo.pathname) !== '/abarrotes_pruebas') throw new Error();
  } catch {
    throw new Error('MONGODB_URI debe apuntar únicamente a la base abarrotes_pruebas');
  }

  let api;
  try {
    api = new URL(entorno.API_URL);
    if (!['http:', 'https:'].includes(api.protocol)
      || !['127.0.0.1', 'localhost', '[::1]'].includes(api.hostname)
      || api.pathname !== '/' || api.search || api.hash || api.username || api.password) throw new Error();
  } catch {
    throw new Error('API_URL debe indicar explícitamente la dirección local del servidor de pruebas');
  }

  return api.origin;
};

module.exports = basePruebas;
