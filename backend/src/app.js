const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const path = require('node:path');
const { existsSync } = require('node:fs');
const mongoose = require('mongoose');
const ApiError = require('./utils/ApiError');
const { manejarErrores } = require('./middlewares');

const app = express();

app.disable('x-powered-by');
app.use(cors({ origin: ['http://localhost:4200', 'http://127.0.0.1:4200'] }));
app.use(express.json());
if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));

app.get('/api/salud', (req, res) => {
  const ok = mongoose.connection.readyState === 1;
  res.status(ok ? 200 : 503).json({ ok, nombre: 'Abarrotes La Esquina API' });
});

app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/publico', require('./routes/publico.routes'));
app.use('/api/categorias', require('./routes/categorias.routes'));
app.use('/api/proveedores', require('./routes/proveedores.routes'));
app.use('/api/productos', require('./routes/productos.routes'));
app.use('/api/clientes', require('./routes/clientes.routes'));
app.use('/api/usuarios', require('./routes/usuarios.routes'));
app.use('/api/turnos', require('./routes/turnos.routes'));
app.use('/api/ventas', require('./routes/ventas.routes'));
app.use('/api/inventario', require('./routes/inventario.routes'));
app.use('/api/reportes', require('./routes/reportes.routes'));

app.use('/api', (req, res, next) => next(new ApiError(404, 'La ruta solicitada no existe')));

const interfaz = path.resolve(__dirname, '../../frontend/dist/frontend/browser');
if (existsSync(path.join(interfaz, 'index.html'))) {
  app.use(express.static(interfaz, { index: false }));
  app.get('*', (req, res, next) => {
    if (path.extname(req.path) || !req.accepts('html')) return next();
    res.set('Cache-Control', 'no-cache').sendFile(path.join(interfaz, 'index.html'));
  });
}

app.use((req, res, next) => next(new ApiError(404, `Ruta no encontrada: ${req.method} ${req.originalUrl}`)));

app.use(manejarErrores);

module.exports = app;
