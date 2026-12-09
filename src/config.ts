import path from 'node:path'

function parseOrigins(raw: string | undefined): string[] {
  if (!raw) return ['http://localhost:5173', 'https://rbstur.ebagabe.dev']
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
}

export const config = {
  port: Number.parseInt(process.env.PORT || '3333', 10),
  host: process.env.HOST || '0.0.0.0',
  jwtSecret: process.env.JWT_SECRET || 'rbstur-mcz-dev-secret-change-in-prod',
  dbPath: path.resolve(process.cwd(), process.env.DB_PATH || './data/rbstur.db'),
  corsOrigins: parseOrigins(process.env.CORS_ORIGIN),
  initialDriverCpf: (process.env.INITIAL_DRIVER_CPF || '38420040444').replace(/\D/g, ''),
  initialDriverName: process.env.INITIAL_DRIVER_NAME || 'Condutor Rbstur',
  initialDriverWhatsapp: process.env.INITIAL_DRIVER_WHATSAPP || '(82) 99999-0000',
  initialDriverCnh: process.env.INITIAL_DRIVER_CNH || '000000000',
  seedDemoData: process.env.SEED_DEMO_DATA !== 'false',
}
