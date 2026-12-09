# rbstur_api

API REST em Node.js 24, Fastify, TypeScript, Zod e SQLite nativo (`node:sqlite`) para o sistema Rbstur Mcz.

## Desenvolvimento local

```bash
npm install
npm run dev
```

Servidor disponivel em `http://localhost:3333`.

## Endpoints principais

- `GET /api/health`
- `POST /api/auth/login` (`{ "cpf": "38420040444" }`)
- `GET /api/auth/me`
- `GET /api/orders`, `POST /api/orders`, `PATCH /api/orders/:id/status`, `DELETE /api/orders/:id`
- `GET /api/vehicles`, `POST /api/vehicles`, `PATCH /api/vehicles/:id/status`, `DELETE /api/vehicles/:id`
- `GET /api/drivers`, `POST /api/drivers`, `PATCH /api/drivers/:id/status`, `DELETE /api/drivers/:id`
