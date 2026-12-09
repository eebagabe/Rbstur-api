import crypto from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { db, mapDriverRow } from '../db.js'
import { createDriverSchema, updateDriverStatusSchema } from '../schemas.js'

export async function driverRoutes(app: FastifyInstance) {
  app.get('/api/drivers', { preHandler: [app.authenticate] }, async () => {
    const rows = db
      .prepare('SELECT * FROM drivers ORDER BY created_at DESC')
      .all() as Record<string, unknown>[]
    return { items: rows.map(mapDriverRow) }
  })

  app.post('/api/drivers', { preHandler: [app.authenticate] }, async (request, reply) => {
    const parsed = createDriverSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({
        error: parsed.error.issues[0]?.message || 'Dados do motorista inválidos.',
      })
    }

    const data = parsed.data
    const cpfValue = data.cpf.length === 11 ? data.cpf : null

    if (cpfValue) {
      const existing = db.prepare('SELECT id FROM drivers WHERE cpf = ?').get(cpfValue)
      if (existing) {
        return reply.code(409).send({ error: 'Já existe um motorista cadastrado com este CPF.' })
      }
    }

    const id = crypto.randomUUID()
    const now = new Date().toISOString()

    db.prepare(
      `INSERT INTO drivers (
        id, name, cpf, whatsapp, cnh, vehicle_label, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      data.name,
      cpfValue,
      data.whatsapp,
      data.cnh,
      data.vehicleLabel || 'Sem veículo vinculado',
      'Ativo',
      now,
    )

    const created = db
      .prepare('SELECT * FROM drivers WHERE id = ?')
      .get(id) as Record<string, unknown>

    return reply.code(201).send({ item: mapDriverRow(created) })
  })

  app.patch('/api/drivers/:id/status', { preHandler: [app.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const parsed = updateDriverStatusSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Status do motorista inválido.' })
    }

    const result = db
      .prepare('UPDATE drivers SET status = ? WHERE id = ?')
      .run(parsed.data.status, id)

    if (result.changes === 0) {
      return reply.code(404).send({ error: 'Motorista não encontrado.' })
    }

    const updated = db
      .prepare('SELECT * FROM drivers WHERE id = ?')
      .get(id) as Record<string, unknown>

    return reply.send({ item: mapDriverRow(updated) })
  })

  app.delete('/api/drivers/:id', { preHandler: [app.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const result = db.prepare('DELETE FROM drivers WHERE id = ?').run(id)
    if (result.changes === 0) {
      return reply.code(404).send({ error: 'Motorista não encontrado.' })
    }
    return reply.code(204).send()
  })
}
