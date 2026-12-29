import { runtimePool } from './runtime.ts'
import { createApp } from './api.ts'
import { poolFor, migrate, verifyRole } from './db.ts'
if (process.argv[2] === 'migrate') {
  const pool = poolFor(process.env.MIGRATION_DATABASE_URL)
  try {
    await migrate(pool)
  } finally {
    await pool.end()
  }
} else {
  const pool = runtimePool()
  await verifyRole(pool)
  const port = Number(process.env.PORT || 4000)
  if (process.env.NODE_ENV === 'production' && !process.env.APP_ORIGIN)
    throw Error('APP_ORIGIN is required in production')
  const app = createApp(
    pool,
    process.env.APP_ORIGIN || 'http://localhost:' + port,
  )
  const server = app.listen(port, process.env.HOST || '127.0.0.1', () =>
    console.log('Twelve API listening on port ' + port),
  )
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.once(signal, () => server.close(() => pool.end()))
}
