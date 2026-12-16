// Ejecutar en mongosh sobre inventarioEquipos
db.equipos.find({ estado: { $in: ["disponible", "prestado"] }, $or: [{ marca: "HP" }, { marca: "Lenovo" }] },
  { _id: 0, codigoPatrimonial: 1, nombre: 1, estado: 1 }).sort({ codigoPatrimonial: 1 }).limit(5)
db.equipos.updateOne({ codigoPatrimonial: "EQ-005" }, { $set: { esPrueba: true } })
db.equipos.deleteOne({ codigoPatrimonial: "EQ-005", esPrueba: true })
db.equipos.find({ marca: "HP" }).explain("executionStats")
db.equipos.aggregate([{ $match: { estado: { $ne: "de_baja" } } }, { $group: { _id: "$estado", total: { $sum: 1 } } },
  { $project: { _id: 0, estado: "$_id", total: 1 } }])
