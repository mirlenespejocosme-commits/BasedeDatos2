# Inventario, préstamos y mantenimiento de equipos

Proyecto integrador de Base de Datos II: API REST con MongoDB, Mongoose, Node.js y Express.

## Qué resuelve
Reemplaza hojas de cálculo para saber qué equipos hay, dónde están, quién los tiene y cuánto cuesta mantenerlos.

## Qué incluye
- Datos referenciados (equipo, categoría, ambiente) y embebidos (devolución, intervención)
- Índices, agregaciones para reportes y validaciones
- Autenticación JWT y permisos por rol

## Cómo ejecutarlo
1. Copiar `.env.example` como `.env` y cambiar la clave.
2. `npm install`
3. `npm run seed` (borra la base `inventarioEquipos` y carga datos demo)
4. `npm start`
5. Abrir http://localhost:3000 e iniciar sesión con `admin@demo.pe` / `Demo12345` (también `inventario@demo.pe` y `tecnico@demo.pe`)
6. Para Postman: `POST /api/login` con el mismo usuario
