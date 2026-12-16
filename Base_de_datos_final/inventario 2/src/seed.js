require('dotenv').config();
const mongoose = require('mongoose'), bcrypt = require('bcryptjs');
const M = require('./models');
(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  await mongoose.connection.dropDatabase();
  for (const m of Object.values(M)) await m.init();
  const password = await bcrypt.hash('Demo12345', 10);
  for (const rol of ['admin', 'inventario', 'tecnico'])
    await M.Usuario.create({ nombre: `Demo ${rol}`, email: `${rol}@demo.pe`, password, rol });
  const c = await M.Categoria.create({ nombre: 'Laptops' });
  const a = await M.Ambiente.create({ nombre: 'Laboratorio 1', tipo: 'laboratorio', responsable: 'Responsable Demo' });
  for (let i = 1; i <= 5; i++) await M.Equipo.create({ codigoPatrimonial: `EQ-00${i}`, nombre: `Laptop ${i}`,
    marca: i % 2 ? 'Lenovo' : 'HP', numeroSerie: `SN-00${i}`, categoria: c._id, ambiente: a._id });
  console.log('Datos de demostración cargados');
  await mongoose.disconnect();
})();
