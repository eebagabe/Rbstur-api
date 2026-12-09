import crypto from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import {
  consumeOrderSequence,
  getNextOrderSequence,
  mapOrderRow,
  pool,
} from '../db.js'
import { createOrderSchema, formatBrl, updateOrderStatusSchema } from '../schemas.js'

export async function orderRoutes(app: FastifyInstance) {
  app.get('/api/orders', { preHandler: [app.authenticate] }, async (request) => {
    const query = request.query as { search?: string; serviceType?: string }
    const res = await pool.query('SELECT * FROM orders ORDER BY created_at DESC, code DESC')

    let items = (res.rows as Record<string, unknown>[]).map(mapOrderRow)

    if (query.serviceType && query.serviceType !== 'Todas') {
      items = items.filter((item) => item.serviceType === query.serviceType)
    }

    if (query.search && query.search.trim()) {
      const term = query.search.trim().toLowerCase()
      items = items.filter((item) =>
        [
          item.code,
          item.clientName,
          item.origin,
          item.destination,
          item.flightCode,
          item.driverName,
          item.vehicleName,
          item.vehicleShortName,
          item.notes,
        ]
          .join(' ')
          .toLowerCase()
          .includes(term),
      )
    }

    const nextSeq = await getNextOrderSequence()
    const year = new Date().getFullYear()

    return {
      items,
      nextOrderCode: `OS #${year}-${String(nextSeq).padStart(4, '0')}`,
    }
  })

  app.post('/api/orders', { preHandler: [app.authenticate] }, async (request, reply) => {
    const parsed = createOrderSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({
        error: parsed.error.issues[0]?.message || 'Dados da OS inválidos.',
      })
    }

    const data = parsed.data
    const { assigned, next } = await consumeOrderSequence()
    const year = new Date().getFullYear()
    const code = `#${year}-${String(assigned).padStart(4, '0')}`
    const id = crypto.randomUUID()

    const matchedVehicleRes = await pool.query(
      'SELECT short_name FROM vehicles WHERE LOWER(name) = LOWER($1) LIMIT 1',
      [data.vehicleName],
    )
    const matchedVehicle = matchedVehicleRes.rows[0] as { short_name: string } | undefined

    const vehicleShortName = matchedVehicle?.short_name || data.vehicleName
    const amountFormatted = formatBrl(data.amount)

    const inserted = await pool.query(
      `INSERT INTO orders (
        id, code, service_type, status, client_name, date, time, origin, destination,
        flight_code, passengers, vehicle_name, vehicle_short_name, driver_name,
        amount, amount_formatted, notes
      ) VALUES ($1, $2, $3, 'Confirmada', $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
      RETURNING *`,
      [
        id,
        code,
        data.serviceType,
        data.clientName,
        data.date,
        data.time,
        data.origin,
        data.destination,
        data.flightCode.toUpperCase(),
        data.passengers,
        data.vehicleName,
        vehicleShortName,
        data.driverName,
        data.amount,
        amountFormatted,
        data.notes,
      ],
    )

    return reply.code(201).send({
      item: mapOrderRow(inserted.rows[0] as Record<string, unknown>),
      nextOrderCode: `OS #${year}-${String(next).padStart(4, '0')}`,
    })
  })

  app.patch('/api/orders/:id/status', { preHandler: [app.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const parsed = updateOrderStatusSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Status de OS inválido.' })
    }

    const updated = await pool.query(
      'UPDATE orders SET status = $1 WHERE id = $2 RETURNING *',
      [parsed.data.status, id],
    )

    if (updated.rowCount === 0) {
      return reply.code(404).send({ error: 'OS não encontrada.' })
    }

    return reply.send({ item: mapOrderRow(updated.rows[0] as Record<string, unknown>) })
  })

  app.delete('/api/orders/:id', { preHandler: [app.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const deleted = await pool.query('DELETE FROM orders WHERE id = $1', [id])
    if (deleted.rowCount === 0) {
      return reply.code(404).send({ error: 'OS não encontrada.' })
    }
    return reply.code(204).send()
  })
}
