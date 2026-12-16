const { Schema, model } = require('mongoose');
const ref = (r, required = true) => ({ type: Schema.Types.ObjectId, ref: r, required });
const txt = { type: String, required: true, trim: true };
const op = (v, d) => ({ type: String, enum: v, default: d, required: true });
const make = (n, def, col) => model(n, new Schema(def, { timestamps: true, collection: col }));

const Usuario = make('Usuario', { nombre: txt, email: { ...txt, unique: true, lowercase: true },
  password: { type: String, required: true, select: false },
  rol: op(['admin', 'inventario', 'tecnico'], 'inventario') }, 'usuarios');
const Categoria = make('Categoria', { nombre: { ...txt, unique: true }, descripcion: String }, 'categorias');
const Ambiente = make('Ambiente', { nombre: { ...txt, unique: true },
  tipo: op(['laboratorio', 'taller', 'oficina', 'aula']), responsable: txt }, 'ambientes');

const equipo = new Schema({ codigoPatrimonial: { ...txt, unique: true }, nombre: txt, descripcion: String,
  marca: txt, modelo: String, numeroSerie: { ...txt, unique: true },
  categoria: ref('Categoria'), ambiente: ref('Ambiente'), fechaAdquisicion: Date,
  estado: op(['disponible', 'prestado', 'en_mantenimiento', 'de_baja'], 'disponible'),
  esPrueba: { type: Boolean, default: false } }, { timestamps: true, collection: 'equipos' });
equipo.index({ categoria: 1, estado: 1 });
equipo.index({ ambiente: 1 });
equipo.index({ marca: 1 });

const prestamo = new Schema({ equipo: ref('Equipo'),
  solicitante: { nombre: txt, tipo: op(['docente', 'estudiante', 'administrativo']) },
  registradoPor: ref('Usuario'), fechaPrestamo: { type: Date, default: Date.now },
  fechaPrevista: { type: Date, required: true }, condicionEntrega: txt,
  devolucion: { fecha: Date, condicion: String, observaciones: String },
  estado: op(['pendiente', 'finalizado'], 'pendiente') }, { collection: 'prestamos' });
prestamo.index({ estado: 1, fechaPrevista: 1 });
prestamo.index({ equipo: 1, fechaPrestamo: -1 });

const Equipo = model('Equipo', equipo);
const Prestamo = model('Prestamo', prestamo);
const Incidencia = make('Incidencia', { equipo: ref('Equipo'), tipo: op(['falla', 'daño']),
  gravedad: op(['baja', 'media', 'alta']), descripcion: txt, fecha: { type: Date, default: Date.now } }, 'incidencias');
const Mantenimiento = make('Mantenimiento', { equipo: ref('Equipo'), tipo: op(['preventivo', 'correctivo']),
  estado: op(['en_proceso', 'finalizado'], 'en_proceso'), fecha: { type: Date, default: Date.now },
  intervencion: { tecnico: txt, actividades: String, costo: { type: Number, min: 0, default: 0 }, fechaFin: Date } }, 'mantenimientos');
Incidencia.schema.index({ equipo: 1 });
Mantenimiento.schema.index({ fecha: 1, tipo: 1 });
module.exports = { Usuario, Categoria, Ambiente, Equipo, Prestamo, Incidencia, Mantenimiento };
