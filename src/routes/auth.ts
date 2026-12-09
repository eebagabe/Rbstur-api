import type { FastifyInstance } from 'fastify'
import { db, mapDriverRow } from '../db.js'
import { loginSchema } from '../schemas.js'

export async function authRoutes(app: FastifyInstance) {
  app.post('/api/auth/login', async (request, reply) => {
    const parsed = loginSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({
        error: parsed.error.issues[0]?.message || 'CPF inválido.',
      })
    }

    const { cpf } = parsed.data
    const row = db
      .prepare('SELECT * FROM drivers WHERE cpf = ?')
      .get(cpf) as Record<string, unknown> | undefined

    if (!row) {
      return reply.code(401).send({
        error: 'CPF não cadastrado para acesso ao sistema.',
      })
    }

    const driver = mapDriverRow(row)
    const token = app.jwt.sign(
      {
        sub: driver.id,
        name: driver.name,
        cpf,
      },
      { expiresIn: '30d' },
    )

    return reply.send({
      token,
      driver,
    })
  })

  app.get('/api/auth/me', { preHandler: [app.authenticate] }, async (request, reply) => {
    const row = db
      .prepare('SELECT * FROM drivers WHERE id = ?')
      .get(request.user.sub) as Record<string, unknown> | undefined

    if (!row) {
      return reply.code(401).send({ error: 'Sessão inválida.' })
    }

    return reply.send({
      driver: mapDriverRow(row),
    })
  })
}
