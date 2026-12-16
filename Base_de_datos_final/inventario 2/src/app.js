require('dotenv').config();
const express = require('express'), mongoose = require('mongoose');
const bcrypt = require('bcryptjs'), jwt = require('jsonwebtoken');
const M = require('./models');
const path = require('path');
const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
const found = d => d || fail(404, 'No encontrado');

app.post('/api/login', async (req, res) => {
  const u = await M.Usuario.findOne({ email: String(req.body?.email).toLowerCase() }).select('+password');
  if (!u || !await bcrypt.compare(String(req.body.password), u.password)) fail(401, 'Credenciales inválidas');
  res.json({ token: jwt.sign({ id: u.id }, process.env.JWT_SECRET, { expiresIn: '4h' }), rol: u.rol, nombre: u.nombre });
});

app.use('/api', async (req, res, next) => {
  try {
    const { id } = jwt.verify((req.headers.authorization || '').slice(7), process.env.JWT_SECRET);
    req.user = await M.Usuario.findById(id);
  } catch { req.user = null; }
  if (!req.user) fail(401, 'Token inválido o ausente');
  next();
});
const rol = (...r) => (req, res, next) =>
  req.user.rol === 'admin' || r.includes(req.user.rol) ? next() : fail(403, 'Sin permiso');

app.post('/api/usuarios', rol(), async (req, res) => {
  const { nombre, email, password, rol: r } = req.body;
  if (!password || password.length < 8) fail(400, 'Password de 8 caracteres como mínimo');
  const u = await M.Usuario.create({ nombre, email, rol: r, password: await bcrypt.hash(password, 10) });
  res.status(201).json({ id: u.id, email: u.email, rol: u.rol });
});
app.get('/api/usuarios', rol(), async (req, res) => res.json(await M.Usuario.find()));
app.patch('/api/usuarios/:id/rol', rol(), async (req, res) => res.json(found(
  await M.Usuario.findByIdAndUpdate(req.params.id, { rol: req.body.rol }, { new: true, runValidators: true }))));

function lectura(ruta, Model, filtros, pop, ajustar) {
  app.get(`/api/${ruta}`, async (req, res) => {
    const q = {};
    for (const f of filtros) if (typeof req.query[f] === 'string') q[f] = req.query[f];
    if (ajustar) ajustar(q);
    let c = Model.find(q).sort({ _id: -1 }).limit(100);
    if (pop) c = c.populate(pop);
    res.json(await c.lean());
  });
  app.get(`/api/${ruta}/:id`, async (req, res) => {
    let c = Model.findById(req.params.id);
    if (pop) c = c.populate(pop);
    res.json(found(await c));
  });
}
function crud(ruta, Model, filtros, roles, pop) {
  lectura(ruta, Model, filtros, pop);
  app.post(`/api/${ruta}`, rol(...roles), async (req, res) => res.status(201).json(await Model.create(req.body)));
  const editar = async (req, res) => res.json(found(
    await Model.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true })));
  app.put(`/api/${ruta}/:id`, rol(...roles), editar);
  app.patch(`/api/${ruta}/:id`, rol(...roles), editar);
}
const popEq = { path: 'equipo', select: 'nombre codigoPatrimonial' };
const popEquipo = [{ path: 'categoria', select: 'nombre' }, { path: 'ambiente', select: 'nombre' }];
crud('categorias', M.Categoria, ['nombre'], ['inventario']);
crud('ambientes', M.Ambiente, ['nombre', 'tipo'], ['inventario']);
crud('equipos', M.Equipo, ['codigoPatrimonial', 'categoria', 'marca', 'ambiente', 'estado'], ['inventario'], popEquipo);
crud('incidencias', M.Incidencia, ['equipo', 'tipo', 'gravedad'], ['inventario', 'tecnico'], popEq);

const borrarLibre = (ruta, Model, campo) => app.delete(`/api/${ruta}/:id`, rol('inventario'), async (req, res) => {
  if (await M.Equipo.exists({ [campo]: req.params.id })) fail(409, 'Tiene equipos asignados');
  found(await Model.findByIdAndDelete(req.params.id));
  res.status(204).end();
});
borrarLibre('categorias', M.Categoria, 'categoria');
borrarLibre('ambientes', M.Ambiente, 'ambiente');

app.get('/api/equipos/:id/historial', async (req, res) => {
  const equipo = found(await M.Equipo.findById(req.params.id).lean());
  const f = { equipo: equipo._id };
  const [prestamos, mantenimientos, incidencias] = await Promise.all([
    M.Prestamo.find(f).sort({ fechaPrestamo: -1 }).lean(),
    M.Mantenimiento.find(f).sort({ fecha: -1 }).lean(),
    M.Incidencia.find(f).sort({ fecha: -1 }).lean()]);
  res.json({ equipo, prestamos, mantenimientos, incidencias });
});
app.delete('/api/equipos/:id', rol('inventario'), async (req, res) => {
  const e = found(await M.Equipo.findById(req.params.id));
  if (!e.esPrueba && e.estado !== 'de_baja') fail(409, 'Solo equipos de prueba o dados de baja');
  await e.deleteOne();
  res.status(204).end();
});

