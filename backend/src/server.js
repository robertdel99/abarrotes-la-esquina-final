require('./config/entorno');
const mongoose = require('mongoose');
const app = require('./app');
const conectarDB = require('./config/db');

const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '127.0.0.1';

if (!process.env.JWT_SECRET) {
  console.error('Falta JWT_SECRET. Ejecuta npm run preparar desde la carpeta del proyecto.');
  process.exit(1);
}

conectarDB()
  .then(() => {
    const servidor = app.listen(PORT, HOST, () =>
      console.log(`Tienda lista en http://${HOST}:${PORT}`)
    );
    servidor.on('error', async (err) => {
      console.error('No se pudo iniciar el servidor:', err.message);
      await mongoose.disconnect();
      process.exitCode = 1;
    });
    const cerrar = () =>
      servidor.close(async () => {
        await mongoose.disconnect();
        process.exitCode = 0;
      });
    process.once('SIGINT', cerrar);
    process.once('SIGTERM', cerrar);
  })
  .catch((err) => {
    console.error('No se pudo conectar a MongoDB:', err.message);
    process.exit(1);
  });
