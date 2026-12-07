const mongoose = require('mongoose');

async function conectarDB() {
  const uri =
    process.env.MONGODB_URI ||
    'mongodb://127.0.0.1:27018/abarrotes_la_esquina?replicaSet=rs0&directConnection=true';
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  const estado = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!estado.setName && estado.msg !== 'isdbgrid') {
    await mongoose.disconnect();
    throw new Error('MongoDB necesita un replica set. Inicia la base con docker compose up -d --wait.');
  }
  for (const modelo of Object.values(require('../models'))) await modelo.init();
  console.log(`MongoDB conectado: ${mongoose.connection.name}`);
}

module.exports = conectarDB;