// Cambia el estado solo si el equipo está disponible (operación atómica)
const ocupar = async (id, estado) =>
  await M.Equipo.findOneAndUpdate({ _id: id, estado: 'disponible' }, { estado }) || fail(409, 'Equipo no disponible');
async function registrar(Model, datos, estado) {
  await ocupar(datos.equipo, estado);
  try { return await Model.create(datos); }
  catch (e) { await M.Equipo.findByIdAndUpdate(datos.equipo, { estado: 'disponible' }); throw e; }
}

lectura('prestamos', M.Prestamo, ['equipo', 'estado'], { path: 'equipo', select: 'nombre codigoPatrimonial' }, q => {
  if (q.estado === 'vencidos') { q.estado = 'pendiente'; q.fechaPrevista = { $lt: new Date() }; }
});
app.post('/api/prestamos', rol('inventario'), async (req, res) => {
  const { equipo, solicitante, fechaPrevista, condicionEntrega } = req.body;
  res.status(201).json(await registrar(M.Prestamo,
    { equipo, solicitante, fechaPrevista, condicionEntrega, registradoPor: req.user._id }, 'prestado'));
});
app.patch('/api/prestamos/:id/devolucion', rol('inventario'), async (req, res) => {
  const p = found(await M.Prestamo.findOneAndUpdate({ _id: req.params.id, estado: 'pendiente' },
    { estado: 'finalizado', devolucion: { fecha: new Date(), condicion: req.body?.condicion,
      observaciones: req.body?.observaciones } }, { new: true }));
  await M.Equipo.findByIdAndUpdate(p.equipo, { estado: 'disponible' });
  res.json(p);
});

lectura('mantenimientos', M.Mantenimiento, ['equipo', 'tipo', 'estado'], popEq);
app.post('/api/mantenimientos', rol('tecnico'), async (req, res) => {
  const { equipo, tipo, intervencion } = req.body;
  res.status(201).json(await registrar(M.Mantenimiento, { equipo, tipo, intervencion }, 'en_mantenimiento'));
});
app.patch('/api/mantenimientos/:id/finalizar', rol('tecnico'), async (req, res) => {
  const m = found(await M.Mantenimiento.findOne({ _id: req.params.id, estado: 'en_proceso' }));
  m.set({ estado: 'finalizado', 'intervencion.fechaFin': new Date() });
  if (req.body?.actividades) m.intervencion.actividades = req.body.actividades;
  if (req.body?.costo != null) m.intervencion.costo = req.body.costo;
  await m.save();
  await M.Equipo.findByIdAndUpdate(m.equipo, { estado: 'disponible' });
  res.json(m);
});

const contar = id => [{ $group: { _id: id, total: { $sum: 1 } } }, { $sort: { total: -1 } }];
const unir = (from, localField, as = 'detalle') => ({ $lookup: { from, localField, foreignField: '_id', as } });
const reportes = {
  'por-categoria': [M.Equipo, [...contar('$categoria'), unir('categorias', '_id')]],
  'por-ambiente': [M.Equipo, [...contar('$ambiente'), unir('ambientes', '_id')]],
  'por-categoria-ambiente': [M.Equipo, [{ $group: { _id: { c: '$categoria', a: '$ambiente' }, total: { $sum: 1 } } },
    unir('categorias', '_id.c', 'cat'), unir('ambientes', '_id.a', 'amb'),
    { $project: { _id: 0, categoria: { $arrayElemAt: ['$cat.nombre', 0] }, ambiente: { $arrayElemAt: ['$amb.nombre', 0] }, total: 1 } },
    { $sort: { total: -1 } }]],
  'por-estado': [M.Equipo, contar('$estado')],
  'prestamos-pendientes': [M.Prestamo, () => [{ $match: { estado: 'pendiente' } },
    { $addFields: { vencido: { $lt: ['$fechaPrevista', new Date()] } } }, unir('equipos', 'equipo')]],
  'incidencias-por-equipo': [M.Incidencia, [...contar('$equipo'), { $limit: 10 }, unir('equipos', '_id')]],
  'costos-por-mes': [M.Mantenimiento, [{ $group: {
    _id: { $dateToString: { format: '%Y-%m', date: '$fecha' } }, costo: { $sum: '$intervencion.costo' } } },
    { $sort: { _id: 1 } }]],
  'mantenimientos-por-tipo': [M.Mantenimiento, contar('$tipo')]
};
app.get('/api/reportes/:nombre', async (req, res) => {
  const [Model, p] = found(Object.hasOwn(reportes, req.params.nombre) && reportes[req.params.nombre]);
  res.json(await Model.aggregate(typeof p === 'function' ? p() : p));
});
// El historial de cada equipo: GET /api/prestamos?equipo=ID

app.use((e, req, res, next) => {
  const status = e.status || (e.code === 11000 ? 409 : ['ValidationError', 'CastError'].includes(e.name) ? 400 : 500);
  if (status === 500) console.error(e);
  const message = e.code === 11000 ? 'Ya existe un registro con ese valor'
    : e.name === 'CastError' ? 'Identificador o valor inválido'
    : status === 500 ? 'Error interno' : e.message;
  res.status(status).json({ error: message });
});
mongoose.connect(process.env.MONGO_URI).then(() =>
  app.listen(process.env.PORT || 3000, () => console.log('Servidor listo')));
