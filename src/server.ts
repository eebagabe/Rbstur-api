import cors from '@fastify/cors'
import jwt from '@fastify/jwt'
import Fastify from 'fastify'
import { config } from './config.js'
import { initDatabase, pool } from './db.js'
import { authRoutes } from './routes/auth.js'
import { driverRoutes } from './routes/drivers.js'
import { orderRoutes } from './routes/orders.js'
import { vehicleRoutes } from './routes/vehicles.js'

await initDatabase()

const app = Fastify({
  logger: true,
})

await app.register(cors, {
  origin: (origin, cb) => {
    if (!origin) return cb(null, true)
    if (config.corsOrigins.includes('*') || config.corsOrigins.includes(origin)) {
      return cb(null, true)
    }
    if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
      return cb(null, true)
    }
    return cb(new Error('Origem não permitida pelo CORS'), false)
  },
  credentials: true,
})

await app.register(jwt, {
  secret: config.jwtSecret,
})

app.decorate('authenticate', async (request, reply) => {
  try {
    await request.jwtVerify()
  } catch {
    return reply.code(401).send({ error: 'Acesso não autorizado. Faça login com seu CPF.' })
  }
})

app.get('/api/health', async () => {
  await pool.query('SELECT 1')
  return {
    status: 'ok',
    service: 'rbstur-api',
    database: 'postgresql',
    timestamp: new Date().toISOString(),
  }
})

await app.register(authRoutes)
await app.register(orderRoutes)
await app.register(vehicleRoutes)
await app.register(driverRoutes)

const shutdown = async () => {
  await app.close()
  await pool.end()
  process.exit(0)
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)

try {
  await app.listen({ port: config.port, host: config.host })
} catch (err) {
  app.log.error(err)
  process.exit(1)
}
